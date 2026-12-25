// El vector de entrada del predictor de ingresos: las variables que el modelo
// aprendió (docs/especificacion-predictor-de-ingresos.md, secciones 4.1 y 4.2),
// armadas desde el perfil de la persona y desde la respuesta cruda de Equifax.
//
// UNA sola implementación (paso 1 de la sección 6): el evaluador, la función, la
// matriz de entrenamiento y la prueba de paridad la llaman; ninguna arma las
// variables por su cuenta. Las variables se entrenaron con el extracto de AWS y acá se arman con lo que
// CrediScope tiene; cada diferencia entre las dos cosas es un error del modelo
// que nadie ve, así que lo que NO coincide queda dicho en `pendientes` y en la
// sección 9 de la especificación, no escondido.
//
// Reglas que costaron un caso:
//   - Sin RUC es un dato (sri_ruc = 0); sin respuesta de la fuente no lo es:
//     todas las variables del SRI van nulas. En el entrenamiento se descartaron
//     las respuestas en que Equifax no traía el bloque. De Proveedor_Info_1, el
//     contribuyente contestó si está en `fuentesConDatos` o en `fuentesSinDatos`
//     (en esta última, «contestó y no había nada»: process.ts); la especificación
//     decía «no contestó (`fuentesSinDatos`)», al revés. No contestó es
//     `fuentesNoMedidas` o no figurar.
//   - Un crédito con fecha de concesión posterior a la consulta puede ser el que
//     se está pidiendo: se anula (los tres créditos mayores). Medido el 2026-10-22
//     con las fechas bien leídas (dd/mm/yyyy), no hay ninguna en 4.499 respuestas;
//     la «concesión posterior» que vio la investigación (12.22) era una fecha leída
//     al revés (mes/día), y en el entrenamiento la regla nunca corrió: el
//     `try_cast` de DuckDB dio nulas las 116.673 fechas. La regla es una guarda
//     para lo que no se midió; hoy no cambia ningún valor.
//   - Un grupo sin filas es nulo, no cero: en el entrenamiento la suma de nada
//     era un faltante, y el modelo lo trata como tal.
//
//   - El nivel 2 se arma desde la RESPUESTA CRUDA de Equifax, no desde las tablas
//     guardadas: el guion que arma la matriz de entrenamiento
//     (scripts/predictor-ingresos/matriz-desde-crudo.mjs) y la producción
//     (`vectorDeNivel2DeLaConsulta`, que la lee con `leerCrudoDeLaConsulta()`)
//     pasan por la misma función. Las cuotas, saldos, conteos y la mora salen de
//     las listas de `interconnectResponse`, como el extracto de AWS (ver
//     `operacionesParaIngreso`); hasta variables-de-ingreso-v1 salían de
//     `equifax_operaciones` y `c_tarjeta` coincidía con el extracto en 25,3% de
//     3.935 consultas (investigación, 12.35).
//
// Una variable que no se pudo armar queda en `sinDato`; una que se armó con una
// definición sin confirmar o sin paridad medida queda en `pendientes`.
//
// AVISO: Node 24 ejecuta este archivo borrando los tipos (scripts/): sólo
// sintaxis que se pueda borrar (nada de enum, namespace ni propiedades de
// parámetro).

import { conLosValoresDeAntes } from "./campos-sin-dato.ts";
import { leerCrudoDeLaConsulta } from "./crudo-equifax-migrado.ts";
import { fechaEnEcuador } from "./equifax-estructura.ts";
import { derivarTablas, rolDeEquifax, type Rol, type TablasEquifax } from "./equifax-tablas.ts";

// v2 (2026-11-06): el nivel 2 sale de la respuesta cruda y las operaciones, de interconnectResponse. El nivel 1 no cambió.
export const VARIABLES_DE_INGRESO_VERSION = "variables-de-ingreso-v2";

export type ValorDeVariable = number | string | null;

// ---------------------------------------------------------------------------
// Las variables de cada nivel, en el orden en que se entrenó el modelo
// ---------------------------------------------------------------------------
export const VARIABLES_DE_LA_PERSONA = [
  "edad", "genero", "estado_civil", "prov_trab", "cant_trab", "prov_dom", "cant_dom",
  "aporte", "meses_aporte", "n_empleos", "anio_mes",
] as const;
export const VARIABLES_DEL_SRI = ["sri_ruc", "sri_estado", "sri_obligado", "sri_antig", "sri_susp"] as const;
export const VARIABLES_DEL_SRI_DE_EQUIFAX = ["sri_clase", "sri_ciiu_secc", "sri_ciiu_div"] as const;
export const VARIABLES_DEL_BURO = [
  "cred_mayor", "cred_12m", "cred_24m", "deuda_total", "n_inst", "n_creditos", "valor_creditos", "saldos_vig",
  "deuda_actual", "deuda_3m", "max_mora", "saldo", "n_oper",
] as const;
export const VARIABLES_DE_LA_CUOTA = [
  "cuota_fin", "h12", "h6", "hact", "g6", "g12",
  "c_consumo", "c_tarjeta", "c_micro", "c_vivienda", "c_comercial", "c_educativo",
  "s_consumo", "s_tarjeta", "s_micro", "s_vivienda",
  "n_consumo", "n_tarjeta", "n_micro", "n_vivienda",
  "c_codeudor", "max_dias_t",
] as const;

// El nivel 1 es la edad, el sexo y el SRI de Proveedor_Info_1, más la fecha de la consulta (decisión del negocio del 2026-10-29;
// comun.py, NIVELES). Reconsultados 542 independientes de AWS (investigación, 12.29), el estado civil, el domicilio y el IESS de
// Proveedor_Info_1 no son el dato con que aprende el modelo, y Proveedor_Info_1 no trae el lugar de trabajo: el nivel 1 ya no los lleva.
export const VARIABLES_DE_LA_PERSONA_DEL_NIVEL_1 = ["edad", "genero", "anio_mes"] as const;
export const VARIABLES_DEL_NIVEL_1 = [...VARIABLES_DE_LA_PERSONA_DEL_NIVEL_1, ...VARIABLES_DEL_SRI] as const;
export const VARIABLES_DEL_NIVEL_2 = [
  ...VARIABLES_DE_LA_PERSONA, ...VARIABLES_DEL_BURO, ...VARIABLES_DE_LA_CUOTA, ...VARIABLES_DEL_SRI, ...VARIABLES_DEL_SRI_DE_EQUIFAX,
] as const;

// El adicional del dependiente con RUC activo (docs/propuesta-adicional-del-dependiente.md, 9): lo que gana además del sueldo. Los nombres
// son los de adicional_modelo.py: `sueldo` es `ver_f` con otro nombre (el prefijo `ver_` no puede ser entrada del predictor de
// independientes) y aquí es el NETO del peldaño 1, que coincide con `ver_f` a ±10% en el 79,4% (6.4); `carga_cuotas` es la cuota de
// Equifax sobre ese sueldo. Sin buró (decisión del 2026-11-29): la edad, el sexo, la fecha, el sueldo y el SRI de Proveedor_Info_1; son
// las 9 de adicional-v1-sin-buro. La clase y el CIIU sin buró sólo saldrían del catastro del SRI (8.2), y el modelo se entrenó sin ellas
// porque no cambian el mínimo (propuesta, 10.2): producción no necesita el catastro. Con buró: eso más el buró y las cuotas, con el SRI
// de Equifax (clase y CIIU incluidos) como en el nivel 2; son las 48 de adicional-v1 (10.4). La cifra de ingreso de Equifax nunca entra.
export const VARIABLES_DEL_ADICIONAL_SIN_BURO = [...VARIABLES_DE_LA_PERSONA_DEL_NIVEL_1, "sueldo", ...VARIABLES_DEL_SRI] as const;
export const VARIABLES_DEL_ADICIONAL_CON_BURO = [
  ...VARIABLES_DE_LA_PERSONA_DEL_NIVEL_1, "sueldo", "carga_cuotas", ...VARIABLES_DEL_BURO, ...VARIABLES_DE_LA_CUOTA, ...VARIABLES_DEL_SRI,
  ...VARIABLES_DEL_SRI_DE_EQUIFAX,
] as const;

// Entran al modelo como categorías (texto); el resto, como números.
export const VARIABLES_CATEGORICAS = [
  "genero", "estado_civil", "prov_trab", "cant_trab", "prov_dom", "cant_dom",
  "sri_estado", "sri_clase", "sri_ciiu_secc", "sri_ciiu_div",
] as const;

// De los tres créditos mayores del buró, los que se anulan si su fecha de concesión es posterior a la
// consulta: ver el encabezado.
export type CreditoDelBuro = "cred_mayor" | "cred_12m" | "cred_24m";
export const CREDITOS_POSTERIORES_QUE_SE_ANULAN: readonly CreditoDelBuro[] = ["cred_mayor", "cred_12m", "cred_24m"];

// ---------------------------------------------------------------------------
// Lo que entra y lo que sale
// ---------------------------------------------------------------------------
export interface VectorDeIngreso {
  version: string;
  nivel: 1 | 2;
  // Todas las variables del nivel, en el orden del modelo; null = sin dato.
  variables: Record<string, ValorDeVariable>;
  sinDato: string[];
  // Lo que se armó con una definición sin confirmar o sin paridad medida, o que no se pudo armar
  // todavía: no es una ausencia de dato, es una decisión abierta (sección 9 de la especificación).
  pendientes: string[];
  avisos: string[];
}

// Lo que este módulo lee del perfil estandarizado (process.ts). Todo es opcional: un perfil
// viejo o parcial no rompe, deja la variable sin dato.
export interface PerfilParaIngreso {
  identidad?: { edad?: number | null; genero?: string | null; estadoCivil?: string | null } | null;
  laboral?: {
    estadoActividadEconomica?: string | null;
    fechaInicioActividadesRuc?: string | null;
    fechaCeseActividadesRuc?: string | null;
    tipoUltimoCeseRuc?: string | null;
    obligadoALlevarContabilidadRuc?: boolean | null; // desde estructura-v15
  } | null;
  metaConsulta?: { fuentesConDatos?: string[]; fuentesSinDatos?: string[]; fuentesNoMedidas?: string[] } | null;
}

// Una fila del historial mensual del IESS (trabajoHistoricosMecanizado: `baseDate`, `nomEmp` y
// `personaIngreso.valor`). El perfil estandarizado sólo guarda 24 meses de detalle y el modelo se
// entrenó con el historial entero (meses con aporte hasta 93), así que estas filas las arma quien llama.
export interface FilaDeHistorialIess {
  mes: string; // AAAA-MM
  empleador: string | null;
  valor: number | null;
}

// Provincia y cantón de domicilio y de trabajo. El perfil estandarizado no los trae (sólo cuenta direcciones).
export interface Ubicaciones {
  provinciaDomicilio: string | null;
  cantonDomicilio: string | null;
  provinciaTrabajo: string | null;
  cantonTrabajo: string | null;
}

// Las categorías del entrenamiento (sexo, estado civil, provincia y cantón) son las del extracto de AWS. Este
// mapeo es la interfaz, y MAPEO_DE_PROVEEDOR_INFO_1 no inventa equivalencias: lo que no se midió devuelve null.
// `pendiente` dice que el estado civil, la provincia y el cantón quedan sin mapeo (sólo los usa el nivel 2).
export interface MapeoDeCategorias {
  pendiente: boolean;
  genero(valor: string | null): string | null;
  estadoCivil(valor: string | null): string | null;
  provincia(valor: string | null): string | null;
  canton(valor: string | null): string | null;
}
// El sexo se midió el 2026-10-28 con 542 independientes reconsultados (investigación, 12.29): Proveedor_Info_1 usa las mismas
// dos categorías que el extracto de AWS y coinciden en 540. Una categoría distinta queda sin dato, no se adivina.
const SEXOS_DEL_ENTRENAMIENTO = new Set(["FEMENINO", "MASCULINO"]);
export function sexoParaIngreso(valor: string | null): string | null {
  const t = mayusculas(valor);
  return t !== null && SEXOS_DEL_ENTRENAMIENTO.has(t) ? t : null;
}
export const MAPEO_DE_PROVEEDOR_INFO_1: MapeoDeCategorias = {
  pendiente: true,
  genero: sexoParaIngreso,
  estadoCivil: () => null,
  provincia: () => null,
  canton: () => null,
};

export interface OpcionesDelVector {
  // El reloj del servidor: de ahí salen anio_mes y las antigüedades.
  ahora: Date | string;
  historialIess?: FilaDeHistorialIess[] | null;
  ubicaciones?: Ubicaciones | null;
  mapeo?: MapeoDeCategorias;
}

export interface OpcionesDelNivel1 extends OpcionesDelVector {
  // El «obligado a llevar contabilidad» sale del perfil desde estructura-v15 (laboral.obligadoALlevarContabilidadRuc). Sin
  // él el nivel 1 pierde 0,027 de R² y no certifica «al menos 2.000» en ningún caso (12.30). Esta opción lo reemplaza: es
  // para las pruebas y para la prueba en sombra, que comparan con y sin el dato sobre un mismo perfil. Un perfil anterior a
  // v15 no lo trae y queda sin dato.
  obligadoAContabilidad?: boolean | null;
}

export interface OpcionesDelNivel2 extends OpcionesDelVector {
  // Cuándo se hizo la consulta a Equifax: la fecha contra la que se compara la concesión de un crédito.
  consultadoEl: Date | string;
}

// Lo que el nivel 2 lee de las tablas que deriva de la respuesta (el análisis de crédito, la cuota y el SRI). Las operaciones no: salen de
// las listas de interconnectResponse (`operacionesParaIngreso`).
type TablasParaIngreso = Pick<TablasEquifax, "equifax_indicadores_por_periodo" | "equifax_resumen" | "equifax_analisis_credito">;

// ---------------------------------------------------------------------------
// Lectores
// ---------------------------------------------------------------------------
const DIAS_POR_ANIO = 365.25;

function aFecha(v: Date | string): Date {
  return v instanceof Date ? v : new Date(v);
}

// Años con fracción entre una fecha (AAAA-MM-DD) y hoy en Ecuador, sin bajar de cero: como en el entrenamiento,
// un inicio de actividades posterior a la consulta es 0 y no un negativo.
function aniosDesde(fecha: string | null, ahora: Date): number | null {
  if (fecha === null) return null;
  const desde = Date.parse(`${fecha}T00:00:00Z`);
  const hasta = Date.parse(`${fechaEnEcuador(ahora.toISOString())}T00:00:00Z`);
  if (Number.isNaN(desde) || Number.isNaN(hasta)) return null;
  return Math.max(0, Math.floor((hasta - desde) / 86_400_000) / DIAS_POR_ANIO);
}

function anioMes(ahora: Date): number | null {
  if (Number.isNaN(ahora.getTime())) return null;
  const [a, m] = fechaEnEcuador(ahora.toISOString()).split("-").map(Number);
  return a + (m - 1) / 12;
}

const suma = (valores: Array<number | null>): number | null => {
  const v = valores.filter((x): x is number => x !== null);
  return v.length === 0 ? null : Math.round(v.reduce((s, x) => s + x, 0) * 100) / 100;
};
const maximo = (valores: Array<number | null>): number | null => {
  const v = valores.filter((x): x is number => x !== null);
  return v.length === 0 ? null : Math.max(...v);
};
const mayusculas = (v: string | null | undefined): string | null => {
  const t = (v ?? "").trim().toUpperCase();
  return t === "" ? null : t;
};

function nuevoVector(nivel: 1 | 2, nombres: readonly string[]): VectorDeIngreso {
  return { version: VARIABLES_DE_INGRESO_VERSION, nivel, variables: Object.fromEntries(nombres.map((n) => [n, null])), sinDato: [], pendientes: [], avisos: [] };
}

// Cierra el vector: lo que quedó nulo se lista, y el orden de las claves es el del modelo.
function cerrar(v: VectorDeIngreso): VectorDeIngreso {
  v.sinDato = Object.entries(v.variables).filter(([, x]) => x === null).map(([k]) => k);
  return v;
}

// ---------------------------------------------------------------------------
// La persona: identidad, ubicación e IESS (comunes a los dos niveles)
// ---------------------------------------------------------------------------
export function variablesDelIess(filas: FilaDeHistorialIess[] | null | undefined): { aporte: number | null; meses_aporte: number | null; n_empleos: number | null } {
  const validas = (filas ?? []).filter((f) => /^\d{4}-\d{2}$/.test(f.mes));
  if (validas.length === 0) return { aporte: null, meses_aporte: null, n_empleos: null };
  const meses = new Set(validas.map((f) => f.mes));
  const ultimo = [...meses].sort().pop()!;
  const empleadores = new Set(validas.map((f) => mayusculas(f.empleador)).filter((e): e is string => e !== null));
  return {
    // El total de todos los empleadores del último mes con aporte, no del mes de la consulta: así salía en AWS.
    aporte: suma(validas.filter((f) => f.mes === ultimo).map((f) => f.valor)),
    meses_aporte: meses.size,
    n_empleos: empleadores.size,
  };
}

// Carga sólo las variables que el nivel tiene: el nivel 1 lleva la edad, el sexo y la fecha; el 2, además, el estado
// civil, la zona y el IESS. Lo que se dice pendiente es de las variables que el nivel usa.
function cargarLaPersona(v: VectorDeIngreso, perfil: PerfilParaIngreso, o: OpcionesDelVector, ahora: Date): void {
  const mapeo = o.mapeo ?? MAPEO_DE_PROVEEDOR_INFO_1;
  const x = v.variables;
  const edad = perfil.identidad?.edad;
  x.edad = typeof edad === "number" && Number.isFinite(edad) ? edad : null;
  x.genero = mapeo.genero(perfil.identidad?.genero ?? null);
  x.anio_mes = anioMes(ahora);
  if (!("estado_civil" in x)) return;

  x.estado_civil = mapeo.estadoCivil(perfil.identidad?.estadoCivil ?? null);
  const u = o.ubicaciones ?? null;
  x.prov_dom = mapeo.provincia(u?.provinciaDomicilio ?? null);
  x.cant_dom = mapeo.canton(u?.cantonDomicilio ?? null);
  x.prov_trab = mapeo.provincia(u?.provinciaTrabajo ?? null);
  x.cant_trab = mapeo.canton(u?.cantonTrabajo ?? null);
  if (mapeo.pendiente) v.pendientes.push("categorias: estado civil, provincia y cantón son categorías del extracto de AWS y no coinciden con las de Proveedor_Info_1 (12.29); salen sin dato hasta tener el mapeo.");
  if (u === null) v.pendientes.push("ubicaciones: el perfil estandarizado no trae provincia ni cantón de domicilio y de trabajo (sólo cuenta direcciones); falta derivarlos de las direcciones y el empleo de Proveedor_Info_1.");
  const iess = variablesDelIess(o.historialIess);
  x.aporte = iess.aporte;
  x.meses_aporte = iess.meses_aporte;
  x.n_empleos = iess.n_empleos;
  v.pendientes.push("iess: aporte, meses_aporte y n_empleos se arman del historial mensual (último mes, meses distintos, empleadores distintos); su definición en AWS (trabajos_persona_requerimiento) no está confirmada.");
  if (o.historialIess === undefined || o.historialIess === null) v.avisos.push("Sin el historial del IESS: aporte, meses con aporte y número de empleos quedan sin dato.");
}

// ---------------------------------------------------------------------------
// El SRI: de Proveedor_Info_1 (nivel 1) y de Equifax (nivel 2)
// ---------------------------------------------------------------------------
// ¿Contestó el contribuyente de Proveedor_Info_1? `fuentesSinDatos` es «contestó y no había nada» (process.ts): una persona
// sin RUC. `fuentesNoMedidas` (error o apagada) o no figurar es no haber contestado.
function contribuyenteContesto(perfil: PerfilParaIngreso): boolean {
  const m = perfil.metaConsulta;
  return Boolean(m && ((m.fuentesConDatos ?? []).includes("contribuyente") || (m.fuentesSinDatos ?? []).includes("contribuyente")));
}

function cargarElSriDeProveedorInfo1(v: VectorDeIngreso, perfil: PerfilParaIngreso, o: OpcionesDelNivel1, ahora: Date): void {
  const x = v.variables;
  const estado = perfil.laboral?.estadoActividadEconomica ?? null;
  if (!contribuyenteContesto(perfil) || estado === null) {
    v.avisos.push("El contribuyente de Proveedor_Info_1 no contestó: las variables del SRI quedan sin dato (no es lo mismo que no tener RUC).");
    return;
  }
  if (estado === "sin_ruc") { x.sri_ruc = 0; return; }
  x.sri_ruc = 1;
  // Proveedor_Info_1 resuelve el estado por las fechas de cese y reinicio (ruc.ts); Equifax trae el estado del SRI.
  x.sri_estado = estado.startsWith("activa") ? "ACTIVO" : estado.startsWith("inactiva") ? "SUSPENDIDO" : null;
  x.sri_antig = aniosDesde(perfil.laboral?.fechaInicioActividadesRuc ?? null, ahora);
  // El perfil guarda el cese más reciente (cancelación o suspensión) y su tipo: sólo la suspensión definitiva es sri_susp.
  x.sri_susp = perfil.laboral?.tipoUltimoCeseRuc === "suspension_definitiva" ? aniosDesde(perfil.laboral?.fechaCeseActividadesRuc ?? null, ahora) : null;
  const obligado = o.obligadoAContabilidad !== undefined ? o.obligadoAContabilidad : perfil.laboral?.obligadoALlevarContabilidadRuc;
  x.sri_obligado = obligado === true ? 1 : obligado === false ? 0 : null;
  if (obligado === undefined) v.avisos.push("El perfil es anterior a estructura-v15 y no trae el «obligado a llevar contabilidad»: queda sin dato.");
  v.pendientes.push("sri_susp: se toma del cese más reciente del perfil cuando es una suspensión definitiva; si hubo una cancelación posterior no se distingue de la fecha de suspensión de Equifax.");
}

function cargarElSriDeEquifax(v: VectorDeIngreso, tablas: TablasParaIngreso, ahora: Date): void {
  const x = v.variables;
  const r = tablas.equifax_resumen[0];
  // El bloque del SRI existe desde diciembre de 2025 y sólo en el JSON: sin él (tiene_ruc nulo) no hay dato, ni siquiera «sin RUC».
  if (!r || r.sri_tiene_ruc === null) {
    v.avisos.push("La respuesta de Equifax no trae el bloque del SRI: sus variables quedan sin dato.");
    return;
  }
  x.sri_ruc = r.sri_tiene_ruc ? 1 : 0;
  x.sri_estado = mayusculas(r.sri_estado_contribuyente);
  x.sri_clase = mayusculas(r.sri_clase_contribuyente);
  x.sri_obligado = r.sri_obligado_a_contabilidad === true ? 1 : r.sri_obligado_a_contabilidad === false ? 0 : null;
  x.sri_antig = aniosDesde(r.sri_fecha_inicio_actividades, ahora);
  x.sri_susp = aniosDesde(r.sri_fecha_suspension_definitiva, ahora);
  // El CIIU del SRI es una letra y seis dígitos: la sección es la letra, la división la letra y los dos dígitos siguientes.
  const ciiu = (r.sri_codigo_ciiu ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  x.sri_ciiu_secc = ciiu === "" ? null : ciiu.slice(0, 1);
  x.sri_ciiu_div = ciiu === "" ? null : ciiu.slice(0, 3);
}

// ---------------------------------------------------------------------------
// El buró de Equifax (nivel 2)
// ---------------------------------------------------------------------------
export type TipoDeCreditoParaIngreso = "TARJETA" | "CONSUMO" | "MICROCREDITO" | "VIVIENDA" | "COMERCIAL" | "EDUCATIVO" | "OTRO";

// El tipo de crédito de una operación, como lo agrupó el entrenamiento.
export function tipoDeCreditoParaIngreso(tipo: string | null): TipoDeCreditoParaIngreso {
  const t = (tipo ?? "").trim().toUpperCase();
  if (t.startsWith("TARJETA")) return "TARJETA";
  if (t.startsWith("CONSUMO")) return "CONSUMO";
  if (t.startsWith("MICRO")) return "MICROCREDITO";
  if (t.startsWith("VIVIENDA")) return "VIVIENDA";
  if (t.startsWith("COMERCIAL")) return "COMERCIAL";
  if (t.startsWith("EDUCATIVO")) return "EDUCATIVO";
  return "OTRO";
}

function cargarElBuro(v: VectorDeIngreso, tablas: TablasParaIngreso, consultadoEl: Date): void {
  const x = v.variables;
  const a = tablas.equifax_analisis_credito[0];
  if (!a) {
    v.avisos.push("La respuesta de Equifax no trae el análisis de crédito (AnalisisCreditoSectorFinanciero): las diez variables de crédito quedan sin dato.");
  } else {
    const consulta = Number.isNaN(consultadoEl.getTime()) ? null : fechaEnEcuador(consultadoEl.toISOString());
    const posterior = (fecha: string | null) => consulta !== null && fecha !== null && fecha > consulta;
    const credito = (nombre: CreditoDelBuro, monto: number | null, fecha: string | null): number | null =>
      CREDITOS_POSTERIORES_QUE_SE_ANULAN.includes(nombre) && posterior(fecha) ? null : monto;
    x.cred_mayor = credito("cred_mayor", a.mayor_credito_aprobado_monto_usd, a.mayor_credito_aprobado_fecha_concesion);
    x.cred_12m = credito("cred_12m", a.mayor_credito_reciente_monto_usd, a.mayor_credito_reciente_fecha_concesion);
    x.cred_24m = credito("cred_24m", a.mayor_credito_actual_monto_usd, a.mayor_credito_actual_fecha_concesion);
    x.deuda_total = a.deuda_total_adeudada_usd;
    x.n_inst = a.instituciones_con_deuda_numero;
    x.n_creditos = a.creditos_aprobados_numero;
    x.valor_creditos = a.creditos_aprobados_valor_usd;
    x.saldos_vig = a.saldos_vigentes_usd;
    x.deuda_actual = a.deuda_actual_usd;
    x.deuda_3m = a.deuda_hace_3_meses_usd;
  }

  // La cuota y su historial (retroactivo de -12, -6 y 0 meses).
  const r = tablas.equifax_resumen[0];
  x.cuota_fin = r?.impacto_economico_cuota_financiera_usd ?? null;
  const cuotaEn = (meses: number): number | null =>
    tablas.equifax_indicadores_por_periodo.find((i) => i.origen === "historico_cuota_estimada" && i.retroactivo_meses === meses)?.valor_numero ?? null;
  const h12 = cuotaEn(-12);
  const h6 = cuotaEn(-6);
  const hact = cuotaEn(0);
  x.h12 = h12;
  x.h6 = h6;
  x.hact = hact;
  // El cociente sólo con un denominador positivo, y acotado a 0..20 como en el entrenamiento.
  const cociente = (n: number | null, d: number | null): number | null => (n === null || d === null || d <= 0 ? null : Math.min(20, Math.max(0, n / d)));
  x.g6 = cociente(hact, h6);
  x.g12 = cociente(hact, h12);
}

// ---------------------------------------------------------------------------
// Las operaciones del buró (nivel 2): de las listas de interconnectResponse
// ---------------------------------------------------------------------------
// El extracto de AWS con que se entrenó el nivel 2 armó las cuotas, los saldos, los conteos y la mora de estas tres listas, no de
// `reporteCrediticio` (de donde sale `equifax_operaciones`). En las 3.935 consultas de septiembre y octubre que están en la tabla de
// entrenamiento, desde `equifax_operaciones` `c_tarjeta` coincidía en 25,3% y `c_consumo` en 19,0% de las que tienen dato; desde estas
// listas, las 19 variables coinciden en todas (investigación, 12.35). Las dos traen la misma deuda en otra forma y NUNCA se suman
// (docs/equifax.md): para el predictor manda ésta porque es la que aprendió el modelo; para la deuda de la persona sigue `reporteCrediticio`.
export const LISTAS_DE_OPERACIONES_PARA_INGRESO = [
  "DetalleDeudaActualReportadaRFRSBS", "DetalleDeudaActualReportadaSICOMSBS", "DetalleDeudaActualReportadaSBSSBS_Educativo",
] as const;

export interface OperacionParaIngreso {
  rol: Rol;
  sistema: string | null;
  tipo: TipoDeCreditoParaIngreso;
  cuota: number | null;
  saldo: number | null;
  diasVencidos: number | null;
}

const esRegistro = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const numeroOpcional = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/**
 * Las operaciones de las tres listas `DetalleDeudaActualReportada*` de la respuesta cruda. `null` si la respuesta no trae
 * `interconnectResponse`: no es lo mismo que «no tiene operaciones» (las listas vinieron vacías, `[]`).
 */
export function operacionesParaIngreso(crudo: unknown): OperacionParaIngreso[] | null {
  const ir = esRegistro(crudo) ? crudo.interconnectResponse : undefined;
  if (!esRegistro(ir)) return null;
  return LISTAS_DE_OPERACIONES_PARA_INGRESO.flatMap((lista) => (Array.isArray(ir[lista]) ? (ir[lista] as unknown[]) : []).filter(esRegistro).map((f) => ({
    rol: rolDeEquifax(f.Tipo_Riesgo).rol,
    sistema: typeof f.Sistema === "string" && f.Sistema.trim() !== "" ? f.Sistema.trim().toUpperCase() : lista,
    tipo: tipoDeCreditoParaIngreso(typeof f.Tipo_Credito === "string" ? f.Tipo_Credito : null),
    cuota: numeroOpcional(f.Cuota_Mensual),
    saldo: numeroOpcional(f.Saldo_Deuda),
    diasVencidos: numeroOpcional(f.Dias_Venc),
  })));
}

// El máximo como lo calculó el extracto de AWS: comparando el TEXTO de los números, así que «65» le gana a «259». En las 3.935 consultas
// que cruzan, `max_mora` coincide con el extracto en 3.717 de 3.766 con el máximo numérico y en las 3.766 como texto. El modelo aprendió
// ese valor: servir el máximo de verdad le daría, en el 1,3% de los casos, un número que nunca vio en ese lugar.
function maximoComoTexto(valores: Array<number | null>): number | null {
  let mayor: string | null = null;
  for (const v of valores) {
    if (v === null) continue;
    const t = String(v);
    if (mayor === null || t > mayor) mayor = t;
  }
  return mayor === null ? null : Number(mayor);
}

// `max_dias_t` salió de otra tabla de AWS, con una fila por sistema y tipo de crédito y su máximo como texto, y el entrenamiento tomó la
// mayor de esas filas como número (preparar.py). Así coincide en las 3.935; con el máximo numérico de todo, en 3.920, y como texto de
// todo, en 3.909.
function maximoPorGrupoComoTexto(filas: OperacionParaIngreso[]): number | null {
  const grupos = new Map<string, Array<number | null>>();
  for (const f of filas) {
    const clave = `${f.sistema}|${f.tipo}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), f.diasVencidos]);
  }
  return maximo([...grupos.values()].map(maximoComoTexto));
}

function cargarLasOperaciones(v: VectorDeIngreso, operaciones: OperacionParaIngreso[] | null): void {
  const x = v.variables;
  if (operaciones === null) {
    v.avisos.push("La respuesta de Equifax no trae interconnectResponse: las cuotas, saldos, conteos y la mora de las operaciones quedan sin dato.");
    return;
  }
  // Las filas de «otro» riesgo y tipo «otro» son totales por sistema en el extracto de AWS y se excluyen de lo que es por tipo y rol.
  const ops = operaciones.filter((f) => !(f.rol === "otro" && f.tipo === "OTRO"));
  const titular = ops.filter((f) => f.rol === "titular");
  const delTipo = (tipo: TipoDeCreditoParaIngreso) => titular.filter((f) => f.tipo === tipo);
  const n = (filas: OperacionParaIngreso[]): number | null => (filas.length === 0 ? null : filas.length);
  const cuota = (filas: OperacionParaIngreso[]) => suma(filas.map((f) => f.cuota));
  const saldoDe = (filas: OperacionParaIngreso[]) => suma(filas.map((f) => f.saldo));
  x.c_consumo = cuota(delTipo("CONSUMO"));
  x.c_tarjeta = cuota(delTipo("TARJETA"));
  x.c_micro = cuota(delTipo("MICROCREDITO"));
  x.c_vivienda = cuota(delTipo("VIVIENDA"));
  x.c_comercial = cuota(delTipo("COMERCIAL"));
  x.c_educativo = cuota(delTipo("EDUCATIVO"));
  x.s_consumo = saldoDe(delTipo("CONSUMO"));
  x.s_tarjeta = saldoDe(delTipo("TARJETA"));
  x.s_micro = saldoDe(delTipo("MICROCREDITO"));
  x.s_vivienda = saldoDe(delTipo("VIVIENDA"));
  x.n_consumo = n(delTipo("CONSUMO"));
  x.n_tarjeta = n(delTipo("TARJETA"));
  x.n_micro = n(delTipo("MICROCREDITO"));
  x.n_vivienda = n(delTipo("VIVIENDA"));
  x.c_codeudor = cuota(ops.filter((f) => f.rol === "codeudor" || f.rol === "garante"));
  x.max_dias_t = maximoPorGrupoComoTexto(titular);
  // Todas las filas y todos los roles: así los sumaba el extracto de AWS, también las de totales.
  x.saldo = saldoDe(operaciones);
  x.n_oper = n(operaciones);
  x.max_mora = maximoComoTexto(operaciones.map((f) => f.diasVencidos));
}

// ---------------------------------------------------------------------------
// Las puertas
// ---------------------------------------------------------------------------
export function vectorDeNivel1(perfilGuardado: PerfilParaIngreso, o: OpcionesDelNivel1): VectorDeIngreso {
  // El predictor lee el perfil como lo escribía la v29: un campo sin dato (campos-sin-dato.ts) vuelve a su valor de antes, así que no cambia en nadie.
  const perfil = conLosValoresDeAntes(perfilGuardado);
  const ahora = aFecha(o.ahora);
  const v = nuevoVector(1, VARIABLES_DEL_NIVEL_1);
  cargarLaPersona(v, perfil, o, ahora);
  cargarElSriDeProveedorInfo1(v, perfil, o, ahora);
  return cerrar(v);
}

/** El nivel 2 desde la respuesta cruda de Equifax (el `response_json` de AWS o `consultas_equifax.respuesta_cruda`): lo mismo al entrenar y al servir. */
export function vectorDeNivel2(perfilGuardado: PerfilParaIngreso, respuestaCruda: unknown, o: OpcionesDelNivel2): VectorDeIngreso {
  const perfil = conLosValoresDeAntes(perfilGuardado); // ver vectorDeNivel1
  const ahora = aFecha(o.ahora);
  const v = nuevoVector(2, VARIABLES_DEL_NIVEL_2);
  const { tablas } = derivarTablas(respuestaCruda);
  cargarLaPersona(v, perfil, o, ahora);
  // En el nivel 2 el SRI sale de Equifax, igual que en el entrenamiento; no del RUC de Proveedor_Info_1.
  cargarElSriDeEquifax(v, tablas, ahora);
  cargarElBuro(v, tablas, aFecha(o.consultadoEl));
  cargarLasOperaciones(v, operacionesParaIngreso(respuestaCruda));
  return cerrar(v);
}

/** Sólo el buró y las operaciones de una respuesta cruda, por nombre: lo que el ingreso total (total-v2) suma a las variables de Proveedor_Info_1. */
export function variablesDelBuroDeEquifax(respuestaCruda: unknown, consultadoEl: string | Date): Record<string, number | null> {
  const v = nuevoVector(2, [...VARIABLES_DEL_BURO, ...VARIABLES_DE_LA_CUOTA]);
  cargarElBuro(v, derivarTablas(respuestaCruda).tablas, aFecha(consultadoEl));
  cargarLasOperaciones(v, operacionesParaIngreso(respuestaCruda));
  return v.variables as Record<string, number | null>;
}

// El sueldo de entrada del adicional: el neto del peldaño 1, en USD por mes. Sin un sueldo mayor que cero no hay adicional que estimar.
function cargarElSueldo(v: VectorDeIngreso, sueldoNeto: number): void {
  if (!(Number.isFinite(sueldoNeto) && sueldoNeto > 0)) throw new RangeError(`El adicional necesita el sueldo neto del peldaño 1; llegó ${sueldoNeto}.`);
  v.variables.sueldo = sueldoNeto;
  v.pendientes.push("sueldo: el neto del peldaño 1; el modelo se entrenó con el que validó el analista (ver_f), que coincide a ±10% en el 79,4% (propuesta del adicional, 6.4).");
}

/** El adicional sin buró: el nivel 1 (la edad, el sexo, la fecha y el SRI de Proveedor_Info_1) más el sueldo neto. */
export function vectorDelAdicionalSinBuro(perfilGuardado: PerfilParaIngreso, sueldoNeto: number, o: OpcionesDelNivel1): VectorDeIngreso {
  const perfil = conLosValoresDeAntes(perfilGuardado); // ver vectorDeNivel1
  const ahora = aFecha(o.ahora);
  const v = nuevoVector(1, VARIABLES_DEL_ADICIONAL_SIN_BURO);
  cargarLaPersona(v, perfil, o, ahora);
  cargarElSriDeProveedorInfo1(v, perfil, o, ahora);
  cargarElSueldo(v, sueldoNeto);
  return cerrar(v);
}

/** El adicional con buró: el nivel 2 de la respuesta cruda de Equifax (sin el estado civil, la zona ni el IESS, que no entrenó) más el sueldo y su carga de cuotas. */
export function vectorDelAdicionalConBuro(perfilGuardado: PerfilParaIngreso, sueldoNeto: number, respuestaCruda: unknown, o: OpcionesDelNivel2): VectorDeIngreso {
  const n2 = vectorDeNivel2(perfilGuardado, respuestaCruda, o);
  const v = nuevoVector(2, VARIABLES_DEL_ADICIONAL_CON_BURO);
  for (const k of VARIABLES_DEL_ADICIONAL_CON_BURO) if (k in n2.variables) v.variables[k] = n2.variables[k];
  // Lo pendiente y los avisos del nivel 2 que hablan de lo que el adicional no usa (estado civil, zona, IESS) no se arrastran.
  v.pendientes.push(...n2.pendientes.filter((p) => !/^(categorias|ubicaciones|iess):/.test(p)));
  v.avisos.push(...n2.avisos.filter((a) => !a.startsWith("Sin el historial del IESS")));
  cargarElSueldo(v, sueldoNeto);
  const cuota = v.variables.cuota_fin;
  v.variables.carga_cuotas = typeof cuota === "number" ? cuota / sueldoNeto : null;
  return cerrar(v);
}

// deno-lint-ignore no-explicit-any
type Base = any;

/**
 * El nivel 2 de una consulta guardada en `consultas_equifax`: el crudo se lee con `leerCrudoDeLaConsulta()` (de la fila o, si es una
 * migrada de AWS, de Storage), nunca de `respuesta_cruda` a secas. El reloj de la concesión es el de la consulta, salvo que se diga otro.
 * Lanza si la consulta no tiene crudo: armar el vector de «nada» daría un nivel 2 lleno de faltantes que parece una persona sin buró.
 */
export async function vectorDeNivel2DeLaConsulta(
  db: Base,
  consulta: { created_at: string; respuesta_cruda?: unknown; crudo_ruta?: string | null },
  perfil: PerfilParaIngreso,
  o: OpcionesDelVector & { consultadoEl?: Date | string },
): Promise<VectorDeIngreso> {
  const crudo = await leerCrudoDeLaConsulta(db, consulta);
  return vectorDeNivel2(perfil, crudo, { ...o, consultadoEl: o.consultadoEl ?? consulta.created_at });
}
