// El catálogo de detectores de la revisión de datos (habilidad `revision-de-datos`).
//
// Cada detector es un error que ya encontramos en un caso real, escrito como
// consulta para que se mida en toda la cartera y no vuelva sin que nadie lo
// note. Nacieron de la revisión de casos del 2026-10-31 al 2026-11-05: el negocio
// encontró a mano errores en la fuente, la estructura, los ingresos, lo que lee
// el modelo y lo que responde, y cada uno se midió después en la cartera (el A2
// leído como «sin atraso», el retail con corte de 2025, la pasantía de 2019
// leída como cargo vigente, el análisis hecho con 41 de 52 fuentes caídas...).
//
// Cómo se suma uno (la habilidad lo explica entero):
//   - `id` en minúsculas con guiones, que no cambia: la comparación entre
//     corridas se hace por id.
//   - `capa`: dónde nace el error (ver CAPAS). Un detector mide UNA capa.
//   - `tipo`:
//       "regresion"  un error ya corregido. Tiene que dar 0; si no, el guion
//                    sale con 1. Es la prueba de que el arreglo sigue puesto.
//       "revisar"    una inconsistencia exacta que hay que mirar caso por caso.
//       "confirmar"  busca frases o umbrales: tiene falsos positivos.
//   - `conocido` (opcional): qué se decidió sobre lo que marca, para que el
//     próximo que lo corra no lo investigue de nuevo. Sin `conocido`, un caso
//     es un hallazgo abierto.
//   - `caso`: la referencia c-xxxxxxxx del caso que lo originó (nunca una cédula:
//     el repositorio es público) y la fecha.
//   - `poblacion`: SQL que cuenta sobre cuántas personas se mide. Si da 0, el
//     detector queda «no medido», no «sin casos».
//   - `casos`: SQL que devuelve `client_id` y `detalle` (jsonb). El detalle puede
//     llevar montos: va a research/, fuera de git. A la consola salen conteos y
//     referencias c-xxxxxxxx.
//
// Las tablas comunes (`ultimo`, `analisis`, `equifax`) están en BASE. Sólo
// personas reales: las 240 sintéticas de Aval no cuentan (118).
//
// AVISO: este archivo no pasa por lint ni build. Después de tocarlo, correr
// `node scripts/revisar-datos.mjs --solo=<id>` y mirar el detalle de un caso.

import { FUENTES } from "../../supabase/functions/_shared/calidad-de-la-consulta.ts";
import { FUENTES_DEL_PREDICTOR } from "../../supabase/functions/_shared/estimacion-de-ingreso.ts";
import { evaluarControlesBloqueo } from "../../supabase/functions/_shared/controles-bloqueo.ts";
import { delitosDeSeguridadEnDemandas } from "../../supabase/functions/_shared/delitos-seguridad.ts";
import { CLAVE_SIN_DATO, GRUPOS_CON_SIN_DATO } from "../../supabase/functions/_shared/campos-sin-dato.ts";

export const CAPAS = {
  fuente: "1. Fuente (lo que contestó Proveedor_Info_1 o Equifax)",
  estructura: "2. Estructura estandarizada (process.ts)",
  ingresos: "3. Perfil de ingresos (fuentes-ingreso.ts)",
  predictor: "4. Predictor de ingresos",
  cruce: "5. Cruce entre Proveedor_Info_1 y Equifax",
  modelo: "6. Respuesta del modelo",
};

// Las obligatorias y su «no hay» salen de la regla del freno, importada del
// código (Node 24 lee el .ts): la primera versión de este archivo copiaba las 5
// fuentes del PR 104, que el 2026-11-04 pasaron a ser 21, y contaba 671
// consultas incompletas en vez de las de verdad.
const OBLIGATORIAS = Object.entries(FUENTES).filter(([, f]) => f.nivel === "obligatoria");
// laObligatoriaContesto(): ok y ok_vacio contestan; faltante, sólo donde es el
// «no hay» de esa fuente; deshabilitado no (v3). Un estado vacío no frena.
const noContesto = (columna, [fuente, ficha]) => {
  const contesta = ficha.noHay === "faltante" ? `('ok', 'ok_vacio', 'faltante')` : `('ok', 'ok_vacio')`;
  return `coalesce(${columna}->>'${fuente}', 'faltante') not in ${contesta}`;
};
const algunaClaveCaida = (columna, fuentes = OBLIGATORIAS) =>
  `(${columna} is not null and ${columna} <> '{}'::jsonb and (` + fuentes.map((o) => noContesto(columna, o)).join(" or ") + "))";
const clavesCaidas = (columna, fuentes = OBLIGATORIAS) =>
  "array_remove(array[" + fuentes.map((o) => `case when ${noContesto(columna, o)} then '${o[0]}' end`).join(", ") + "], null)";
// Las del freno del predictor (estimacion-de-ingreso.ts), con su ficha.
const DEL_PREDICTOR = OBLIGATORIAS.filter(([f]) => FUENTES_DEL_PREDICTOR.includes(f));

// `sp` es el perfil como lo leen el modelo y la capacidad de pago: conLosValoresDeAntes()
// (campos-sin-dato.ts), con los grupos importados del código. Desde estructura-v31 un grupo con una
// fuente sin contestar guarda el campo en null y lo que dijeron las demás en `camposSinDato`, y los
// detectores leían el null: el 2026-11-27 la capa de ingresos cortaba entera con «cannot extract
// elements from a scalar» (694 perfiles con `fuentesIngreso.fuentes` en null) y
// `cargo-vigente-sin-aporte-vigente` marcaba 7 personas cuyos empleos vigentes estaban en
// `camposSinDato`. Sólo se devuelven los campos de primer nivel: los de nombre con punto
// («detalle.aportesPorMes») son de un objeto anidado que ningún detector de la base lee; si uno lo
// lee, hay que expandirlos acá como hace ponerEnLaRuta().
const GRUPOS_SQL = GRUPOS_CON_SIN_DATO.map((g) => `'${g}'`).join(", ");
const CON_LOS_VALORES_DE_ANTES = `p.standard_profile || coalesce((
    select jsonb_object_agg(g.nombre,
             ((p.standard_profile->g.nombre) - '${CLAVE_SIN_DATO}')
             || coalesce((select jsonb_object_agg(e.campo, e.valor)
                            from jsonb_each(p.standard_profile->g.nombre->'${CLAVE_SIN_DATO}') e(campo, valor)
                           where position('.' in e.campo) = 0), '{}'::jsonb))
      from unnest(array[${GRUPOS_SQL}]) g(nombre)
     where jsonb_typeof(p.standard_profile->g.nombre->'${CLAVE_SIN_DATO}') = 'object'), '{}'::jsonb)`;

export const BASE = `
reales as (select id from clients where not es_sintetico),
ultimo_id as (
  select distinct on (p.client_id) p.id
  from client_profiles p join reales r on r.id = p.client_id
  order by p.client_id, p.created_at desc
),
ultimo as (
  select p.id as perfil_id, p.client_id, p.created_at, p.structure_version, p.estado_por_fuente,
         ${CON_LOS_VALORES_DE_ANTES} as sp, p.standard_profile as sp_guardado
  from client_profiles p join ultimo_id u on u.id = p.id
),
analisis_id as (
  select distinct on (a.client_id) a.id
  from analysis_results a join reales r on r.id = a.client_id
  where a.fallo is null and a.crediscope_score is not null
  order by a.client_id, a.created_at desc
),
analisis as (
  select a.id, a.client_id, a.created_at, a.rules_version, a.crediscope_score, a.client_profile_id,
         coalesce(a.narrative_summary, '') || ' ' || coalesce(a.positives::text, '') || ' ' ||
         coalesce(a.negatives::text, '') || ' ' || coalesce(a.missing_info::text, '') as texto
  from analysis_results a join analisis_id u on u.id = a.id
),
equifax as (
  select distinct on (q.client_id) q.id as consulta_id, q.client_id, q.created_at
  from consultas_equifax q join reales r on r.id = q.client_id
  where q.http_equifax = 200 and exists (select 1 from equifax_resumen s where s.consulta_equifax_id = q.id)
  order by q.client_id, q.created_at desc
)`;

export const DETECTORES = [
  // ── 1. Fuente ────────────────────────────────────────────────────────────
  {
    id: "renta-que-retrocede",
    capa: "fuente",
    tipo: "revisar",
    titulo: "La última consulta trae la renta cortada en un año anterior al que ya se había visto",
    // Se compara con lo que esa persona ya tenía y no con un año fijo: en el respaldo del
    // 2026-10-03, 154 de 898 personas con renta la traían sólo hasta 2017 o antes.
    caso: "c-5837b8d9, 2026-12-22: la fuente contestó OK con renta hasta 2016 y en octubre la traía hasta 2025 (3 de 40 medidas)",
    poblacion: `select count(*) from ultimo where sp->'tributario'->>'fechaMasRecienteImpuestoRenta' is not null`,
    casos: `
      select u.client_id, jsonb_build_object('anioHoy', (u.sp->'tributario'->>'fechaMasRecienteImpuestoRenta')::int,
             'anioAntes', a.anio) as detalle
      from ultimo u
      join lateral (select max((p.standard_profile->'tributario'->>'fechaMasRecienteImpuestoRenta')::int) as anio
                      from client_profiles p where p.client_id = u.client_id and p.created_at < u.created_at) a on true
      where (u.sp->'tributario'->>'fechaMasRecienteImpuestoRenta')::int < a.anio`,
  },
  {
    id: "analisis-con-obligatoria-sin-respuesta",
    capa: "fuente",
    tipo: "regresion",
    titulo: "Análisis hecho después del freno con una fuente obligatoria sin respuesta",
    caso: "c-79e1ac23, 2026-10-31: analizado con 41 de 52 fuentes en error, sin ver un hipotecario del BIESS",
    // El freno (PR 104) se desplegó el 2026-10-31; lo anterior queda como estaba.
    poblacion: `select count(*) from analisis where created_at >= '2026-11-01'`,
    casos: `
      select a.client_id, jsonb_build_object('marco', a.rules_version, 'analizado', a.created_at,
             'caidas', ${clavesCaidas("p.estado_por_fuente")}) as detalle
      from analisis a join client_profiles p on p.id = a.client_profile_id
      where a.created_at >= '2026-11-01' and ${algunaClaveCaida("p.estado_por_fuente")}`,
  },
  {
    id: "consulta-incompleta-sin-reconsultar",
    capa: "fuente",
    tipo: "revisar",
    conocido: "el freno no las deja analizar; se resuelve reconsultando (docs/pendientes.md, «Freno por consulta incompleta»)",
    titulo: "Último perfil con una fuente obligatoria sin respuesta (no se puede analizar)",
    caso: "freno del 2026-10-31: docs/pendientes.md, «Freno por consulta incompleta», contó 769 de 3.765",
    poblacion: `select count(*) from ultimo where estado_por_fuente is not null and estado_por_fuente <> '{}'::jsonb`,
    casos: `
      select client_id, jsonb_build_object('consultado', created_at, 'caidas', ${clavesCaidas("estado_por_fuente")}) as detalle
      from ultimo where ${algunaClaveCaida("estado_por_fuente")}`,
  },
  {
    id: "retail-con-corte-viejo",
    capa: "fuente",
    tipo: "revisar",
    conocido: "es el corte que entrega Proveedor_Info_1; desde estructura-v16 llega al modelo como fechaCorteRetail",
    titulo: "Deudas en casas comerciales con un corte de más de 6 meses antes de la consulta",
    caso: "c-82cc2afc, 2026-10-31: el retail de Proveedor_Info_1 venía con corte 31/07/2025",
    poblacion: `select count(*) from ultimo where (sp->'comportamientoBancario'->>'numeroDeudasRetail')::int > 0`,
    casos: `
      select client_id, jsonb_build_object('corte', sp->'comportamientoBancario'->>'fechaCorteRetail',
             'consultado', sp->>'consultadoEn') as detalle
      from ultimo
      where (sp->'comportamientoBancario'->>'numeroDeudasRetail')::int > 0
        and (sp->'comportamientoBancario'->>'fechaCorteRetail')::date
            < (sp->>'consultadoEn')::timestamptz::date - interval '6 months'`,
  },

  // ── 2. Estructura ────────────────────────────────────────────────────────
  {
    id: "perfil-con-estructura-atrasada",
    capa: "estructura",
    tipo: "regresion",
    titulo: "Último perfil en una versión de estructura que no es la vigente",
    caso: "recálculos del 2026-10-31 y del 2026-11-05: un perfil atrasado no tiene las correcciones",
    // {{PROCESS_VERSION}} lo pone el guion, leído de process.ts.
    poblacion: `select count(*) from ultimo`,
    casos: `
      select client_id, jsonb_build_object('version', structure_version) as detalle
      from ultimo where structure_version is distinct from '{{PROCESS_VERSION}}'`,
  },
  {
    id: "prestamos-biess-sin-marcar",
    capa: "estructura",
    tipo: "regresion",
    // Corregido en estructura-v16 (2026-10-31): 0 de 918 el 2026-11-05.
    titulo: "Préstamos del IESS/BIESS contados pero tieneCreditoIessBiess en falso",
    caso: "c-82cc2afc, 2026-10-31: 9 préstamos y tieneCreditoIessBiess=false",
    poblacion: `select count(*) from ultimo where (sp->'comportamientoBancario'->>'numeroCreditosFormales')::int > 0`,
    casos: `
      select client_id, jsonb_build_object('prestamos', sp->'comportamientoBancario'->'numeroCreditosFormales',
             'saldo', sp->'comportamientoBancario'->'saldoPrestamosIessBiess') as detalle
      from ultimo
      where (sp->'comportamientoBancario'->>'numeroCreditosFormales')::int > 0
        and coalesce((sp->'comportamientoBancario'->>'tieneCreditoIessBiess')::boolean, false) = false`,
  },
  {
    id: "corte-de-la-fuente-de-prestamos-distinto",
    capa: "fuente",
    tipo: "revisar",
    // La capacidad de pago lleva el saldo de la fuente de préstamos del IESS/BIESS a hoy desde su corte (cuotaHipotecariaComoEquifax() y
    // cuotaQuirografariaComoEquifax()). El `fechaCorte` del hipotecario es 2026-02-01 y coincide con el saldo (cierre de febrero de 2026); el del
    // quirografario es 2025-02-01 y está un año atrás: se interpoló el saldo en la serie de Equifax de 499 créditos y salió febrero de 2026. La regla suma
    // 12 meses al del quirografario (CORRIMIENTO_DEL_CORTE_DE_QUIROGRAFARIOS_EN_MESES). Si Proveedor_Info_1 actualiza su carga o corrige la fecha, esa suposición
    // se rompe sin avisar: este detector lista a quien trae otra fecha, y hay que volver a interpolar el saldo antes de confiar en la regla.
    titulo: "Préstamo del IESS/BIESS con un corte de la fuente de préstamos distinto del que supone la capacidad de pago (hipotecario 2026-02-01, quirografario 2025-02-01)",
    caso: "c-8e0922fb, 2026-11-28: el corte del quirografario está un año atrás de su saldo",
    conocido: "con el corte que supone la regla (2026-02-01 y 2025-02-01) da 0; cualquier otro hay que medirlo",
    poblacion: `select count(*) from ultimo where sp->'comportamientoBancario'->>'tieneCreditoIessBiess' = 'true'`,
    casos: `
      select u.client_id, jsonb_build_object('tipo', o->>'tipo', 'fechaCorte', o->>'fechaCorte') as detalle
      from ultimo u,
           jsonb_array_elements(case when jsonb_typeof(u.sp->'comportamientoBancario'->'operacionesIessBiess') = 'array'
                                     then u.sp->'comportamientoBancario'->'operacionesIessBiess' else '[]'::jsonb end) o
      where o->>'fuenteDelSaldo' = 'prestamos' and (o->>'saldo')::numeric > 0
        and ((o->>'tipo' = 'hipotecario' and o->>'fechaCorte' is distinct from '2026-02-01')
          or (o->>'tipo' = 'quirografario' and o->>'fechaCorte' is distinct from '2025-02-01'))`,
  },
  {
    id: "hipotecario-biess-vencido-con-saldo",
    capa: "estructura",
    tipo: "revisar",
    // La capacidad de pago cuenta la cuota del contrato (sin pasar del saldo) de un hipotecario del IESS/BIESS con la fecha de fin ya pasada
    // y con saldo (negocio, 2026-11-25; cuotaHipotecariaComoEquifax()). El saldo de la fuente de préstamos es de un solo corte (el cierre de
    // febrero de 2026 en toda la cartera): si el fin cayó DESPUÉS de ese corte, lo más probable es que el plan ya se haya pagado y la cuota
    // sea de una deuda que no existe; si cayó antes, es un vencido con saldo de verdad. Equifax no informa cuota de un crédito pasado de
    // su vencimiento (0 de 2.402 en AWS), así que esta rama no se puede medir contra su cuota.
    titulo: "Hipotecario del IESS/BIESS con la fecha de fin pasada y con saldo (la capacidad cuenta la cuota del contrato)",
    caso: "c-8e0922fb, 2026-11-27: 7 operaciones de 6 personas en el seco de estructura-v33, 3 con el fin después del corte del saldo",
    conocido: "decidido el 2026-11-25: cuota del contrato sin pasar del saldo; queda abierto si un fin posterior al corte del saldo debe contarse (3 de 7 el 2026-11-27)",
    poblacion: `select count(*) from ultimo where sp->'comportamientoBancario'->>'tieneCreditoIessBiess' = 'true'`,
    casos: `
      select u.client_id, jsonb_build_object('fin', o->>'fechaFin', 'corte', o->>'fechaCorte', 'fuenteDelSaldo', o->>'fuenteDelSaldo',
             'saldo', (o->>'saldo')::numeric, 'monto', o->>'monto') as detalle
      from ultimo u,
           jsonb_array_elements(case when jsonb_typeof(u.sp->'comportamientoBancario'->'operacionesIessBiess') = 'array'
                                     then u.sp->'comportamientoBancario'->'operacionesIessBiess' else '[]'::jsonb end) o
      where o->>'tipo' = 'hipotecario' and (o->>'saldo')::numeric > 0
        and o->>'fechaFin' < to_char((now() at time zone 'America/Guayaquil')::date, 'YYYY-MM-DD')`,
  },
  {
    id: "cargo-vigente-sin-aporte-vigente",
    capa: "estructura",
    // Corregido en estructura-v19 (2026-11-05): de los 23 de la primera corrida,
    // 17 habían dejado de aportar un corte antes y el mecanizado los daba con
    // empleo actual. Los otros 6 tenían basesInternas en error: el cargo era
    // cierto y la consulta, incompleta. Sólo cuentan las consultas en que los
    // aportes contestaron.
    tipo: "regresion",
    titulo: "Cargo vigente sin ningún aporte de un empleador vigente al corte, con los aportes del IESS contestados",
    caso: "c-5ee429cc, 2026-10-31 (pasantía de 2019 leída como cargo vigente); c-d4625b8b, 2026-11-05 (dejó de aportar un corte antes)",
    poblacion: `select count(*) from ultimo where sp->'laboral'->>'cargoVigente' is not null
      and estado_por_fuente->>'basesInternas' in ('ok', 'ok_vacio')`,
    casos: `
      select client_id, jsonb_build_object('cargo', sp->'laboral'->>'cargoVigente',
             'antiguedadEmpleadorAnios', sp->'laboral'->'empleadorVigenteAntiguedadAnios') as detalle
      from ultimo
      where sp->'laboral'->>'cargoVigente' is not null
        and estado_por_fuente->>'basesInternas' in ('ok', 'ok_vacio')
        and not jsonb_path_exists(coalesce(sp->'fuentesIngreso'->'fuentes', '[]'),
                                  '$[*] ? (@.vigenteAlCorte == true && @.empleador != null)')`,
  },

  // ── 3. Perfil de ingresos ────────────────────────────────────────────────
  {
    id: "promedio-de-6-meses-sin-aportes-en-el-anio",
    capa: "ingresos",
    tipo: "regresion",
    titulo: "Ingreso promedio de 6 meses en quien no tiene ningún aporte en los últimos 12",
    caso: "c-086ac777, 2026-12-26: el promedio era de 2023 y el modelo lo leyó como una contradicción entre fuentes (613 de 3.043)",
    conocido: "hasta estructura-v42 se promediaban los últimos 6 meses que hubiera: se corrige con el recálculo de estructura-v43 (recalcular-grupos.mjs --grupos=laboral)",
    poblacion: `select count(*) from ultimo where (sp->'laboral'->>'ingresoPromedioUltimos6Meses')::numeric > 0`,
    casos: `
      select client_id, jsonb_build_object('promedio', sp->'laboral'->'ingresoPromedioUltimos6Meses', 'version', structure_version,
             'trabajoHasta', sp->'fuentesIngreso'->'detalle'->'continuidadLaboral'->'hasta') as detalle
      from ultimo
      where (sp->'laboral'->>'ingresoPromedioUltimos6Meses')::numeric > 0
        and (sp->'fuentesIngreso'->'detalle'->>'mesesConAporteUltimos12')::int = 0`,
  },
  {
    id: "salario-mas-alto-bajo-un-empleo-vigente",
    capa: "ingresos",
    // Corregido en estructura-v17 (2026-10-31): 0 de 1.954 el 2026-11-05.
    tipo: "regresion",
    titulo: "Salario más alto registrado por debajo de lo que reporta hoy un solo empleo vigente (5% de margen)",
    caso: "c-82cc2afc, 2026-10-31: «salario más alto» de un empleo de 2018 contra un ingreso reportado varias veces mayor",
    // Contra el empleo vigente más alto y no contra el ingreso reportado: el
    // reportado suma los empleos, y la primera corrida (2026-11-05) marcaba a
    // quien tiene dos empleos de lo mismo (60 casos, la mayoría así).
    poblacion: `select count(*) from ultimo
      where (sp->'laboral'->>'salarioMasAltoRegistrado')::numeric > 0
        and jsonb_path_exists(coalesce(sp->'fuentesIngreso'->'fuentes', '[]'), '$[*] ? (@.vigenteAlCorte == true && @.montoMensualReportado > 0)')`,
    casos: `
      select client_id, jsonb_build_object('salarioMasAlto', sp->'laboral'->'salarioMasAltoRegistrado',
             'empleoVigenteMasAlto', vigente) as detalle
      from (
        select client_id, sp,
               (select max((f->>'montoMensualReportado')::numeric)
                  from jsonb_array_elements(coalesce(sp->'fuentesIngreso'->'fuentes', '[]')) f
                 where (f->>'vigenteAlCorte')::boolean) as vigente
        from ultimo
        where (sp->'laboral'->>'salarioMasAltoRegistrado')::numeric > 0
      ) x
      where vigente > 0 and (sp->'laboral'->>'salarioMasAltoRegistrado')::numeric < 0.95 * vigente`,
  },
  {
    id: "ingreso-reportado-sin-fuente-vigente",
    capa: "ingresos",
    tipo: "regresion",
    // 0 de 1.954 el 2026-11-05: es una regla del cálculo, no un hallazgo.
    titulo: "Ingreso reportado mayor que cero sin ninguna fuente vigente al corte",
    caso: "regla de fuentes-ingreso.ts: el reportado es la suma de las fuentes vigentes",
    poblacion: `select count(*) from ultimo where (sp->'fuentesIngreso'->>'pisoIngresoMensualReportado')::numeric > 0`,
    casos: `
      select client_id, jsonb_build_object('reportadoIess', sp->'fuentesIngreso'->'pisoIngresoMensualReportado') as detalle
      from ultimo
      where (sp->'fuentesIngreso'->>'pisoIngresoMensualReportado')::numeric > 0
        and not jsonb_path_exists(coalesce(sp->'fuentesIngreso'->'fuentes', '[]'), '$[*] ? (@.vigenteAlCorte == true)')`,
  },

  // ── 4. Predictor de ingresos ─────────────────────────────────────────────
  // La primera versión comparaba la estimación con el ingreso reportado al IESS,
  // pero el predictor estima sólo a quien no lo tiene verificado (decidirEstimacion):
  // esa población iba a estar siempre vacía. Mientras estimaciones_de_ingreso esté
  // vacía, el predictor se mide sin guardar con scripts/estimar-ingresos-en-lote.mjs.
  {
    id: "estimacion-sobre-consulta-incompleta",
    capa: "predictor",
    // El freno (negocio, 2026-11-05): sin la identidad, los aportes o el RUC no se
    // estima. Las demás obligatorias no frenan y este detector no las mira.
    tipo: "regresion",
    titulo: "Estimación hecha sin la identidad, los aportes o el RUC",
    caso: "estimar-ingresos-en-lote.mjs, 2026-11-05: sin el freno, 624 de 2.061 estimaciones eran de consultas incompletas, 552 sin edad ni sexo",
    poblacion: `select count(*) from estimaciones_de_ingreso`,
    casos: `
      select e.client_id, jsonb_build_object('estimado', e.valor_central, 'minimo90', e.minimo_90,
             'caidas', ${clavesCaidas("p.estado_por_fuente", DEL_PREDICTOR)}) as detalle
      from estimaciones_de_ingreso e join client_profiles p on p.id = e.client_profile_id
      where ${algunaClaveCaida("p.estado_por_fuente", DEL_PREDICTOR)}`,
  },
  {
    id: "estimacion-lejos-de-equifax",
    capa: "predictor",
    tipo: "confirmar",
    titulo: "Estimación del predictor a más del doble o menos de la mitad del ingreso que estima Equifax",
    caso: "estimar-ingresos-en-lote.mjs, 2026-11-05: en 52 personas con las dos, razón mediana 0,74; 7 más del doble y 14 menos de la mitad",
    poblacion: `select count(*) from estimaciones_de_ingreso e join equifax q on q.client_id = e.client_id
      join equifax_resumen s on s.consulta_equifax_id = q.consulta_id where s.ingreso_estimado_usd > 0`,
    casos: `
      select e.client_id, jsonb_build_object('estimado', e.valor_central, 'equifax', s.ingreso_estimado_usd) as detalle
      from estimaciones_de_ingreso e join equifax q on q.client_id = e.client_id
      join equifax_resumen s on s.consulta_equifax_id = q.consulta_id
      where s.ingreso_estimado_usd > 0
        and (e.valor_central > 2 * s.ingreso_estimado_usd or e.valor_central < 0.5 * s.ingreso_estimado_usd)`,
  },

  // ── 5. Cruce entre Proveedor_Info_1 y Equifax ────────────────────────────
  {
    id: "mora-comercial-que-solo-ve-equifax",
    capa: "cruce",
    tipo: "revisar",
    conocido: "desde marco-v35 (2026-11-05) el modelo lee el buró de la institución, que trae esta mora",
    titulo: "Equifax trae una deuda comercial propia con 90 días o más de mora y el retail de Proveedor_Info_1 no",
    caso: "c-82cc2afc, 2026-10-31: casas comerciales con más de 200 días en Equifax que Proveedor_Info_1 no mostraba",
    poblacion: `select count(*) from equifax e join ultimo u on u.client_id = e.client_id`,
    casos: `
      select e.client_id, jsonb_build_object(
               'diasEquifax', max(o.dias_morosidad),
               'diasProveedorInfo1', max(u.sp->'comportamientoBancario'->>'diasMoraMaximaRetail'),
               'empresas', count(distinct o.institucion)) as detalle
      from equifax e
      join ultimo u on u.client_id = e.client_id
      join equifax_operaciones o on o.consulta_equifax_id = e.consulta_id
      where o.sistema = 'comercial' and o.rol = 'titular' and o.dias_morosidad >= 90
        and coalesce((u.sp->'comportamientoBancario'->>'diasMoraMaximaRetail')::int, 0) < 90
      group by e.client_id`,
  },
  {
    id: "ruc-suspension-difiere",
    capa: "cruce",
    tipo: "revisar",
    titulo: "La fecha de suspensión definitiva del RUC en Equifax no es la del último cese en Proveedor_Info_1",
    caso: "c-79e1ac23, 2026-10-31: las dos fuentes decían suspendido el mismo día, pero la pantalla de Equifax no lo mostraba",
    // Los dos casos del 2026-11-05 (c-0be1e991, c-74997fb7) los revisó el negocio en
    // el SRI: la suspensión es la misma en las tres fuentes. Proveedor_Info_1 trae
    // además una cancelación posterior que el SRI ya no muestra, y no trae el
    // reinicio de 2025. Ver ruc-activo-difiere.
    conocido: "Proveedor_Info_1 suma una cancelación que el SRI ya no muestra; la suspensión coincide (SRI, 2026-11-05)",
    poblacion: `select count(*) from equifax e join equifax_resumen s on s.consulta_equifax_id = e.consulta_id
      join ultimo u on u.client_id = e.client_id where s.sri_tiene_ruc`,
    casos: `
      select e.client_id, jsonb_build_object('equifax', s.sri_fecha_suspension_definitiva,
             'proveedorInfo1', u.sp->'laboral'->>'fechaCeseActividadesRuc',
             'tipoCese', u.sp->'laboral'->>'tipoUltimoCeseRuc', 'estadoEquifax', s.sri_estado_contribuyente) as detalle
      from equifax e
      join equifax_resumen s on s.consulta_equifax_id = e.consulta_id
      join ultimo u on u.client_id = e.client_id
      where s.sri_tiene_ruc
        and s.sri_fecha_suspension_definitiva is distinct from
            case when u.sp->'laboral'->>'tipoUltimoCeseRuc' = 'suspension_definitiva'
                 then (u.sp->'laboral'->>'fechaCeseActividadesRuc')::date end`,
  },
  {
    id: "ruc-inicio-difiere",
    capa: "cruce",
    tipo: "revisar",
    titulo: "La fecha de inicio de actividades del RUC en Equifax no es la de Proveedor_Info_1",
    caso: "c-79e1ac23, 2026-10-31: pedido del negocio de validar las fechas del RUC entre las dos fuentes",
    poblacion: `select count(*) from equifax e join equifax_resumen s on s.consulta_equifax_id = e.consulta_id
      join ultimo u on u.client_id = e.client_id
      where s.sri_fecha_inicio_actividades is not null and u.sp->'laboral'->>'fechaInicioActividadesRuc' is not null`,
    casos: `
      select e.client_id, jsonb_build_object('equifax', s.sri_fecha_inicio_actividades,
             'proveedorInfo1', u.sp->'laboral'->>'fechaInicioActividadesRuc') as detalle
      from equifax e
      join equifax_resumen s on s.consulta_equifax_id = e.consulta_id
      join ultimo u on u.client_id = e.client_id
      where s.sri_fecha_inicio_actividades is not null and u.sp->'laboral'->>'fechaInicioActividadesRuc' is not null
        and s.sri_fecha_inicio_actividades <> (u.sp->'laboral'->>'fechaInicioActividadesRuc')::date`,
  },
  {
    id: "ruc-activo-difiere",
    capa: "cruce",
    tipo: "revisar",
    titulo: "Equifax y el perfil no dicen lo mismo de si el RUC está activo",
    caso: "c-0be1e991 y c-74997fb7, 2026-11-05: el SRI los muestra ACTIVOS desde un reinicio de 2025 que el crudo de Proveedor_Info_1 del 2026-10-03 no trae; Equifax sí los da activos",
    poblacion: `select count(*) from equifax e join equifax_resumen s on s.consulta_equifax_id = e.consulta_id
      join ultimo u on u.client_id = e.client_id
      where s.sri_tiene_ruc and s.sri_estado_contribuyente is not null and u.sp->'laboral'->>'tieneRucActivo' is not null`,
    casos: `
      select e.client_id, jsonb_build_object('estadoEquifax', s.sri_estado_contribuyente,
             'activoProveedorInfo1', u.sp->'laboral'->'tieneRucActivo', 'tipoCese', u.sp->'laboral'->>'tipoUltimoCeseRuc',
             'consultaEquifax', e.created_at::date, 'consultaProveedorInfo1', u.created_at::date) as detalle
      from equifax e
      join equifax_resumen s on s.consulta_equifax_id = e.consulta_id
      join ultimo u on u.client_id = e.client_id
      where s.sri_tiene_ruc and s.sri_estado_contribuyente is not null and u.sp->'laboral'->>'tieneRucActivo' is not null
        and (upper(s.sri_estado_contribuyente) = 'ACTIVO') <> (u.sp->'laboral'->>'tieneRucActivo')::boolean`,
  },

  // ── 6. Respuesta del modelo ──────────────────────────────────────────────
  {
    id: "atraso-leido-como-sin-atraso",
    capa: "modelo",
    tipo: "confirmar",
    conocido: "marco-v32 definió A2 como atraso; los análisis anteriores siguen en la bandeja hasta que se rehagan",
    titulo: "El análisis dice «sin atraso» o «sin mora» y la peor calificación propia es A2 o peor",
    caso: "c-82cc2afc, 2026-10-31: A1/A2 leído «sin atraso» cuando A2 ya son días de mora",
    poblacion: `select count(*) from analisis a join ultimo u on u.client_id = a.client_id
      where u.sp->'comportamientoBancario'->>'peorCalificacionRiesgo' is not null`,
    casos: `
      select a.client_id, jsonb_build_object('marco', a.rules_version,
             'peorCalificacion', u.sp->'comportamientoBancario'->>'peorCalificacionRiesgo') as detalle
      from analisis a join ultimo u on u.client_id = a.client_id
      where u.sp->'comportamientoBancario'->>'peorCalificacionRiesgo' ~ '^(A2|A3|B|C|D|E)'
        and a.texto ~* '(sin|ning[uú]n|no (registra|presenta|tiene)) (atrasos?|moras?|morosidad)'`,
  },
  {
    id: "frase-retirada-en-el-analisis",
    capa: "modelo",
    tipo: "regresion",
    titulo: "Un análisis de marco-v32 o posterior usa una frase que el marco retiró",
    caso: "c-79e1ac23, 2026-10-31: «nadie miró» en lugar de decir que no se pudo obtener la información",
    poblacion: `select count(*) from analisis where substring(rules_version from 'marco-v(\\d+)')::int >= 32`,
    casos: `
      select client_id, jsonb_build_object('marco', rules_version) as detalle
      from analisis
      where substring(rules_version from 'marco-v(\\d+)')::int >= 32
        and texto ~* '(nadie mir|asalariad|puntaje)'`,
  },
  {
    id: "analisis-con-marco-sin-registrar",
    capa: "modelo",
    tipo: "regresion",
    titulo: "Análisis con una versión del marco que no tiene su fila en scoring_rules_versions",
    caso: "regla de supabase/CLAUDE.md: cada versión del marco lleva su fila",
    poblacion: `select count(*) from analisis`,
    casos: `
      select client_id, jsonb_build_object('marco', rules_version) as detalle
      from analisis a
      where not exists (select 1 from scoring_rules_versions v where v.version = a.rules_version)`,
  },
  {
    id: "score-fuera-de-rango",
    capa: "modelo",
    tipo: "regresion",
    titulo: "Score fuera de 1 a 999",
    caso: "el score de CrediScope va de 1 a 999",
    poblacion: `select count(*) from analisis`,
    casos: `
      select client_id, jsonb_build_object('score', crediscope_score) as detalle
      from analisis where crediscope_score not between 1 and 999`,
  },
];

// ── Sobre el crudo ──────────────────────────────────────────────────────────
//
// Lo que no se ve en la base: un error que nace al leer el crudo de
// Proveedor_Info_1 (una operación contada dos veces, un demandado que no es la
// persona) no deja rastro en el perfil guardado, que ya lo trae mezclado. Estos
// detectores leen el crudo del último perfil de cada persona real (la carpeta de
// research/ y, lo que no está ahí, el depósito) y lo comparan con el perfil y el
// bloqueo guardados. Los corre `node scripts/revisar-crudo.mjs`: sólo lee, no
// cuesta, y escribe el detalle en research/revision-de-datos/.
//
// Cada uno es como los de arriba (id, capa, tipo, titulo, caso, conocido), con
// dos funciones en vez de SQL. Las dos reciben { raw, cedula, perfil, bloqueo }:
// el crudo y lo guardado en client_profiles (standard_profile, control_bloqueo).
//   - `aplica`: ¿la persona entra en la población?
//   - `detectar`: el detalle del caso, o null. Sin cédulas ni nombres: va a
//     research/, pero se cita por consola.
// La regla se importa del .ts (Node 24 lo lee), nunca se copia.
export const DETECTORES_DEL_CRUDO = [
  {
    id: "ofac-de-otra-persona-bloquea",
    capa: "estructura",
    tipo: "regresion",
    titulo: "Bloqueada por la lista OFAC con registros que llevan un nombre o un apellido que la persona no tiene",
    caso: "Negocio, 2026-12-24: de 10 personas bloqueadas por OFAC, en 9 el registro llevaba un apellido distinto (estructura-v38)",
    conocido: "se corrige con el recálculo de estructura-v38 (recalcular-grupos.mjs --grupos=cumplimiento --bloqueo)",
    // Criterio DISTINTO del de la regla (ofac.ts empareja palabra por palabra y tolera una letra): éste sólo mira si algún registro
    // tiene todas las palabras de la persona. Si ninguno las tiene y no hay una providencia que bloquee, el bloqueo sobra.
    aplica: ({ raw, bloqueo }) => (raw.listasControl?.data?.ofacsOpr ?? []).length > 0 && (bloqueo?.hallazgos ?? []).some((h) => h.code === "lista_control"),
    detectar: ({ raw, cedula }) => {
      const ahora = evaluarControlesBloqueo(raw, cedula);
      if (ahora.hallazgos.some((h) => h.code === "lista_control")) return null;
      const palabras = (t) => String(t ?? "").toUpperCase().split(/\s+/).filter(Boolean);
      const suyas = palabras(raw.general?.data?.personaNatural?.nombre);
      const registros = raw.listasControl.data.ofacsOpr;
      if (registros.some((r) => suyas.every((p) => palabras(r.nombre).includes(p)))) return null;
      return { registros: registros.length, sigueBloqueada: ahora.bloqueado };
    },
  },
  {
    id: "bloqueo-por-demanda-de-otro-demandado",
    capa: "estructura",
    tipo: "regresion",
    titulo: "Bloqueada por un delito de seguridad ciudadana que sólo sale de demandas en las que el demandado no es la persona",
    caso: "c-14f9ee80, 2026-11-06: bloqueada por una demanda de narcotráfico contra otros procesados (p1 de la revisión del análisis, estructura-v20)",
    conocido: "se corrige con el recálculo de estructura-v20 (recalcular-grupos.mjs --grupos=riesgoSeguridadCiudadana --bloqueo)",
    aplica: ({ bloqueo }) => (bloqueo?.hallazgos ?? []).some((h) => h.code === "delito_seguridad_ciudadana"),
    detectar: ({ raw, cedula, bloqueo }) => {
      const ahora = evaluarControlesBloqueo(raw, cedula);
      if (ahora.hallazgos.some((h) => h.code === "delito_seguridad_ciudadana")) return null;
      const persona = raw.general?.data?.personaNatural;
      const { sinCotejo } = delitosDeSeguridadEnDemandas(raw.demandas?.data?.demandas ?? [], persona?.nombre);
      return {
        // Si sigue bloqueada por otro control (lista negra, OFAC...), el
        // análisis no cambia: sólo cambia el motivo.
        sigueBloqueada: ahora.bloqueado,
        antes: bloqueo.hallazgos.filter((h) => h.bloqueante).map((h) => h.code),
        cotejos: sinCotejo.map((s) => s.cotejo),
        delitos: [...new Set(sinCotejo.flatMap((s) => s.categorias))],
        anios: sinCotejo.map((s) => s.anio),
      };
    },
  },
  {
    id: "demanda-de-cobro-o-civil-de-otro-demandado",
    capa: "estructura",
    tipo: "regresion",
    titulo: "El perfil cuenta más demandas de cobro o civiles que las que traen en el demandado alguna palabra del nombre de la persona",
    caso: "D2 del negocio, 2026-11-18: de 1.148 demandas de cobro, 91 eran de otra persona, 27 traían los apellidos en otro orden y 67 no decían a quién se demandaba (estructura-v24)",
    conocido: "se corrige con el recálculo de estructura-v24 (recalcular-grupos.mjs --grupos=riesgoJudicialCrediticio,riesgoJudicialCivil)",
    // Criterio DISTINTO del de la regla (cotejarDemandado pide los dos apellidos y
    // el primer nombre juntos): éste sólo exige que el demandado comparta ALGUNA
    // palabra con el nombre. Una demanda sin ninguna palabra en común es de otra
    // persona sin discusión; si el perfil cuenta más demandas que las restantes,
    // contó una de otra. El cotejo de la regla es más estricto, así que después
    // del recálculo este detector da 0. Un demandado vacío no se descarta (sin
    // cotejo), y sin el nombre de la persona no se mide.
    aplica: ({ raw, perfil }) =>
      Array.isArray(raw.demandas?.data?.demandas) &&
      raw.demandas.data.demandas.length > 0 &&
      (perfil?.riesgoJudicialCrediticio?.numeroDemandasComoDemandado ?? 0) + (perfil?.riesgoJudicialCivil?.numeroDemandasComoDemandado ?? 0) > 0,
    detectar: ({ raw, perfil }) => {
      const palabras = (t) =>
        new Set(
          String(t ?? "")
            .toUpperCase()
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .split(/[^A-Z]+/)
            .filter((p) => p.length >= 3 && !["DEL", "LAS", "LOS", "VAN", "VON", "SAN"].includes(p)),
        );
      const delaPersona = palabras(raw.general?.data?.personaNatural?.nombre);
      if (delaPersona.size < 2) return null;
      const demandas = raw.demandas.data.demandas;
      const sinPalabraEnComun = demandas.filter((d) => {
        const demandado = palabras(d?.demanda?.demandado);
        return demandado.size > 0 && ![...demandado].some((p) => delaPersona.has(p));
      }).length;
      const contadas =
        (perfil.riesgoJudicialCrediticio?.numeroDemandasComoDemandado ?? 0) + (perfil.riesgoJudicialCivil?.numeroDemandasComoDemandado ?? 0);
      const quedan = demandas.length - sinPalabraEnComun;
      if (contadas <= quedan) return null;
      return { contadas, enLaFuente: demandas.length, sinPalabraEnComun, deMas: contadas - quedan };
    },
  },
  {
    id: "prestamo-biess-contado-dos-veces",
    capa: "estructura",
    tipo: "revisar",
    titulo: "Un préstamo del IESS/BIESS que está en la base interna y en la fuente de préstamos con otro número y la fecha corrida: se suma dos veces",
    caso: "c-b9fc9a82, 2026-11-06: el hipotecario, con el mismo monto y la concesión a 2 días, contado dos veces (p6 de la revisión del análisis)",
    conocido: "mide la fuente: desde estructura-v21 operacionesIessBiess (process.ts) los une; 174 personas el 2026-11-09",
    aplica: ({ raw }) => opsDeLaBase(raw).length > 0 && opsDeLosPrestamos(raw).length > 0,
    detectar: ({ raw }) => {
      const base = opsDeLaBase(raw);
      const repetidas = [];
      for (const p of opsDeLosPrestamos(raw)) {
        // La regla vigente ya une por número o por fecha y monto exactos.
        if (base.some((b) => (b.numero && b.numero === p.numero) || (b.concesion === p.concesion && Math.round(b.monto) === Math.round(p.monto)))) continue;
        const par = base.find((b) => Math.abs(b.monto - p.monto) <= 1 && b.dia !== null && p.dia !== null && Math.abs(b.dia - p.dia) <= 31);
        if (par) repetidas.push({ tipo: p.tipo, dias: Math.abs(par.dia - p.dia), saldoBase: par.saldo, saldoPrestamos: p.saldo });
      }
      return repetidas.length ? { repetidas, saldoContadoDeMas: Math.round(repetidas.reduce((s, r) => s + Math.min(r.saldoBase, r.saldoPrestamos), 0)) } : null;
    },
  },
  {
    id: "prestamo-biess-terminado-contado",
    capa: "estructura",
    tipo: "revisar",
    titulo: "Un préstamo del IESS/BIESS de la base interna «VIGENTE» con el plazo ya cumplido y sin mora, que suma saldo",
    caso: "c-40d771e1, 2026-11-06: un quirografario que terminó en 2023 seguía «VIGENTE» en la base interna y sumaba saldo (p6)",
    conocido: "mide la fuente: desde estructura-v21 los terminados sin mora no se cuentan (VENCIDO y MORA sí); 651 personas el 2026-11-09",
    aplica: ({ raw }) => opsDeLaBase(raw).length > 0,
    detectar: ({ raw, capturadoEl }) => {
      const hoy = Math.floor(new Date(capturadoEl).getTime() / 86400000);
      const prestamos = opsDeLosPrestamos(raw);
      const terminadas = opsDeLaBase(raw).filter((b) => {
        if (b.saldo <= 0) return false;
        // Si la fuente de préstamos la trae, la fuente de préstamos manda.
        if (prestamos.some((p) => (b.numero && b.numero === p.numero) || (Math.abs(b.monto - p.monto) <= 1 && Math.abs((b.dia ?? 0) - (p.dia ?? 0)) <= 31))) return false;
        // «VENCIDO» y «MORA» no están terminados: deben.
        return b.estado === "VIGENTE" && b.fin !== null && b.fin < hoy && b.diasMora === 0;
      });
      return terminadas.length
        ? { terminadas: terminadas.map((b) => ({ tipo: b.tipo, estado: b.estado, finHaceDias: b.fin === null ? null : hoy - b.fin, saldo: b.saldo })) }
        : null;
    },
  },
  {
    id: "comportamiento-interno-de-otra-operacion",
    capa: "estructura",
    tipo: "regresion",
    titulo: "El comportamiento interno guardado no es el de la operación que manda la regla (la vigente de mayor saldo, o la cancelada de mayor cuota por plazo)",
    caso: "c-5dfb1e00, 2026-11-06: se leía la primera operación, una cancelada, y decía saldo 0 con dos vigentes (p3 de la revisión del análisis)",
    conocido: "hasta estructura-v20 se leía la primera fila: se corrige con el recálculo de v21 (--grupos=comportamientoInterno)",
    aplica: ({ raw }) => operacionesDeLaInstitucion(raw).length > 1,
    detectar: ({ raw, perfil }) => {
      const ops = operacionesDeLaInstitucion(raw);
      const elegida = operacionQueManda(ops);
      const guardado = perfil?.comportamientoInterno ?? {};
      const comoNumero = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
      const igual =
        comoNumero(guardado.proveedorInfo1SaldoCapitalVigente) === comoNumero(elegida.saldoCapital) &&
        (guardado.proveedorInfo1PerfilInterno ?? null) === (elegida.perfilInterno ?? null) &&
        (guardado.proveedorInfo1ResultadoHabitoPago ?? null) === (elegida.resultadoHabitoPago ?? null);
      if (igual) return null;
      return {
        operaciones: ops.length,
        vigentes: ops.filter((o) => String(o.estadoOperacion ?? "").toUpperCase() !== "CANCELADA").length,
        guardado: { saldo: guardado.proveedorInfo1SaldoCapitalVigente ?? null, perfil: guardado.proveedorInfo1PerfilInterno ?? null },
        elegida: { estado: elegida.estadoOperacion ?? null, saldo: comoNumero(elegida.saldoCapital), perfil: elegida.perfilInterno ?? null },
      };
    },
  },
  {
    id: "colateral-de-vehiculos-sobre-el-precio-promedio",
    capa: "estructura",
    tipo: "regresion",
    titulo: "El colateral de los vehículos (el precio más alto de cada uno) pasa en más de 25% al precio promedio de mercado",
    caso: "4 de 4 casos del piloto del 2026-11-06 con el precio más alto o el avalúo, entre 25% y 60% sobre el promedio (p10)",
    conocido: "hasta estructura-v20 se tomaba el máximo de siete precios: 550 personas el 2026-11-09; se corrige con el recálculo de v21 (--grupos=patrimonio)",
    aplica: ({ perfil }) => (perfil?.patrimonio?.numeroVehiculos ?? 0) > 0,
    detectar: ({ raw, perfil }) => {
      const vehiculos = raw.vehiculos?.data?.personaVehiculo ?? [];
      // La referencia es el precio de mercado (el primero que la fuente trae,
      // como en process.ts desde v21); sin ninguno, el avalúo.
      const mercado = (v) => ["precioPromedio", "precioComercial", "precioVentaPromedio", "precioVentaPublico"].map((c) => Number(v[c]) || 0).find((p) => p > 0);
      const referencia = vehiculos.reduce((s, v) => s + (mercado(v) ?? (Number(v.valorAvaluo) || 0)), 0);
      const colateral = perfil.patrimonio.valorColateralVehiculos ?? 0;
      if (!(referencia > 0) || colateral <= referencia * 1.25) return null;
      const deDonde = vehiculos.map((v) => {
        const campos = ["valorAvaluo", "precioPromedio", "precioMinimo", "precioMaximo", "precioComercial", "precioVentaPublico", "precioVentaPromedio"];
        return campos.reduce((a, c) => ((Number(v[c]) || 0) > (Number(v[a]) || 0) ? c : a), "valorAvaluo");
      });
      return { vehiculos: vehiculos.length, colateral: Math.round(colateral), referencia: Math.round(referencia), razon: Math.round((colateral / referencia) * 100) / 100, campoMasAlto: deDonde };
    },
  },
  {
    id: "prima-de-seguro-leida-como-deuda",
    capa: "estructura",
    tipo: "regresion",
    titulo: "Figura en el registro de deudores sólo por primas de seguro",
    caso: "c-5837b8d9, 2026-12-22: la fuente es de las aseguradoras y trae a 38 de 40 personas, casi todas «POR PRIMAS»; el modelo lo leía en contra",
    conocido: "hasta estructura-v34 contaba cualquier póliza: se corrige con el recálculo de estructura-v36 (recalcular-grupos.mjs --grupos=comportamientoBancario)",
    aplica: ({ raw, perfil }) => !!perfil?.comportamientoBancario && (raw?.deudores?.data?.deudores ?? []).length > 0,
    detectar: ({ raw, perfil }) => {
      if (perfil.comportamientoBancario.figuraEnRegistroDeudores !== true) return null;
      const aseguradoras = raw.deudores.data.deudores;
      const motivos = aseguradoras.flatMap((d) => (d.encabezados?.length ? d.encabezados.map((p) => String(p?.motivoDeudor ?? "")) : [""]));
      return motivos.every((m) => /^\s*por primas\s*$/i.test(m)) ? { polizas: motivos.length } : null;
    },
  },
  {
    id: "dato-de-fuente-sin-respuesta-escrito-como-total",
    capa: "estructura",
    tipo: "regresion",
    titulo: "Un campo de bancos, retail, el registro de deudores, el BIESS o cooperativas tiene valor (o no está marcado sin dato) aunque su fuente no contestó",
    caso: "E4 de la reestructuración del núcleo, 2026-11-18: con el proveedor rechazando 41 de 52 fuentes, el perfil escribía 0, o lo de las fuentes que sí contestaron, como si fuera el total",
    conocido: "hasta estructura-v24 se escribía el parcial o 0: se corrige con el recálculo de estructura-v25 (recalcular-grupos.mjs --grupos=comportamientoBancario,comportamientoCooperativas)",
    aplica: ({ raw, perfil }) => !!perfil?.comportamientoBancario && fuentesDelGrupo1SinRespuesta(raw).length > 0,
    detectar: ({ raw, perfil }) => {
      const conValor = [];
      for (const [fuente, , grupo, campos] of fuentesDelGrupo1SinRespuesta(raw)) {
        const g = perfil?.[grupo] ?? {};
        const marcados = g.camposSinDato && typeof g.camposSinDato === "object" ? g.camposSinDato : {};
        for (const campo of campos) {
          if ((g[campo] !== null && g[campo] !== undefined) || !(campo in marcados)) conValor.push(`${fuente}: ${grupo}.${campo}`);
        }
      }
      return conValor.length ? { campos: [...new Set(conValor)] } : null;
    },
  },
  {
    id: "dato-judicial-de-fuente-sin-respuesta-escrito-como-total",
    capa: "estructura",
    tipo: "regresion",
    titulo: "Un campo de demandas, pensiones alimenticias o seguridad ciudadana tiene valor (o no está marcado sin dato) aunque su fuente no contestó",
    caso: "E6 de la reestructuración del núcleo, 2026-11-20: con la fuente de demandas o la de denuncias caída, el perfil escribía 0 demandas, «no tiene pensión» o «sin delito», como si fuera el total",
    conocido: "hasta estructura-v26 se escribía el parcial o 0: se corrige con el recálculo de estructura-v27 (recalcular-grupos.mjs --grupos=riesgoJudicialCrediticio,riesgoJudicialCivil,riesgoSeguridadCiudadana --bloqueo)",
    // Criterio DISTINTO del de la regla (que mira el `status`, respuestaDe en hechos/lectura-del-crudo.ts):
    // acá se mira el contenido. Una fuente judicial que contestó trae su lista, aunque sea vacía.
    // `antecedentesPenales` no entra: su «no hay» es un status `faltante` sin contenido, y por contenido
    // no se distingue de una caída. `pensionAlimenticia` tampoco: sus registros nunca cuentan.
    aplica: ({ raw, perfil }) => !!perfil?.riesgoJudicialCivil && fuentesJudicialesSinRespuesta(raw).length > 0,
    detectar: ({ raw, perfil }) => {
      const conValor = [];
      for (const [fuente, , grupo, campos] of fuentesJudicialesSinRespuesta(raw)) {
        const g = perfil?.[grupo] ?? {};
        const marcados = g.camposSinDato && typeof g.camposSinDato === "object" ? g.camposSinDato : {};
        for (const campo of campos) {
          if ((g[campo] !== null && g[campo] !== undefined) || !(campo in marcados)) conValor.push(`${fuente}: ${grupo}.${campo}`);
        }
      }
      return conValor.length ? { campos: [...new Set(conValor)] } : null;
    },
  },
  {
    id: "dato-penal-o-de-cumplimiento-de-fuente-sin-respuesta-escrito-como-total",
    capa: "estructura",
    tipo: "regresion",
    titulo: "Un campo de riesgo penal o de cumplimiento (denuncias, listas de control, lista negra, homónimos, PEP) tiene valor (o no está marcado sin dato) aunque su fuente no contestó",
    caso: "E7 de la reestructuración del núcleo, 2026-11-20: a una persona (c-dfeb4f7c) no le contestó la fuente de denuncias (status faltante) y la tarjeta de «Riesgo Penal / Fiscalía» decía «Sin antecedentes penales ni denuncias registradas», una afirmación sobre lo que no se pudo mirar, mientras la de seguridad ciudadana ya decía «sin dato»",
    conocido: "hasta estructura-v27 se escribía 0 denuncias o false en la lista, como si fuera el total: se corrige con el recálculo de estructura-v28 (recalcular-grupos.mjs --grupos=riesgoPenal,cumplimiento --bloqueo)",
    // Criterio DISTINTO del de la regla (que mira el `status`, respuestaDe en hechos/lectura-del-crudo.ts):
    // acá se mira el contenido. Una fuente que contestó trae su lista (aunque sea vacía) o su clave.
    // `antecedentesPenales`, `impedimentoCargosPublicos` y `sercop` no entran: su «no hay» es un status
    // `faltante` sin contenido, y por contenido no se distingue de una caída. `general` tampoco: lo que lee
    // el control (fallecido, cédula) no es un campo del perfil de cumplimiento.
    aplica: ({ raw, perfil }) => !!perfil?.cumplimiento && fuentesPenalesYDeCumplimientoSinRespuesta(raw).length > 0,
    detectar: ({ raw, perfil }) => {
      const conValor = [];
      for (const [fuente, , grupo, campos] of fuentesPenalesYDeCumplimientoSinRespuesta(raw)) {
        const g = perfil?.[grupo] ?? {};
        const marcados = g.camposSinDato && typeof g.camposSinDato === "object" ? g.camposSinDato : {};
        for (const campo of campos) {
          if ((g[campo] !== null && g[campo] !== undefined) || !(campo in marcados)) conValor.push(`${fuente}: ${grupo}.${campo}`);
        }
      }
      return conValor.length ? { campos: [...new Set(conValor)] } : null;
    },
  },
  {
    id: "dato-de-la-institucion-de-fuente-sin-respuesta-escrito-como-total",
    capa: "estructura",
    tipo: "regresion",
    titulo: "El comportamiento interno dice «no es cliente» (o tiene valor, o no está marcado sin dato) aunque la base interna no contestó",
    caso: "E7 de la reestructuración del núcleo, 2026-11-20: con la base interna caída el perfil escribía esClienteInterno en false y el resto en null, igual que para alguien que la institución no tiene como cliente",
    conocido: "hasta estructura-v28 se escribía «no es cliente» con la fuente caída: se corrige con el recálculo de estructura-v29 (recalcular-grupos.mjs --grupos=comportamientoInterno --bloqueo)",
    // Criterio DISTINTO del de la regla (que mira el `status`, respuestaDe en hechos/lectura-del-crudo.ts):
    // acá se mira el contenido. La base interna que contestó trae su objeto `data`, con o sin operaciones.
    aplica: ({ raw, perfil }) => !!perfil?.comportamientoInterno && !baseInternaTraeContenido(raw),
    detectar: ({ perfil }) => {
      const g = perfil?.comportamientoInterno ?? {};
      const marcados = g.camposSinDato && typeof g.camposSinDato === "object" ? g.camposSinDato : {};
      const conValor = CAMPOS_DE_LA_INSTITUCION.filter((campo) => (g[campo] !== null && g[campo] !== undefined) || !(campo in marcados));
      return conValor.length ? { campos: conValor.map((c) => `basesInternas: comportamientoInterno.${c}`) } : null;
    },
  },
  {
    id: "dato-laboral-de-fuente-sin-respuesta-escrito-como-total",
    capa: "estructura",
    tipo: "regresion",
    titulo: "Un campo de lo laboral (empleo actual, aportes, historial, nómina, RUC y establecimientos) tiene valor (o no está marcado sin dato) aunque su fuente no contestó",
    caso: "E7 de la reestructuración del núcleo, 2026-11-20: con el mecanizado, los aportes, la nómina o el SRI sin contestar, el perfil escribía «sin empleo», 0 empleadores o «sin RUC» como si fuera el total, y la tarjeta de Laboral decía «Sin empleo, RUC ni establecimiento activo registrados»",
    conocido: "hasta estructura-v29 se escribía el parcial, 0 o «sin RUC»: se corrige con el recálculo de estructura-v30 (recalcular-grupos.mjs --grupos=laboral)",
    // Criterio DISTINTO del de la regla (que mira el `status`, respuestaDe en hechos/lectura-del-crudo.ts):
    // acá se mira el contenido. Una fuente laboral que contestó trae su lista, aunque sea vacía («no hay»).
    aplica: ({ raw, perfil }) => !!perfil?.laboral && fuentesLaboralesSinRespuesta(raw).length > 0,
    detectar: ({ raw, perfil }) => {
      const conValor = [];
      const g = perfil?.laboral ?? {};
      const marcados = g.camposSinDato && typeof g.camposSinDato === "object" ? g.camposSinDato : {};
      for (const [fuente, , campos] of fuentesLaboralesSinRespuesta(raw)) {
        for (const campo of campos) {
          if ((g[campo] !== null && g[campo] !== undefined) || !(campo in marcados)) conValor.push(`${fuente}: laboral.${campo}`);
        }
      }
      return conValor.length ? { campos: [...new Set(conValor)] } : null;
    },
  },
  {
    id: "dato-de-ingresos-de-fuente-sin-respuesta-escrito-como-total",
    capa: "estructura",
    tipo: "regresion",
    titulo: "Un campo de las fuentes de ingreso (segmento, aportes, señales de escala, actividades) tiene valor (o no está marcado sin dato) aunque su fuente no contestó",
    caso: "E7 de la reestructuración del núcleo, 2026-11-20: con los aportes, el RUC, la nómina o la jubilación sin contestar, el perfil escribía un segmento (o «sin_datos») y sus cifras como si fueran el total",
    conocido: "hasta estructura-v30 se escribía el parcial: se corrige con el recálculo de estructura-v31 (recalcular-grupos.mjs --grupos=fuentesIngreso)",
    // Criterio DISTINTO del de la regla (que mira el `status`, respuestaDe en hechos/lectura-del-crudo.ts):
    // acá se mira el contenido. La renta no entra: su «no hay» es un status `faltante` sin contenido, y por
    // contenido no se distingue de una caída.
    aplica: ({ raw, perfil }) => !!perfil?.fuentesIngreso && fuentesDeIngresoSinRespuesta(raw).length > 0,
    detectar: ({ raw, perfil }) => {
      const conValor = [];
      const g = perfil?.fuentesIngreso ?? {};
      const marcados = g.camposSinDato && typeof g.camposSinDato === "object" ? g.camposSinDato : {};
      for (const [fuente, , campos] of fuentesDeIngresoSinRespuesta(raw)) {
        for (const campo of campos) {
          const valor = campo.split(".").reduce((x, k) => (x && typeof x === "object" ? x[k] : undefined), g);
          if ((valor !== null && valor !== undefined) || !(campo in marcados)) conValor.push(`${fuente}: fuentesIngreso.${campo}`);
        }
      }
      return conValor.length ? { campos: [...new Set(conValor)] } : null;
    },
  },
  {
    id: "operacion-en-super-y-diners",
    capa: "estructura",
    tipo: "revisar",
    titulo: "Una operación de Diners con la misma entidad y la misma deuda que una de Super, contadas las dos en el perfil",
    caso: "D6 del negocio, 2026-11-18 (unir) y E8 de la capa de hechos: medido el 2026-11-20 sobre las 3.766 personas, 0 pares con la misma entidad (Diners trae sólo a BP Diners, código 4624, y Super no la trae)",
    conocido: "desde estructura-v26 ban.union@1 (hechos/grupos/comportamiento-bancario.ts) une la misma entidad, rol, calificación y corte con la deuda a un dólar; un caso acá es un par que esa regla no unió: revisarlo a mano",
    // Criterio DISTINTO del de la regla: la entidad por código O por nombre, la
    // deuda a 1% (o a un dólar), sin mirar el rol, la calificación ni el corte.
    // Si el perfil cuenta todas las filas de las dos listas y hay un par así, una
    // operación pudo contarse dos veces. Con la unión hecha, el perfil cuenta una
    // fila menos por par y no dispara. Sin dato en bancos no se mide.
    aplica: ({ raw, perfil }) =>
      Array.isArray(raw.buroCreditoSuper?.data?.datosSuper) &&
      Array.isArray(raw.buroCreditoDiners?.data?.datosSuper) &&
      raw.buroCreditoSuper.data.datosSuper.length > 0 &&
      raw.buroCreditoDiners.data.datosSuper.length > 0 &&
      typeof perfil?.comportamientoBancario?.numeroOperacionesBuroCredito === "number" &&
      typeof perfil?.comportamientoBancario?.numeroOperacionesComoGaranteOCodeudor === "number",
    detectar: ({ raw, perfil }) => {
      const n = (v) => Number(v) || 0;
      const tramos = (r) => ["saldo0_1", "saldo1_2", "saldo2_3", "saldo3_6", "saldo6_9", "saldo9_12", "saldo24_3", "mas_36"].reduce((s, k) => s + n(r[k]), 0);
      const deuda = (r) => n(r.saldoVigente) + (n(r.saldomora) || n(r.mora) || tramos(r)) + n(r.noDevengaInteres) + n(r.judicial) + n(r.castigo);
      const nombre = (r) => String(r.entnombre ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
      const codigo = (r) => String(r.codEntidad ?? "").trim().replace(/^0+/, "");
      const mismaEntidad = (a, b) => (codigo(a) !== "" && codigo(a) === codigo(b)) || (nombre(a) !== "" && nombre(a) === nombre(b));
      const parecida = (a, b) => deuda(a) > 0 && Math.abs(deuda(a) - deuda(b)) <= Math.max(1, 0.01 * Math.max(deuda(a), deuda(b)));
      const deSuper = raw.buroCreditoSuper.data.datosSuper;
      const deDiners = raw.buroCreditoDiners.data.datosSuper;
      const usadas = new Set();
      const pares = [];
      for (const d of deDiners) {
        const i = deSuper.findIndex((s, j) => !usadas.has(j) && mismaEntidad(s, d) && parecida(s, d));
        if (i < 0) continue;
        usadas.add(i);
        pares.push({ deudaSuper: Math.round(deuda(deSuper[i]) * 100) / 100, deudaDiners: Math.round(deuda(d) * 100) / 100, mismoCorte: deSuper[i].fecha === d.fecha, mismaCalificacion: deSuper[i].calificacion === d.calificacion });
      }
      if (!pares.length) return null;
      const b = perfil.comportamientoBancario;
      const contadas = b.numeroOperacionesBuroCredito + b.numeroOperacionesComoGaranteOCodeudor;
      const unidas = deSuper.length + deDiners.length - contadas;
      const deMas = pares.length - Math.max(0, unidas);
      if (deMas <= 0) return null;
      return { pares, contadas, enLasListas: deSuper.length + deDiners.length, deMas, deudaDeMas: Math.round(pares.slice(0, deMas).reduce((s, p) => s + Math.min(p.deudaSuper, p.deudaDiners), 0)) };
    },
  },
];

// Las fuentes del grupo 1 de la capa de hechos y los campos del perfil que
// salen de cada una (estructura-v25). Si la fuente no contestó, esos campos son
// null y van en camposSinDato de su grupo.
const BANCOS_DEL_PERFIL = [
  "numeroOperacionesBuroCredito", "peorCalificacionRiesgo", "mejorCalificacionRiesgo", "tieneOperacionConDemanda",
  "tieneOperacionCastigada", "saldoTotalVigente", "saldoEnMoraBuroCredito", "saldoNoDevengaIntereses", "deudaEnAtraso",
  "operacionesEnAtrasoSinMonto", "numeroOperacionesComoGaranteOCodeudor", "deudaComoGaranteOCodeudor", "peorCalificacionComoGaranteOCodeudor",
];
const BIESS_DEL_PERFIL = ["tieneCreditoIessBiess", "diasMoraCreditoIessBiess", "saldoPrestamosIessBiess", "operacionesIessBiess"];
const FUENTES_DEL_GRUPO_1 = [
  // [fuente, la lista que trae al contestar (null: basta el objeto data), grupo, campos]
  ["buroCreditoSuper", "datosSuper", "comportamientoBancario", BANCOS_DEL_PERFIL],
  ["buroCreditoDiners", "datosSuper", "comportamientoBancario", BANCOS_DEL_PERFIL],
  ["deudores", "deudores", "comportamientoBancario", ["figuraEnRegistroDeudores"]],
  ["retails", "retails", "comportamientoBancario", ["numeroDeudasRetail", "diasMoraMaximaRetail", "totalDeudaRetail", "valorVencidoRetail", "fechaCorteRetail"]],
  ["creditoQuirografario", "prestamos", "comportamientoBancario", ["numeroCreditosFormales", ...BIESS_DEL_PERFIL]],
  ["creditoHipotecario", "prestamos", "comportamientoBancario", ["numeroCreditosFormales", ...BIESS_DEL_PERFIL]],
  ["basesInternas", null, "comportamientoBancario", BIESS_DEL_PERFIL],
  ["buroCreditoCoop", "datosSuper", "comportamientoCooperativas", ["numeroOperaciones", "diasMoraMaxima", "saldoTotal", "saldoEnMora", "tieneOperacionConDemanda", "tieneOperacionCastigada", "cuotaMensualTotal"]],
];
// Con un criterio distinto del de la regla, que mira el `status` de la fuente
// (respuestaDe, hechos/lectura-del-crudo.ts): acá se mira el contenido. Una
// fuente del grupo 1 que contestó trae su lista, aunque sea vacía («no hay»);
// la base interna trae su objeto. En el respaldo del 03/10, las ocho fuentes
// en «ok» traían la lista en las 2.567 personas.
function fuentesDelGrupo1SinRespuesta(raw) {
  return FUENTES_DEL_GRUPO_1.filter(([fuente, lista]) => {
    const data = raw?.[fuente]?.data;
    if (!data || typeof data !== "object") return true;
    return lista !== null && !Array.isArray(data[lista]);
  });
}

// Las fuentes del grupo 3 (riesgo judicial) y los campos del perfil que salen de cada una
// (estructura-v27). Si la fuente no contestó, esos campos son null y van en camposSinDato de su grupo.
const DEMANDAS_CREDITICIO = ["numeroDemandasComoDemandado", "tiposDemandasComoDemandado", "demandasDeCobro", "numeroDemandasDeOtroDemandado", "numeroDemandasSinCotejo"];
const DEMANDAS_CIVIL = ["numeroDemandasComoDemandado", "tiposDemandasComoDemandado", "demandasPorCategoria", "numeroDemandasDeOtroDemandado", "numeroDemandasSinCotejo"];
const PENSIONES_DEL_PERFIL = [
  "tienePensionAlimenticia", "pensionAlimenticiaEnMora", "deudaPensionAlimenticia", "numeroPensionesAlimenticias",
  "numeroPensionesVigentes", "valorMensualPensiones", "numeroPensionesEnMora",
];
const SEGURIDAD_DEL_PERFIL = ["tieneDelitoSeguridadCiudadana", "categoriasDelitoSeguridadCiudadana"];
const FUENTES_JUDICIALES = [
  // [fuente, la lista que trae al contestar, grupo, campos]
  ["demandas", "demandas", "riesgoJudicialCrediticio", DEMANDAS_CREDITICIO],
  ["demandas", "demandas", "riesgoJudicialCivil", DEMANDAS_CIVIL],
  ["demandas", "demandas", "riesgoSeguridadCiudadana", SEGURIDAD_DEL_PERFIL],
  ["demandasOfendido", "demandas", "riesgoJudicialCivil", ["numeroDemandasComoOfendido"]],
  // `pensionAlimenticia` (pn_supa) no está: sus registros nunca cuentan (no trae al obligado), y su caída
  // no deja las pensiones sin dato (hechos/grupos/riesgo-judicial.ts, FUENTES_QUE_NUNCA_CUENTAN).
  ["pensionAlimenticiaProveedorInfo1", "supas", "riesgoJudicialCivil", PENSIONES_DEL_PERFIL],
  ["denuncias", "denuncias", "riesgoSeguridadCiudadana", SEGURIDAD_DEL_PERFIL],
];
function fuentesJudicialesSinRespuesta(raw) {
  return FUENTES_JUDICIALES.filter(([fuente, lista]) => {
    const data = raw?.[fuente]?.data;
    if (!data || typeof data !== "object") return true;
    return !Array.isArray(data[lista]);
  });
}

// Las fuentes de los grupos penal y de cumplimiento (estructura-v28) y los campos del perfil que salen de
// cada una. Contestó si trae su contenido: la lista de denuncias, las listas de control, la clave de la lista
// negra, el objeto de la base interna.
const PEP_DEL_PERFIL = ["esPersonaExpuestaPoliticamente", "detallePep"];
const FUENTES_PENALES_Y_DE_CUMPLIMIENTO = [
  // [fuente, ¿trae su contenido?, grupo, campos]
  ["denuncias", (d) => Array.isArray(d.denuncias), "riesgoPenal", ["numeroDenunciasComoSospechoso", "numeroDenunciasComoVictima"]],
  ["listasControl", (d) => Array.isArray(d.ofacsOpr), "cumplimiento", ["enListaControl", "tieneProvidenciaDeCertificacion", "tieneHomonimoEnListaControl", ...PEP_DEL_PERFIL]],
  ["basesInternas", () => true, "cumplimiento", ["tieneProvidenciaDeCertificacion", "tieneHomonimoEnListaControl", ...PEP_DEL_PERFIL]],
  ["listaNegra", (d) => "listaNegra" in d, "cumplimiento", ["enListaNegra"]],
];
function fuentesPenalesYDeCumplimientoSinRespuesta(raw) {
  return FUENTES_PENALES_Y_DE_CUMPLIMIENTO.filter(([fuente, trae]) => {
    const data = raw?.[fuente]?.data;
    return !data || typeof data !== "object" || !trae(data);
  });
}

// Los préstamos del IESS/BIESS como los traen las dos fuentes, para medir
// (la regla que los une es operacionesIessBiess, en process.ts). Fechas
// DD/MM/AAAA a días desde 1970.
function diaDDMMAAAA(v) {
  const m = String(v ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? Math.floor(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) / 86400000) : null;
}
const sinCeros = (v) => String(v ?? "").trim().replace(/^0+/, "");
function opsDeLaBase(raw) {
  const bi = raw.basesInternas?.data ?? {};
  const q = (bi.tcredQuirografarios ?? []).map((r) => ({
    tipo: "quirografario", numero: sinCeros(r.numeroOperacion), concesion: String(r.fechaConsesion ?? "").trim(), dia: diaDDMMAAAA(r.fechaConsesion),
    fin: diaDDMMAAAA(r.fechaFinCredito), monto: Number(r.montoTransferido) || 0, saldo: Number(r.saldoTotalCredito) || 0,
    diasMora: Number(r.diasMoraAfi) || 0, estado: String(r.estadoOperacion ?? "").toUpperCase(),
  }));
  const h = (bi.tcredHipotecarios ?? []).map((r) => ({
    tipo: "hipotecario", numero: sinCeros(r.srNrooperaciongaf), concesion: String(r.srFecprimerdesembolso ?? "").trim(), dia: diaDDMMAAAA(r.srFecprimerdesembolso),
    fin: diaDDMMAAAA(r.srFecfincredito), monto: Number(r.srMontofinanciado) || 0, saldo: Number(r.srSaldototalcredito) || 0,
    diasMora: Number(r.srDiasmoraafi) || 0, estado: String(r.srEstadocredito ?? "").toUpperCase(),
  }));
  return [...q, ...h];
}
function opsDeLosPrestamos(raw) {
  const de = (fuente, tipo) =>
    (raw[fuente]?.data?.prestamos ?? []).map((r) => ({
      tipo, numero: sinCeros(r.nroOperacion), concesion: String(r.fechaConcesion ?? "").trim(), dia: diaDDMMAAAA(r.fechaConcesion),
      monto: Number(r.valorPrestamo) || 0, saldo: (Number(r.valorPorVencer) || 0) + (Number(r.valorVencido) || 0), estado: String(r.estado ?? ""),
    }));
  return [...de("creditoQuirografario", "quirografario"), ...de("creditoHipotecario", "hipotecario")];
}
// Los campos del perfil que salen de la base interna (estructura-v29) y si ésta trajo su contenido.
const CAMPOS_DE_LA_INSTITUCION = [
  "proveedorInfo1ResultadoHabitoPago", "proveedorInfo1PerfilInterno", "proveedorInfo1DiasMoraMaxima", "proveedorInfo1DiasMoraVigente",
  "proveedorInfo1SaldoCapitalVigente", "esClienteInterno", "proveedorInfo1EstadoOperacion",
];
const baseInternaTraeContenido = (raw) => {
  const data = raw?.basesInternas?.data;
  return !!data && typeof data === "object";
};
// La operación que manda según la regla del negocio (p3, 2026-11-09), escrita aparte de la de
// hechos/grupos/historial-con-la-institucion.ts (elegirOperacion): un detector con la misma
// regla no vería su error. Puntúa cada operación y se queda con la mayor, la primera en un empate.
function operacionQueManda(ops) {
  const vigente = (o) => String(o.estadoOperacion ?? "").trim().toUpperCase() !== "CANCELADA";
  const nro = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const tamano = (o) => (vigente(o) ? nro(o.saldoCapital) : nro(o.cuotaNova) * nro(o.plazoCuotas));
  let mejor = null;
  for (const o of ops) {
    if (!mejor) { mejor = o; continue; }
    const [a, b] = [[vigente(o), tamano(o), nro(o.operacion)], [vigente(mejor), tamano(mejor), nro(mejor.operacion)]];
    if (a[0] !== b[0] ? a[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] > b[2]) mejor = o;
  }
  return mejor;
}
// Las fuentes del grupo laboral (estructura-v30) y los campos del perfil que dependen de cada una. Contestó si
// trae su lista: los aportes, el mecanizado, el historial, la nómina, las administraciones, las afiliaciones
// patronales, los registros del RUC y los establecimientos.
const EMPLEO_ACTUAL_DEL_PERFIL = ["empleosActuales", "empleadorConApellidoDelCliente", "clienteEsSuPropioEmpleador", "cargoVigente"];
const EMPLEADOR_VIGENTE_DEL_PERFIL = ["empleadorVigenteSituacionLegal", "empleadorVigenteTipoCompania", "empleadorVigenteAntiguedadAnios", "empleadoresJuridicos"];
const IESS_EN_EL_HISTORIAL = ["historialEmpleosRegistrados", "salarioMasAltoRegistrado"];
const RUC_DEL_PERFIL = [
  "tieneRucActivo", "tieneEstablecimientoActivo", "esIndependiente", "fechaInicioActividadesRuc", "fechaCeseActividadesRuc", "fechaReinicioActividadesRuc",
  "numeroEstablecimientosActivos", "numeroEstablecimientosInactivos", "tieneEstablecimientosRegistrados", "estadoActividadEconomica",
  "antiguedadUltimaEtapaActivaMeses", "mesesInactivoActividadEconomica", "tipoUltimoCeseRuc", "rucDepuradoPorElSri", "obligadoALlevarContabilidadRuc",
];
const FUENTES_LABORALES = [
  // [fuente, la lista que trae al contestar (null: basta el objeto `data`: la base interna trae otras listas), campos]
  ["basesInternas", null, [...EMPLEO_ACTUAL_DEL_PERFIL, ...EMPLEADOR_VIGENTE_DEL_PERFIL, ...IESS_EN_EL_HISTORIAL, "numeroEmpleadoresUltimos24Meses", "antiguedadEmpleoActualMeses", "duracionEmpleoMasLargoMeses"]],
  ["trabajoHistoricosMecanizado", "mecanizadoEmpleados", [...EMPLEO_ACTUAL_DEL_PERFIL, ...EMPLEADOR_VIGENTE_DEL_PERFIL, ...IESS_EN_EL_HISTORIAL, "ingresoPromedioUltimos6Meses"]],
  ["trabajoHistoricos", "trabajosHistoricos", [...EMPLEADOR_VIGENTE_DEL_PERFIL, ...IESS_EN_EL_HISTORIAL]],
  ["empleados", "empleados", ["esEmpleadorOAdministrador", "numeroEmpleadosRegistrados", "tipoEmpleador"]],
  ["administraciones", "administraciones", ["esEmpleadorOAdministrador"]],
  ["cumplimientoPatronal", "afiliaciones", ["obligacionesPatronalesEnMora"]],
  ["contribuyente", "datosContribuyente", RUC_DEL_PERFIL],
  ["establecimientoActEconomica", "datosEstablecimientoActEco", RUC_DEL_PERFIL],
];
function fuentesLaboralesSinRespuesta(raw) {
  return FUENTES_LABORALES.filter(([fuente, lista]) => {
    const data = raw?.[fuente]?.data;
    if (!data || typeof data !== "object") return true;
    return lista !== null && !Array.isArray(data[lista]);
  });
}
// Las fuentes de los ingresos (estructura-v31) y los campos del perfil que dependen de cada una (los del `detalle`, con
// el nombre con punto de camposSinDato). Contestó si trae su lista; la renta no está: su «no hay» es un `faltante`.
const INGRESOS_SEGMENTO = ["fuentes", "segmento", "estadoSegmento", "motivoSegmento", "paraConfirmar"];
const INGRESOS_DE_LOS_APORTES = [
  "corteIessUsado", "corteDesactualizado", "apareceEnUltimoCorte", "cortesDesdeLaDesvinculacion", "pisoIngresoMensualReportado",
  "detalle.aportesPorMes", "detalle.vinculos", "detalle.mesesConAporteUltimos12", "detalle.mesesConAporteUltimos24",
  "detalle.promedioUltimos6", "detalle.promedioUltimos12", "detalle.totalHace12Meses",
];
const FUENTES_DE_INGRESO = [
  // [fuente, la lista que trae al contestar (null: basta el objeto `data`), campos]
  ["basesInternas", null, [...INGRESOS_SEGMENTO, ...INGRESOS_DE_LOS_APORTES, "detalle.continuidadLaboral"]],
  ["contribuyente", "datosContribuyente", [...INGRESOS_SEGMENTO, "senalesDeEscala", "detalle.continuidadLaboral"]],
  ["establecimientoActEconomica", null, [...INGRESOS_SEGMENTO, "senalesDeEscala", "detalle.continuidadLaboral", "detalle.actividadesEconomicas"]],
  ["empleados", "empleados", [...INGRESOS_SEGMENTO, "senalesDeEscala"]],
  ["jubilados", "trabajos", INGRESOS_SEGMENTO],
  ["afiliacionIssfacCertMedico", "afiliaciones", INGRESOS_SEGMENTO],
  ["afiliacionSiisspol", "afiliacionSiisspol", INGRESOS_SEGMENTO],
  ["pensionAlimenticiaProveedorInfo1", "supas", INGRESOS_SEGMENTO],
];
function fuentesDeIngresoSinRespuesta(raw) {
  return FUENTES_DE_INGRESO.filter(([fuente, lista]) => {
    const data = raw?.[fuente]?.data;
    if (!data || typeof data !== "object") return true;
    return lista !== null && !Array.isArray(data[lista]);
  });
}
const operacionesDeLaInstitucion = (raw) => {
  const v = raw.basesInternas?.data?.personasIncumplimientos;
  return Array.isArray(v) ? v : [];
};

// Los controles que ya existen y miden otras partes de la cadena. La revisión
// los nombra para no duplicarlos (habilidad, «Controles que ya existen»).
export const CONTROLES_EXISTENTES = [
  { guion: "scripts/validar-perfil-del-modelo.mjs", mide: "lo que lee el modelo (14 reglas, sin llamarlo)" },
  { guion: "scripts/detectar-atipicos.mjs", mide: "lo que escribió el modelo contra lo que leyó y el crudo" },
  { guion: "scripts/conciliar-equifax.mjs", mide: "Equifax contra sí mismo (detalle contra resumen)" },
  { guion: "scripts/medir-solapamiento-equifax.mjs", mide: "bancos, cooperativas y comercial entre Equifax y Proveedor_Info_1, por sistema" },
  { guion: "scripts/probar-paridad-variables-de-ingreso.mjs", mide: "las variables del predictor contra el extracto de AWS" },
  { guion: "scripts/estimar-ingresos-en-lote.mjs", mide: "el predictor sobre toda la cartera, sin guardar (mientras no haya estimaciones)" },
  { guion: "scripts/recalcular-grupos.mjs --seco", mide: "si el perfil guardado se reproduce desde el crudo" },
];
