// Fuentes de ingreso: de qué vive el cliente y qué tan evidenciado está.
//
// Módulo aparte de process.ts a propósito: sus reglas se van a afinar
// cada vez que aparezca un caso raro, y no conviene que cada ajuste
// obligue a revalidar los 125 campos del perfil. Tiene su propia versión.
//
// PRINCIPIO RECTOR — LO QUE PRODUCE ES INGRESO REPORTADO, NO INGRESO.
// Ninguna fuente pública dice cuánto gana alguien en Ecuador:
//   - El empleador subdeclara el sueldo para pagar menos aportes (gana
//     900, lo reportan con 500). Pasa y no lo vamos a detectar.
//   - Quien se autoafilia (afiliado voluntario o unipersonal, aunque no
//     tenga un trabajo fijo) elige su base de aporte, y casi siempre elige
//     el Salario Básico Unificado (SBU), que sube entre 8 y 25 dólares por
//     año.
//   - Con 3,8 millones de empleos formales sobre 9 millones de PEA, la
//     mayoría de la actividad económica no deja rastro declarado.
// Por eso nunca se escribe "ingreso: $500" sino "reportado al IESS:
// $500", y cuando el monto es el SBU se dice "Ingreso Mínimo SBU"
// (esIngresoMinimoSbu). El negocio pidió el 2026-09-25 no hablar de
// "piso": en Ecuador no se usa. Los nombres internos que lo llevan
// (pisoIngresoMensualReportado, fuente_piso_ingreso) quedan como están:
// renombrarlos obligaba a reescribir miles de perfiles sin cambiar nada
// de lo que se lee. Estimar el ingreso real es un modelo aparte, con
// decenas de miles de casos -- no se resuelve con reglas acá.
//
// SEGUNDA REGLA — LA VIGENCIA SE MIDE CONTRA EL CORTE, NO CONTRA HOY.
// El mecanizado del IESS se actualiza cada 2-3 meses. Medido sobre 389
// clientes reales: 243 (76%) terminan en el mismo mes, que es la fecha
// de corte, no la fecha en que dejaron de trabajar. Si la vigencia se
// midiera contra hoy, un retraso de la fuente marcaría a 243 personas
// como desempleadas de golpe.
// El reverso también informa: quien NO aparece en el último corte pero
// sí en el anterior se desvinculó hace poco, y eso es una señal de
// riesgo que hoy se estaba perdiendo.

import type { RespuestaProveedorInfo1 } from "./types.ts";
import { sePuedeAfirmarQueNoAporta } from "./calidad-de-la-consulta.ts";
import { diaDeFecha, establecimientoAbierto, esRegistroDeRuc, fechasDelRuc, obligadoALlevarContabilidad, rucActivo as rucActivoSegunSri } from "./ruc.ts";
import { aporteDeSuPropioPatrono, esElPropioAfiliado } from "./patrono.ts";
import { servicioMilitarOPolicial } from "./fuerzas-armadas-policia.ts";
import { mismoNombre } from "./mismo-nombre.ts";
import { conLosValoresDeAntes } from "./campos-sin-dato.ts";

// v3: la guarda de "no sé si aporta" pasa a mirar basesInternas, la
// fuente que realmente trae los aportes, en vez del bloque `bancos`
// entero. El bloque figuraba "ok" porque contestaba cualquiera de sus
// otras trece fuentes, así que se afirmaba "no aporta" con los aportes
// sin consultar. La clasificación no cambió; cambió cuándo se permite
// emitirla.
//
// v4 (2026-09-24), de una auditoría contra el último perfil de los 2.807
// clientes de la cartera:
//  - La rama "vínculo vigente sin monto" se disparaba con CUALQUIER fuente
//    con naturaleza, incluidas las que agrega este mismo módulo por RUC
//    activo o por nómina. 455 personas sin un solo aporte al IESS tenían
//    como motivo "Vínculo vigente al corte..., pero la fuente no trae el
//    monto del aporte". El segmento salía bien (independiente); la
//    explicación afirmaba un aporte que no existe. Ahora esa rama exige
//    aportes vigentes, y RUC, renta y nómina van por la de independiente.
//  - Jubilado con actividad propia (RUC activo o nómina) quedaba como
//    "jubilado" confirmado: 97 personas. Pasa a "jubilado con ingreso
//    adicional", provisional -- la jubilación es cierta, la actividad no
//    tiene monto.
//  - "Ingresos mixtos" era siempre confirmada, aunque una de las partes
//    fuera un aporte que la persona eligió (18 casos). Ahora sigue la misma
//    regla que una sola naturaleza: cuenta propia, agrícola o un código
//    desconocido la vuelven provisional.
//  - Códigos 17 (organización campesina), 24 (sindicatos y cooperativas de
//    transporte) y 30 (autónomos sin relación de dependencia) caían en "no
//    clasificado" (8 personas). Decisión del negocio: 17 es agrícola, 24 y
//    30 son cuenta propia.
//  - `detalle`: historial de aportes de 24 meses, actividad económica del
//    RUC e impuesto a la renta por año. Salen del crudo, así que sólo
//    existen en consultas nuevas. Son para que el analista lea; desde
//    marco-v23 el modelo recibe sólo un resumen (perfil-del-modelo.ts), y
//    nunca la renta.
//
// v5 (2026-09-25): `detalle.continuidadLaboral` -- desde cuándo trabaja con
// un empleador sin interrupciones de más de 2 meses, aunque haya cambiado de
// empleo. Mide la estabilidad laboral total, que la antigüedad en el empleo
// actual no ve: en 82 de 237 asalariados vigentes de la muestra la
// continuidad supera a esa antigüedad en más de un año. Definida con el
// negocio: tolerancia 2 meses, los aportes voluntarios y unipersonales no
// cuentan, los meses que el proveedor no publicó no son huecos, y es sólo
// para la pantalla (al modelo llega resumida desde marco-v23, ver
// perfil-del-modelo.ts). No cambia ninguna clasificación.
//
// v6 (2026-09-25): el aporte propio (unipersonal, voluntario, artesanal,
// RISE) cuenta para la continuidad en los meses en que la persona tenía un
// RUC activo: hay una actividad independiente detrás. Sin RUC activo sigue
// sin contar -- puede ser aportar para no perder la seguridad social.
// Decisión del negocio sobre el caso c-fd1139cb: un empleo público de 4
// meses precedido por 24 de aporte unipersonal.
//
// v7 (2026-09-25): "RUC activo" mira el reinicio de actividades, como
// process.ts. Antes, quien cerró el RUC y lo reabrió quedaba sin actividad:
// 77 personas figuraban "informal o sin actividad" con el RUC activo. Salió
// al cruzar el segmento con el perfil laboral (perfil-laboral.ts).
//
// v8 (2026-09-26), del caso c-f059ebe9 -- dueño de una constructora que se
// aporta el SBU y figuraba "dependiente privado":
//  - El aporte bajo su propio RUC (patrono.ts) es trabajo por cuenta
//    propia, lo declara la persona y lo elige ella: nunca "reportado por un
//    tercero". El código de tipo de empleador del patrono persona natural es
//    el sector de su negocio, no una relación de dependencia. 40 personas
//    estaban clasificadas como dependientes por eso. El trabajo no
//    remunerado del hogar (código 35) sigue siendo lo que es.
//  - La nómina que paga ya no cuenta a la propia persona: en 166 de 491
//    nóminas era el único afiliado, y la señal decía que pagaba empleados.
//  - "establecimientos registrados" pasa a "establecimientos activos": sólo
//    los abiertos, y 0 si el RUC no está activo.
//  - Sin especulación en los textos: "el sueldo real puede ser mayor" se
//    decía de todos. Un ingreso mayor se afirma sólo con fundamento
//    (indiciosDeIngresoMayor, pedido del negocio).
//
// v9 (2026-09-28), de la comparación de razonamiento de marco-v24:
//  - Militares y policías (fuerzas-armadas-policia.ts). No aportan al IESS,
//    y quedaban "Informal o sin actividad": el servicio activo es un empleo
//    del Estado sin monto conocido ("Sector público", por confirmar) y el
//    servicio pasivo o el montepío, una pensión ("Jubilado").
//  - Un jubilado que dejó de aportar no "perdió su ingreso formal": ahora
//    cobra la pensión. No se le pide el certificado de afiliación del IESS,
//    y la pantalla y el modelo no lo marcan sin información actual
//    (dejoDeAparecerEnElIess). Las tres respuestas de la comparación lo
//    leyeron como un negativo en c-d7182582.
//  - El impuesto a la renta pagado es un indicio de ingreso mayor cuando no
//    se explica con lo que declara al IESS (decisión del negocio del
//    2026-09-28; cambia la del 2026-09-25, "no se deduce nada de la renta":
//    se deduce sólo esto, y el detalle por año sigue sin ir al modelo).
//
// v10 (2026-10-03): el estado abreviado de los establecimientos ("ABI") que
// Proveedor_Info_1 manda desde octubre cuenta como abierto (ruc.ts). Sin eso, el RUC
// activo, los establecimientos activos y la actividad abierta salían en
// falso para quien tenía su establecimiento así.
//
// v11 (2026-10-29, con estructura-v15; decisiones del negocio): el RUC queda
// inactivo sólo si una fecha lo respalda (ruc.ts). Un registro con el número
// y sin fecha de inscripción es un RUC; un establecimiento que reabrió después
// de su último cierre está abierto aunque el estado diga cerrado, y uno sin
// estado, salvo una fecha de cierre. En el crudo del 2026-10-03, 14 de 2.567
// personas pasan a RUC activo, 134 cambian sus establecimientos activos y 4 su
// segmento; en el lote de paridad, 70, 129 y 65 de 1.176 (60 de esos
// segmentos, de respuestas que el HTTP 502 dejó incompletas).
// v12 (2026-12-22): con la renta sin contestar, el motivo de «informal o sin actividad» lo dice. Es el
// único segmento que la renta puede cambiar (11 de 2.567 pasaban de independiente a informal sin ella).
// v13 (2026-12-23, F16): «obligado a llevar contabilidad» se lee con la función de ruc.ts, que entiende también la «S» de
// Proveedor_Info_1. Antes esa persona se quedaba sin el indicio de ingreso mayor y con el tamaño del negocio en «No obligado».
export const FUENTES_INGRESO_VERSION = "fuentes-v13";

// Último corte conocido del mecanizado del IESS. PARÁMETRO OPERATIVO:
// hay que actualizarlo cuando la fuente publique un corte nuevo (cada
// 2-3 meses). No se puede deducir del dato de una sola persona -- la
// fuente no declara su fecha de corte, y fechaActualizacion es la fecha
// de la consulta, no del corte.
// El módulo se autodetecta desactualizado: si un cliente trae un mes
// posterior a este valor, lo marca en corteDesactualizado.
export const CORTE_IESS_CONOCIDO = "2026-07";

// Salario básico unificado por año. Derivado de los propios datos (la
// moda del salario de los autoafiliados reproduce la serie oficial) y
// contrastado con la serie publicada. Sirve para distinguir a quien
// aporta sobre el mínimo legal de quien eligió aportar más. El de 2027 es el del
// Decreto Ejecutivo 538 (Registro Oficial 419, tercer suplemento, 2026-11-30); el
// acuerdo ministerial que manda emitir no se encontró publicado al 2026-12-28.
const SBU_POR_ANIO: Record<number, number> = {
  2019: 394, 2020: 400, 2021: 400, 2022: 425, 2023: 450, 2024: 460, 2025: 470, 2026: 482, 2027: 500,
};
const SBU_POR_DEFECTO = 482;

export function sbuDelAnio(anio: number): number {
  return SBU_POR_ANIO[anio] ?? SBU_POR_DEFECTO;
}

// "Ingreso Mínimo SBU": el monto es el Salario Básico Unificado del año o
// está muy cerca (±5%, la misma holgura con que la clasificación separa
// al que aporta en el mínimo del que aporta por encima). Un monto bastante
// menor -- medio tiempo, un mes incompleto -- no es el SBU y no se rotula
// así. `mes` es "yyyy-mm": el SBU que cuenta es el del año de ese aporte.
export function esIngresoMinimoSbu(monto: number | null | undefined, mes: string | null | undefined): boolean {
  if (typeof monto !== "number" || !(monto > 0)) return false;
  const anio = Number(String(mes ?? "").slice(0, 4));
  const sbu = sbuDelAnio(Number.isInteger(anio) ? anio : NaN);
  return monto >= sbu * 0.95 && monto <= sbu * 1.05;
}

// Naturaleza del vínculo según el código de tipo de empleador del IESS.
// Se lee SIEMPRE el número: las etiquetas vienen sucias, truncadas a
// distinto largo y con la codificación rota ("ENTIDADES P+BLICAS").
const NATURALEZA_POR_CODIGO: Record<string, Naturaleza> = {
  "9": "publico", "10": "publico", "12": "publico", "14": "publico", "16": "publico",
  "29": "diplomatico",
  "1": "privado", "2": "privado", "6": "privado", "13": "privado", "26": "privado", "27": "privado", "28": "privado",
  "25": "domestico",
  "3": "cuenta_propia", "8": "cuenta_propia", "24": "cuenta_propia", "30": "cuenta_propia", "31": "cuenta_propia", "32": "cuenta_propia", "34": "cuenta_propia",
  "4": "agricola", "7": "agricola", "17": "agricola",
  "35": "hogar",
};

export type Naturaleza =
  | "publico" | "diplomatico" | "privado" | "domestico"
  | "cuenta_propia" | "agricola" | "hogar" | "otro";

export type CalidadEvidencia =
  // Un tercero declara y paga sobre esa base. Sigue siendo lo reportado: el
  // empleador puede estar subdeclarando.
  | "reportada_por_tercero"
  // La persona eligió su base de aporte. Por encima del mínimo legal
  // evidencia capacidad (desembolsa aportes sobre esa base todos los
  // meses); en el mínimo legal no dice nada del ingreso.
  | "autodeclarada_sobre_minimo"
  | "autodeclarada_en_minimo"
  // Hay actividad comprobable pero ninguna cifra asociada.
  | "indirecta";

export type Segmento =
  | "publico" | "diplomatico" | "dependiente_privado" | "empleo_domestico"
  | "independiente" | "agricola" | "trabajo_hogar"
  | "jubilado" | "jubilado_con_ingreso_adicional"
  | "ingresos_mixtos" | "informal_o_sin_actividad"
  // La fuente que trae los aportes no contestó. No es un juicio sobre
  // la persona: es la ausencia de la consulta. Existe como segmento
  // propio porque la alternativa era decir "informal", que sí es un
  // juicio -- y se dijo sobre 373 personas por una caída de una hora.
  // Ver _shared/calidad-de-la-consulta.ts.
  | "sin_datos"
  // Aporta bajo un código de empleador que no está en el mapa, o que
  // llegó sin el prefijo numérico. Existe como segmento propio para que
  // el caso SE VEA: mandarlo a "dependiente privado" —lo que hacía
  // antes— lo escondía entre 137 clientes correctos, y encima con
  // estado confirmada.
  | "no_clasificado";

export type EstadoSegmento = "confirmada" | "provisional" | "indeterminada";

export interface FuenteIngreso {
  tipo: string;
  naturaleza: Naturaleza | null;
  montoMensualReportado: number | null;
  evidencia: CalidadEvidencia;
  empleador: string | null;
  vigenteAlCorte: boolean;
  // Traza legible: de dónde salió y por qué se clasificó así. Sin esto,
  // discutir una clasificación con el área es discutir contra una caja
  // negra.
  detalle: string;
}

export interface SenalEscala {
  senal: string;
  valor: number | null;
  detalle: string;
  // Sólo en la nómina: cuántas personas le paga, sin contarse a sí mismo.
  // Desde fuentes-v8.
  cantidad?: number;
}

// Un empleador (o afiliación propia) visto en los últimos 24 meses.
export interface VinculoIess {
  empleador: string | null;
  naturaleza: Naturaleza;
  ocupacion: string | null;
  desde: string | null; // fecha de ingreso que declara el IESS, yyyy-mm-dd
  hasta: string | null; // fecha de salida; null = el IESS no registró salida
  ultimoMes: string; // último mes con aporte, yyyy-mm
  mesesConAporte: number; // de los 24 hasta el corte
  ultimoSalario: number | null;
  vigenteAlCorte: boolean;
}

// Continuidad laboral: desde cuándo trabaja con un empleador sin
// interrupciones de más de 2 meses, aunque haya cambiado de empleo.
export interface ContinuidadLaboral {
  meses: number; // largo del tramo, en meses calendario (incluye los huecos tolerados)
  desde: string; // yyyy-mm
  hasta: string; // yyyy-mm, último mes con trabajo con empleador
  vigente: boolean; // hasta === corte: hoy sigue trabajando
  empleadores: number; // distintos dentro del tramo
  mesesSinAporte: number; // huecos tolerados dentro del tramo (sin contar los del proveedor)
  // Meses del tramo sostenidos sólo por aporte propio con RUC activo (sin
  // un empleador al mismo tiempo). Desde fuentes-v6.
  mesesCuentaPropiaConRuc?: number;
  toleranciaMeses: number;
}

export interface DetalleIngresos {
  // Una entrada por mes con aporte, en orden, dentro de los 24 meses que
  // terminan en el corte. Un mes sin aporte NO aparece: el hueco es el dato.
  aportesPorMes: { mes: string; total: number; empleadores: number }[];
  vinculos: VinculoIess[];
  mesesConAporteUltimos12: number;
  mesesConAporteUltimos24: number;
  promedioUltimos6: number | null;
  promedioUltimos12: number | null;
  // Total del mismo mes un año antes del corte: contra el reportado hoy dice
  // si el sueldo reportado creció o cayó. Null si ese mes no tuvo aporte.
  totalHace12Meses: number | null;
  // Desde fuentes-v5. Null: nunca aportó con un empleador.
  continuidadLaboral?: ContinuidadLaboral | null;
  actividadesEconomicas: { nombreComercial: string | null; actividad: string | null; abierto: boolean; inicio: string | null }[];
  impuestoRentaPorAnio: { anio: number; formulario: string | null; causado: number | null; enRelacionDeDependencia: number | null }[];
  // Sólo en perfiles reclasificados desde el crudo guardado
  // (scripts/recalcular-fuentes-ingreso.mjs): con qué versión y en qué
  // segmento estaban. Vive en el detalle porque es para el analista.
  recalculo?: {
    el: string;
    desdeCrudo: boolean;
    versionAnterior: string;
    segmentoAnterior: Segmento;
    estadoAnterior: EstadoSegmento;
    laboralAnterior?: Record<string, unknown>;
  };
}

export interface AnalisisFuentesIngreso {
  version: string;
  corteIessUsado: string;
  corteDesactualizado: boolean;
  segmento: Segmento;
  estadoSegmento: EstadoSegmento;
  motivoSegmento: string;
  apareceEnUltimoCorte: boolean | null;
  cortesDesdeLaDesvinculacion: number | null;
  fuentes: FuenteIngreso[];
  // Suma de los montos reportados de las fuentes vigentes. Es lo REPORTADO
  // del ingreso, nunca el ingreso.
  pisoIngresoMensualReportado: number | null;
  senalesDeEscala: SenalEscala[];
  paraConfirmar: string[];
  // Desde fuentes-v4. Es para el analista: al modelo llega sólo un resumen
  // (continuidad, meses con aporte, promedio, variación), armado por
  // perfil-del-modelo.ts desde marco-v23.
  detalle?: DetalleIngresos;
}

type AnyRecord = Record<string, unknown>;

// Valida el rango a propósito: un mes 99 en los datos construía
// "2026-99", que por comparación de texto queda por encima del corte y
// disparaba la falsa alarma de "el corte quedó desactualizado".
function mesClave(anio: unknown, mes: unknown): string | null {
  const a = Number(anio);
  const m = Number(mes);
  if (!Number.isInteger(a) || a < 1950 || a > 2100) return null;
  if (!Number.isInteger(m) || m < 1 || m > 12) return null;
  return `${a}-${String(m).padStart(2, "0")}`;
}

// Un monto solo cuenta si es positivo. La fuente devuelve ceros y algún
// negativo suelto, y un negativo arrastra el ingreso reportado hacia abajo
// sin que nadie lo note.
function montoValido(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function diferenciaEnMeses(desde: string, hasta: string): number {
  return (Number(hasta.slice(0, 4)) - Number(desde.slice(0, 4))) * 12 + (Number(hasta.slice(5)) - Number(desde.slice(5)));
}

function codigoTipoEmpleador(tipEmp: unknown): string | null {
  return (String(tipEmp ?? "").match(/^\s*(\d+)\s*-/) ?? [])[1] ?? null;
}

// Si el patrono es la propia persona, es cuenta propia aunque el código diga
// empresa privada o construcción: para el patrono persona natural el código
// es el sector de su negocio (ver patrono.ts). La clasificación, el
// historial y la continuidad leen el aporte con esta misma función.
type EsPropio = (a: AnyRecord) => boolean;

function naturalezaDelAporte(a: AnyRecord, esPropio: EsPropio): { naturaleza: Naturaleza; comoPatrono: boolean } {
  const codigo = codigoTipoEmpleador(a.tipEmp);
  const porCodigo: Naturaleza = (codigo ? NATURALEZA_POR_CODIGO[codigo] : undefined) ?? "otro";
  const comoPatrono = porCodigo !== "cuenta_propia" && porCodigo !== "hogar" && esPropio(a);
  return { naturaleza: comoPatrono ? "cuenta_propia" : porCodigo, comoPatrono };
}

// El IESS y el SRI mandan fechas "dd/mm/yyyy". Se reescriben a ISO sin
// pasar por Date: son fechas de calendario, no instantes, y un Date las
// corre un día en Ecuador (ver src/lib/fechas.js).
function fechaIso(v: unknown): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(String(v ?? "").trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function textoONull(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

function mesMenos(mes: string, n: number): string {
  const total = Number(mes.slice(0, 4)) * 12 + (Number(mes.slice(5)) - 1) - n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

const redondear2 = (n: number): number => Math.round(n * 100) / 100;

// Motivo de "independiente" cuando no hay aportes vigentes. Exportado
// porque la corrección de los 455 motivos guardados (migración 081) usa
// esta misma función: el texto corregido tiene que ser idéntico al que
// escribe una consulta nueva.
export function motivoSinAportes(rucActivo: boolean, declaraRenta: boolean, nomina: number | null): string {
  const base = rucActivo
    ? "Sin aportes vigentes, pero con RUC activo ante el SRI."
    : nomina !== null
      ? `Sin aportes vigentes ni RUC activo, pero paga una nómina de $${nomina} mensuales.`
      : declaraRenta
        ? "Sin aportes vigentes ni RUC activo; registra declaraciones al SRI."
        : "Sin aportes vigentes.";
  return rucActivo && nomina !== null ? `${base} Además paga una nómina de $${nomina} mensuales.` : base;
}

function promedio(valores: number[]): number | null {
  return valores.length ? redondear2(valores.reduce((a, b) => a + b, 0) / valores.length) : null;
}

// Meses que el proveedor no tiene para NADIE: en las 315 historias con
// aportes de research/proveedor-info-1-raw, cero personas los traen, mientras los
// meses vecinos los traen cientos (medido el 2026-09-25). No son meses sin
// trabajo de la persona, son meses que Proveedor_Info_1 no publicó. Contarlos como
// desempleo cortaba la continuidad de casi todos en 2019-2020. Son
// históricos y no deberían cambiar; si aparece uno nuevo, se mide igual:
// un mes que nadie tiene y que sus vecinos sí.
const MESES_SIN_DATO_DEL_PROVEEDOR = new Set([
  "2018-02", "2019-09", "2019-10", "2019-11", "2020-01", "2020-02", "2020-03", "2020-05", "2020-06", "2020-08", "2020-11",
]);

// Qué cuenta como trabajo para la continuidad (decisiones del negocio,
// 2026-09-25): el trabajo con un empleador siempre; el aporte propio
// (unipersonal, voluntario, artesanal, RISE) sólo en los meses en que la
// persona tenía un RUC activo -- ahí hay una actividad como independiente
// detrás. Sin RUC activo, aportar por cuenta propia puede ser sólo no
// perder los beneficios de la seguridad social, y no prueba trabajo. No
// cuentan el trabajo no remunerado del hogar ni un código de empleador
// que no conocemos.
//
// Medido en las historias locales: de 4.652 meses de aporte propio, 3.773
// (81%) caen dentro de un período con RUC activo; 28 de 137 personas
// aportan por su cuenta sin RUC activo en ninguno de esos meses.
const NATURALEZAS_CON_EMPLEADOR = new Set<Naturaleza>(["publico", "diplomatico", "privado", "domestico", "agricola"]);

function registrosDelRuc(consultadas: AnyRecord): AnyRecord[] {
  return ((((consultadas.contribuyente as AnyRecord)?.data as AnyRecord)?.datosContribuyente as AnyRecord[]) ?? []).filter(esRegistroDeRuc);
}

function establecimientosDe(consultadas: AnyRecord): AnyRecord[] {
  const data = ((consultadas.establecimientoActEconomica as AnyRecord)?.data ?? {}) as AnyRecord;
  return Object.values(data).filter(Array.isArray).flat() as AnyRecord[];
}

// Los períodos con RUC activo. El SRI sólo guarda el inicio de
// actividades, el cese MÁS RECIENTE (cancelación o suspensión definitiva)
// y el reinicio MÁS RECIENTE, no el historial completo -- los mismos tres
// datos y los mismos casos que estadoActividadEconomica en process.ts:
//   sin cese                 -> activo desde el inicio
//   cese y reinicio después  -> activo inicio..cese y desde el reinicio
//   cese (y reinicio antes)  -> activo reinicio..cese, o inicio..cese
// En el último caso, lo anterior al reinicio no se sabe cuándo cesó y no
// se cuenta: no se inventa una actividad.
function periodosConRucActivo(consultadas: AnyRecord): [string, string][] {
  const mes = (d: string) => d.slice(0, 7);
  const establecimientos = establecimientosDe(consultadas);
  // Si las fechas lo dan abierto pero hoy no tiene ningún establecimiento
  // abierto (ruc.ts), el período abierto se cierra en el último cierre de
  // establecimiento que se conozca; sin esa fecha no se da por abierto.
  const ultimoCierre =
    establecimientos
      .map((e) => diaDeFecha(e.fech_cierre))
      .filter((d): d is string => Boolean(d))
      .sort()
      .at(-1) ?? null;
  const periodos: [string, string][] = [];
  for (const c of registrosDelRuc(consultadas)) {
    const { inicio, cese, reinicio, activoPorFechas } = fechasDelRuc(c);
    if (!inicio) continue;
    const abiertoHoy = rucActivoSegunSri(c, establecimientos);
    const finAbierto = abiertoHoy ? "9999-12" : ultimoCierre ? mes(ultimoCierre) : null;
    if (!cese) {
      if (finAbierto) periodos.push([mes(inicio), finAbierto]);
    } else if (activoPorFechas && reinicio) {
      periodos.push([mes(inicio), mes(cese)]);
      if (finAbierto) periodos.push([mes(reinicio), finAbierto]);
    } else periodos.push([mes(reinicio ?? inicio), mes(cese)]);
  }
  return periodos;
}

// Hasta 2 meses sin aporte entre un empleo y el siguiente no cortan la
// continuidad (decisión del negocio). Medido sobre 442 cambios de empleo en
// las historias locales: 43% sin ningún mes vacío, 23% con 1 y 7% con 2; con
// 3 o más empieza a parecerse a un período sin trabajo.
const TOLERANCIA_CONTINUIDAD_MESES = 2;

// Se arma por EMPLEOS y no por meses sueltos. El historial mensual del
// proveedor empieza en 2018-2019, pero el IESS declara la fecha de ingreso
// de cada empleo: medida sólo con los meses, la continuidad de alguien que
// entró en 2004 salía más corta que la antigüedad de su empleo actual (68
// casos de 190 en la primera versión). Cada empleo va desde su fecha de
// ingreso -- o su primer aporte, si es anterior -- hasta su último aporte,
// y los huecos DENTRO de un mismo empleo no cortan: el IESS lo da por
// continuo.
// ¿Este aporte es trabajo, y desde cuándo puede empezar el empleo? La regla
// de NATURALEZAS_CON_EMPLEADOR, en un solo lugar: la usan la continuidad y,
// desde estructura-v14, la antigüedad en el empleo actual (process.ts).
// Hasta entonces la antigüedad contaba cualquier afiliación vigente: en 35
// de 1.644 personas (2026-10-19) salía más larga que la continuidad, con
// años de aporte voluntario sin RUC, del hogar o de un código desconocido
// contados como empleo.
//
// Devuelve null si no es trabajo; si lo es, el mes más temprano en que
// puede empezar ese empleo ("1950-01" con un empleador) y si es por cuenta
// propia.
export type ReglaDeTrabajo = (a: AnyRecord) => { pisoInicio: string; cuentaPropia: boolean } | null;

function reglaDeTrabajoCon(consultadas: AnyRecord, esPropio: EsPropio): ReglaDeTrabajo {
  const conRuc = periodosConRucActivo(consultadas);
  return (a) => {
    const mes = mesClave(a.anio, a.mes);
    if (!mes) return null;
    const { naturaleza } = naturalezaDelAporte(a, esPropio);
    if (NATURALEZAS_CON_EMPLEADOR.has(naturaleza)) return { pisoInicio: "1950-01", cuentaPropia: false };
    if (naturaleza !== "cuenta_propia") return null;
    // El aporte propio cuenta sólo en un mes con RUC activo, y su empleo
    // no puede empezar antes que ese período del RUC. El RISE (código 34)
    // es un régimen del propio SRI: aportar como RISE ya prueba una
    // actividad registrada, aunque la fecha del RUC sea posterior -- caso
    // visto: RISE desde 2018 con un RUC que figura desde 2022, el año en
    // que el RIMPE reemplazó al RISE.
    const periodo = conRuc.find(([d, h]) => d <= mes && mes <= h);
    if (periodo) return { pisoInicio: periodo[0], cuentaPropia: true };
    return codigoTipoEmpleador(a.tipEmp) === "34" ? { pisoInicio: "1950-01", cuentaPropia: true } : null;
  };
}

// Para process.ts, que arma la antigüedad con las mismas filas del IESS.
export function reglaDeTrabajo(raw: RespuestaProveedorInfo1, cedula: string | null, nombreCliente: string | null): ReglaDeTrabajo {
  return reglaDeTrabajoCon(raw as unknown as AnyRecord, (a) => aporteDeSuPropioPatrono(a, cedula, nombreCliente));
}

function construirContinuidad(aportes: AnyRecord[], corte: string, consultadas: AnyRecord, esPropio: EsPropio): ContinuidadLaboral | null {
  const esTrabajo = reglaDeTrabajoCon(consultadas, esPropio);
  const empleos = new Map<string, { empleador: string; inicio: string; fin: string; cuentaPropia: boolean }>();
  for (const a of aportes) {
    const mes = mesClave(a.anio, a.mes);
    if (!mes || mes > corte) continue;
    const trabajo = esTrabajo(a);
    if (!trabajo) continue;
    const { pisoInicio } = trabajo;
    const empleador = String(a.rucEmp ?? a.nomEmp ?? "");
    const clave = `${empleador}|${a.fecIng ?? ""}|${pisoInicio}`;
    const ingreso = fechaIso(a.fecIng)?.slice(0, 7) ?? null;
    const e = empleos.get(clave) ?? { empleador, inicio: mes, fin: mes, cuentaPropia: trabajo.cuentaPropia };
    if (mes < e.inicio) e.inicio = mes;
    if (mes > e.fin) e.fin = mes;
    // La fecha de ingreso sólo adelanta el inicio si es posible: no antes
    // de 1950 ni, para el aporte propio, antes de que abriera el RUC.
    if (ingreso && ingreso < e.inicio) {
      const desdeIngreso = ingreso > pisoInicio ? ingreso : pisoInicio;
      if (desdeIngreso < e.inicio) e.inicio = desdeIngreso;
    }
    empleos.set(clave, e);
  }
  if (empleos.size === 0) return null;

  // Meses sin aporte entre el fin de un empleo y el inicio del siguiente,
  // sin contar los que el proveedor no publicó.
  const huecoEntre = (fin: string, inicio: string): number => {
    let n = 0;
    for (let m = mesMenos(inicio, 1); m > fin; m = mesMenos(m, 1)) if (!MESES_SIN_DATO_DEL_PROVEEDOR.has(m)) n++;
    return n;
  };

  // Desde el empleo que termina último, se van sumando hacia atrás los
  // empleos que terminan a 2 meses o menos del inicio del tramo (o que se
  // solapan con él), hasta que no entra ninguno más.
  const lista = [...empleos.values()];
  const hasta = lista.reduce((m, e) => (e.fin > m ? e.fin : m), lista[0].fin);
  let desde = lista.filter((e) => e.fin === hasta).reduce((m, e) => (e.inicio < m ? e.inicio : m), hasta);
  const enTramo = new Set(lista.filter((e) => e.fin === hasta));
  for (let cambio = true; cambio; ) {
    cambio = false;
    for (const e of lista) {
      if (enTramo.has(e) || e.fin >= hasta) continue;
      const hueco = e.fin >= desde ? 0 : huecoEntre(e.fin, desde);
      if (hueco > TOLERANCIA_CONTINUIDAD_MESES) continue;
      enTramo.add(e);
      if (e.inicio < desde) desde = e.inicio;
      cambio = true;
    }
  }
  // Los huecos se cuentan al final, sobre el tramo armado: sumados al
  // agregar cada empleo, un hueco que después tapaba otro empleo se contaba
  // igual.
  let mesesSinAporte = 0;
  let mesesCuentaPropiaConRuc = 0;
  for (let m = desde; m <= hasta; m = mesMenos(m, -1)) {
    const cubren = [...enTramo].filter((e) => e.inicio <= m && m <= e.fin);
    if (cubren.length > 0 && cubren.every((e) => e.cuentaPropia)) mesesCuentaPropiaConRuc++;
    if (MESES_SIN_DATO_DEL_PROVEEDOR.has(m)) continue;
    if (cubren.length === 0) mesesSinAporte++;
  }
  return {
    meses: diferenciaEnMeses(desde, hasta) + 1,
    desde,
    hasta,
    vigente: hasta === corte,
    empleadores: new Set([...enTramo].map((e) => e.empleador)).size,
    mesesSinAporte,
    mesesCuentaPropiaConRuc,
    toleranciaMeses: TOLERANCIA_CONTINUIDAD_MESES,
  };
}

// Lo que el analista necesita para leer la historia y que la clasificación
// sola no dice: si aporta todos los meses o con huecos, si el sueldo
// reportado sube o baja, de qué vive quien tiene RUC y cuánto impuesto a la
// renta causó cada año. Los montos siguen siendo lo reportado, igual que arriba.
function construirDetalle(aportes: AnyRecord[], corte: string, consultadas: AnyRecord, esPropio: EsPropio): DetalleIngresos {
  const desde = mesMenos(corte, 23);
  const enVentana = aportes
    .map((a) => ({ a, mes: mesClave(a.anio, a.mes) }))
    .filter((x): x is { a: AnyRecord; mes: string } => x.mes !== null && x.mes >= desde && x.mes <= corte);

  const porMes = new Map<string, { total: number; empleadores: Set<string> }>();
  for (const { a, mes } of enVentana) {
    const fila = porMes.get(mes) ?? { total: 0, empleadores: new Set<string>() };
    fila.total += montoValido(a.salario) ?? 0;
    fila.empleadores.add(String(a.rucEmp ?? a.nomEmp ?? ""));
    porMes.set(mes, fila);
  }
  const aportesPorMes = [...porMes.entries()]
    .sort((x, y) => x[0].localeCompare(y[0]))
    .map(([mes, f]) => ({ mes, total: redondear2(f.total), empleadores: f.empleadores.size }));

  // Un vínculo = un empleador con una fecha de ingreso. El mismo empleador
  // con dos ingresos distintos son dos vínculos: salió y volvió.
  const vinculosPorClave = new Map<string, { filas: { a: AnyRecord; mes: string }[] }>();
  for (const x of enVentana) {
    const clave = `${x.a.rucEmp ?? x.a.nomEmp ?? ""}|${x.a.fecIng ?? ""}`;
    const v = vinculosPorClave.get(clave) ?? { filas: [] };
    v.filas.push(x);
    vinculosPorClave.set(clave, v);
  }
  const vinculos: VinculoIess[] = [...vinculosPorClave.values()]
    .map(({ filas }) => {
      filas.sort((p, q) => q.mes.localeCompare(p.mes));
      const ultima = filas[0].a;
      return {
        empleador: textoONull(ultima.nomEmp),
        naturaleza: naturalezaDelAporte(ultima, esPropio).naturaleza,
        ocupacion: textoONull(ultima.ocupacion),
        desde: fechaIso(ultima.fecIng),
        hasta: fechaIso(ultima.fecSal),
        ultimoMes: filas[0].mes,
        mesesConAporte: new Set(filas.map((f) => f.mes)).size,
        ultimoSalario: montoValido(ultima.salario),
        vigenteAlCorte: filas[0].mes === corte,
      };
    })
    .sort((p, q) => q.ultimoMes.localeCompare(p.ultimoMes) || (q.ultimoSalario ?? 0) - (p.ultimoSalario ?? 0));

  const desde12 = mesMenos(corte, 11);
  const ultimos = (n: number) => aportesPorMes.filter((m) => m.mes >= mesMenos(corte, n - 1)).map((m) => m.total);
  const hace12 = porMes.get(mesMenos(corte, 12));

  const establecimientos = ((consultadas.establecimientoActEconomica as AnyRecord)?.data ?? {}) as AnyRecord;
  const vistas = new Set<string>();
  const actividadesEconomicas: DetalleIngresos["actividadesEconomicas"] = [];
  for (const lista of Object.values(establecimientos)) {
    if (!Array.isArray(lista)) continue;
    for (const e of lista as AnyRecord[]) {
      const actividad = textoONull(e.act_economica);
      const nombreComercial = textoONull(e.nombre_comercial);
      const clave = `${actividad}|${nombreComercial}`;
      if (vistas.has(clave) || (!actividad && !nombreComercial)) continue;
      vistas.add(clave);
      actividadesEconomicas.push({
        nombreComercial,
        actividad,
        abierto: establecimientoAbierto(e),
        inicio: fechaIso(e.fech_inicio_actividades),
      });
    }
  }
  actividadesEconomicas.sort((p, q) => Number(q.abierto) - Number(p.abierto));

  const renta = ((((consultadas.sriImpuestoRenta as AnyRecord)?.data as AnyRecord)?.data as AnyRecord[]) ?? [])
    .flatMap((x) => (Array.isArray(x.impuestosRenta) ? (x.impuestosRenta as AnyRecord[]) : []));
  const numeroONull = (v: unknown): number | null => {
    const n = Number(v);
    return v === null || v === undefined || v === "" || !Number.isFinite(n) ? null : n;
  };
  const impuestoRentaPorAnio = renta
    .map((r) => ({
      anio: Number(r.periodoFiscal),
      formulario: textoONull(String(r.formulario ?? "")),
      causado: numeroONull(r.rentaCausadoRetenido),
      enRelacionDeDependencia: numeroONull(r.rentaCausadoRetenidoRelacionDependencia),
    }))
    .filter((r) => Number.isInteger(r.anio))
    .sort((p, q) => q.anio - p.anio);

  return {
    aportesPorMes,
    vinculos,
    mesesConAporteUltimos12: aportesPorMes.filter((m) => m.mes >= desde12).length,
    mesesConAporteUltimos24: aportesPorMes.length,
    promedioUltimos6: promedio(ultimos(6)),
    promedioUltimos12: promedio(ultimos(12)),
    totalHace12Meses: hace12 && hace12.total > 0 ? redondear2(hace12.total) : null,
    continuidadLaboral: construirContinuidad(aportes, corte, consultadas, esPropio),
    actividadesEconomicas,
    impuestoRentaPorAnio,
  };
}

const ETIQUETA_NATURALEZA: Record<Naturaleza, string> = {
  publico: "empleo en el sector público",
  diplomatico: "empleo en misión diplomática u organismo internacional",
  privado: "empleo en relación de dependencia",
  domestico: "empleo doméstico",
  cuenta_propia: "trabajo por cuenta propia",
  agricola: "trabajo agrícola",
  hogar: "trabajo no remunerado del hogar",
  otro: "aporte de tipo no clasificado",
};

const SEGMENTO_POR_NATURALEZA: Record<Naturaleza, Segmento> = {
  publico: "publico",
  diplomatico: "diplomatico",
  privado: "dependiente_privado",
  domestico: "empleo_domestico",
  cuenta_propia: "independiente",
  agricola: "agricola",
  hogar: "trabajo_hogar",
  otro: "no_clasificado",
};

// Militares y policías (desde v9): el tipo de la fuente, que es lo que ven
// la pantalla y el modelo en "otras fuentes".
const TIPO_SERVICIO_ACTIVO: Record<"ISSFAC" | "ISSPOL", string> = {
  ISSFAC: "servicio activo en las Fuerzas Armadas",
  ISSPOL: "servicio activo en la Policía Nacional",
};
const TIPO_PENSION_REGIMEN_ESPECIAL: Record<string, string> = {
  "ISSFAC:pasivo": "pensión de retiro militar (ISSFAC)",
  "ISSFAC:montepio": "montepío militar (ISSFAC)",
  "ISSPOL:pasivo": "pensión de retiro policial (ISSPOL)",
  "ISSPOL:montepio": "montepío policial (ISSPOL)",
};

// Las fuentes que son una pensión: la jubilación del IESS y el retiro o el
// montepío de militares y policías. Las lee el perfil laboral.
export const TIPOS_DE_PENSION = new Set(["jubilación", ...Object.values(TIPO_PENSION_REGIMEN_ESPECIAL)]);
// Un empleo en servicio activo que no pasa por el IESS.
export const TIPOS_DE_SERVICIO_ACTIVO = new Set(Object.values(TIPO_SERVICIO_ACTIVO));

// ¿Aportaba al IESS y dejó de aparecer, sin que una jubilación lo explique?
// Es lo que la pantalla muestra como "Sin información actual en el IESS" y
// el modelo lee como una pérdida reciente de ingreso formal. Un jubilado
// deja de aportar porque se jubiló: marcarlo así lo contaba como negativo
// (c-d7182582, en las tres respuestas de la comparación). Se lee del
// análisis guardado, así que vale para cualquier versión.
export function dejoDeAparecerEnElIess(f: Record<string, unknown> | null | undefined): boolean {
  if (!f || f.apareceEnUltimoCorte !== false) return false;
  const fuentes = (Array.isArray(f.fuentes) ? f.fuentes : []) as AnyRecord[];
  return !fuentes.some((x) => TIPOS_DE_PENSION.has(String(x.tipo)));
}

// `cedula` desde fuentes-v8: sin ella no se puede reconocer el RUC propio
// en los aportes y se cae al nombre (patrono.ts).
export function analizarFuentesIngreso(
  raw: RespuestaProveedorInfo1,
  nombreCliente: string | null,
  corteConocido: string = CORTE_IESS_CONOCIDO,
  cedula: string | null = null
): AnalisisFuentesIngreso {
  const esPropio: EsPropio = (a) => aporteDeSuPropioPatrono(a, cedula, nombreCliente);
  // Las 52 fuentes consultadas, planas. Se llaman "consultadas" y no
  // "fuentes" porque en este archivo una fuente es de dónde sale la
  // plata de alguien, no un endpoint de Proveedor_Info_1.
  const consultadas = raw as unknown as AnyRecord;

  const basesInternas = (((consultadas.basesInternas as AnyRecord)?.data as AnyRecord)?.data ??
    ((consultadas.basesInternas as AnyRecord)?.data as AnyRecord) ?? {}) as AnyRecord;
  const aportes = (Array.isArray(basesInternas.tiess) ? basesInternas.tiess : []) as AnyRecord[];

  // ---- Corte y vigencia ----
  let ultimoMesCliente: string | null = null;
  for (const a of aportes) {
    const k = mesClave(a.anio, a.mes);
    if (k && (!ultimoMesCliente || k > ultimoMesCliente)) ultimoMesCliente = k;
  }
  // Si el cliente trae un mes posterior al corte configurado, el corte
  // avanzó y el parámetro quedó viejo: se usa el del cliente y se avisa.
  const corteDesactualizado = Boolean(ultimoMesCliente && ultimoMesCliente > corteConocido);
  const corte = corteDesactualizado && ultimoMesCliente ? ultimoMesCliente : corteConocido;

  const apareceEnUltimoCorte = ultimoMesCliente === null ? null : ultimoMesCliente === corte;
  const cortesDesdeLaDesvinculacion =
    ultimoMesCliente && ultimoMesCliente < corte ? diferenciaEnMeses(ultimoMesCliente, corte) : null;

  const aportesVigentes = ultimoMesCliente === corte
    ? aportes.filter((a) => mesClave(a.anio, a.mes) === corte)
    : [];

  // ---- Fuentes ----
  const fuentes: FuenteIngreso[] = [];
  const anioCorte = Number(corte.slice(0, 4));
  const sbu = SBU_POR_ANIO[anioCorte] ?? SBU_POR_DEFECTO;

  for (const a of aportesVigentes) {
    const { naturaleza, comoPatrono } = naturalezaDelAporte(a, esPropio);
    const monto = montoValido(a.salario);
    const esAutoafiliado = naturaleza === "cuenta_propia";
    const evidencia: CalidadEvidencia = esAutoafiliado
      ? monto !== null && monto > sbu * 1.05
        ? "autodeclarada_sobre_minimo"
        : "autodeclarada_en_minimo"
      : "reportada_por_tercero";
    // Hasta v7 este texto terminaba en "el sueldo real puede ser mayor", y
    // se decía de todos. Es cierto que un empleador puede subdeclarar, pero
    // afirmarlo sin un dato que lo sostenga es especular (pedido del
    // negocio, 2026-09-26): el texto dice quién declara el monto y nada más.
    fuentes.push({
      tipo: comoPatrono ? "aporte como patrono de su propio negocio" : ETIQUETA_NATURALEZA[naturaleza],
      naturaleza,
      montoMensualReportado: monto,
      evidencia,
      empleador: (a.nomEmp as string) ?? null,
      vigenteAlCorte: true,
      detalle: comoPatrono
        ? `Se afilia como patrono de su propio negocio, bajo su propio RUC, sobre una base de $${monto ?? "?"} (SBU del año: $${sbu}). La base la elige la propia persona.`
        : esAutoafiliado
          ? `Aporte propio sobre una base de $${monto ?? "?"} (SBU del año: $${sbu}). La base la elige el afiliado.`
          : `Reportado por ${(a.nomEmp as string) ?? "el empleador"} en el corte ${corte}. Lo declara el empleador.`,
    });
  }

  // Jubilación
  const jubilados = ((consultadas.jubilados as AnyRecord)?.data as AnyRecord)?.trabajos;
  const jubiladoIess = Array.isArray(jubilados) && jubilados.length > 0;
  if (jubiladoIess) {
    fuentes.push({
      tipo: "jubilación",
      naturaleza: null,
      montoMensualReportado: null,
      evidencia: "indirecta",
      empleador: null,
      vigenteAlCorte: true,
      detalle: "Registra jubilación en el IESS. La fuente no expone el monto de la pensión.",
    });
  }

  // Militares y policías (desde v9): tienen su propio seguro social y no
  // aportan al IESS, así que sin esto quedaban "Informal o sin actividad".
  // El servicio activo es un empleo del Estado sin monto conocido; el
  // pasivo y el montepío, una pensión.
  const servicio = servicioMilitarOPolicial(consultadas, cedula);
  const seguro = servicio?.institucion ?? "";
  const servicioActivo = servicio?.situacion === "activo";
  const pensionRegimenEspecial = servicio !== null && servicio.situacion !== "activo";
  if (servicio && servicioActivo) {
    fuentes.push({
      tipo: TIPO_SERVICIO_ACTIVO[servicio.institucion],
      naturaleza: "publico",
      montoMensualReportado: null,
      evidencia: "indirecta",
      empleador: servicio.institucion === "ISSFAC" ? "Fuerzas Armadas del Ecuador" : "Policía Nacional del Ecuador",
      vigenteAlCorte: true,
      detalle: `En servicio activo según el ${seguro}. No aporta al IESS: el sueldo lo paga el Estado y ninguna fuente pública expone el monto.`,
    });
  } else if (servicio) {
    fuentes.push({
      tipo: TIPO_PENSION_REGIMEN_ESPECIAL[`${servicio.institucion}:${servicio.situacion}`],
      naturaleza: null,
      montoMensualReportado: null,
      evidencia: "indirecta",
      empleador: null,
      vigenteAlCorte: true,
      detalle:
        servicio.situacion === "montepio"
          ? `Beneficiario de montepío según el ${seguro}: cobra esa pensión. La fuente no expone el monto.`
          : `En servicio pasivo según el ${seguro}: cobra la pensión de retiro. La fuente no expone el monto.`,
    });
  }
  const esJubilado = jubiladoIess || pensionRegimenEspecial;
  // Cómo empiezan los motivos del segmento de jubilado. Para el IESS, el
  // texto de siempre.
  const quePension = jubiladoIess
    ? "Registra jubilación"
    : servicio?.situacion === "montepio"
      ? `Cobra montepío del ${seguro}`
      : `Retirado de ${servicio?.institucion === "ISSFAC" ? "las Fuerzas Armadas" : "la Policía Nacional"}, con pensión del ${seguro},`;

  // Pensión alimenticia que PERCIBE (como representante legal). No es la
  // que paga -- esa es un egreso y vive en riesgoJudicialCivil.
  const supas = [
    ...((((consultadas.pensionAlimenticia as AnyRecord)?.data as AnyRecord)?.supas as AnyRecord[]) ?? []),
    ...((((consultadas.pensionAlimenticiaProveedorInfo1 as AnyRecord)?.data as AnyRecord)?.supas as AnyRecord[]) ?? []),
  ];
  if (supas.some((s) => mismoNombre(s.representanteLegal, nombreCliente))) {
    fuentes.push({
      tipo: "pensión alimenticia percibida",
      naturaleza: null,
      montoMensualReportado: null,
      evidencia: "indirecta",
      empleador: null,
      vigenteAlCorte: true,
      detalle: "Figura como representante legal en un registro de pensión alimenticia: percibe la pensión, no la paga.",
    });
  }

  // ---- Tamaño de la actividad (no es ingreso) ----
  // En pantalla se llama "Tamaño del negocio"; el nombre interno
  // senalesDeEscala queda porque está en miles de perfiles guardados.
  const senalesDeEscala: SenalEscala[] = [];
  // La nómina sin la propia persona: el patrono persona natural se afilia
  // en su propia nómina, y contarlo hacía "empleador" a quien sólo se paga
  // a sí mismo (166 de 491 nóminas, ver patrono.ts).
  const empleados = ((((consultadas.empleados as AnyRecord)?.data as AnyRecord)?.empleados as AnyRecord[]) ?? [])
    .filter((e) => !esElPropioAfiliado(e, cedula, nombreCliente));
  if (empleados.length) {
    let mesNomina = "";
    for (const e of empleados) {
      const k = mesClave(e.anio, e.mes);
      if (k && k > mesNomina) mesNomina = k;
    }
    const delMes = empleados.filter((e) => mesClave(e.anio, e.mes) === mesNomina);
    const nomina = delMes.reduce((acc, e) => acc + (montoValido(e.salario) ?? 0), 0);
    senalesDeEscala.push({
      senal: "nómina que paga",
      valor: Math.round(nomina),
      cantidad: delMes.length,
      detalle: `Paga ${delMes.length} empleado(s), sin contar a la propia persona, por $${Math.round(nomina)} mensuales (corte ${mesNomina}). Su actividad genera al menos eso.`,
    });
  }

  const contribuyentes = registrosDelRuc(consultadas);
  // Hasta fuentes-v6 era "nunca tuvo cese", sin mirar el reinicio: quien
  // cerró el RUC y lo volvió a abrir figuraba sin actividad. Medido el
  // 2026-09-25: 77 personas con el RUC reactivado estaban como "informal o
  // sin actividad" mientras el perfil (process.ts) las veía activas. Ahora
  // las dos usan ruc.ts, que además cuenta el cese temporal y exige un
  // establecimiento abierto.
  const establecimientosRuc = establecimientosDe(consultadas);
  const rucActivo = contribuyentes.some((c) => rucActivoSegunSri(c, establecimientosRuc));
  if (contribuyentes.some((c) => obligadoALlevarContabilidad(c) === true)) {
    senalesDeEscala.push({
      senal: "obligado a llevar contabilidad",
      valor: null,
      detalle: "El SRI lo obliga a llevar contabilidad, lo que implica haber superado los umbrales de ingresos, costos o capital de ese régimen.",
    });
  }

  // Sólo los abiertos, y 0 si el RUC no está activo aunque el SRI muestre
  // alguno abierto: un registro sin actualizar (pedido del negocio,
  // 2026-09-26). Hasta v7 era "establecimientos registrados" y contaba
  // también los cerrados.
  const abiertos = establecimientosRuc.filter(establecimientoAbierto).length;
  const establecimientosActivos = rucActivo ? abiertos : 0;
  if (establecimientosRuc.length > 0) {
    senalesDeEscala.push({
      senal: "establecimientos activos",
      valor: establecimientosActivos,
      detalle:
        establecimientosActivos > 0
          ? `Tiene ${establecimientosActivos} establecimiento(s) activo(s) ante el SRI.`
          : `Tiene ${establecimientosRuc.length} establecimiento(s) registrado(s) ante el SRI y ninguno activo${abiertos > 0 ? ": el RUC no está activo" : ""}.`,
    });
  }

  const declaraRenta = ((((consultadas.sriImpuestoRenta as AnyRecord)?.data as AnyRecord)?.data as AnyRecord[]) ?? [])
    .some((x) => Array.isArray(x.impuestosRenta) && (x.impuestosRenta as unknown[]).length > 0);

  // Actividad económica propia sin monto asociado: no es una cifra pero
  // sí una fuente, y omitirla dejaría al cliente como "sin ingresos".
  if (rucActivo && !fuentes.some((f) => f.naturaleza === "cuenta_propia")) {
    fuentes.push({
      tipo: "actividad económica propia",
      naturaleza: "cuenta_propia",
      montoMensualReportado: null,
      evidencia: "indirecta",
      empleador: null,
      vigenteAlCorte: true,
      detalle: "RUC activo ante el SRI. Hay actividad, pero ninguna fuente pública expone cuánto genera.",
    });
  }

  // Quien paga una nómina mayor que su propio ingreso reportado es
  // dueño de la actividad, no un empleado más. Caso real: alguien con
  // 154 empleados y $77.670 de nómina figuraba afiliado con $523,70 --
  // clasificarlo por ese aporte lo dejaba como "dependiente privado",
  // que describe mal de dónde vive.
  const nomina = senalesDeEscala.find((s) => s.senal === "nómina que paga")?.valor ?? null;
  const ingresoPropioReportado = fuentes.reduce((acc, f) => acc + (f.montoMensualReportado ?? 0), 0);
  const nominaSuperaSuIngreso = nomina !== null && nomina > ingresoPropioReportado;
  if (nominaSuperaSuIngreso) {
    fuentes.push({
      tipo: "actividad empresarial propia",
      naturaleza: "cuenta_propia",
      montoMensualReportado: null,
      evidencia: "indirecta",
      empleador: null,
      vigenteAlCorte: true,
      detalle: `Paga una nómina de $${nomina} mensuales, más que su propio aporte reportado ($${Math.round(ingresoPropioReportado)}). El retiro que obtiene de esa actividad no está en ninguna fuente pública.`,
    });
  }

  // ---- Segmento ----
  const porNaturaleza = new Map<Naturaleza, number>();
  for (const f of fuentes) {
    if (!f.naturaleza || f.montoMensualReportado === null) continue;
    porNaturaleza.set(f.naturaleza, (porNaturaleza.get(f.naturaleza) ?? 0) + f.montoMensualReportado);
  }
  const totalReportado = [...porNaturaleza.values()].reduce((a, b) => a + b, 0);
  const ordenadas = [...porNaturaleza.entries()].sort((a, b) => b[1] - a[1]);

  let segmento: Segmento;
  let estadoSegmento: EstadoSegmento;
  let motivoSegmento: string;

  // Una actividad propia que este módulo dedujo (RUC activo o nómina), sin
  // monto. No es un aporte: por eso se distingue de las fuentes del IESS.
  const tieneActividadPropia = fuentes.some((f) => f.naturaleza === "cuenta_propia" && f.evidencia === "indirecta");
  // Las naturalezas donde el monto lo elige la persona, o no sabemos qué
  // es. Valen igual para una sola fuente que para una mezcla.
  const esProvisional = (n: Naturaleza) => n === "cuenta_propia" || n === "agricola" || n === "otro";

  if (esJubilado && ordenadas.length === 0 && !tieneActividadPropia) {
    segmento = "jubilado";
    estadoSegmento = "confirmada";
    motivoSegmento = jubiladoIess
      ? "Registra jubilación en el IESS y no tiene aportes vigentes."
      : `${quePension} y no tiene aportes vigentes al IESS.`;
  } else if (esJubilado) {
    segmento = "jubilado_con_ingreso_adicional";
    estadoSegmento = "provisional";
    motivoSegmento =
      ordenadas.length > 0
        ? `${quePension} y además tiene aportes vigentes al corte.`
        : rucActivo
          ? `${quePension} y además tiene RUC activo ante el SRI: una actividad propia cuyo ingreso no se conoce.`
          : `${quePension} y además paga una nómina de $${nomina} mensuales: tiene una actividad propia cuyo ingreso no se conoce.`;
  } else if (ordenadas.length > 1 && totalReportado > 0 && ordenadas[0][1] / totalReportado < 2 / 3) {
    // Dos naturalezas y ninguna domina: clasificar por la mayor sería
    // decidir por diferencias de pocos dólares, y además sería falso --
    // quien tiene ingresos de origen distinto está más diversificado.
    segmento = "ingresos_mixtos";
    const algunaProvisional = ordenadas.some(([n]) => esProvisional(n));
    estadoSegmento = algunaProvisional ? "provisional" : "confirmada";
    motivoSegmento = `Ingresos de naturaleza distinta sin que ninguna supere dos tercios del total ($${Math.round(totalReportado)} en el corte ${corte}).${
      algunaProvisional ? " Una parte no la reporta un tercero (aporte propio o de tipo desconocido), así que no está confirmada." : ""
    }`;
  } else if (ordenadas.length > 0) {
    const [naturaleza, monto] = ordenadas[0];
    segmento = SEGMENTO_POR_NATURALEZA[naturaleza];
    // "otro" nunca se da por confirmado: es un código que no conocemos,
    // así que el caso tiene que llegar a una persona.
    estadoSegmento = esProvisional(naturaleza) ? "provisional" : "confirmada";
    // `||` y no `??`: 17 perfiles llegaron con el tipo de empleador en
    // texto vacío y el motivo decía "no reconoce ()".
    motivoSegmento =
      naturaleza === "otro"
        ? `Aporta bajo un tipo de empleador que el módulo no reconoce (${String(
            aportesVigentes.find((a) => !NATURALEZA_POR_CODIGO[codigoTipoEmpleador(a.tipEmp) ?? ""])?.tipEmp || "sin etiqueta"
          ).slice(0, 60)}). Requiere revisión manual.`
        : `${Math.round((monto / totalReportado) * 100)}% del ingreso reportado en el corte ${corte} viene de ${ETIQUETA_NATURALEZA[naturaleza]}.${
            naturaleza === "cuenta_propia" && fuentes.some((f) => f.tipo === "aporte como patrono de su propio negocio")
              ? " Se afilia como patrono de su propio negocio, bajo su propio RUC: el monto lo declara la propia persona."
              : ""
          }`;
    // El aporte dice de dónde cotiza, no de dónde vive: si paga una
    // nómina mayor que su propio aporte, el ingreso principal está en
    // su actividad y no en ese vínculo.
    // Para quien ya es independiente no hay "vínculo" que descartar: se dice
    // sólo que paga más de lo que declara para sí.
    if (nominaSuperaSuIngreso) {
      estadoSegmento = "provisional";
      motivoSegmento +=
        naturaleza === "cuenta_propia"
          ? ` Además paga una nómina de $${nomina} mensuales, más que lo que declara para sí.`
          : ` Aun así paga una nómina de $${nomina} mensuales, mayor que ese aporte: su ingreso principal probablemente venga de su actividad y no de ese vínculo.`;
    }
  } else if (aportesVigentes.length > 0) {
    // Hay aporte vigente pero sin monto (llegó en cero o sin el campo).
    // Sólo los APORTES: hasta v3 esta rama miraba cualquier fuente con
    // naturaleza, así que el RUC activo o la nómina -- que no son aportes
    // -- terminaban acá con un motivo que afirmaba un vínculo con el IESS
    // inexistente (455 perfiles).
    const conNaturaleza = fuentes.filter((f) => f.evidencia !== "indirecta" && f.naturaleza);
    const frecuencia = new Map<Naturaleza, number>();
    for (const f of conNaturaleza) frecuencia.set(f.naturaleza!, (frecuencia.get(f.naturaleza!) ?? 0) + 1);
    const principal = [...frecuencia.entries()].sort((a, b) => b[1] - a[1])[0][0];
    segmento = SEGMENTO_POR_NATURALEZA[principal];
    estadoSegmento = "provisional";
    motivoSegmento = `Vínculo vigente al corte ${corte} (${ETIQUETA_NATURALEZA[principal]}), pero la fuente no trae el monto del aporte.`;
  } else if (servicioActivo) {
    // Un empleo del Estado que no pasa por el IESS: confirmado por el
    // ISSFAC o el ISSPOL, pero sin monto, así que por confirmar.
    segmento = "publico";
    estadoSegmento = "provisional";
    motivoSegmento = `${seguro === "ISSFAC" ? "Militar" : "Policía"} en servicio activo según el ${seguro}: el sueldo lo paga el Estado, pero ninguna fuente pública expone el monto.${
      rucActivo ? " Además tiene RUC activo ante el SRI." : ""
    }`;
  } else if (rucActivo || declaraRenta || nominaSuperaSuIngreso) {
    segmento = "independiente";
    estadoSegmento = "provisional";
    motivoSegmento = motivoSinAportes(rucActivo, declaraRenta, nominaSuperaSuIngreso ? nomina : null);
  } else if (!sePuedeAfirmarQueNoAporta(raw)) {
    // No encontramos aportes, pero tampoco preguntamos bien: el bloque
    // que los trae no contestó. "No aporta" y "no sé si aporta" son
    // cosas distintas y hasta hoy salían por la misma puerta.
    //
    // El 2026-09-15 una caída de una hora mandó 373 personas a
    // "informal o sin actividad" por esta rama. El 74% de ese segmento
    // era, en realidad, una falla de red descrita como si fuera la vida
    // de alguien. Ver _shared/calidad-de-la-consulta.ts.
    segmento = "sin_datos";
    estadoSegmento = "indeterminada";
    // Sin el nombre de la fuente ni su estado técnico (desde v9): este texto
    // lo leen el analista y el modelo, y "basesInternas (estado: error)" no
    // le dice nada a ninguno de los dos.
    motivoSegmento = "La fuente que trae los aportes al IESS no respondió. No se puede afirmar que esta persona no aporte: no se pudo consultar.";
  } else {
    segmento = "informal_o_sin_actividad";
    estadoSegmento = "indeterminada";
    motivoSegmento =
      cortesDesdeLaDesvinculacion !== null
        ? `Sin aportes desde ${ultimoMesCliente} (${cortesDesdeLaDesvinculacion} mes(es) antes del corte ${corte}), sin RUC activo ni jubilación.`
        : "No registra aportes al IESS, RUC activo ni jubilación. Con datos públicos no se distingue trabajo informal de ausencia de actividad.";
    if ((consultadas.sriImpuestoRenta as AnyRecord | undefined)?.status === "error") {
      motivoSegmento += " El impuesto a la renta no se pudo consultar: podría tener una actividad declarada que no se ve.";
    }
  }

  // ---- Qué pedir para confirmar ----
  const paraConfirmar: string[] = [];
  if (fuentes.some((f) => f.evidencia === "autodeclarada_en_minimo" || f.evidencia === "autodeclarada_sobre_minimo")) {
    paraConfirmar.push("Movimientos bancarios de los últimos 6 meses, para contrastar los depósitos contra la base de aporte que la persona eligió.");
  }
  if (fuentes.some((f) => f.evidencia === "indirecta" && f.naturaleza === "cuenta_propia")) {
    paraConfirmar.push("Declaraciones de IVA de los últimos 6 meses o facturación emitida, para dimensionar la actividad registrada en el SRI.");
  }
  if (segmento === "informal_o_sin_actividad") {
    paraConfirmar.push("Preguntar directamente de qué vive: con datos públicos no se distingue el trabajo informal de la ausencia de ingresos.");
  }
  // A un jubilado no se le pide el certificado de afiliación: dejó de
  // aportar porque se jubiló (desde v9; a c-d7182582, jubilada, se le
  // pedía).
  if (apareceEnUltimoCorte === false && !esJubilado) {
    paraConfirmar.push(`Certificado de afiliación actualizado del IESS: no aparece en el corte ${corte} y el último registro es de ${ultimoMesCliente}.`);
  }
  if (jubiladoIess) {
    paraConfirmar.push("Comprobante de pensión: la fuente confirma la jubilación pero no expone el monto.");
  }
  if (servicio && pensionRegimenEspecial) {
    paraConfirmar.push(
      `Comprobante de la pensión del ${seguro}: la fuente confirma ${servicio.situacion === "montepio" ? "el montepío" : "el retiro"} pero no expone el monto.`
    );
  }
  if (servicioActivo) {
    paraConfirmar.push(
      `Rol de pagos de ${seguro === "ISSFAC" ? "las Fuerzas Armadas" : "la Policía Nacional"}: el ${seguro} confirma el servicio activo pero no expone el sueldo.`
    );
  }

  const pisoIngresoMensualReportado = totalReportado > 0 ? Math.round(totalReportado * 100) / 100 : null;
  const detalle = construirDetalle(aportes, corte, consultadas, esPropio);

  return {
    version: FUENTES_INGRESO_VERSION,
    corteIessUsado: corte,
    corteDesactualizado,
    segmento,
    estadoSegmento,
    motivoSegmento,
    apareceEnUltimoCorte,
    cortesDesdeLaDesvinculacion,
    fuentes,
    pisoIngresoMensualReportado,
    senalesDeEscala,
    paraConfirmar,
    detalle,
  };
}

// ---- Indicios de ingreso mayor ----
//
// Lo que se reporta al IESS no dice cuánto gana alguien, y hasta v7 la
// pantalla lo repetía para todos ("no dice cuánto gana en realidad", "el
// ingreso real puede ser mayor"). Decirlo de todos es especular: un
// dependiente que gana el SBU gana el SBU. El negocio pidió el 2026-09-26
// afirmar un ingreso mayor SÓLO con un dato que lo sostenga, y aceptó dos:
//   - paga en sueldos más de lo que declara para sí -- el caso del gerente
//     dueño que se aporta el básico y paga $7.000 de nómina: aportar sobre
//     el mínimo es legal y abarata el aporte, y su negocio genera al menos
//     lo que paga;
//   - el SRI lo obliga a llevar contabilidad, que exige superar montos de
//     ventas, costos o capital.
// El sueldo anterior más alto se descartó: dice lo que ganó, no lo que gana.
// El 2026-09-28 sumó un tercero (desde v9): el impuesto a la renta de los
// dos últimos años fiscales, cuando lo que declara al IESS no alcanza para
// generarlo. c-2a50c228 declara $1.000 al mes y su impuesto de 2025 fue de
// $3.246; ninguna de las tres respuestas de la comparación lo pudo usar.
//
// Se calcula desde el análisis guardado (no se guarda), así que vale para
// cualquier perfil. La pantalla y el perfil del modelo lo toman de acá. La nómina sólo desde v8: antes contaba a
// la propia persona y cualquier afiliado que se paga el SBU "pagaba más en
// sueldos que lo que declara".
export interface IndicioIngresoMayor {
  clave: "sueldos_a_terceros" | "obligado_a_contabilidad" | "impuesto_a_la_renta";
  titulo: string;
  // La frase que lee el modelo, tal cual (perfil-del-modelo.ts). La
  // pantalla la muestra en "Así lo lee el análisis con IA".
  detalle: string;
  // Para la tarjeta de la pestaña Fuentes de ingreso (desde 2026-09-28,
  // aprobado por el negocio): los datos en que se apoya y la conclusión en
  // una línea. El modelo no los recibe: ya están en `detalle`.
  datos: Array<{ etiqueta: string; valor: string }>;
  conclusion: string;
}

// Fracción básica exenta del impuesto a la renta de personas naturales, por
// año fiscal: hasta ese monto de ingreso gravado del año el impuesto es cero.
// Valores del SRI, verificados el 2026-09-28 (boletín NAC-COM-25-011 para
// 2025 y tablas publicadas para los demás; 2027, de la resolución
// NAC-DGERCGC26-00000045 según dos estudios tributarios, 2026-12-28). Un año que no está acá no da
// indicio: se agrega cuando el SRI publique la tabla.
const FRACCION_BASICA_RENTA: Record<number, number> = {
  2022: 11310, 2023: 11722, 2024: 11902, 2025: 12081, 2026: 12208, 2027: 12452,
};
// La tarifa más alta de la tabla (37% desde 2023). Con ella se acota el
// impuesto que puede generar un ingreso: nunca más que el 37% de lo que pasa
// de la fracción básica.
const TARIFA_MAXIMA_RENTA = 0.37;
// Debajo de esto no se lee: el régimen de negocios populares (RIMPE) paga
// una cuota fija de $60 al año sin importar el ingreso.
export const IMPUESTO_MINIMO_PARA_INDICIO = 100;

const DOLARES = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

// "fuentes-v8" -> 8. Las lecturas de abajo cambian de regla según la
// versión con que se guardó el análisis.
function numeroDeVersion(f: Record<string, unknown>): number {
  return Number(String(f.version ?? "").replace(/\D/g, "")) || 0;
}

export function indiciosDeIngresoMayor(f: Record<string, unknown> | null | undefined): IndicioIngresoMayor[] {
  if (!f) return [];
  const indicios: IndicioIngresoMayor[] = [];
  const senales = (Array.isArray(f.senalesDeEscala) ? f.senalesDeEscala : []) as SenalEscala[];
  const declarado = typeof f.pisoIngresoMensualReportado === "number" ? f.pisoIngresoMensualReportado : 0;
  const version = numeroDeVersion(f);

  const nomina = senales.find((s) => s.senal === "nómina que paga");
  if (version >= 8 && nomina && typeof nomina.valor === "number" && nomina.valor > declarado) {
    const quienes = nomina.cantidad ? ` a ${nomina.cantidad} ${nomina.cantidad === 1 ? "empleado" : "empleados"}` : "";
    indicios.push({
      clave: "sueldos_a_terceros",
      titulo: declarado > 0 ? "Paga una nómina mayor que lo que declara para sí" : "Paga una nómina sin declarar un ingreso propio",
      // "Sus ingresos alcanzan" y no "su negocio genera": quien paga
      // nómina puede ser un empleador doméstico, sin negocio.
      detalle:
        declarado > 0
          ? `Paga una nómina de ${DOLARES.format(nomina.valor)} al mes${quienes}; para sí declara ${DOLARES.format(declarado)} al IESS. Sus ingresos alcanzan, al menos, para esa nómina.`
          : `Paga una nómina de ${DOLARES.format(nomina.valor)} al mes${quienes} y no declara un ingreso propio al IESS. Sus ingresos alcanzan, al menos, para esa nómina.`,
      datos: [
        { etiqueta: "Nómina mensual", valor: DOLARES.format(nomina.valor) },
        ...(nomina.cantidad ? [{ etiqueta: "Empleados", valor: String(nomina.cantidad) }] : []),
        { etiqueta: "Declara para sí al IESS", valor: declarado > 0 ? `${DOLARES.format(declarado)} al mes` : "Nada" },
      ],
      conclusion: "Sus ingresos alcanzan, al menos, para pagar esa nómina.",
    });
  }
  if (senales.some((s) => s.senal === "obligado a llevar contabilidad")) {
    indicios.push({
      clave: "obligado_a_contabilidad",
      titulo: "Obligado a llevar contabilidad",
      detalle: "El SRI se lo exige a quien supera ciertos montos de ventas, costos o capital: su actividad es mayor que la de un contribuyente común.",
      datos: [{ etiqueta: "Contabilidad", valor: "Obligatoria según el SRI" }],
      conclusion: "Su actividad supera los montos de ventas, costos o capital de un contribuyente común.",
    });
  }
  // No depende de la versión: la renta por año está en detalle desde v4,
  // con la misma forma, y lo declarado se mide igual. Así vale también para
  // un perfil que no se pudo recalcular.
  const renta = indicioPorImpuestoALaRenta(f, declarado);
  if (renta) indicios.push(renta);
  return indicios;
}

// El impuesto del año más reciente con impuesto, dentro de los dos últimos
// años fiscales antes del corte del IESS: una renta de hace cinco años no
// dice nada de hoy. Si ese impuesto es mayor que el que puede generar lo
// que declara al IESS (a la tarifa más alta, sobre lo que pasa de la
// fracción básica), sus ingresos de ese año fueron mayores que lo declarado.
// La regla es conservadora a propósito: un indicio que no se dispara se
// pierde; uno que se dispara mal es una especulación con formato de hecho.
function indicioPorImpuestoALaRenta(f: Record<string, unknown>, declaradoMensual: number): IndicioIngresoMayor | null {
  const detalle = (f.detalle ?? null) as AnyRecord | null;
  const filas = (Array.isArray(detalle?.impuestoRentaPorAnio) ? detalle!.impuestoRentaPorAnio : []) as AnyRecord[];
  const anioCorte = Number(String(f.corteIessUsado ?? "").slice(0, 4));
  if (!filas.length || !Number.isFinite(anioCorte)) return null;
  // Un año puede traer varios formularios (la declaración propia, el 107
  // del empleador): se toma el mayor, no la suma, porque pueden repetir la
  // misma renta.
  const porAnio = new Map<number, number>();
  for (const r of filas) {
    const anio = Number(r.anio);
    const valor = Math.max(Number(r.causado) || 0, Number(r.enRelacionDeDependencia) || 0);
    if (Number.isInteger(anio) && valor > (porAnio.get(anio) ?? 0)) porAnio.set(anio, valor);
  }
  const [anio, impuesto] = [...porAnio.entries()]
    .filter(([a, v]) => v > 0 && a >= anioCorte - 2)
    .sort((p, q) => q[0] - p[0])[0] ?? [];
  if (!anio || !impuesto || impuesto <= IMPUESTO_MINIMO_PARA_INDICIO) return null;
  const fraccionBasica = FRACCION_BASICA_RENTA[anio];
  if (fraccionBasica === undefined) return null;
  const declaradoAnual = declaradoMensual * 12;
  const maximoConLoDeclarado = Math.max(0, declaradoAnual - fraccionBasica) * TARIFA_MAXIMA_RENTA;
  if (impuesto <= maximoConLoDeclarado) return null;

  const suImpuesto = `Su impuesto a la renta de ${anio} fue de ${DOLARES.format(impuesto)}`;
  const detalleTexto =
    declaradoMensual <= 0
      ? `${suImpuesto} y no declara un ingreso propio al IESS. Ese impuesto sólo se genera sobre los ingresos del año que pasan de ${DOLARES.format(fraccionBasica)}: sus ingresos de ${anio} superaron ese monto.`
      : declaradoAnual <= fraccionBasica
        ? `${suImpuesto}. Ese impuesto sólo se genera sobre los ingresos del año que pasan de ${DOLARES.format(fraccionBasica)}, y para sí declara ${DOLARES.format(declaradoMensual)} al mes al IESS (${DOLARES.format(declaradoAnual)} al año): sus ingresos de ${anio} fueron mayores que lo que declara.`
        : `${suImpuesto}, más de lo que genera un ingreso de ${DOLARES.format(declaradoMensual)} al mes, que es lo que declara al IESS: sus ingresos de ${anio} fueron mayores que lo que declara.`;
  return {
    clave: "impuesto_a_la_renta",
    titulo: "Su impuesto a la renta supera lo que declara",
    detalle: detalleTexto,
    datos: [
      { etiqueta: `Impuesto a la renta ${anio}`, valor: DOLARES.format(impuesto) },
      { etiqueta: `Exento hasta (${anio})`, valor: `${DOLARES.format(fraccionBasica)} al año` },
      { etiqueta: "Declara al IESS", valor: declaradoMensual > 0 ? `${DOLARES.format(declaradoAnual)} al año` : "Nada" },
    ],
    conclusion:
      declaradoMensual > 0
        ? `Con lo que declara no llegaría a ese impuesto: sus ingresos de ${anio} fueron mayores.`
        : `Sus ingresos de ${anio} pasaron de ${DOLARES.format(fraccionBasica)}, el monto exento de ese año.`,
  };
}

// ---- Tamaño del negocio ----
//
// Empleados, nómina, establecimientos activos y contabilidad, leídos del
// perfil guardado. La pestaña Fuentes de ingreso y el perfil del modelo lo
// toman de acá: si cada uno lo contara por su lado, el análisis con IA
// podría decir "3 empleados" donde la pantalla dice 2.
//
// null: no tiene RUC activo, ni nómina, ni empleados. Serían cuatro ceros
// y no dicen nada (la pantalla no muestra el bloque).
export interface TamanoDelNegocio {
  empleados: number | null; // null: no se sabe (la fuente no respondió)
  empleadosSinContarALaPersona: boolean; // desde fuentes-v8; antes podía incluirla
  nomina: number | null;
  establecimientosActivos: number; // 0 si el RUC no está activo (pedido del negocio)
  obligadoContabilidad: boolean;
}

export function tamanoDelNegocio(perfil: Record<string, unknown> | null | undefined): TamanoDelNegocio | null {
  const f = perfil?.fuentesIngreso as Record<string, unknown> | undefined;
  if (!f) return null;
  // Con los valores de antes: un campo sin dato no es «sin RUC» (campos-sin-dato.ts).
  const laboral = (conLosValoresDeAntes(perfil)?.laboral ?? {}) as Record<string, unknown>;
  const senales = (Array.isArray(f.senalesDeEscala) ? f.senalesDeEscala : []) as SenalEscala[];
  const nomina = senales.find((s) => s.senal === "nómina que paga") ?? null;
  const v8 = numeroDeVersion(f) >= 8;
  // "La fuente dijo que no hay" y "no contestó" no son lo mismo: sin la
  // lista de fuentes no medidas (perfiles viejos), una consulta que vino
  // incompleta no permite afirmar 0 empleados.
  const noMedidas = ((perfil?.metaConsulta ?? {}) as Record<string, unknown>).fuentesNoMedidas;
  const empleadosNoMedidos = Array.isArray(noMedidas) ? noMedidas.includes("empleados") : f.segmento === "sin_datos";
  const empleados = v8
    ? nomina
      ? (nomina.cantidad ?? null)
      : empleadosNoMedidos
        ? null
        : 0
    : typeof laboral.numeroEmpleadosRegistrados === "number"
      ? laboral.numeroEmpleadosRegistrados
      : null;
  const rucActivo = laboral.tieneRucActivo === true;
  if (!rucActivo && !nomina && !empleados) return null;
  return {
    empleados,
    empleadosSinContarALaPersona: v8,
    nomina: typeof nomina?.valor === "number" ? nomina.valor : null,
    establecimientosActivos: rucActivo && typeof laboral.numeroEstablecimientosActivos === "number" ? laboral.numeroEstablecimientosActivos : 0,
    obligadoContabilidad: senales.some((s) => s.senal === "obligado a llevar contabilidad"),
  };
}
