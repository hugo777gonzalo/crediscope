// Capacidad de pago: si la cuota de un crédito nuevo entra en el ingreso de
// la persona, sumada a lo que ya paga por mes.
//
// Es un cálculo, no una opinión del modelo (docs/plan-demo-ifi.md, 3.5): el
// marco interpretativo dejó afuera la capacidad a propósito y, cuando la lea,
// la va a leer de acá. Función pura: la usan la pantalla, la función
// `capacidad-de-pago` y la API, con los mismos números.
//
// POR QUÉ ASÍ
//
// - El ingreso que entra es el reportado al IESS, nunca uno supuesto («no se
//   especula sobre el ingreso»). Al sueldo de un dependiente se le descuenta
//   el aporte personal al IESS, que la persona no cobra: una institución mide
//   la carga contra el sueldo líquido del rol de pagos. Al aporte propio no:
//   la base la elige el afiliado y no es un sueldo.
// - Una deuda sin cuota informada no se cuenta como cero: se lista aparte y,
//   si tiene saldo, entra con una cuota estimada (factor por tramo de saldo, C1);
//   las casas comerciales de Proveedor_Info_1, que no se pudieron medir, y las
//   que no traen saldo quedan sin contar y el resultado avisa que la carga
//   real es mayor. Un hueco que se rellena con cero hace que uno
//   subestime su propio problema.
// - El tope de la carga (cuotas sobre ingreso) es un parámetro de cada
//   institución, no una regla del sistema.
// - El «Ingreso declarado» (nombre del negocio, 2026-10-17) es lo que la
//   persona que pide el crédito dice que recibe por mes. Hizo falta porque, con
//   sólo el IESS, 55 de las 62 personas con Equifax ya pagaban más que su
//   ingreso neto (medido el 2026-10-17). Desde capacidad-v9 no reemplaza al del
//   IESS (D4): es el peldaño 5 de la escalera, sólo sostiene si no hay un sueldo
//   reportado ni un documento, y se rotula como no verificado.
// - Desde capacidad-v9 la capacidad es la escalera del ingreso: evaluarEscalera()
//   llama a evaluarCapacidad() una vez por peldaño, nunca sumados, y sostiene el
//   más fuerte con el que alcanza (capacidad-vigente.ts la arma desde el perfil).

import { esIngresoMinimoSbu } from "./fuentes-ingreso.ts";
import { camposSinDato, conLosValoresDeAntes } from "./campos-sin-dato.ts";
import { FUENTES } from "./calidad-de-la-consulta.ts";
import {
  APORTES_AL_IESS, AVISO_CUOTA_DE_BANCOS_ESTIMADA, AVISO_DECLARADO_SIN_RESPALDO, AVISO_INGRESO_DECLARADO, AVISO_SIN_APORTES, AVISO_SIN_INGRESO,
  AVISO_SOLO_SBU, avisoDeFuentesSinConsultar, CON_LA_CARGA_EXTENDIDA, DOCUMENTO_POR_TIPO, FRASE_DEL_COMPUESTO, FRASE_PENSION_SIN_MONTO,
  fraseDeLaRenta, fraseDeLoQuePaga, fraseDelAporte, fraseDelDeclarado, fraseDelDocumento, fraseDelMinimo, fraseDelSueldo, fraseNoAlcanza,
  fraseSinMedir, IMPUESTO_A_LA_RENTA,
} from "./textos-de-la-capacidad.ts";
import type {
  CapacidadDelPeldano, CapacidadMaximaInformativa, ClaveDeComponente, IngresoDeLaRespuesta, IngresoDelPerfil, OfertaDeLaEscalera,
  PeldanoDelIngreso, SensibilidadDelIngreso, VeredictoDelPeldano,
} from "./escalera-del-ingreso.ts";
import { lecturaDeLaEscalera } from "./estandar/lectura-de-la-escalera.ts";
import type { EstandarDeLaInstitucion } from "./estandar/estandar.ts";
import { type LimitesDelCredito, montoMaximoParaCuota, type PedidoDeSimulacion, PRODUCTO_CONSUMO, simularCredito } from "./simulador-credito.ts";

// v2 (2026-10-17): el Ingreso declarado. v3 (2026-10-18): el veredicto se
// decide en centavos enteros y las entradas inválidas se dicen o se rechazan.
// v4 (2026-10-21): `cumple`, el sí o no que pide la API para el flujo Plus; el
// cálculo y el veredicto no cambian. v5 (2026-11-18): una deuda con saldo y sin
// cuota informada cuenta con una cuota estimada (decisión C1): el veredicto
// cambia para quien tiene una, y la versión lo dice. v6 (2026-11-27, estructura-v33,
// #223): la cuota del hipotecario del BIESS sin buró sale como la informa Equifax
// (cuotaHipotecariaComoEquifax()), y no del 2,99% que la dejaba 23% abajo; en el seco
// cambió el veredicto de 10 de 270 personas. Se desplegó primero sin subir la
// versión, así que entre el 27/11 y esta versión hubo veredictos de este cálculo
// rotulados capacidad-v5. La escalera, que llevaba el v6 sin estar conectada,
// pasó a v7: las versiones siguen el orden en que el cálculo llega a producción.
// v7 (2026-11-29, #230): la cuota del quirografario del BIESS sin buró sale como la informa
// Equifax (cuotaQuirografariaComoEquifax()): el saldo de la fuente de préstamos llevado al corte
// de Equifax de hoy y la anualidad al 11,0% con meses de calendario; con el fin pasado, la cuota
// del contrato sin pasar del saldo. El hipotecario pasa a los mismos meses de calendario y al
// mismo corte (no cambia su cobertura). En el seco cambió el veredicto de 6 de 683 personas con
// un hipotecario o un quirografario (4 sólo por el quirografario y 2 por los dos) y la cuota
// estimada total del quirografario bajó a 0,62 de la de antes, porque el cálculo de antes la
// llevaba sobre el saldo de febrero con el plazo de hoy. La escalera, sin conectar, pasó de v7 a v8.
// v8 (2026-12-08, estructura-v37): la deuda de Diners sin buró se cuenta con la cuota de una tarjeta, el 9% del saldo
// (FACTOR_CUOTA_TARJETA; decisión del negocio, opción A de docs/propuesta-adicional-del-dependiente.md, 11.4), y no con el
// factor por tramo de cualquier deuda de bancos (2,5% a 6,5%). El resto de la deuda de bancos sigue igual. Cambia el veredicto
// de quien tiene una deuda de Diners sin buró, pero sólo desde que su perfil trae `deudaEnDiners` (estructura-v37): hasta
// recalcularlo calcula como la v7.
// v9 (2026-12-02; fusionada el 2026-12-23, después de Diners): la capacidad es la escalera del ingreso (paso 1 del plan de marco-v37). Cada peldaño
// por separado, nunca sumados; el declarado ya no reemplaza al sueldo (D4) ni el aporte propio se suma a
// él (D3); la renta (3b), lo que paga al día con un margen (3a, V15 a V18) y el 4 compuesto del
// dependiente con RUC activo (#233, con la fracción del estándar sólo sobre el adicional) crean espacio; y
// las fuentes que no contestaron se nombran todas, error o faltante (V7). Las cuotas estimadas de bancos y de Diners
// cuentan las dos como lo que paga al día (V16), Diners con el factor por tramo y no con el 9% (2026-12-23). La oferta de quien no alcanza sale del peldaño que da más monto (2026-12-22). Las solicitudes ya evaluadas quedan con su capacidad-v7.
// v11 (2026-12-28, estructura-v41): sin buró, una operación de cooperativa al día que llega con la cuota en cero se cuenta con la cuota estimada sobre
// su saldo, igual que la deuda de bancos (negocio). Antes no se sumaba ni se nombraba: 81 personas debían USD 1,6 millones que la capacidad no veía. Sólo desde que
// su perfil trae `operacionesSinCuota`: hasta recalcularlo calcula como la v10.
export const CAPACIDAD_VERSION = "capacidad-v11";

export interface ParametrosCapacidad {
  /** Fracción: 0.40 quiere decir que las cuotas no pasan del 40% del ingreso neto. */
  cargaMaxima: number;
  /** Puntos por debajo del tope desde los que el resultado es «justo». Fracción. */
  margenJusto: number;
  /** Aporte personal del afiliado en relación de dependencia (régimen general del IESS). */
  aportePersonalIess: number;
}

// La carga máxima de 40% la confirmó el negocio el 2026-10-17; cada
// institución puede poner la suya. El aporte personal de 9,45% es el del
// régimen general.
export const PARAMETROS_CAPACIDAD: ParametrosCapacidad = {
  cargaMaxima: 0.4,
  margenJusto: 0.05,
  aportePersonalIess: 0.0945,
};

export type TipoDeIngreso = "sueldo" | "aporte_propio" | "declarado";

export interface IngresoMensual {
  concepto: string;
  /** Lo reportado, antes del aporte personal. */
  montoMensual: number;
  tipo: TipoDeIngreso;
  origen: string;
  /** Aporte propio sobre el Salario Básico Unificado: no muestra el ingreso real. */
  esIngresoMinimoSbu?: boolean;
}

export interface ObligacionMensual {
  concepto: string;
  montoMensual: number;
  origen: string;
  /** La cuota no la informa la fuente: la estimamos (ver `metodoDeEstimacion`). */
  estimada?: boolean;
  /** Cómo se estimó: la anualidad con el plazo que queda, o el factor único sobre el saldo (C1). */
  metodoDeEstimacion?: "anualidad" | "factor_saldo";
  /**
   * Lo que de esta cuota cuenta como prueba de ingreso en el 3a con margen, si es menos que la cuota. Sólo la tarjeta Diners sin
   * buró: se debe al 9% del saldo y prueba con el factor por tramo (negocio, 2026-12-23).
   */
  montoQuePrueba?: number;
}

export interface DeudaSinCuota {
  concepto: string;
  /** null cuando la fuente dice que existe pero no el saldo. */
  saldo: number | null;
  origen: string;
  /**
   * La cuota que se estimó para esta deuda con el factor por tramo de saldo. Ya entra
   * en `obligaciones` como cuota estimada: acá es sólo para mostrarla, y no se
   * suma otra vez.
   */
  cuotaEstimada?: number;
}

export interface EntradaDeCapacidad {
  ingresos: IngresoMensual[];
  obligaciones: ObligacionMensual[];
  deudasSinCuota: DeudaSinCuota[];
  /** La cuota del primer mes del crédito pedido (simularCredito). */
  cuotaNueva: number;
  /** Fuentes de cuotas que no contestaron: no se sabe si hay deuda ahí. */
  fuentesSinConsultar?: string[];
  /** Fuentes de ingreso que no contestaron: «no se pudo ver» no es «no hay ingreso». */
  ingresosSinConsultar?: string[];
  parametros?: Partial<ParametrosCapacidad>;
}

/** `extendida`: alcanza sólo con la carga extendida del estándar (apagada en la Base y la Conservadora). */
export type Veredicto = "alcanza" | "justo" | "extendida" | "no_alcanza" | "sin_ingreso";

export interface Capacidad {
  version: string;
  veredicto: Veredicto;
  /**
   * Si la cuota entra en el ingreso: sí con `alcanza`, `justo` (la cuota está
   * dentro del tope, aunque cerca) y `extendida`, no con `no_alcanza`, y null con
   * `sin_ingreso` porque no hay con qué medir y eso no es un rechazo (negocio,
   * 2026-10-21). Es un derivado del veredicto: no agrega criterio, y un `sí`
   * con `obligacionesIncompletas` sigue siendo un sí sobre lo que se pudo contar.
   */
  cumple: boolean | null;
  ingresoReportado: number;
  aportePersonal: number;
  ingresoNeto: number;
  obligacionesActuales: number;
  cuotaNueva: number;
  /** Fracciones del ingreso neto. null sin ingreso. */
  cargaActual: number | null;
  cargaConElCredito: number | null;
  cargaMaxima: number;
  /** Lo que queda para una cuota nueva sin pasar el tope. Nunca negativo. */
  cuotaMaximaAdmisible: number;
  /**
   * Cuota máxima menos la cuota pedida: negativo si no alcanza (también cuando
   * las cuotas actuales ya pasan el tope: incluye ese exceso).
   */
  holgura: number;
  /** Lo que queda del ingreso neto después de todas las cuotas. */
  disponibleDespues: number;
  obligacionesIncompletas: boolean;
  ingresoSoloSbu: boolean;
  /** El ingreso con que se midió es el que declara la persona, sin verificar. */
  ingresoDeclarado: boolean;
  avisos: string[];
  parametros: ParametrosCapacidad;
}

const centavos = (n: number) => Math.round(n * 100);
const dolares = (c: number) => c / 100;
const lista = <T>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v : []);

// Un parámetro explícito que no es una fracción entre 0 y 1 es un error de quien
// llama, no algo que adivinar: con undefined o NaN el veredicto salía «alcanza»
// para cualquier cuota, y una carga de 40 (en vez de 0,40) aprobaba todo.
function parametrosValidos(dados: Partial<ParametrosCapacidad> | undefined): ParametrosCapacidad {
  const salida = { ...PARAMETROS_CAPACIDAD };
  for (const clave of ["cargaMaxima", "margenJusto", "aportePersonalIess"] as const) {
    const v = dados?.[clave];
    if (v === undefined) continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) {
      throw new RangeError(`El parámetro ${clave} es una fracción entre 0 y 1.`);
    }
    salida[clave] = v;
  }
  return salida;
}

export function evaluarCapacidad(e: EntradaDeCapacidad): Capacidad {
  const parametros = parametrosValidos(e.parametros);
  // Una cuota que no es número no se puede tratar como cero: «alcanza» para una
  // cuota desconocida sería el peor resultado posible.
  if (typeof e.cuotaNueva !== "number" || !Number.isFinite(e.cuotaNueva)) {
    throw new RangeError("La cuota nueva tiene que ser un número.");
  }
  const ingresos = lista(e.ingresos).filter((x) => x && Number.isFinite(x.montoMensual) && x.montoMensual > 0);

  // Todo en centavos, sumando partes ya redondeadas: lo que se muestra suma.
  const reportadoC = ingresos.reduce((a, x) => a + centavos(x.montoMensual), 0);
  const aporteC = ingresos.filter((x) => x.tipo === "sueldo").reduce((a, x) => a + centavos(x.montoMensual * parametros.aportePersonalIess), 0);
  const netoC = reportadoC - aporteC;
  // Una cuota sin un monto válido no se cuenta como cero sin decirlo: es un
  // hueco, igual que una deuda sin cuota.
  let obligacionesSinMonto = 0;
  const obligacionesC = lista(e.obligaciones).reduce((a, x) => {
    const monto = x?.montoMensual;
    if (typeof monto !== "number" || !Number.isFinite(monto) || monto < 0) {
      obligacionesSinMonto++;
      return a;
    }
    return a + centavos(monto);
  }, 0);
  const cuotaC = centavos(Math.max(0, e.cuotaNueva));
  // Los topes se comparan en centavos enteros: comparar las fracciones dejaba un
  // veredicto «justo» con una holgura de -0,01 (451 de 400.000 casos aleatorios
  // con 0,35 de carga): 0,40 − 0,05 no da 0,35 exacto en coma flotante.
  const topeDe = (fraccion: number) => Math.floor((netoC * Math.round(fraccion * 1e9)) / 1e9 + 1e-6);
  const topeC = topeDe(parametros.cargaMaxima);
  const justoDesdeC = topeDe(parametros.cargaMaxima - parametros.margenJusto);
  const cuotaMaximaC = Math.max(0, topeC - obligacionesC);

  const fuentesSinConsultar = lista(e.fuentesSinConsultar);
  const ingresosSinConsultar = lista(e.ingresosSinConsultar);
  const deudasSinCuota = lista(e.deudasSinCuota);
  const obligacionesIncompletas = deudasSinCuota.length > 0 || obligacionesSinMonto > 0 || fuentesSinConsultar.length > 0;
  const ingresoSoloSbu = ingresos.length > 0 && ingresos.every((x) => x.esIngresoMinimoSbu === true);
  const ingresoDeclarado = ingresos.some((x) => x.tipo === "declarado");

  const cargaActual = netoC > 0 ? obligacionesC / netoC : null;
  const cargaConElCredito = netoC > 0 ? (obligacionesC + cuotaC) / netoC : null;

  let veredicto: Veredicto;
  if (netoC <= 0) veredicto = "sin_ingreso";
  else if (obligacionesC + cuotaC > topeC) veredicto = "no_alcanza";
  else if (obligacionesC + cuotaC > justoDesdeC) veredicto = "justo";
  else veredicto = "alcanza";

  const avisos: string[] = [];
  // Sin la fuente de los aportes no se dice «no hay ingreso» (V7): se dice que no se pudo ver.
  const sinAportes = veredicto === "sin_ingreso" && ingresosSinConsultar.includes(APORTES_AL_IESS);
  if (veredicto === "sin_ingreso") avisos.push(sinAportes ? AVISO_SIN_APORTES : AVISO_SIN_INGRESO);
  // Una deuda con cuota estimada ya está contada en las obligaciones: no es un hueco.
  if (deudasSinCuota.some((x) => !(typeof x?.cuotaEstimada === "number" && x.cuotaEstimada > 0))) {
    avisos.push("Hay deudas sin cuota informada: lo que paga por mes es más de lo que se cuenta acá.");
  }
  const estimadas = lista(e.obligaciones).filter((x) => x?.estimada === true);
  if (estimadas.some((x) => x.metodoDeEstimacion !== "factor_saldo")) {
    avisos.push("Hay cuotas estimadas desde el saldo y el plazo que queda, no informadas por la fuente: la cuota real puede ser distinta.");
  }
  if (estimadas.some((x) => x.metodoDeEstimacion === "factor_saldo")) {
    avisos.push("Hay deudas sin cuota informada con cuotas estimadas con un porcentaje del saldo por mes (según el tramo de saldo; una tarjeta, el 9%): la cuota real puede ser distinta.");
  }
  if (obligacionesSinMonto > 0) {
    avisos.push("Hay cuotas sin un monto válido: no se contaron, y lo que paga por mes es más de lo que se cuenta acá.");
  }
  const sinConsultar = avisoDeFuentesSinConsultar(sinAportes ? ingresosSinConsultar.filter((x) => x !== APORTES_AL_IESS) : ingresosSinConsultar, fuentesSinConsultar);
  if (sinConsultar) avisos.push(sinConsultar);
  if (ingresoDeclarado) avisos.push(AVISO_INGRESO_DECLARADO);
  if (ingresoSoloSbu) avisos.push(AVISO_SOLO_SBU);

  return {
    version: CAPACIDAD_VERSION,
    veredicto,
    cumple: veredicto === "sin_ingreso" ? null : veredicto !== "no_alcanza",
    ingresoReportado: dolares(reportadoC),
    aportePersonal: dolares(aporteC),
    ingresoNeto: dolares(netoC),
    obligacionesActuales: dolares(obligacionesC),
    cuotaNueva: dolares(cuotaC),
    cargaActual,
    cargaConElCredito,
    cargaMaxima: parametros.cargaMaxima,
    cuotaMaximaAdmisible: dolares(cuotaMaximaC),
    holgura: dolares(topeC - obligacionesC - cuotaC),
    disponibleDespues: dolares(netoC - obligacionesC - cuotaC),
    obligacionesIncompletas,
    ingresoSoloSbu,
    ingresoDeclarado,
    avisos,
    parametros,
  };
}

// ---------------------------------------------------------------------------
// De dónde salen el ingreso y las cuotas de una persona
// ---------------------------------------------------------------------------

type AnyRecord = Record<string, unknown>;
const comoObjeto = (v: unknown): AnyRecord | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as AnyRecord) : null);
const numero = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

// Los nombres de pantalla de Fuentes de ingreso que eligió el negocio
// (CLAUDE.md): quién declara el sueldo.
const QUIEN_DECLARA: Record<string, string> = {
  privado: "Empleador privado",
  publico: "Empleador público",
  diplomatico: "Empleador diplomático",
};

// De qué fuente de Proveedor_Info_1 sale cada tema que pesa en lo que la persona paga
// por mes. Los nombres de las fuentes son los de `metaConsulta`.
// Los préstamos del IESS o BIESS los cubre el buró de Equifax, que los trae
// dentro de bancos, y no el de Proveedor_Info_1 (0 de 1.025 personas con préstamo
// del BIESS tienen una fila suya en `buroCreditoSuper`; medido el 2026-11-17).
const FUENTES_DE_CUOTAS: Array<[fuente: string, nombre: string, conBuro: "lo_cubre_el_buro" | "no_lo_cubre"]> = [
  ["buroCreditoSuper", "buró de bancos", "lo_cubre_el_buro"],
  ["buroCreditoCoop", "cooperativas", "lo_cubre_el_buro"],
  ["buroCreditoDiners", "tarjetas Diners", "lo_cubre_el_buro"],
  ["retails", "casas comerciales", "no_lo_cubre"],
  ["creditoHipotecario", "préstamos del IESS o BIESS", "lo_cubre_el_buro"],
  ["creditoQuirografario", "préstamos del IESS o BIESS", "lo_cubre_el_buro"],
  ["pensionAlimenticia", "pensiones alimenticias", "no_lo_cubre"],
  ["pensionAlimenticiaProveedorInfo1", "pensiones alimenticias", "no_lo_cubre"],
];

// Tasa nominal anual del BIESS por tipo de préstamo, para estimar la cuota de
// lo que Proveedor_Info_1 no trae (F12, 2026-11-17). POR CONFIRMAR con el BIESS:
// - quirografario: 6,5% «desde», con reajuste semestral (Vistazo, 2026-06-04,
//   https://www.vistazo.com/actualidad/nacional/2026-06-04-creditos-quirografarios-biess-ecuador-tasas-interes-ED11034527).
//   Los préstamos tomados antes pueden tener una tasa mayor: la cuota sale baja.
// Ningún dato de la fuente dice la tasa de cada préstamo, y la cuota que Equifax
// informa del BIESS se reproduce con una anualidad (98% dentro de ±15%).
// El hipotecario salió de esta lista el 2026-11-27: usaba el 2,99% del Credicasa
// (Primicias y LEXIS, 2026), que deja la cuota 23% por debajo de la real, y a 330
// personas sin buró. Ahora la cuota es la anualidad al 9,0% que calcula Equifax
// (cuotaHipotecariaComoEquifax(), abajo).
export const TASA_ANUAL_BIESS = { quirografario: 0.065 } as const;
export const TASA_BIESS_POR_CONFIRMAR = true;

// La cuota mensual que Equifax informa en `reporteCrediticio`, de donde CrediScope
// lee la deuda, es una anualidad del saldo del corte con los meses que quedan hasta
// el vencimiento a una tasa fija de 9,0% (negocio, 2026-11-27: «esa cuota es la que
// paga el cliente en la realidad», así que es la verdad). Medido sobre 2.394 cuotas
// de créditos del BIESS en los crudos de AWS: tasa implícita mediana 9,02%, 94% a
// menos de un punto, y reproducida con el saldo y el vencimiento de Equifax da ±10%
// en el 99%. El bloque `interconnectResponse` usa 10,45% y no se lee (docs/equifax.md).
export const TASA_DE_LA_CUOTA_DE_EQUIFAX = 0.09;

// La misma cuenta para un crédito del BIESS que no es de vivienda (el quirografario): la cuota de `reporteCrediticio` es una anualidad del saldo
// del corte al 11,0% con los MESES DE CALENDARIO que quedan hasta el vencimiento (negocio, 2026-11-28: la cuota de Equifax es la verdad).
// Medido sobre 22.585 cuotas de créditos al día del BIESS en los crudos de AWS: tasa implícita mediana 10,99% (P10 10,7% y P90 11,2% con 13 meses
// o más por delante), y con el saldo y el vencimiento de Equifax se reproduce a ±1% en el 99% a 100% con 7 meses o más. La fecha de fin de
// Proveedor_Info_1 (la concesión más el plazo) cae en el día de la concesión y el vencimiento de Equifax, a fin de mes: contados en días redondeados los
// meses que quedan salen distintos y la regla daba ±10% en el 91% de los créditos; contados en meses de calendario, en el 99%.
export const TASA_DE_LA_CUOTA_DE_EQUIFAX_QUIROGRAFARIO = 0.11;

// Equifax informa la deuda actual con un corte de uno o dos meses antes de la consulta: dos meses en el 71% de 8.327 consultas de AWS, y la cuota
// que informa es la de ese corte. Con la fecha de la consulta sin rezago, la regla del quirografario daba ±10% en el 90% de los créditos; con dos
// meses de rezago, en el 98% o el 99%. Hasta el día 21 del mes el rezago es de dos meses en el 93% de las consultas; desde el 22 es de uno en 65% a
// 75%, y usar dos como constante da lo mismo que seguir esa regla.
export const REZAGO_DEL_CORTE_DE_EQUIFAX_EN_MESES = 2;

// La fecha de corte (`fechaCorte`) de la fuente de préstamos del QUIROGRAFARIO es 2025-02-01 en las 1.621 operaciones de la cartera, pero su saldo
// es del cierre de febrero de 2026: se interpoló el saldo de Proveedor_Info_1 en la serie de Equifax de cada crédito (499 créditos: 483 en febrero de
// 2026, a 12,9 meses de esa fecha, sin una sola excepción en el centil 10 al 90). El del hipotecario sí coincide (2026-02-01). Se corrige sumando un año
// mientras el resultado no pase de hoy; si la fuente corrige su fecha, el resultado cae en el futuro y se usa la que trae.
// El detector `corte-de-la-fuente-de-prestamos-distinto` de revisar-datos avisa si la fecha cambia.
export const CORRIMIENTO_DEL_CORTE_DE_QUIROGRAFARIOS_EN_MESES = 12;

// Tasa del contrato de un hipotecario del BIESS cuando la base interna no la dice
// (los concedidos de 2022 en adelante, y los que sólo trae la fuente de préstamos).
// POR CONFIRMAR con el BIESS (`TASA_BIESS_POR_CONFIRMAR`): 8,69% hasta 2019 y 6,99%
// desde 2020 (negocio, 2026-11-25; la amortización observada de 3.357 créditos dio
// 8,7% hasta 2019, 6,1% de 2020 a 2022 y 7,0% de 2023 a 2025). Sólo sirve para
// llevar el saldo de Proveedor_Info_1 a hoy, y ahí
// casi no pesa: una tasa fija de 6,99% o de 8,69%, o la declarada, dan el mismo
// ±10% (97%) en los 112 pares de la cartera con la cuota de Equifax.
export const TASA_BIESS_HIPOTECARIO_HASTA_2019 = 0.0869;
export const TASA_BIESS_HIPOTECARIO_DESDE_2020 = 0.0699;
export function tasaDelContratoHipotecario(anioDeConcesion: number | null): number {
  return anioDeConcesion !== null && anioDeConcesion <= 2019 ? TASA_BIESS_HIPOTECARIO_HASTA_2019 : TASA_BIESS_HIPOTECARIO_DESDE_2020;
}

// Una deuda con saldo y sin cuota informada se estima con un porcentaje del
// saldo por mes que depende del tramo de saldo por operación. Decisión del
// negocio C1 (2026-11-18), sobre la medición F12 del 2026-11-17 (590 personas
// con bancos de Proveedor_Info_1 y Equifax; razón cuota de Equifax / saldo de
// Proveedor_Info_1, mediana por saldo promedio por operación):
//   hasta 2.000: 17,97%   2.000 a 5.000: 11,31%   5.000 a 10.000: 6,22%
//   10.000 a 20.000: 4,72%   20.000 a 50.000: 2,89%   más de 50.000: 1,48%
// El negocio acotó el factor a 2,5%-6,5% (un 6,3% parejo daba USD 3.780 de cuota
// a un saldo de USD 60.000 y mandaba a 1.068 de 1.165 personas a «no alcanza»):
// las medianas de los dos primeros tramos (17,97% y 11,31%) pasan del borde y se
// usan en 6,5%, y la del último (1,48%) queda por debajo y se usa en 2,5%. Un
// tramo de saldo chico queda así subestimado a propósito. La referencia misma es
// una estimación de Equifax, no la cuota pactada, y la muestra son quienes
// llegaron a evaluación.
export const TRAMOS_FACTOR_CUOTA: ReadonlyArray<{ hastaSaldoPorOperacion: number; factor: number }> = [
  { hastaSaldoPorOperacion: 2000, factor: 0.065 },
  { hastaSaldoPorOperacion: 5000, factor: 0.065 },
  { hastaSaldoPorOperacion: 10000, factor: 0.062 },
  { hastaSaldoPorOperacion: 20000, factor: 0.047 },
  { hastaSaldoPorOperacion: 50000, factor: 0.029 },
  { hastaSaldoPorOperacion: Infinity, factor: 0.025 },
];

// Hipotecario o vivienda sin plazo conocido: plazos de 10 a 20 años (el negocio),
// fuera del rango por tramo. F12, sección 3, cuota/saldo de vivienda en Equifax:
// mediana de 1,07% en BIESS (n = 1.415), 1,05% en bancos (n = 980) y 1,37% en
// cooperativas (n = 289). Se usa 1,07%. Con el plazo se usa la anualidad.
export const FACTOR_CUOTA_HIPOTECARIO = 0.0107;

// La deuda de una tarjeta sin buró: la cuota es el 9% del saldo por mes (negocio, 2026-12-08, opción A de la propuesta
// del adicional, 11.4). Es la mediana de cuota sobre saldo de las tarjetas en Equifax (p25 5%, p75 20%). Los tramos de
// arriba son de cualquier deuda de bancos y dejaban a una tarjeta en 2,5% a 6,5%: una tarjeta paga más por mes por cada
// dólar que debe, porque el mínimo es un porcentaje del saldo y no una cuota de plazo fijo. Diners es la única tarjeta que
// se reconoce sin buró: el buró de Proveedor_Info_1 no dice el tipo de crédito y Diners viene en su lista aparte.
export const FACTOR_CUOTA_TARJETA = 0.09;

export interface OpcionesDelFactor {
  operaciones?: number | null;
  hipotecario?: boolean;
  tarjeta?: boolean;
  /** Lo que la cuota prueba como ingreso, si es menos que ella (`ObligacionMensual.montoQuePrueba`). */
  montoQuePrueba?: number;
  /** El saldo con el que se elige el tramo, cuando lo que se estima es sólo una parte de él. */
  saldoDelTramo?: number;
}

/** null sin saldo: sin saldo no hay con qué estimar, y la deuda queda como hueco. */
export function cuotaPorFactorDeSaldo(saldo: number | null | undefined, opciones: OpcionesDelFactor = {}): number | null {
  if (typeof saldo !== "number" || !Number.isFinite(saldo) || saldo <= 0) return null;
  if (opciones.tarjeta) return Math.round(saldo * FACTOR_CUOTA_TARJETA * 100) / 100;
  let factor = FACTOR_CUOTA_HIPOTECARIO;
  if (!opciones.hipotecario) {
    // El tramo es por saldo por operación; sin el número de operaciones, el saldo entero.
    const n = typeof opciones.operaciones === "number" && opciones.operaciones >= 1 ? opciones.operaciones : 1;
    const delTramo = opciones.saldoDelTramo ?? saldo;
    factor = TRAMOS_FACTOR_CUOTA.find((t) => delTramo / n <= t.hastaSaldoPorOperacion)!.factor;
  }
  return Math.round(saldo * factor * 100) / 100;
}

// Cuota de una anualidad: saldo, tasa nominal anual y meses que quedan (mínimo 1).
export function cuotaPorAnualidad(saldo: number, tasaAnual: number, meses: number): number {
  const n = Math.max(1, Math.round(meses));
  const i = tasaAnual / 12;
  const cuota = i === 0 ? saldo / n : (saldo * i) / (1 - Math.pow(1 + i, -n));
  return Math.round(cuota * 100) / 100;
}

// Meses que quedan entre `hoy` y la fecha de fin (yyyy-mm-dd), al mes más cercano
// (mínimo 1); null si no hay fecha o ya pasó.
function mesesHasta(fechaFin: unknown, hoy: Date): number | null {
  const m = typeof fechaFin === "string" ? fechaFin.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  if (!m) return null;
  const dias = (Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - hoy.getTime()) / 86_400_000;
  return dias > 0 ? Math.max(1, Math.round(dias / 30.4375)) : null;
}

const MS_POR_DIA = 86_400_000;
const dia = (iso: unknown): number | null => {
  const m = typeof iso === "string" ? iso.match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
  return m ? Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / MS_POR_DIA) : null;
};
/** El mes de calendario de un día (desde 1970), como número: la resta de dos meses es la cuenta de meses de Equifax. */
const mesDeCalendario = (d: number) => {
  const f = new Date(d * MS_POR_DIA);
  return f.getUTCFullYear() * 12 + f.getUTCMonth();
};
/** El último día del mes del día dado (los días son desde 1970). */
const finDelMes = (d: number) => {
  const f = new Date(d * MS_POR_DIA);
  return Math.floor(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() + 1, 0) / MS_POR_DIA);
};

/** Saldo que queda después de `pagos` cuotas de un saldo `saldo` que se amortiza en `n` cuotas a la tasa nominal anual. */
export function saldoDespuesDePagos(saldo: number, tasaAnual: number, n: number, pagos: number): number {
  const i = tasaAnual / 12;
  if (i === 0) return saldo * (1 - pagos / n);
  return (saldo * (Math.pow(1 + i, n) - Math.pow(1 + i, pagos))) / (Math.pow(1 + i, n) - 1);
}

export type CaminoDeLaCuotaHipotecaria = "saldo_llevado_a_hoy" | "cuota_de_la_base_interna" | "plan_del_contrato" | "cuota_del_contrato_vencido";

/**
 * La cuota de un hipotecario del IESS/BIESS sin buró, como la informaría Equifax (2026-11-27): la anualidad al 9,0% del saldo de
 * hoy con los meses que quedan. Desde el 2026-11-29 los meses son de calendario y «hoy» es el corte que Equifax informaría hoy
 * (REZAGO_DEL_CORTE_DE_EQUIFAX_EN_MESES, dos meses antes), como en el quirografario. Con lo que trae Proveedor_Info_1
 * (`operacionesIessBiess`, estructura-v33):
 *  1. Saldo de la fuente de préstamos: es de UN corte (`fechaCorte`; su saldo es del cierre de ese mes, medido contra el saldo de
 *     Equifax) y los perfiles son meses posteriores. Se lleva a hoy con el plan del contrato: lo que queda a ese corte se amortiza
 *     hasta el fin a la tasa del contrato (la de la base interna o la de la tabla). Sin `fechaCorte` (un perfil anterior a la
 *     v33) se toma el saldo como el de hoy.
 *  2. Sólo en la base interna: su saldo es una foto vieja y sin fecha (1,22 veces el de préstamos en la mediana), así que se usa
 *     la cuota estimada de esa base, tal cual (contra Equifax: mediana 1,035, ±10% en 11 de 11 pares) y, sin ella, el plan del
 *     contrato desde el monto y la concesión.
 *  3. Fin ya pasado y con saldo: la cuota del contrato (la anualidad del monto original al plazo pactado), sin pasar del saldo.
 *     El atraso lo mide el riesgo, no la capacidad (negocio, 2026-11-25). Equifax no informa cuota de un crédito pasado de su vencimiento: ninguna de
 *     las 2.402 cuotas de AWS tenía el vencimiento pasado, así que esta rama no se puede medir.
 * null sin fecha de fin o sin lo necesario: la cuota sale del factor hipotecario, como antes.
 *
 * Medido contra la cuota de Equifax en 112 hipotecarios de la cartera que también están en AWS (la regla a la fecha de cada consulta de
 * Equifax, con el saldo y los campos de Proveedor_Info_1): ±5% 86%, ±10% 97%, ±15% 98%, mediana 0,999; sobreestima más de 15% en el 2% y no
 * subestima ninguno. Y sobre 1.845 créditos del BIESS de AWS con el saldo de seis meses antes como si fuera la foto de Proveedor_Info_1 y sin la
 * tasa declarada: ±10% 98%. Con los meses en días redondeados y sin rezago (la versión del 2026-11-27) daba exactamente lo mismo (97% y 98%): con
 * 200 meses o más por delante, un mes más o menos mueve la cuota menos de 1%. El cambio a meses de calendario no sube la cobertura: deja las dos
 * reglas con la misma cuenta (en la cartera, 4 de 372 operaciones cambian más de 1% y ningún veredicto).
 */
export function cuotaHipotecariaComoEquifax(operacion: unknown, hoy: Date): { cuota: number; camino: CaminoDeLaCuotaHipotecaria } | null {
  const o = comoObjeto(operacion);
  const saldo = numero(o?.saldo);
  if (!o || saldo === null || saldo <= 0) return null;
  const fin = dia(o.fechaFin);
  if (fin === null) return null;
  const dHoy = Math.floor(hoy.getTime() / MS_POR_DIA);
  const concesion = dia(o.fechaConcesion);
  const monto = numero(o.monto);
  const tasaDeclarada = numero(o.tasaAnual);
  const anio = concesion === null ? null : new Date(concesion * MS_POR_DIA).getUTCFullYear();
  const tasa = tasaDeclarada !== null && tasaDeclarada > 0 ? tasaDeclarada : tasaDelContratoHipotecario(anio);
  // Meses de calendario y el corte de Equifax de hoy (dos meses antes), como el quirografario (2026-11-29, ver el comentario de arriba).
  const plazoDelContrato = concesion === null ? null : mesDeCalendario(fin) - mesDeCalendario(concesion);
  const delCorte = mesDeCalendario(dHoy) - REZAGO_DEL_CORTE_DE_EQUIFAX_EN_MESES;
  const mesesQueQuedan = mesDeCalendario(fin) - delCorte;

  if (mesesQueQuedan < 1) {
    if (monto !== null && monto > 0 && plazoDelContrato !== null && plazoDelContrato > 0) {
      // Con un tope: nadie paga por mes más de lo que todavía debe. Es una salvaguarda para un saldo chico; en el seco de la
      // cartera no se activó en ninguna de las 6 operaciones (la cuota del contrato quedó entre 4% y 50% del saldo).
      return { cuota: Math.min(cuotaPorAnualidad(monto, tasa, plazoDelContrato), Math.round(saldo * 100) / 100), camino: "cuota_del_contrato_vencido" };
    }
    return null;
  }
  if (o.fuenteDelSaldo === "base_interna") {
    const deLaBase = numero(o.cuotaEstimada);
    if (deLaBase !== null && deLaBase > 0) return { cuota: Math.round(deLaBase * 100) / 100, camino: "cuota_de_la_base_interna" };
    if (monto !== null && monto > 0 && concesion !== null && plazoDelContrato !== null && plazoDelContrato > 12) {
      const pagados = Math.min(plazoDelContrato - 1, Math.max(0, delCorte - mesDeCalendario(concesion)));
      return { cuota: cuotaPorAnualidad(saldoDespuesDePagos(monto, tasa, plazoDelContrato, pagados), TASA_DE_LA_CUOTA_DE_EQUIFAX, mesesQueQuedan), camino: "plan_del_contrato" };
    }
    return null;
  }
  let saldoDeHoy = saldo;
  const corte = dia(o.fechaCorte);
  if (corte !== null) {
    const delSaldo = finDelMes(corte);
    const cuotasDelSaldo = Math.max(1, mesDeCalendario(fin) - mesDeCalendario(delSaldo));
    const pagos = Math.min(cuotasDelSaldo - 1, Math.max(0, delCorte - mesDeCalendario(delSaldo)));
    saldoDeHoy = saldoDespuesDePagos(saldo, tasa, cuotasDelSaldo, pagos);
  }
  return { cuota: cuotaPorAnualidad(saldoDeHoy, TASA_DE_LA_CUOTA_DE_EQUIFAX, mesesQueQuedan), camino: "saldo_llevado_a_hoy" };
}

export type CaminoDeLaCuotaQuirografaria = "saldo_llevado_a_hoy" | "cuota_del_contrato_vencido";

/**
 * La cuota de un quirografario del IESS/BIESS sin buró, como la informaría Equifax (2026-11-28): la anualidad al 11,0% del saldo con los meses de
 * calendario que quedan, a la fecha del corte que Equifax informaría hoy (dos meses antes). Con lo que trae Proveedor_Info_1:
 *  1. Saldo de la fuente de préstamos (1.621 de 1.641 en la cartera): es de UN corte (el cierre de febrero de 2026; la `fechaCorte` que trae dice
 *     un año menos, ver CORRIMIENTO_DEL_CORTE_DE_QUIROGRAFARIOS_EN_MESES) y se lleva a ese corte con el plan: lo que queda al corte se amortiza hasta
 *     el fin a la misma tasa de 11,0% (sólo lleva el saldo: 6,5%, 8,76% u 11% dan el mismo 99%; 11% deja la mediana en 0,998). Sin `fechaCorte` se
 *     toma el saldo como el del corte de Equifax.
 *  2. Fin ya pasado al corte: la cuota del contrato (monto y plazo pactado, a la misma tasa), sin pasar del saldo, igual que el hipotecario (negocio,
 *     2026-11-29: «ok de acuerdo»; el atraso lo mide el riesgo, no la capacidad). No se puede medir contra Equifax, que no lista como actual un crédito pasado
 *     de su vencimiento (40 de 41 de la muestra): para el 99% de lo que sí lista no cambia nada, y los 298 de la cartera (de 221 personas) que cuentan la cuota
 *     del contrato son los que Equifax ya no muestra. Sin monto o sin concesión no hay plazo del contrato: la regla no contesta y queda el factor por tramo.
 * null sin fecha de fin y para el saldo de la base interna (20 de 1.641: una foto vieja y sin fecha, sin pares con Equifax para medirla): la cuota sale
 * como antes, del factor por tramo o de la anualidad al 6,5% con el plazo que queda.
 *
 * Medido el 2026-11-28 contra la cuota de Equifax en los quirografarios de la cartera que están también en AWS (597 emparejados de 610; la regla a la
 * fecha de cada consulta de Equifax posterior a la foto, con el rezago de dos meses): de los 379 que Equifax sigue listando (última observación de
 * cada crédito), ±5% 97%, ±10% 99%, ±15% 99%, mediana 0,998; de las 542 observaciones, ±10% 99%. Lo que no se ve desde la foto es el crédito que se pagó
 * antes de tiempo (52 de 431 con el fin posterior, el 12%): Equifax ya no lo lista y la regla lo cuenta. Con los 91 que Equifax ya no lista (los 52 y los
 * 39 con el fin pasado, que la cuota del contrato cuenta), «exactos» (±10% o los dos en cero) son 374 de 470, el 80%: el negocio decidió medir sobre los
 * que Equifax sigue listando.
 */
export function cuotaQuirografariaComoEquifax(operacion: unknown, hoy: Date): { cuota: number; camino: CaminoDeLaCuotaQuirografaria } | null {
  const o = comoObjeto(operacion);
  const saldo = numero(o?.saldo);
  if (!o || saldo === null || saldo <= 0) return null;
  const fin = dia(o.fechaFin);
  if (fin === null || o.fuenteDelSaldo === "base_interna") return null;
  const dHoy = Math.floor(hoy.getTime() / MS_POR_DIA);
  const delCorte = mesDeCalendario(dHoy) - REZAGO_DEL_CORTE_DE_EQUIFAX_EN_MESES;
  const mesesQueQuedan = mesDeCalendario(fin) - delCorte;
  if (mesesQueQuedan < 1) {
    // La cuota del contrato (monto, plazo pactado y la misma tasa), sin pasar del saldo, igual que el hipotecario (negocio, 2026-11-29). Sin monto o sin
    // concesión no hay plazo del contrato: queda como antes (el factor por tramo de saldo). Hoy los 1.641 la traen.
    const monto = numero(o.monto);
    const concesion = dia(o.fechaConcesion);
    const plazoDelContrato = concesion === null ? null : mesDeCalendario(fin) - mesDeCalendario(concesion);
    if (monto !== null && monto > 0 && plazoDelContrato !== null && plazoDelContrato > 0) {
      return { cuota: Math.min(cuotaPorAnualidad(monto, TASA_DE_LA_CUOTA_DE_EQUIFAX_QUIROGRAFARIO, plazoDelContrato), Math.round(saldo * 100) / 100), camino: "cuota_del_contrato_vencido" };
    }
    return null;
  }
  let saldoAlCorte = saldo;
  const corte = dia(o.fechaCorte);
  if (corte !== null) {
    const f = new Date(corte * MS_POR_DIA);
    const corregido = Math.floor(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() + CORRIMIENTO_DEL_CORTE_DE_QUIROGRAFARIOS_EN_MESES, 1) / MS_POR_DIA);
    const delSaldo = finDelMes(finDelMes(corregido) <= dHoy ? corregido : corte);
    const cuotasDelSaldo = Math.max(1, mesDeCalendario(fin) - mesDeCalendario(delSaldo));
    const pagos = Math.min(cuotasDelSaldo - 1, Math.max(0, delCorte - mesDeCalendario(delSaldo)));
    saldoAlCorte = saldoDespuesDePagos(saldo, TASA_DE_LA_CUOTA_DE_EQUIFAX_QUIROGRAFARIO, cuotasDelSaldo, pagos);
  }
  return { cuota: cuotaPorAnualidad(saldoAlCorte, TASA_DE_LA_CUOTA_DE_EQUIFAX_QUIROGRAFARIO, mesesQueQuedan), camino: "saldo_llevado_a_hoy" };
}

export interface DatosDeCapacidad {
  ingresos: IngresoMensual[];
  obligaciones: ObligacionMensual[];
  deudasSinCuota: DeudaSinCuota[];
  /** De dónde salen las cuotas: el buró de la institución o, sin él, Proveedor_Info_1. */
  fuenteDeLasCuotas: "equifax" | "proveedor_info_1";
  /** El mes del IESS con el que se clasificó el ingreso (yyyy-mm). */
  corteIess: string | null;
  /** Lo que no contestó (error, apagada o faltante) y alimenta las cuotas: «no hay» no es «no se pudo ver». */
  fuentesSinConsultar?: string[];
  /** Lo mismo para el ingreso: los aportes al IESS y el impuesto a la renta. */
  ingresosSinConsultar?: string[];
}

// Equifax puede contestar «completed» sin reporte de crédito: 585 de 20.560
// respuestas de AWS, todas de otro tipo de consulta, y ninguna de las 97 de
// CrediScope (2026-10-30). Queda una estructura sin ningún sistema medido, y
// leerla como Equifax daba «alcanza», sin deudas y sin un aviso.
export function elBuroTraeDetalle(estructuraEquifax: AnyRecord | null): boolean {
  const titular = comoObjeto(estructuraEquifax?.deudaActualTitular);
  return ["bancos", "cooperativas", "comercial"].some((sistema) => comoObjeto(titular?.[sistema]) !== null);
}

/**
 * Los conceptos de la cuota de bancos estimada sobre el saldo: el 3a con margen sin buró las reconoce por ellos (V16). Diners va
 * en su propia línea desde capacidad-v8, y sin nombrarla acá quien está al día con ella dejaba de probar ese pago.
 */
export const CONCEPTOS_DE_LA_CUOTA_ESTIMADA_DE_BANCOS: ReadonlySet<string> = new Set(["Bancos (cuota estimada)", "Tarjeta Diners (cuota estimada)"]);

// De dónde sale el ingreso: la fuente, cómo se la nombra y el campo del perfil que queda «sin dato» sólo si ella no
// contestó (para quien no trae el detalle por fuente).
const FUENTES_DE_INGRESO: Array<[fuente: string, nombre: string, campo: string]> = [
  ["basesInternas", APORTES_AL_IESS, "corteIessUsado"],
  ["sriImpuestoRenta", IMPUESTO_A_LA_RENTA, "detalle.impuestoRentaPorAnio"],
];

// ¿Contestó la fuente? Con el detalle por fuente (`client_profiles.estado_por_fuente`): no contestó con `error`,
// `deshabilitado` o un `faltante` donde ese no es su «no hay» (FUENTES). Sin él, lo que guarda el perfil: las que
// dieron error o están apagadas, y los aportes y la renta por su marca de «sin dato».
function noContestaron(perfilGuardado: AnyRecord | null, perfil: AnyRecord | null, estado: Record<string, string> | null | undefined): (fuente: string) => boolean {
  if (estado && Object.keys(estado).length > 0) {
    return (fuente) => {
      const e = estado[fuente];
      return e === "error" || e === "deshabilitado" || (e === "faltante" && FUENTES[fuente]?.noHay !== "faltante");
    };
  }
  const noMedidas = new Set(((comoObjeto(perfil?.metaConsulta)?.fuentesNoMedidas ?? []) as unknown[]).filter((x) => typeof x === "string"));
  const sinDato = new Set(camposSinDato(perfilGuardado?.fuentesIngreso));
  return (fuente) => noMedidas.has(fuente) || FUENTES_DE_INGRESO.some(([f, , campo]) => f === fuente && sinDato.has(campo));
}

// Arma la entrada de evaluarCapacidad() desde el perfil estandarizado y, si
// la hay, la estructura de Equifax. Con Equifax, las cuotas de bancos,
// cooperativas y sector comercial salen de ahí (la cuota de cada operación
// del titular); lo de codeudor o garante no se cuenta, porque no la paga él
// mientras el deudor pague. Las casas comerciales de Proveedor_Info_1 son otras
// empresas (medido el 2026-10-13) y no informan la cuota.
export function datosDeCapacidad(
  perfilGuardado: AnyRecord | null,
  estructuraEquifax: AnyRecord | null,
  hoy: Date = new Date(),
  estadoPorFuente: Record<string, string> | null = null,
): DatosDeCapacidad {
  // Con un campo sin dato (estructura-v25) la capacidad calcula como con la
  // v24: con lo que trajeron las fuentes que contestaron (V7, negocio
  // 2026-12-01), y nombra todas las que no, error o faltante.
  const perfil = conLosValoresDeAntes(perfilGuardado);
  const fuentesIngreso = comoObjeto(perfil?.fuentesIngreso);
  const corteIess = typeof fuentesIngreso?.corteIessUsado === "string" ? fuentesIngreso.corteIessUsado : null;
  const ingresos: IngresoMensual[] = [];
  for (const crudo of (Array.isArray(fuentesIngreso?.fuentes) ? fuentesIngreso.fuentes : []) as unknown[]) {
    const f = comoObjeto(crudo);
    if (!f) continue;
    const monto = numero(f.montoMensualReportado);
    if (f.vigenteAlCorte === false || monto === null || monto <= 0) continue;
    if (f.evidencia === "reportada_por_tercero") {
      const quien = QUIEN_DECLARA[String(f.naturaleza)] ?? "Otros empleadores";
      ingresos.push({ concepto: `Sueldo reportado al IESS · ${quien}`, montoMensual: monto, tipo: "sueldo", origen: "IESS" });
    } else if (f.evidencia === "autodeclarada_sobre_minimo" || f.evidencia === "autodeclarada_en_minimo") {
      ingresos.push({
        concepto: "Aporte propio al IESS",
        montoMensual: monto,
        tipo: "aporte_propio",
        origen: "IESS",
        esIngresoMinimoSbu: f.evidencia === "autodeclarada_en_minimo" || esIngresoMinimoSbu(monto, corteIess),
      });
    }
  }

  const obligaciones: ObligacionMensual[] = [];
  const deudasSinCuota: DeudaSinCuota[] = [];
  // La deuda sigue en la lista de las que no informan cuota, con la que se le
  // estimó, y la misma cuota entra en las obligaciones con el rótulo de estimada
  // (el mecanismo del BIESS por anualidad): la lista sólo la muestra.
  const sinCuota = (concepto: string, saldo: number | null, origen: string, rotulo = concepto, opciones: OpcionesDelFactor = {}) => {
    const cuotaEstimada = cuotaPorFactorDeSaldo(saldo, opciones);
    if (cuotaEstimada === null) {
      deudasSinCuota.push({ concepto, saldo, origen });
      return;
    }
    deudasSinCuota.push({ concepto, saldo, origen, cuotaEstimada });
    obligaciones.push({ concepto: `${rotulo} (cuota estimada)`, montoMensual: cuotaEstimada, origen, estimada: true, metodoDeEstimacion: "factor_saldo", ...(opciones.montoQuePrueba === undefined ? {} : { montoQuePrueba: opciones.montoQuePrueba }) });
  };
  const bancario = comoObjeto(perfil?.comportamientoBancario);
  const cooperativas = comoObjeto(perfil?.comportamientoCooperativas);
  const titular = elBuroTraeDetalle(estructuraEquifax) ? comoObjeto(estructuraEquifax?.deudaActualTitular) : null;

  if (titular) {
    const SISTEMAS: Array<[string, string]> = [["bancos", "Bancos"], ["cooperativas", "Cooperativas"], ["comercial", "Sector comercial"]];
    for (const [clave, nombre] of SISTEMAS) {
      const s = comoObjeto(titular[clave]);
      const cuota = numero(s?.cuotaMensualUsd);
      if (cuota !== null && cuota > 0) obligaciones.push({ concepto: nombre, montoMensual: cuota, origen: "Equifax" });
      // Con saldo y sin cuota, es una deuda sin cuota informada, no una cuota de
      // cero: la estructura suma 0 cuando Equifax no trae la cuota de la operación.
      else if ((numero(s?.saldoDeudaUsd) ?? 0) > 0) sinCuota(nombre, numero(s?.saldoDeudaUsd), "Equifax");
    }
  } else {
    const cuotaCoop = numero(cooperativas?.cuotaMensualTotal);
    if (cuotaCoop !== null && cuotaCoop > 0) obligaciones.push({ concepto: "Cooperativas", montoMensual: cuotaCoop, origen: "Proveedor_Info_1" });
    // Las que llegaron con la cuota en cero (estructura-v41): cada una con el factor de su propio saldo, en una sola línea. No prueba ingreso: la
    // cuota informada de las demás sí, y ésta es una estimación nuestra.
    const saldosSinCuota = (Array.isArray(cooperativas?.operacionesSinCuota) ? cooperativas.operacionesSinCuota : [])
      .map((o) => numero(comoObjeto(o)?.saldo)).filter((s): s is number => s !== null && s > 0);
    if (saldosSinCuota.length > 0) {
      const sumar = (montos: number[]) => Math.round(montos.reduce((t, x) => t + x, 0) * 100) / 100;
      const cuotaEstimada = sumar(saldosSinCuota.map((s) => cuotaPorFactorDeSaldo(s) as number));
      deudasSinCuota.push({ concepto: "Cooperativas", saldo: sumar(saldosSinCuota), origen: "Proveedor_Info_1", cuotaEstimada });
      obligaciones.push({ concepto: "Cooperativas (cuota estimada)", montoMensual: cuotaEstimada, origen: "Proveedor_Info_1", estimada: true, metodoDeEstimacion: "factor_saldo" });
    }
    // Sin buró, Proveedor_Info_1 trae el saldo de los bancos pero no la cuota.
    const saldoBancos = (numero(bancario?.saldoTotalVigente) ?? 0) + (numero(bancario?.deudaEnAtraso) ?? numero(bancario?.saldoEnMoraBuroCredito) ?? 0);
    // La parte de Diners es una tarjeta (estructura-v37; capacidad-v8) y se cuenta con la cuota de una tarjeta. Un perfil
    // anterior a la v37 no la separa: todo el saldo sigue con el factor por tramo, como antes. Nunca más que el total: una
    // lectura que no cierra no inventa una deuda de tarjeta que los bancos no tienen.
    const saldoDiners = Math.min(Math.max(numero(bancario?.deudaEnDiners) ?? 0, 0), saldoBancos);
    // El resto de la deuda de bancos no cambia (la decisión es sólo sobre Diners): conserva el factor que ya tenía, el del
    // saldo por operación de toda la deuda. Eligiéndolo sobre el resto solo, la medición mostró cuotas que BAJABAN al sacar
    // una tarjeta chica, porque subía el saldo por operación de lo que quedaba.
    const saldoResto = Math.round((saldoBancos - saldoDiners) * 100) / 100;
    if (saldoResto > 0) {
      sinCuota("Bancos", saldoResto, "Proveedor_Info_1", "Bancos", { operaciones: numero(bancario?.numeroOperacionesBuroCredito), saldoDelTramo: saldoBancos });
    }
    if (saldoDiners > 0) {
      const saldo = Math.round(saldoDiners * 100) / 100;
      // El 9% es prudencia sobre lo que debe. Como prueba de ingreso hacía lo contrario: con él, 74 de 3.766 mejoraban de veredicto
      // por deber más (medido el 2026-12-23). Prueba con el factor que tenía antes, el del tramo de toda la deuda de bancos.
      const montoQuePrueba = cuotaPorFactorDeSaldo(saldo, { operaciones: numero(bancario?.numeroOperacionesBuroCredito), saldoDelTramo: saldoBancos }) as number;
      sinCuota("Tarjeta Diners", saldo, "Proveedor_Info_1", "Tarjeta Diners", { tarjeta: true, montoQuePrueba });
    }
  }

  // Una fuente que no contestó no es una fuente sin deuda: el perfil trae ceros
  // en sus campos y la capacidad los tomaba por un «no debe». Con el buró de la
  // institución, bancos y cooperativas salen de él.
  const caida = noContestaron(perfilGuardado, perfil, estadoPorFuente);
  const fuentesSinConsultar: string[] = [];
  for (const [fuente, nombre, conBuro] of FUENTES_DE_CUOTAS) {
    if (caida(fuente) && !(titular && conBuro === "lo_cubre_el_buro")) {
      if (!fuentesSinConsultar.includes(nombre)) fuentesSinConsultar.push(nombre);
    }
  }
  const ingresosSinConsultar = FUENTES_DE_INGRESO.filter(([fuente]) => caida(fuente)).map(([, nombre]) => nombre);

  const retail = numero(bancario?.totalDeudaRetail);
  if (retail !== null && retail > 0) deudasSinCuota.push({ concepto: "Casas comerciales", saldo: retail, origen: "Proveedor_Info_1" });
  // Con Equifax el BIESS ya está dentro de la cuota de bancos: agregarlo daría un
  // aviso falso (o, estimado, contaría la deuda dos veces). Sin buró nadie lo
  // cuenta: c-96d58626 se aprobó con 715 sin ver la cuota del BIESS.
  if (!titular && bancario?.tieneCreditoIessBiess === true) {
    const operaciones = (Array.isArray(bancario.operacionesIessBiess) ? bancario.operacionesIessBiess : [])
      .map(comoObjeto)
      .filter((o): o is AnyRecord => o !== null && (numero(o.saldo) ?? 0) > 0);
    // Cada operación con tipo y fecha de fin tiene cuota estimada; el resto se
    // suma a la línea sin cuota, con su saldo. Un perfil anterior a estructura-v22
    // no trae las operaciones: la línea sale con el saldo total, sin cuota.
    let cuotaEstimada = 0;
    let saldoSinCuota = 0;
    let saldoHipotecarioSinPlazo = 0;
    let conCuota = 0;
    for (const o of operaciones) {
      const saldo = numero(o.saldo) as number;
      // El hipotecario se estima como lo informa Equifax (el saldo llevado a hoy al 9,0%); sin fecha de fin, o sin lo que
      // pide la regla, queda con el factor hipotecario como antes.
      if (o.tipo === "hipotecario") {
        const h = cuotaHipotecariaComoEquifax(o, hoy);
        if (h === null) saldoHipotecarioSinPlazo += saldo;
        else {
          cuotaEstimada += h.cuota;
          conCuota++;
        }
        continue;
      }
      // El quirografario con el saldo de la fuente de préstamos se estima como lo informa Equifax; el de la base interna y el que no trae fecha de fin
      // siguen como antes (la anualidad al 6,5% con el plazo que queda, o el factor por tramo).
      if (o.tipo === "quirografario") {
        const q = cuotaQuirografariaComoEquifax(o, hoy);
        if (q !== null) {
          if (q.cuota > 0) {
            cuotaEstimada += q.cuota;
            conCuota++;
          }
          continue;
        }
      }
      const tasa = o.tipo === "quirografario" ? TASA_ANUAL_BIESS.quirografario : null;
      const meses = mesesHasta(o.fechaFin, hoy);
      if (tasa === null || meses === null) saldoSinCuota += saldo;
      else {
        cuotaEstimada += cuotaPorAnualidad(saldo, tasa, meses);
        conCuota++;
      }
    }
    if (operaciones.length === 0) {
      sinCuota("Préstamo del IESS o BIESS", numero(bancario.saldoPrestamosIessBiess), "Proveedor_Info_1");
    } else {
      if (conCuota > 0) {
        obligaciones.push({ concepto: "Préstamo del IESS o BIESS (cuota estimada)", montoMensual: Math.round(cuotaEstimada * 100) / 100, origen: "Proveedor_Info_1", estimada: true, metodoDeEstimacion: "anualidad" });
      }
      // Sin fecha de fin no hay anualidad: el factor hipotecario, o el del tramo de saldo si no es hipotecario.
      if (saldoHipotecarioSinPlazo > 0) sinCuota("Préstamo del IESS o BIESS", Math.round(saldoHipotecarioSinPlazo * 100) / 100, "Proveedor_Info_1", "Préstamo hipotecario del IESS o BIESS sin fecha de fin", { hipotecario: true });
      if (saldoSinCuota > 0) sinCuota("Préstamo del IESS o BIESS", Math.round(saldoSinCuota * 100) / 100, "Proveedor_Info_1", "Préstamo del IESS o BIESS sin fecha de fin");
    }
  }

  const pension = numero(comoObjeto(perfil?.riesgoJudicialCivil)?.valorMensualPensiones);
  if (pension !== null && pension > 0) obligaciones.push({ concepto: "Pensión alimenticia que paga", montoMensual: pension, origen: "Función Judicial" });

  return { ingresos, obligaciones, deudasSinCuota, fuenteDeLasCuotas: titular ? "equifax" : "proveedor_info_1", corteIess, fuentesSinConsultar, ingresosSinConsultar };
}

// ---------------------------------------------------------------------------
// La capacidad por peldaño de la escalera del ingreso (F10, docs/escalera-del-ingreso.md, 3)
// ---------------------------------------------------------------------------
//
// Cada peldaño con monto se mide por separado (evaluarCapacidad() una vez por peldaño), nunca sumados, y el
// veredicto sale del más fuerte con el que alcanza. Desde capacidad-v9 es la capacidad de pago.

/** Lo que el estándar de la institución acepta de cada peldaño (PROPUESTA sin medir: docs/estandar-de-la-institucion.md, 3.1). */
export interface FraccionesAceptadas {
  verificado_por_un_tercero: number;
  verificado_con_documento: number;
  cota_por_credito_otorgado: number;
  /** Sin buró el estándar acepta 0%: no sostiene (D6). */
  minimo_certificado: number;
  declarado_coherente: number;
  declarado_sin_respaldo: number;
  /**
   * En el 4 compuesto del dependiente con RUC activo, lo que se acepta del ADICIONAL (el sueldo cuenta entero). Aparte del
   * `minimo_certificado` del independiente, para que una institución acepte uno sin el otro. Base 75% (negocio, 2026-11-29): quien tiene el
   * adicional queda en 0,76 de su total y el 17,8% de todos, sobrestimado en más de 20% (propuesta del adicional, 9.4).
   */
  adicional_del_dependiente: number;
}
export const FRACCIONES_ACEPTADAS: FraccionesAceptadas = {
  verificado_por_un_tercero: 1,
  verificado_con_documento: 1,
  cota_por_credito_otorgado: 1,
  minimo_certificado: 0,
  declarado_coherente: 0.7,
  declarado_sin_respaldo: 0,
  adicional_del_dependiente: 0.75,
};

export interface EntradaDeEscalera {
  datos: Pick<DatosDeCapacidad, "obligaciones" | "deudasSinCuota" | "fuentesSinConsultar" | "ingresosSinConsultar">;
  ingreso: IngresoDelPerfil;
  condiciones: PedidoDeSimulacion;
  parametros?: Partial<ParametrosCapacidad>;
  fracciones?: Partial<FraccionesAceptadas>;
  /**
   * El estándar de la institución (F14): de ahí salen la carga, el margen, el aporte personal, la carga extendida y lo que se
   * acepta de cada peldaño. Tiene que haber pasado por `validarEstandar()`: con uno que no pasó, lanza. Lo que se pase suelto
   * en `parametros`, `fracciones` y `cargaExtendida` manda sobre el estándar. Sin estándar, las constantes de siempre.
   */
  estandar?: EstandarDeLaInstitucion;
  /** La carga extendida del estándar: sólo con evidencia verificada (peldaños 1 y 2) y si la institución la habilita. */
  cargaExtendida?: { habilitada: boolean; hasta: number };
  limites?: LimitesDelCredito;
  /** Cuánto menos ingreso probar. Por omisión 10% y 20%. */
  sensibilidades?: number[];
}

export interface ResultadoDeEscalera {
  version: typeof CAPACIDAD_VERSION;
  /** alcanza/justo/extendida/no_alcanza, o `sin_medir` si ningún peldaño habilitado tiene monto. */
  veredicto: "alcanza" | "justo" | "extendida" | "no_alcanza" | "sin_medir";
  /** Como `Capacidad.cumple`: null sin medir, que no es un rechazo. */
  cumple: boolean | null;
  cuotaNueva: number;
  obligacionesActuales: number;
  obligacionesIncompletas: boolean;
  /**
   * Las cifras de la cuenta con el peldaño que sostiene o, si ninguno alcanza, el más fuerte con monto, con la forma de
   * siempre (lo guardado con capacidad-v7 se lee igual). `ingresoNeto` es lo que se acepta del peldaño.
   */
  capacidad: Capacidad;
  ingreso: IngresoDeLaRespuesta;
}

// El 4 compuesto del dependiente con RUC activo (`esPeldanoCompuesto()` de la escalera, que importa valores de este módulo: acá sólo tipos).
const esPeldanoCompuesto = (p: PeldanoDelIngreso) => p.numero === 4 && p.componentes.some((c) => c.clave === "adicional_estimado");

export function evaluarEscalera(e: EntradaDeEscalera): ResultadoDeEscalera {
  const lectura = e.estandar ? lecturaDeLaEscalera(e.estandar) : null;
  // Con estándar, `medir()` y `ingresoNecesario` usan sus parámetros; sin él, los que vengan o los de siempre.
  const parametrosDeLaMedicion = lectura ? { ...lectura.parametros, ...e.parametros } : e.parametros;
  const parametros = parametrosValidos(parametrosDeLaMedicion);
  const fracciones = { ...FRACCIONES_ACEPTADAS, ...lectura?.fracciones, ...e.fracciones };
  const limites = e.limites ?? PRODUCTO_CONSUMO.limites;
  const extendida = e.cargaExtendida ?? lectura?.cargaExtendida ?? { habilitada: false, hasta: 0.5 };
  const simulacion = simularCredito(e.condiciones, limites);
  if (!simulacion.ok) throw new RangeError(`Las condiciones del crédito no son válidas: ${simulacion.errores.join(" ")}`);
  const cuotaNueva = simulacion.simulacion.cuotaPrimerMes;
  const { monto: _monto, ...sinMonto } = e.condiciones;
  const alPlazo = (cuotaMaxima: number) => montoMaximoParaCuota(cuotaMaxima, sinMonto, limites);
  const ingreso = e.ingreso;

  // La capacidad de hoy con UN ingreso, en centavos y sin descontar nada: el neto ya viene hecho.
  const medir = (ingresoC: number, concepto: string, puedeSerExtendida: boolean) => {
    const c = evaluarCapacidad({
      ingresos: ingresoC > 0 ? [{ concepto, montoMensual: dolares(ingresoC), tipo: "aporte_propio", origen: "Escalera" }] : [],
      obligaciones: e.datos.obligaciones,
      deudasSinCuota: e.datos.deudasSinCuota,
      fuentesSinConsultar: e.datos.fuentesSinConsultar,
      ingresosSinConsultar: e.datos.ingresosSinConsultar,
      cuotaNueva,
      parametros: parametrosDeLaMedicion,
    });
    let veredicto: VeredictoDelPeldano = c.veredicto === "sin_ingreso" ? "no_sostiene" : c.veredicto;
    if (veredicto === "no_alcanza" && puedeSerExtendida && extendida.habilitada) {
      const totalC = centavos(c.obligacionesActuales) + centavos(c.cuotaNueva);
      if (totalC <= Math.floor((centavos(c.ingresoNeto) * Math.round(extendida.hasta * 1e9)) / 1e9 + 1e-6)) veredicto = "extendida";
    }
    return { capacidad: c, veredicto };
  };

  const peldano = (n: number): PeldanoDelIngreso => ingreso.peldanos[n - 1];
  const hayVerificado = peldano(1).estado === "con_monto" || peldano(2).estado === "con_monto";

  // Cada peldaño con monto, con su fracción y el ingreso con que se mide.
  const filas: Array<{ p: PeldanoDelIngreso; fraccion: number; habilitado: boolean; ingresoAceptadoC: number | null; res: ReturnType<typeof medir> | null; componentes?: CapacidadDelPeldano["componentes"] }> = [];
  for (const p of ingreso.peldanos) {
    if (p.numero === 6 || p.estado !== "con_monto") continue;
    if (esPeldanoCompuesto(p)) {
      // El 4 compuesto: el sueldo neto entero y el adicional con su fracción, dentro del mismo peldaño. Con la fracción en 0 no sostiene:
      // daría el mismo ingreso que el 1, que ya se midió.
      const fraccion = fracciones.adicional_del_dependiente;
      const componentes = p.componentes.map((c) => {
        const f = c.clave === "adicional_estimado" ? fraccion : 1;
        return { clave: c.clave, montoMensual: c.montoMensual, fraccionAceptada: f, aceptadoC: Math.round(centavos(c.montoMensual) * f) };
      });
      const adicionalC = componentes.filter((c) => c.clave === "adicional_estimado").reduce((a, c) => a + c.aceptadoC, 0);
      const ingresoAceptadoC = componentes.reduce((a, c) => a + c.aceptadoC, 0);
      filas.push({
        p, fraccion, habilitado: adicionalC > 0, ingresoAceptadoC, res: medir(ingresoAceptadoC, p.peldano, false),
        componentes: componentes.map(({ aceptadoC, ...c }) => ({ ...c, ingresoAceptado: dolares(aceptadoC) })),
      });
      continue;
    }
    const fraccion = p.numero === 5
      ? (p.coherencia === "coherente" ? fracciones.declarado_coherente : fracciones.declarado_sin_respaldo)
      : fracciones[p.peldano as keyof FraccionesAceptadas];
    // En el 3 es el máximo de las cotas que crean espacio: null si sólo hay la cota por cuotas.
    const base = p.ingresoNeto;
    const ingresoAceptadoC = base === null ? null : Math.round(centavos(base) * fraccion);
    // 1, 2 y 3 siempre; el 4 si el estándar le acepta más que 0; el 5 sólo sin un verificado.
    const habilitado = ingresoAceptadoC !== null && ingresoAceptadoC > 0 && (p.numero !== 5 || !hayVerificado);
    filas.push({ p, fraccion, habilitado, ingresoAceptadoC, res: ingresoAceptadoC === null ? null : medir(ingresoAceptadoC, p.peldano, p.numero <= 2) });
  }

  const escalera: CapacidadDelPeldano[] = filas.map((f) => {
    const sostiene = f.habilitado && f.res !== null;
    return {
      numero: f.p.numero as CapacidadDelPeldano["numero"],
      peldano: f.p.peldano,
      fraccionAceptada: f.fraccion,
      ingresoAceptado: f.ingresoAceptadoC === null ? null : dolares(f.ingresoAceptadoC),
      veredicto: sostiene ? f.res!.veredicto : "no_sostiene",
      cargaConElCredito: sostiene ? f.res!.capacidad.cargaConElCredito : null,
      cuotaMaximaAdmisible: sostiene ? f.res!.capacidad.cuotaMaximaAdmisible : null,
      montoMaximoAlPlazo: sostiene ? alPlazo(f.res!.capacidad.cuotaMaximaAdmisible) : null,
      hipotetico: false,
      ...(f.componentes ? { componentes: f.componentes } : {}),
    };
  });

  const habilitadas = filas.filter((f) => f.habilitado && f.res !== null);
  const quienSostiene = habilitadas.find((f) => ["alcanza", "justo", "extendida"].includes(f.res!.veredicto)) ?? null;
  const quienDecide = quienSostiene ?? habilitadas[0] ?? null;
  // Cuando ninguno alcanza, la oferta sale del que da más monto, diciendo cuál (negocio, 2026-12-22): con las mismas obligaciones y
  // la misma carga, el de mayor ingreso aceptado. Las cifras de la cuenta siguen siendo las del más fuerte.
  const quienOfrece = quienSostiene ?? habilitadas.reduce<typeof habilitadas[number] | null>((a, f) => (a === null || (f.ingresoAceptadoC as number) > (a.ingresoAceptadoC as number) ? f : a), null);
  const veredicto: ResultadoDeEscalera["veredicto"] = quienSostiene
    ? (quienSostiene.res!.veredicto as "alcanza" | "justo" | "extendida")
    : quienDecide ? "no_alcanza" : "sin_medir";

  // Obligaciones y cuota, iguales para todos los peldaños.
  const obligacionesC = centavos(evaluarCapacidad({ ingresos: [], obligaciones: e.datos.obligaciones, deudasSinCuota: [], cuotaNueva: 0 }).obligacionesActuales);
  const cuotaC = centavos(cuotaNueva);
  const ingresoNecesario = parametros.cargaMaxima > 0 ? Math.ceil((obligacionesC + cuotaC) / parametros.cargaMaxima - 1e-6) / 100 : null;

  // ---- la mejora: el 2 hipotético con lo declarado (o el mínimo certificado) como si se documentara ----
  const documento = DOCUMENTO_POR_TIPO[ingreso.tipoDePersona];
  const sinDocumento = peldano(2).estado !== "con_monto";
  const montoSinDocumento = Math.max(
    peldano(5).estado === "con_monto" ? centavos(peldano(5).montoMensual as number) : 0,
    peldano(4).estado === "con_monto" ? centavos(peldano(4).montoMensual as number) : 0,
  );
  // Contra lo que ya se ofrece: un documento que prueba menos no mejora nada.
  const ingresoDeReferenciaC = quienOfrece?.ingresoAceptadoC ?? 0;
  let mejora: IngresoDeLaRespuesta["mejora"] = null;
  if (sinDocumento && montoSinDocumento > ingresoDeReferenciaC) {
    const h = medir(montoSinDocumento, "verificado_con_documento", true);
    const monto = alPlazo(h.capacidad.cuotaMaximaAdmisible);
    escalera.push({
      numero: 2, peldano: "verificado_con_documento", fraccionAceptada: fracciones.verificado_con_documento, ingresoAceptado: dolares(montoSinDocumento),
      veredicto: h.veredicto, cargaConElCredito: h.capacidad.cargaConElCredito, cuotaMaximaAdmisible: h.capacidad.cuotaMaximaAdmisible, montoMaximoAlPlazo: monto, hipotetico: true,
    });
    mejora = { peldano: "verificado_con_documento", evidencia: documento.evidencia, montoMaximoAlPlazo: monto };
  }

  // ---- la oferta y la sensibilidad, sobre el peldaño que sostiene o, si ninguno, el que da más monto ----
  let oferta: OfertaDeLaEscalera | null = null;
  const sensibilidad: SensibilidadDelIngreso[] = [];
  if (quienOfrece) {
    const c = quienOfrece.res!.capacidad;
    const topeC = centavos(c.cuotaMaximaAdmisible);
    // El plazo más corto con que el monto PEDIDO cabe en la cuota tope: la cuota baja al alargar el plazo.
    const cabe = (plazo: number) => {
      const r = simularCredito({ ...e.condiciones, plazoMeses: plazo }, limites);
      return r.ok && centavos(r.simulacion.cuotaPrimerMes) <= topeC;
    };
    let plazoMinimoMeses: number | null = null;
    if (topeC > 0 && cabe(limites.plazoMaximoMeses)) {
      let bajo = limites.plazoMinimoMeses - 1;
      let alto = limites.plazoMaximoMeses;
      while (alto - bajo > 1) {
        const medio = Math.floor((bajo + alto) / 2);
        if (cabe(medio)) alto = medio;
        else bajo = medio;
      }
      plazoMinimoMeses = alto;
    }
    oferta = { peldano: quienOfrece.p.peldano, ingresoAceptado: dolares(quienOfrece.ingresoAceptadoC as number), cuotaTope: c.cuotaMaximaAdmisible, montoMaximoAlPlazo: alPlazo(c.cuotaMaximaAdmisible), plazoMinimoMeses };
    for (const menos of e.sensibilidades ?? [0.1, 0.2]) {
      const ingresoC = Math.round((quienOfrece.ingresoAceptadoC as number) * (1 - menos));
      const m = medir(ingresoC, quienOfrece.p.peldano, quienOfrece.p.numero <= 2);
      sensibilidad.push({
        menosIngreso: menos, ingresoAceptado: dolares(ingresoC), veredicto: m.veredicto, cargaConElCredito: m.capacidad.cargaConElCredito,
        cuotaMaximaAdmisible: m.capacidad.cuotaMaximaAdmisible, montoMaximoAlPlazo: alPlazo(m.capacidad.cuotaMaximaAdmisible),
      });
    }
  }

  // ---- la capacidad máxima (negocio, 2026-11-22): el mayor ingreso entre los peldaños con monto, informativa ----
  let capacidadMaxima: CapacidadMaximaInformativa | null = null;
  {
    const candidatos: Array<{ n: number; p: PeldanoDelIngreso; clave: ClaveDeComponente; montoC: number }> = [];
    for (const p of ingreso.peldanos) {
      if (p.numero === 6 || p.estado !== "con_monto") continue;
      // El 3 cuenta por lo que prueba, aunque la cota por cuotas no cree espacio; el 1, por el neto; el resto, por su monto.
      // El 4 cuenta por la estimación central (negocio, 2026-11-22): es un escenario informativo, el peldaño sigue siendo el mínimo certificado.
      let monto = p.numero === 1 ? p.ingresoNeto : p.montoMensual;
      if (p.numero === 4 && ingreso.estimacionCentral !== null && ingreso.estimacionCentral > (monto ?? 0)) monto = ingreso.estimacionCentral;
      if (monto === null || monto <= 0) continue;
      const componente = p.componentes.reduce((a, x) => (x.montoMensual > a.montoMensual ? x : a), p.componentes[0]);
      // En el 4 compuesto el sueldo suele ser el componente mayor, pero lo que este peldaño suma sobre el 1 es el adicional.
      const clave = esPeldanoCompuesto(p) ? "adicional_estimado" : (componente?.clave ?? "declarado");
      candidatos.push({ n: p.numero, p, clave, montoC: centavos(monto) });
    }
    const mayor = candidatos.reduce<typeof candidatos[number] | null>((a, x) => (a === null || x.montoC > a.montoC ? x : a), null);
    if (mayor) {
      const m = medir(mayor.montoC, mayor.p.peldano, false);
      const monto = alPlazo(m.capacidad.cuotaMaximaAdmisible);
      const avisos = ["Informativa: no sostiene el cálculo ni cambia el veredicto."];
      if (mayor.n >= 4) avisos.push("El mayor ingreso no está verificado.");
      if (mayor.n === 4 && ingreso.estimacionCentral !== null) avisos.push("Con la estimación central del predictor.");
      capacidadMaxima = {
        informativa: true,
        peldano: mayor.p.peldano,
        componente: mayor.clave,
        ingreso: dolares(mayor.montoC),
        // Acá no se mide con la carga extendida: es un escenario informativo, no lo que se ofrece.
        veredicto: m.capacidad.veredicto === "alcanza" || m.capacidad.veredicto === "justo" ? m.capacidad.veredicto : "no_alcanza",
        cargaConElCredito: m.capacidad.cargaConElCredito,
        cuotaMaximaAdmisible: m.capacidad.cuotaMaximaAdmisible,
        montoMaximoAlPlazo: monto,
        mejoraDelMontoMaximo: monto === null ? null : monto - (oferta?.montoMaximoAlPlazo ?? 0),
        avisos,
      };
    }
  }

  // ---- la frase (V8) ----
  // En el 3, la cota que da el espacio: la mayor de las que lo crean (lo que paga al día con el margen, la renta o el aporte).
  const queDaEspacio = (p: PeldanoDelIngreso) => p.componentes.filter((c) => c.creaEspacio).reduce<PeldanoDelIngreso["componentes"][number] | null>((a, c) => (a === null || c.montoMensual > a.montoMensual ? c : a), null);
  let explicacion: string;
  if (quienSostiene) {
    const ing = dolares(quienSostiene.ingresoAceptadoC as number);
    const n = quienSostiene.p.numero;
    if (n === 1) explicacion = fraseDelSueldo(quienSostiene.p.ingresoNeto as number);
    else if (n === 2) explicacion = fraseDelDocumento(ing);
    else if (n === 3) {
      const c = queDaEspacio(quienSostiene.p)!;
      explicacion = c.clave === "cuotas_al_dia_con_margen"
        ? fraseDeLoQuePaga(c.loQuePaga as number, c.margen as number)
        : c.clave === "impuesto_a_la_renta" ? fraseDeLaRenta(c.aFecha as string, c.montoMensual) : fraseDelAporte(c.montoMensual);
    } else if (n === 4 && quienSostiene.componentes) explicacion = FRASE_DEL_COMPUESTO;
    else if (n === 4) explicacion = fraseDelMinimo(ing);
    else explicacion = fraseDelDeclarado(quienSostiene.p.montoMensual as number, quienSostiene.fraccion);
    if (veredicto === "extendida") explicacion = `${explicacion} ${CON_LA_CARGA_EXTENDIDA}`;
  } else if (peldano(1).motivo === "pension_sin_monto" && !quienDecide) {
    explicacion = FRASE_PENSION_SIN_MONTO;
  } else if (quienDecide) {
    const deLoDeclarado = peldano(5).estado === "con_monto" && centavos(peldano(5).montoMensual as number) === montoSinDocumento;
    explicacion = fraseNoAlcanza(ingresoNecesario, mejora ? { montoMaximo: mejora.montoMaximoAlPlazo, deLoDeclarado } : null);
  } else {
    explicacion = fraseSinMedir(ingresoNecesario);
  }

  // ---- las cifras de la cuenta con el peldaño que decide ----
  const base = quienDecide?.res!.capacidad ?? medir(0, "Sin ingreso", false).capacidad;
  const aceptadoC = quienDecide?.ingresoAceptadoC ?? 0;
  const aportePersonalC = quienDecide?.p.numero === 1 ? Math.round(centavos(quienDecide.p.aportePersonal) * quienDecide.fraccion) : 0;
  const delTres = quienDecide?.p.numero === 3 ? queDaEspacio(quienDecide.p) : null;
  const ingresoDeclarado = quienDecide?.p.numero === 5;
  const ingresoSoloSbu = delTres?.clave === "aporte_propio" && delTres.avisos.includes("ingreso_minimo_sbu");
  const avisos = [...base.avisos];
  // Un declarado sin respaldo no sostiene: decir que no hay un ingreso declarado sería falso.
  if (!quienDecide && peldano(5).estado === "con_monto") {
    const i = avisos.indexOf(AVISO_SIN_INGRESO);
    if (i >= 0) avisos.splice(i, 1, AVISO_DECLARADO_SIN_RESPALDO);
    else avisos.push(AVISO_DECLARADO_SIN_RESPALDO);
  }
  if (delTres?.avisos.includes("cuota_de_bancos_estimada")) avisos.push(AVISO_CUOTA_DE_BANCOS_ESTIMADA);
  if (ingresoDeclarado) avisos.push(AVISO_INGRESO_DECLARADO);
  if (ingresoSoloSbu) avisos.push(AVISO_SOLO_SBU);
  const cumple = veredicto === "sin_medir" ? null : veredicto !== "no_alcanza";

  return {
    version: CAPACIDAD_VERSION,
    veredicto,
    cumple,
    cuotaNueva: dolares(cuotaC),
    obligacionesActuales: dolares(obligacionesC),
    obligacionesIncompletas: base.obligacionesIncompletas,
    capacidad: {
      ...base,
      veredicto: veredicto === "sin_medir" ? "sin_ingreso" : veredicto,
      cumple,
      ingresoReportado: dolares(aceptadoC + aportePersonalC),
      aportePersonal: dolares(aportePersonalC),
      ingresoNeto: dolares(aceptadoC),
      ingresoDeclarado,
      ingresoSoloSbu,
      avisos,
    },
    ingreso: {
      version: ingreso.version,
      tipoDePersona: ingreso.tipoDePersona,
      conBuro: ingreso.conBuro,
      sostieneElCalculo: quienSostiene
        ? { numero: quienSostiene.p.numero as 1 | 2 | 3 | 4 | 5, peldano: quienSostiene.p.peldano, ingresoAceptado: dolares(quienSostiene.ingresoAceptadoC as number), veredicto: veredicto as "alcanza" | "justo" | "extendida" }
        : null,
      escalera,
      ingresoNecesario,
      mejora,
      explicacion,
      referencia: null,
      diferencias: ingreso.diferencias,
      oferta,
      sensibilidad,
      capacidadMaxima,
    },
  };
}
