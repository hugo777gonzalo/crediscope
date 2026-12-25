// La escalera de evidencia del ingreso (docs/escalera-del-ingreso.md, F10 de la ola 3):
// qué ingreso prueba cada fuente de la persona y con qué regla, del peldaño más fuerte al
// más débil. Función pura y sin efectos: lee el perfil estandarizado como lo hace
// `datosDeCapacidad()` (paso 0 del diseño). Desde capacidad-v9 (2026-12-02) es la capacidad
// de pago: la usan el simulador, la solicitud y la API (capacidad-vigente.ts). Desde marco-v37 el
// modelo lee su resultado en los veredictos (veredictos-del-modelo-v37.ts).
//
// POR QUÉ ASÍ
//
// - Los peldaños NO se suman. Cada uno es otra lectura del mismo ingreso total, no una parte:
//   dentro de un peldaño, dos montos de la misma naturaleza (dos empleadores que reportan al
//   IESS) sí se suman; entre peldaños, nunca. La capacidad la mide `evaluarEscalera()`
//   (capacidad-de-pago.ts) con cada uno por separado.
// - La cota por cuotas (3a) es un MÍNIMO demostrado y no crea espacio: con ingreso = cuotas / 0,75
//   la carga actual ya es 75% y ninguna cuota nueva entra con una carga máxima de 40%. Sirve para
//   probar que el ingreso es mayor que el del IESS, para contrastar lo declarado y, más adelante,
//   para el reemplazo de cuota del estándar.
// - El aporte propio sobre el Ingreso Mínimo SBU vale por el SBU del año, no por lo que dice el
//   aporte, y ya no se suma al sueldo (decisión D3 del negocio, 2026-11-18): lo elige la persona,
//   no es un tercero. Para quien tiene sueldo y además aporta aparte, la capacidad baja contra la
//   de hoy; `scripts/medir-escalera.mjs` cuenta a cuántos.
// - El Ingreso declarado deja de reemplazar al sueldo del IESS (D4): es el peldaño 5 y sólo
//   sostiene si no hay un peldaño 1 ni 2 con monto.
// - Sin la fuente de los aportes no hay peldaño vacío: hay `no_medido` («no hay» no es «no se
//   pudo ver», la misma regla del perfil incompleto).
// - Todo lo que sigue sin medir va como PROPUESTA en `PARAMETROS_DE_LA_ESCALERA`: los umbrales
//   salen de aprobados que ya pasaron un filtro de ingreso (docs/escalera-del-ingreso.md, arriba).
//
// Los nombres de pantalla los decide el negocio: acá no hay textos para el analista, sólo claves
// y las frases de la sección 3.2 (propuesta) que arma `evaluarEscalera()`.

import { camposSinDato, conLosValoresDeAntes } from "./campos-sin-dato.ts";
import {
  CONCEPTOS_DE_LA_CUOTA_ESTIMADA_DE_BANCOS, type DatosDeCapacidad, type ObligacionMensual, PARAMETROS_CAPACIDAD,
  REZAGO_DEL_CORTE_DE_EQUIFAX_EN_MESES,
} from "./capacidad-de-pago.ts";
import { baseImponibleDesdeRenta } from "./base-imponible-desde-renta.ts";
import { MINIMO_PARA_ROTULAR_COMO_ESTIMADO, type RespuestaDeEstimacion } from "./estimacion-de-ingreso.ts";
import { esIngresoMinimoSbu, IMPUESTO_MINIMO_PARA_INDICIO, sbuDelAnio } from "./fuentes-ingreso.ts";
import { CALIFICACIONES_EN_ATRASO } from "./hechos/calificacion.ts";
import { APORTES_AL_IESS, textoUsd } from "./textos-de-la-capacidad.ts";

// v1 (F10, 2026-11-22): peldaños 1, 3a, 3c y 5; después la renta (3b), el predictor (4 y 6) y el 4 compuesto.
// v2 (2026-12-02): el 3a con margen (negocio, 2026-12-01, V15 a V18), los aportes sin respuesta sólo cuando no
// contestó la fuente de los aportes (hasta la v1 alcanzaba con que fallara cualquiera de las nueve del segmento,
// y a 18 personas se les tiraba un sueldo o un aporte que sí se había visto) y la renta vista aunque ellos falten.
export const ESCALERA_VERSION = "escalera-v2";

/** El 3a con margen: «al día» mira los últimos tantos meses de la historia mensual de Equifax (negocio, 2026-12-01, V17). */
export const MESES_AL_DIA = 6;

// ---------------------------------------------------------------- parámetros (propuesta)

export interface ParametrosDeLaEscalera {
  /** c de la cota por cuotas: ingreso >= cuotas al día / c. Medido 0,61 cubre 88,6% y 0,75 cubre 94,5% (D5, abierta, provisional). */
  cargaParaLaCotaPorCuotas: number;
  /** El declarado es coherente si no pasa de tantas veces el mayor monto de los peldaños 1 a 4. */
  declaradoCoherenteHastaVeces: number;
  /** 3b: el impuesto a la renta causado tiene que pasar de esto (USD) para dar una cota; debajo está la cuota fija del negocio popular. Propuesta sin medir (D9). */
  impuestoMinimoParaLaCota: number;
  /** 3b: años fiscales hacia atrás desde el año del corte del IESS (D9). */
  aniosFiscalesDeAntiguedad: number;
  /**
   * 3b con un contribuyente RIMPE (sólo con buró, que trae la clase). `true` (propuesta): se despeja con la tabla general y la base
   * queda POR DEBAJO del ingreso, así que sigue siendo cota (el impuesto del emprendedor es 1% a 2% del bruto, menor que el de la
   * tabla general para el mismo ingreso; la cuota fija del negocio popular, USD 60 o menos, no pasa el umbral). `false`: el RIMPE no da cota,
   * como dice `baseImponibleDesdeRenta()`.
   */
  rentaDelRimpeEsCota: boolean;
  /** 3a con margen (V15): lo que paga al día por (1 + margen), dividido por la carga máxima, es un ingreso que crea espacio. Fracción. */
  margenSobreLoQuePagaAlDia: number;
  /** 3a con margen sin buró (V16): la cuota de bancos estimada sobre el saldo cuenta como pagada si no hay atraso. */
  cuotaEstimadaDeBancosCuentaComoPagada: boolean;
  /** La carga con que se divide en el 3a con margen: la misma con que se mide la cuota nueva, así entra justo el margen. */
  cargaMaximaDelMargen: number;
}

export const PARAMETROS_DE_LA_ESCALERA: ParametrosDeLaEscalera = {
  cargaParaLaCotaPorCuotas: 0.75,
  declaradoCoherenteHastaVeces: 1.5,
  impuestoMinimoParaLaCota: IMPUESTO_MINIMO_PARA_INDICIO,
  aniosFiscalesDeAntiguedad: 2,
  rentaDelRimpeEsCota: true,
  // Los de la plantilla Base (estandar/plantillas.ts); estandar.test.ts prueba que son los mismos.
  margenSobreLoQuePagaAlDia: 0.2,
  cuotaEstimadaDeBancosCuentaComoPagada: true,
  cargaMaximaDelMargen: PARAMETROS_CAPACIDAD.cargaMaxima,
};

// ---------------------------------------------------------------- tipos (sección 2 del diseño)

export type Peldano =
  | "verificado_por_un_tercero" // 1
  | "verificado_con_documento" // 2
  | "cota_por_credito_otorgado" // 3
  | "minimo_certificado" // 4
  | "declarado" // 5
  | "referencia_del_tipo_de_persona"; // 6

export type EstadoDelPeldano =
  | "con_monto"
  | "sin_monto" // la fuente confirma la fuente de ingreso pero no el monto (pensión), o no hay nada que contar
  | "no_aplica" // no corresponde a este tipo de persona
  | "no_medido"; // la fuente no contestó o no está construida: no es «no hay»

export type TipoDePersona =
  | "dependiente"
  | "dependiente_con_ingreso_extra"
  | "independiente_formal"
  | "independiente_semiformal"
  | "independiente_poco_formal"
  | "independiente_ruc_activo_no_obligado" // sin buró no se separa semiformal de poco formal
  | "rentista"
  | "pensionista"
  | "informal"
  | "sin_clasificar";

export type ClaveDeComponente =
  | "sueldo_iess"
  | "documento"
  | "cuotas_al_dia"
  /** Lo que paga al día con el margen del estándar (3a con margen, V15): crea espacio. */
  | "cuotas_al_dia_con_margen"
  | "impuesto_a_la_renta"
  | "aporte_propio"
  | "cupo_de_tarjetas"
  | "predictor"
  /** El adicional estimado del dependiente con RUC activo: sólo dentro del peldaño 4 compuesto, junto al sueldo neto. */
  | "adicional_estimado"
  | "declarado"
  | "referencia";

export interface ComponenteDelPeldano {
  clave: ClaveDeComponente;
  montoMensual: number;
  /** Cómo se llegó al monto: «sueldo_neto_del_aporte_personal», «cuotas_al_dia/0.75», «sbu_del_anio»... */
  regla: string;
  creaEspacio: boolean;
  /** Corte del IESS, año fiscal o fecha del documento. */
  aFecha: string | null;
  /** Códigos de la capa de hechos que lo sostienen (todavía vacío: el adaptador lee el perfil). */
  hechos: string[];
  avisos: string[];
  /** Sólo en el 3a con margen: lo que paga al día (USD por mes) y el margen (fracción) con que se llegó al monto. */
  loQuePaga?: number;
  margen?: number;
}

export interface PeldanoDelIngreso {
  numero: 1 | 2 | 3 | 4 | 5 | 6;
  peldano: Peldano;
  estado: EstadoDelPeldano;
  /** Con estado distinto de con_monto: por qué. Con monto en el 3, los avisos de lo que no se armó (la cota por cuotas con mora o sin medir). */
  motivo: string | null;
  /** 3 y 4: un mínimo, no el ingreso. */
  esCota: boolean;
  /** Lo que dice la evidencia (bruto; en el 3, el máximo de las cotas). */
  montoMensual: number | null;
  /** En el 3, el máximo de las cotas que crean espacio; en el resto, el monto. */
  montoQueCreaEspacio: number | null;
  /** Sólo en el 1. */
  aportePersonal: number;
  /** montoQueCreaEspacio menos el aporte personal. */
  ingresoNeto: number | null;
  /** Sólo en el 5: si lo declarado se puede comparar con la evidencia más fuerte (0,7 con el estándar) o queda sin respaldo. */
  coherencia?: "coherente" | "sin_respaldo";
  /**
   * Sólo en el 3, y sólo cuando la renta (3b) prueba más que el sueldo neto del IESS (peldaño 1): si las cuotas al día (3a) también lo superan,
   * la renta está corroborada; en cualquier otro caso (cota por debajo, sin cuotas, con mora o sin buró) queda sin corroborar. Es un rótulo:
   * no cambia el cálculo, la renta sigue sosteniendo (negocio, 2026-11-22). «Sin corroborar» no quiere decir dudoso.
   */
  corroboracionDeLaRenta?: CorroboracionDeLaRenta;
  componentes: ComponenteDelPeldano[];
}

export type CorroboracionDeLaRenta = "corroborada_por_sus_cuotas" | "sin_corroborar";

/** Lo que se lee en pantalla (negocio, 2026-11-22): sólo el rótulo, sin nota ni ayuda. */
export const ROTULO_DE_LA_CORROBORACION: Record<CorroboracionDeLaRenta, string> = {
  corroborada_por_sus_cuotas: "Corroborada por sus cuotas",
  sin_corroborar: "Sin corroborar",
};

export interface DiferenciaDelIngreso {
  clave:
    | "declarado_supera_lo_verificado"
    | "declarado_incoherente" // pasa de 1,5 veces el mayor de 1 a 4
    | "declarado_menor_que_la_cota"
    | "cota_supera_lo_verificado"; // la cota prueba más que el IESS o el aporte propio
  detalle: string;
  montos: Record<string, number>;
}

/** En el perfil: la evidencia de la persona, sin solicitud ni estándar. */
export interface IngresoDelPerfil {
  version: typeof ESCALERA_VERSION;
  tipoDePersona: TipoDePersona;
  conBuro: boolean;
  /** Siempre los seis, en orden. */
  peldanos: PeldanoDelIngreso[];
  /** Para el reemplazo de cuota del estándar. Queda null: el perfil no guarda la cuota de cada operación. */
  mayorCuotaAlDia: number | null;
  diferencias: DiferenciaDelIngreso[];
  /**
   * La estimación central del predictor (USD por mes), sólo cuando el 4 tiene monto (el mínimo pasa de USD 1.000). Es lo que usa la
   * capacidad máxima informativa (negocio, 2026-11-22); el peldaño 4 sigue siendo el mínimo certificado y la central nunca sostiene.
   */
  estimacionCentral: number | null;
}

export type VeredictoDelPeldano = "alcanza" | "justo" | "extendida" | "no_alcanza" | "no_sostiene";

export interface CapacidadDelPeldano {
  numero: 1 | 2 | 3 | 4 | 5;
  peldano: Peldano;
  fraccionAceptada: number;
  /** ingresoNeto × fracción, en dólares. null: el peldaño no tiene con qué crear espacio. */
  ingresoAceptado: number | null;
  veredicto: VeredictoDelPeldano;
  cargaConElCredito: number | null;
  cuotaMaximaAdmisible: number | null;
  montoMaximoAlPlazo: number | null;
  /** El 2 calculado con lo declarado (o el mínimo certificado) como si se documentara. */
  hipotetico: boolean;
  /**
   * Sólo en el 4 compuesto: cuánto se acepta de cada componente. El sueldo, entero; el adicional, con la fracción del estándar
   * (`fraccionAceptada` del peldaño es la del adicional).
   */
  componentes?: Array<{ clave: ClaveDeComponente; montoMensual: number; fraccionAceptada: number; ingresoAceptado: number }>;
}

export interface OfertaDeLaEscalera {
  /** El peldaño con que se calcula: el que sostiene o, si ninguno alcanza, el más fuerte con monto. */
  peldano: Peldano;
  ingresoAceptado: number;
  /** La cuota más alta que entra, en dólares. */
  cuotaTope: number;
  /** El monto más alto que cabe en la cuota tope al plazo pedido. */
  montoMaximoAlPlazo: number | null;
  /** El plazo más corto, dentro de los límites del producto, con que el monto PEDIDO cabe en la cuota tope. null: ni al plazo máximo. */
  plazoMinimoMeses: number | null;
}

export interface SensibilidadDelIngreso {
  /** 0,10 y 0,20: cuánto menos ingreso. */
  menosIngreso: number;
  ingresoAceptado: number;
  veredicto: VeredictoDelPeldano;
  cargaConElCredito: number | null;
  cuotaMaximaAdmisible: number;
  montoMaximoAlPlazo: number | null;
}

/** Escenario informativo (negocio, 2026-11-22): nunca sostiene el cálculo ni cambia el veredicto. */
export interface CapacidadMaximaInformativa {
  informativa: true;
  /** El peldaño con el mayor ingreso (el 3 cuenta por lo que prueba, aunque no cree espacio). */
  peldano: Peldano;
  componente: ClaveDeComponente;
  /** El mayor ingreso entre los peldaños con monto, al 100%, sin fracción del estándar. */
  ingreso: number;
  veredicto: "alcanza" | "justo" | "no_alcanza";
  cargaConElCredito: number | null;
  cuotaMaximaAdmisible: number;
  montoMaximoAlPlazo: number | null;
  /** Cuánto sube el monto máximo contra el del peldaño que sostiene (o el de la oferta). null sin con qué comparar. */
  mejoraDelMontoMaximo: number | null;
  avisos: string[];
}

export interface IngresoDeLaRespuesta {
  version: typeof ESCALERA_VERSION;
  tipoDePersona: TipoDePersona;
  conBuro: boolean;
  sostieneElCalculo: {
    numero: 1 | 2 | 3 | 4 | 5;
    peldano: Peldano;
    ingresoAceptado: number;
    veredicto: "alcanza" | "justo" | "extendida";
  } | null;
  /** Los peldaños con monto, en orden, y al final el 2 hipotético si hay mejora. */
  escalera: CapacidadDelPeldano[];
  /** (cuotas actuales + cuota nueva) / carga máxima. */
  ingresoNecesario: number | null;
  mejora: {
    peldano: Peldano;
    evidencia: string;
    montoMaximoAlPlazo: number | null;
  } | null;
  explicacion: string;
  referencia: { tipoDePersona: TipoDePersona; valorCentral: number; rotulo: string } | null;
  diferencias: DiferenciaDelIngreso[];
  oferta: OfertaDeLaEscalera | null;
  sensibilidad: SensibilidadDelIngreso[];
  capacidadMaxima: CapacidadMaximaInformativa | null;
}

// ---------------------------------------------------------------- lectura del perfil

type AnyRecord = Record<string, unknown>;
const comoObjeto = (v: unknown): AnyRecord | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as AnyRecord) : null);
const numero = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const centavos = (n: number) => Math.round(n * 100);
const dolares = (c: number) => c / 100;

export interface OpcionesDelIngreso {
  /** El Ingreso declarado de la solicitud, sin verificar. null o sin decir: la persona no declaró nada. */
  ingresoDeclarado?: number | null;
  /**
   * La respuesta de `armarEstimacion()` de la persona (F11): de ahí sale el peldaño 4 (el mínimo certificado) o, si no pasa de USD 1.000,
   * el 6. Sin decirla, el 4 queda `no_medido` («predictor sin conectar»).
   */
  estimacion?: RespuestaDeEstimacion | null;
  /** La estructura de Equifax vigente: con ella se separan semiformal y poco formal. */
  estructuraEquifax?: AnyRecord | null;
  parametros?: Partial<ParametrosDeLaEscalera>;
  /** El aporte personal al IESS; por omisión el de la capacidad de pago. */
  aportePersonalIess?: number;
}

const SEGMENTOS_DE_SUELDO = new Set(["publico", "diplomatico", "dependiente_privado", "empleo_domestico"]);
const SEGMENTOS_DE_PENSION = new Set(["jubilado", "jubilado_con_ingreso_adicional"]);

/** El tipo de persona con lo que trae Proveedor_Info_1 (y, con buró, la clase de contribuyente). Propuesta: ver la sección 4 del diseño. */
export function tipoDePersona(perfilGuardado: AnyRecord | null, conBuro: boolean, estructuraEquifax: AnyRecord | null = null): TipoDePersona {
  const p = conLosValoresDeAntes(perfilGuardado);
  const fuentes = comoObjeto(p?.fuentesIngreso);
  const segmento = typeof fuentes?.segmento === "string" ? fuentes.segmento : null;
  const laboral = comoObjeto(p?.laboral);
  const rucActivo = laboral?.tieneRucActivo === true;
  const obligado = laboral?.obligadoALlevarContabilidadRuc === true;
  const hayAportePropio = (Array.isArray(fuentes?.fuentes) ? (fuentes!.fuentes as unknown[]) : []).some((x) => {
    const f = comoObjeto(x);
    return f !== null && f.vigenteAlCorte !== false && (f.evidencia === "autodeclarada_sobre_minimo" || f.evidencia === "autodeclarada_en_minimo");
  });
  const nomina = (Array.isArray(fuentes?.senalesDeEscala) ? (fuentes!.senalesDeEscala as unknown[]) : [])
    .map(comoObjeto)
    .find((s) => s?.senal === "nómina que paga")?.valor;

  // Con los aportes sin respuesta (estructura-v31) el valor de antes es el segmento de las otras fuentes: no es un juicio sobre la persona.
  if (camposSinDato(perfilGuardado?.fuentesIngreso).includes("segmento")) return "sin_clasificar";
  if (segmento === null || segmento === "sin_datos" || segmento === "no_clasificado") return "sin_clasificar";
  if (SEGMENTOS_DE_SUELDO.has(segmento)) {
    return rucActivo || hayAportePropio || (numero(nomina) ?? 0) > 0 ? "dependiente_con_ingreso_extra" : "dependiente";
  }
  if (segmento === "ingresos_mixtos") return "dependiente_con_ingreso_extra";
  if (SEGMENTOS_DE_PENSION.has(segmento)) return "pensionista";
  // Independiente, agrícola, trabajo del hogar o informal: con RUC activo se mira la escala; sin RUC, informal.
  if (!rucActivo) return "informal";
  if (obligado) return "independiente_formal";
  if (conBuro) {
    const clase = comoObjeto(estructuraEquifax?.actividadEconomica)?.claseDeContribuyente;
    if (typeof clase === "string" && clase.trim() !== "") return clase.trim().toUpperCase() === "RIMPE" ? "independiente_poco_formal" : "independiente_semiformal";
  }
  return "independiente_ruc_activo_no_obligado";
}

// Mora vigente en lo que se ve. `null`: una fuente de las que cuentan no contestó y no se sabe.
// La cota por cuotas no se arma con mora (la población medida era sin mora), ni con un hueco.
// Con el buró de la institución, bancos, cooperativas y BIESS salen de él; el retail sigue siendo de Proveedor_Info_1.
function moraVigente(perfilGuardado: AnyRecord | null, conBuro: boolean, estructuraEquifax: AnyRecord | null): { hay: boolean | null; motivos: string[] } {
  const crudo = comoObjeto(perfilGuardado);
  const p = conLosValoresDeAntes(perfilGuardado);
  const motivos: string[] = [];
  const mayorQueCero = (g: AnyRecord | null, campos: string[], etiqueta: string) => {
    for (const c of campos) if ((numero(g?.[c]) ?? 0) > 0) { motivos.push(`${etiqueta}.${c}`); return; }
  };
  const verdadero = (g: AnyRecord | null, campos: string[], etiqueta: string) => {
    for (const c of campos) if (g?.[c] === true) { motivos.push(`${etiqueta}.${c}`); return; }
  };
  const bancario = comoObjeto(p?.comportamientoBancario);
  const coop = comoObjeto(p?.comportamientoCooperativas);
  mayorQueCero(bancario, ["deudaEnAtraso", "operacionesEnAtrasoSinMonto", "saldoEnMoraBuroCredito", "saldoNoDevengaIntereses", "diasMoraCreditoIessBiess"], "bancos");
  verdadero(bancario, ["tieneOperacionCastigada", "tieneOperacionConDemanda"], "bancos");
  mayorQueCero(bancario, ["diasMoraMaximaRetail", "valorVencidoRetail"], "retail");
  mayorQueCero(coop, ["diasMoraMaxima", "saldoEnMora"], "cooperativas");
  verdadero(coop, ["tieneOperacionCastigada", "tieneOperacionConDemanda"], "cooperativas");
  if (conBuro && (numero(comoObjeto(estructuraEquifax?.moraActual)?.saldoVencidoUsd) ?? 0) > 0) motivos.push("equifax.saldoVencidoUsd");
  if (motivos.length > 0) return { hay: true, motivos };

  // Sin mora donde se ve; ¿se vio todo? Un campo sin dato (fuente caída) es un hueco, salvo que el buró lo cubra.
  const sinDato = new Set([
    ...camposSinDato(crudo?.comportamientoBancario).map((c) => `bancario.${c}`),
    ...camposSinDato(crudo?.comportamientoCooperativas).map((c) => `coop.${c}`),
  ]);
  const deRetail = ["diasMoraMaximaRetail", "valorVencidoRetail"].map((c) => `bancario.${c}`);
  const quedaSinVer = [...sinDato].some((c) => !conBuro || deRetail.includes(c));
  return quedaSinVer ? { hay: null, motivos: [...sinDato].filter((c) => !conBuro || deRetail.includes(c)) } : { hay: false, motivos: [] };
}

// ---------------------------------------------------------------- «al día» (V17)

/** El mes (año * 12 + mes) de una fecha «aaaa-mm...», o null. */
const mesEnNumero = (fecha: unknown): number | null => {
  const m = /^(\d{4})-(\d{2})/.exec(String(fecha ?? ""));
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null;
};

// El mes en que termina la historia mensual de Equifax: el corte del detalle de la deuda actual. Sin deuda actual no hay
// corte que leer y se toma el de la consulta menos el rezago con que Equifax informa (uno o dos meses).
function mesDelCorteDeEquifax(estructura: AnyRecord): number | null {
  const cortes = comoObjeto(comoObjeto(estructura.calidad)?.cortesDelDetalleActual);
  const meses = Object.values(cortes ?? {}).flatMap((v) => (Array.isArray(v) ? v : [v])).map(mesEnNumero).filter((x): x is number => x !== null);
  if (meses.length > 0) return Math.max(...meses);
  const consulta = mesEnNumero(comoObjeto(estructura.consulta)?.consultadoEl);
  return consulta === null ? null : consulta - REZAGO_DEL_CORTE_DE_EQUIFAX_EN_MESES;
}

/**
 * «Al día» para el 3a con margen (negocio, 2026-12-01, V17). Sin mora hoy en nada de lo que se ve (la misma lectura del 3a) y además:
 * con buró, ningún día de mora en ninguna operación del titular, ni hoy ni en los últimos 6 meses de la historia mensual de Equifax;
 * sin buró, ninguna calificación de atraso (peor que A1) en el buró de Proveedor_Info_1. `null`: no se pudo ver, y no se supone que sí.
 */
export function estaAlDia(perfilGuardado: AnyRecord | null, conBuro: boolean, estructuraEquifax: AnyRecord | null = null): { alDia: boolean | null; motivo: string | null } {
  const mora = moraVigente(perfilGuardado, conBuro, estructuraEquifax);
  if (mora.hay === true) return { alDia: false, motivo: "con_atraso_hoy" };
  if (mora.hay === null) return { alDia: null, motivo: "atraso_sin_medir" };
  if (!conBuro) {
    const bancario = comoObjeto(conLosValoresDeAntes(perfilGuardado)?.comportamientoBancario);
    const peor = typeof bancario?.peorCalificacionRiesgo === "string" ? bancario.peorCalificacionRiesgo.trim().toUpperCase() : "";
    return CALIFICACIONES_EN_ATRASO.has(peor) ? { alDia: false, motivo: "calificacion_peor_que_a1" } : { alDia: true, motivo: null };
  }
  const actual = comoObjeto(estructuraEquifax?.moraActual);
  if ((numero(actual?.maximoDiasDeMora) ?? 0) > 0) return { alDia: false, motivo: "con_atraso_hoy" };
  const conducta = comoObjeto(estructuraEquifax?.conductaDePago);
  if (conducta === null) return { alDia: null, motivo: "historia_mensual_sin_medir" };
  const ultima = conducta.fechaDeLaUltimaMora;
  if (ultima === null || ultima === undefined) return { alDia: true, motivo: null };
  const mesDeLaMora = mesEnNumero(ultima);
  const corte = mesDelCorteDeEquifax(estructuraEquifax as AnyRecord);
  if (mesDeLaMora === null || corte === null) return { alDia: null, motivo: "historia_mensual_sin_medir" };
  return corte - mesDeLaMora < MESES_AL_DIA ? { alDia: false, motivo: "con_atraso_en_los_ultimos_meses" } : { alDia: true, motivo: null };
}

// ---------------------------------------------------------------- los peldaños

function peldanoVacio(numeroDelPeldano: PeldanoDelIngreso["numero"], peldano: Peldano, estado: EstadoDelPeldano, motivo: string | null, esCota = false): PeldanoDelIngreso {
  return { numero: numeroDelPeldano, peldano, estado, motivo, esCota, montoMensual: null, montoQueCreaEspacio: null, aportePersonal: 0, ingresoNeto: null, componentes: [] };
}

/**
 * La evidencia de ingreso de la persona en los seis peldaños. `datos` es `datosDeCapacidad(perfil, estructuraEquifax)`:
 * de ahí salen los sueldos, el aporte propio y las cuotas, para que la escalera y la capacidad de hoy lean lo mismo.
 */
export function armarIngresoDelPerfil(perfilGuardado: AnyRecord | null, datos: DatosDeCapacidad, opciones: OpcionesDelIngreso = {}): IngresoDelPerfil {
  const parametros = { ...PARAMETROS_DE_LA_ESCALERA, ...opciones.parametros };
  const aportePct = opciones.aportePersonalIess ?? PARAMETROS_CAPACIDAD.aportePersonalIess;
  const conBuro = datos.fuenteDeLasCuotas === "equifax";
  const p = conLosValoresDeAntes(perfilGuardado);
  const crudoFuentes = comoObjeto(perfilGuardado?.fuentesIngreso);
  const fuentes = comoObjeto(p?.fuentesIngreso);
  const segmento = typeof fuentes?.segmento === "string" ? fuentes.segmento : null;
  // La fuente de los aportes no contestó: la escalera no toma su silencio por un «no hay». Sólo ella: «segmento» y «fuentes» quedan sin
  // dato con cualquiera de las nueve fuentes del segmento caída, y hasta escalera-v1 eso tiraba un sueldo que sí se había visto
  // (el corte del IESS es el campo que depende sólo de los aportes, hechos/grupos/ingresos.ts).
  const aportesSinRespuesta = segmento === "sin_datos" || camposSinDato(crudoFuentes).includes("corteIessUsado") || (datos.ingresosSinConsultar ?? []).includes(APORTES_AL_IESS);
  const corteDesactualizado = fuentes?.corteDesactualizado === true;
  const tipo = tipoDePersona(perfilGuardado, conBuro, opciones.estructuraEquifax ?? null);
  const hecho = (...a: string[]) => a;

  // ---- 1. Verificado por un tercero: el sueldo reportado al IESS, neto del aporte personal ----
  let p1: PeldanoDelIngreso;
  const sueldos = datos.ingresos.filter((x) => x.tipo === "sueldo");
  if (aportesSinRespuesta) {
    p1 = peldanoVacio(1, "verificado_por_un_tercero", "no_medido", "aportes_sin_respuesta");
  } else if (sueldos.length > 0) {
    // En centavos y sumando partes ya redondeadas, como evaluarCapacidad(): lo que se muestra suma.
    const brutoC = sueldos.reduce((a, x) => a + centavos(x.montoMensual), 0);
    const aporteC = sueldos.reduce((a, x) => a + centavos(x.montoMensual * aportePct), 0);
    p1 = {
      ...peldanoVacio(1, "verificado_por_un_tercero", "con_monto", null),
      montoMensual: dolares(brutoC),
      montoQueCreaEspacio: dolares(brutoC),
      aportePersonal: dolares(aporteC),
      ingresoNeto: dolares(brutoC - aporteC),
      componentes: [{
        clave: "sueldo_iess",
        montoMensual: dolares(brutoC),
        regla: "sueldo_reportado_menos_aporte_personal",
        creaEspacio: true,
        aFecha: datos.corteIess,
        hechos: hecho("ing.reportado.por_tercero"),
        avisos: corteDesactualizado ? ["corte_del_iess_desactualizado"] : [],
      }],
    };
  } else if (SEGMENTOS_DE_PENSION.has(segmento ?? "")) {
    // La fuente confirma la jubilación pero no expone el monto (decisión D7: el comprobante de pensión es el documento del peldaño 2).
    p1 = peldanoVacio(1, "verificado_por_un_tercero", "sin_monto", "pension_sin_monto");
  } else if (segmento !== null && SEGMENTOS_DE_SUELDO.has(segmento)) {
    p1 = peldanoVacio(1, "verificado_por_un_tercero", "sin_monto", "sin_sueldo_vigente");
  } else {
    p1 = peldanoVacio(1, "verificado_por_un_tercero", "no_aplica", "sin_sueldo_vigente");
  }

  // ---- 2. Verificado con documento: todavía no hay dónde anotarlo (paso 8 del diseño, decisión D8) ----
  const p2 = peldanoVacio(2, "verificado_con_documento", "no_medido", "documento_sin_construir");

  // ---- 3. Cota por crédito otorgado: el máximo de las cotas, que no se suman ----
  const componentes3: ComponenteDelPeldano[] = [];
  const avisos3: string[] = [];
  // 3a. Cuotas al día de lo que se ve, sin mora en nada.
  {
    const mora = moraVigente(perfilGuardado, conBuro, opciones.estructuraEquifax ?? null);
    // Sólo lo que la fuente informó o el BIESS por anualidad: una cuota estimada con un porcentaje del saldo no prueba que se pague, y la pensión alimenticia no es un crédito.
    const cuotas = datos.obligaciones.filter((o) => o.origen !== "Función Judicial" && (o.estimada !== true || o.metodoDeEstimacion === "anualidad"));
    const cuotasC = cuotas.reduce((a, o) => a + centavos(o.montoMensual), 0);
    if (mora.hay === true) avisos3.push("con_mora_no_se_arma_la_cota_por_cuotas");
    else if (mora.hay === null) avisos3.push("mora_sin_medir_no_se_arma_la_cota_por_cuotas");
    else if (cuotasC > 0) {
      const avisos: string[] = [];
      if (cuotas.some((o) => o.estimada === true)) avisos.push("cuota_biess_calculada");
      // Sin buró la cuota de bancos y casas comerciales no consta: la cota es más baja y para menos personas.
      if (datos.deudasSinCuota.length > 0 || (datos.fuentesSinConsultar ?? []).length > 0) avisos.push("cuotas_incompletas");
      componentes3.push({
        clave: "cuotas_al_dia",
        montoMensual: dolares(Math.round(cuotasC / parametros.cargaParaLaCotaPorCuotas)),
        regla: `cuotas_al_dia/${parametros.cargaParaLaCotaPorCuotas}`,
        creaEspacio: false,
        aFecha: null,
        hechos: hecho("coop.cuota.mensual"),
        avisos,
      });
    }
  }
  // 3a con margen (V15 a V18): quien está al día prueba un ingreso de lo que paga por (1 + margen), dividido por la carga máxima, y ese
  // ingreso crea espacio: la cuota nueva entra si cabe en el margen y en lo que sobre de las demás obligaciones.
  {
    const dia = estaAlDia(perfilGuardado, conBuro, opciones.estructuraEquifax ?? null);
    const informadas = datos.obligaciones.filter((o) => o.origen !== "Función Judicial" && (o.estimada !== true || o.metodoDeEstimacion === "anualidad"));
    // Sin buró la cuota de bancos no consta: la estimada sobre el saldo cuenta como pagada si el estándar lo dice (V16).
    const deBancos: ObligacionMensual[] = !conBuro && parametros.cuotaEstimadaDeBancosCuentaComoPagada
      ? datos.obligaciones.filter((o) => CONCEPTOS_DE_LA_CUOTA_ESTIMADA_DE_BANCOS.has(o.concepto))
      : [];
    const pagadas = [...informadas, ...deBancos];
    // La tarjeta Diners prueba menos de lo que se cuenta como deuda.
    const pagaC = pagadas.reduce((a, o) => a + centavos(o.montoQuePrueba ?? o.montoMensual), 0);
    const carga = parametros.cargaMaximaDelMargen;
    const margen = parametros.margenSobreLoQuePagaAlDia;
    if (pagaC > 0 && carga > 0) {
      if (dia.alDia !== true) avisos3.push(`sin_el_margen_${dia.motivo}`);
      else {
        const avisos: string[] = [];
        if (deBancos.length > 0) avisos.push("cuota_de_bancos_estimada");
        if (informadas.some((o) => o.estimada === true)) avisos.push("cuota_biess_calculada");
        componentes3.push({
          clave: "cuotas_al_dia_con_margen",
          // Hacia arriba: con el redondeo hacia abajo, la cuota nueva igual al margen quedaba un centavo afuera.
          montoMensual: dolares(Math.ceil((pagaC * (1 + margen)) / carga - 1e-6)),
          regla: `lo_que_paga_al_dia*${1 + margen}/${carga}`,
          creaEspacio: true,
          aFecha: null,
          hechos: hecho("coop.cuota.mensual"),
          avisos,
          loQuePaga: dolares(pagaC),
          margen,
        });
      }
    }
  }
  // 3c. Aporte propio al IESS: la base la elige la persona; en el Ingreso Mínimo SBU vale por el SBU del año.
  if (!aportesSinRespuesta) {
    const propios = datos.ingresos.filter((x) => x.tipo === "aporte_propio");
    if (propios.length > 0) {
      const anio = Number(String(datos.corteIess ?? "").slice(0, 4));
      const valorC = propios.reduce((a, x) => a + centavos(x.esIngresoMinimoSbu === true || esIngresoMinimoSbu(x.montoMensual, datos.corteIess) ? sbuDelAnio(Number.isInteger(anio) ? anio : NaN) : x.montoMensual), 0);
      const todosSbu = propios.every((x) => x.esIngresoMinimoSbu === true);
      componentes3.push({
        clave: "aporte_propio",
        montoMensual: dolares(valorC),
        regla: todosSbu ? "sbu_del_anio" : "base_de_aporte",
        creaEspacio: true,
        aFecha: datos.corteIess,
        hechos: hecho("ing.reportado.autodeclarado"),
        avisos: [...(todosSbu ? ["ingreso_minimo_sbu"] : []), ...(corteDesactualizado ? ["corte_del_iess_desactualizado"] : [])],
      });
    }
  }
  // 3b. Impuesto a la renta causado: la base imponible que lo produjo, dividida en 12. Es una cota del ingreso total y crea espacio.
  // Sale de su propia fuente: si contestó, se usa aunque falten los aportes (V7: se calcula con lo que se vio).
  {
    const detalle = comoObjeto(fuentes?.detalle);
    const filas = (Array.isArray(detalle?.impuestoRentaPorAnio) ? detalle!.impuestoRentaPorAnio : []) as AnyRecord[];
    const anioCorte = Number(String(datos.corteIess ?? "").slice(0, 4));
    // Un año puede traer varios formularios (la declaración propia, el 107 del empleador): se toma el mayor, no la suma, porque pueden repetir la misma renta.
    const porAnio = new Map<number, number>();
    for (const r of filas) {
      const anio = Number(r.anio);
      const valor = Math.max(numero(r.causado) ?? 0, numero(r.enRelacionDeDependencia) ?? 0);
      if (Number.isInteger(anio) && valor > (porAnio.get(anio) ?? 0)) porAnio.set(anio, valor);
    }
    const [anio, impuesto] = Number.isFinite(anioCorte)
      ? ([...porAnio.entries()].filter(([a, v]) => v > parametros.impuestoMinimoParaLaCota && a >= anioCorte - parametros.aniosFiscalesDeAntiguedad).sort((x, y) => y[0] - x[0])[0] ?? [])
      : [];
    if (anio !== undefined && impuesto !== undefined) {
      const clase = conBuro ? comoObjeto(opciones.estructuraEquifax?.actividadEconomica)?.claseDeContribuyente : null;
      const esRimpe = typeof clase === "string" && clase.trim().toUpperCase() === "RIMPE";
      const regimen = conBuro && !esRimpe ? "general" : esRimpe && !parametros.rentaDelRimpeEsCota ? "rimpe" : undefined;
      const b = baseImponibleDesdeRenta(impuesto, anio, regimen);
      if (b.estado === "ok" && b.mensualDesde > 0) {
        const avisos: string[] = [];
        if (!b.regimenVerificado) avisos.push(esRimpe ? "regimen_rimpe_base_por_debajo_del_ingreso" : "regimen_sin_verificar");
        if (b.tramoAbierto) avisos.push("tramo_abierto");
        componentes3.push({
          clave: "impuesto_a_la_renta",
          montoMensual: b.mensualDesde,
          regla: "base_imponible_del_impuesto/12",
          creaEspacio: true,
          aFecha: String(anio),
          hechos: hecho("ing.impuesto_renta.por_anio"),
          avisos,
        });
      } else if (b.estado === "no_aplica") avisos3.push("renta_del_rimpe_no_es_cota");
    }
  }
  let p3: PeldanoDelIngreso;
  if (componentes3.length > 0) {
    const maximo = Math.max(...componentes3.map((c) => centavos(c.montoMensual)));
    const creanEspacio = componentes3.filter((c) => c.creaEspacio).map((c) => centavos(c.montoMensual));
    p3 = {
      ...peldanoVacio(3, "cota_por_credito_otorgado", "con_monto", avisos3.length > 0 ? avisos3.join(",") : null, true),
      montoMensual: dolares(maximo),
      montoQueCreaEspacio: creanEspacio.length > 0 ? dolares(Math.max(...creanEspacio)) : null,
      ingresoNeto: creanEspacio.length > 0 ? dolares(Math.max(...creanEspacio)) : null,
      componentes: componentes3,
    };
  } else {
    p3 = peldanoVacio(3, "cota_por_credito_otorgado", aportesSinRespuesta ? "no_medido" : "sin_monto", aportesSinRespuesta ? "aportes_sin_respuesta" : (avisos3[0] ?? "sin_cuotas_ni_aporte_propio"), true);
  }
  // La renta que prueba más que el sueldo neto del IESS: corroborada si las cuotas al día también lo superan; si no, sin corroborar.
  const renta3 = componentes3.find((c) => c.clave === "impuesto_a_la_renta");
  if (renta3 && p1.estado === "con_monto" && p1.ingresoNeto !== null && renta3.montoMensual > p1.ingresoNeto) {
    const cuotas3 = componentes3.find((c) => c.clave === "cuotas_al_dia");
    p3.corroboracionDeLaRenta = cuotas3 && cuotas3.montoMensual > p1.ingresoNeto ? "corroborada_por_sus_cuotas" : "sin_corroborar";
  }

  // ---- 4. Mínimo certificado: el predictor (F11) o, para el dependiente con RUC activo, el sueldo más el adicional ----
  const { p4, p6 } = opciones.estimacion?.adicional ? peldanoCompuesto(opciones.estimacion, p1) : peldanosDelPredictor(opciones.estimacion);
  // En el compuesto no hay central: la mediana del adicional es la de quien SÍ lo tiene (el modelo se entrenó con ellos), y el negocio
  // eligió la fracción midiendo el mínimo (9.4). La capacidad máxima informativa lo toma por su monto, sueldo más mínimo.
  const estimacionCentral = p4.estado === "con_monto" && opciones.estimacion?.estimado.aplica ? opciones.estimacion.estimado.valorCentral : null;

  // ---- 5. Declarado: coherente si no pasa de 1,5 veces el mayor monto de los peldaños 1 a 4 ----
  const declarado = numero(opciones.ingresoDeclarado);
  const montosDeLaEvidencia = [p1, p2, p3, p4].map(montoDeLaEvidencia).filter((x): x is number => x !== null && x > 0).map(centavos);
  const mayorDeLaEvidenciaC = montosDeLaEvidencia.length > 0 ? Math.max(...montosDeLaEvidencia) : null;
  let p5: PeldanoDelIngreso;
  // Menos de medio centavo se redondea a cero: no es una declaración.
  if (declarado !== null && centavos(declarado) > 0) {
    const declaradoC = centavos(declarado);
    const coherente = mayorDeLaEvidenciaC !== null && declaradoC <= Math.round(mayorDeLaEvidenciaC * parametros.declaradoCoherenteHastaVeces);
    p5 = {
      ...peldanoVacio(5, "declarado", "con_monto", null),
      montoMensual: dolares(declaradoC),
      montoQueCreaEspacio: dolares(declaradoC),
      // Lo que dice recibir: no se le descuenta nada.
      ingresoNeto: dolares(declaradoC),
      coherencia: coherente ? "coherente" : "sin_respaldo",
      componentes: [{
        clave: "declarado",
        montoMensual: dolares(declaradoC),
        regla: coherente ? `declarado_hasta_${parametros.declaradoCoherenteHastaVeces}_veces_la_evidencia` : mayorDeLaEvidenciaC === null ? "declarado_sin_con_que_compararlo" : "declarado_por_encima_de_lo_coherente",
        creaEspacio: true,
        aFecha: null,
        hechos: [],
        avisos: ["sin_verificar"],
      }],
    };
  } else {
    p5 = peldanoVacio(5, "declarado", "sin_monto", "no_declarado");
  }

  // ---- diferencias ----
  const diferencias: DiferenciaDelIngreso[] = [];
  const usd = textoUsd;
  // Las cotas que prueban más ingreso que lo verificado: las cuotas al día y la renta (el aporte propio es lo verificado del 3, no una cota contra ella).
  const cotas = componentes3.filter((c) => c.clave === "cuotas_al_dia" || c.clave === "impuesto_a_la_renta");
  const mayorCota = cotas.reduce<ComponenteDelPeldano | null>((a, c) => (a === null || c.montoMensual > a.montoMensual ? c : a), null);
  const cotaPorCuotas = mayorCota?.montoMensual ?? null;
  const queProbaba = mayorCota?.clave === "impuesto_a_la_renta" ? "El impuesto a la renta prueba una base de al menos" : "Las cuotas al día prueban un ingreso de al menos";
  const aportePropio = componentes3.find((c) => c.clave === "aporte_propio")?.montoMensual ?? null;
  const verificadoNeto = p1.estado === "con_monto" ? (p1.ingresoNeto as number) : null;
  const masFuerteQueLaCota = Math.max(verificadoNeto ?? 0, aportePropio ?? 0);
  if (cotaPorCuotas !== null && cotaPorCuotas > masFuerteQueLaCota && masFuerteQueLaCota > 0) {
    diferencias.push({
      clave: "cota_supera_lo_verificado",
      detalle: `${queProbaba} ${usd(cotaPorCuotas)}, más que lo verificado (${usd(masFuerteQueLaCota)}).`,
      montos: { [mayorCota?.clave === "impuesto_a_la_renta" ? "baseDeLaRenta" : "cotaPorCuotas"]: cotaPorCuotas, [verificadoNeto !== null && verificadoNeto >= (aportePropio ?? 0) ? "sueldoNeto" : "aportePropio"]: masFuerteQueLaCota },
    });
  }
  if (p5.estado === "con_monto") {
    const d = p5.montoMensual as number;
    // El declarado contra lo verificado (1 y 2): un declarado mayor se anota, no reemplaza.
    const verificadoBruto = [p1, p2].filter((x) => x.estado === "con_monto").map((x) => x.montoMensual as number);
    if (verificadoBruto.length > 0 && d > Math.max(...verificadoBruto)) {
      diferencias.push({
        clave: "declarado_supera_lo_verificado",
        detalle: `Declara ${usd(d)}, más que lo verificado (${usd(Math.max(...verificadoBruto))}). Manda lo verificado; con un documento que pruebe lo declarado se calcula con él.`,
        montos: { declarado: d, verificado: Math.max(...verificadoBruto) },
      });
    }
    if (p5.coherencia === "sin_respaldo" && mayorDeLaEvidenciaC !== null) {
      diferencias.push({
        clave: "declarado_incoherente",
        detalle: `Declara ${usd(d)}, más de ${parametros.declaradoCoherenteHastaVeces} veces lo que prueba la evidencia (${usd(dolares(mayorDeLaEvidenciaC))}).`,
        montos: { declarado: d, mayorEvidencia: dolares(mayorDeLaEvidenciaC) },
      });
    }
    const cota = montoDeLaEvidencia(p3);
    if (cota !== null && d < cota) {
      diferencias.push({
        clave: "declarado_menor_que_la_cota",
        detalle: `Declara ${usd(d)}, menos de lo que prueba lo que ya paga (${usd(cota)}): es prudente o declara sólo una parte.`,
        montos: { declarado: d, cota },
      });
    }
  }

  return {
    version: ESCALERA_VERSION,
    tipoDePersona: tipo,
    conBuro,
    peldanos: [p1, p2, p3, p4, p5, p6],
    mayorCuotaAlDia: null,
    diferencias,
    estimacionCentral,
  };
}

// Lo que un peldaño prueba para juzgar lo declarado y señalar diferencias. En el 3 no cuenta el 3a con margen: es una regla para
// dar espacio sobre lo que paga, no una medida de lo que gana, y contarla ensancharía lo que se toma por coherente.
function montoDeLaEvidencia(p: PeldanoDelIngreso): number | null {
  if (p.estado !== "con_monto") return null;
  if (p.numero !== 3) return p.montoMensual;
  const medidos = p.componentes.filter((c) => c.clave !== "cuotas_al_dia_con_margen").map((c) => c.montoMensual);
  return medidos.length > 0 ? Math.max(...medidos) : null;
}

// ---------------------------------------------------------------- el 4 compuesto: el sueldo y el adicional (propuesta del adicional, 9.1)

/** El 4 compuesto: el sueldo neto del 1 (verificado) y el adicional estimado, como dos componentes del mismo peldaño. */
export function esPeldanoCompuesto(p: PeldanoDelIngreso): boolean {
  return p.numero === 4 && p.componentes.some((c) => c.clave === "adicional_estimado");
}

/**
 * Para el dependiente con sueldo verificado y RUC activo, el 4 es OTRA LECTURA del ingreso total: el sueldo neto del 1 más el mínimo
 * calibrado del adicional, como dos componentes. No es una suma entre peldaños: el 1 sigue siendo el sueldo solo, y la capacidad mide
 * cada peldaño por separado. El sueldo cuenta entero y el adicional con la fracción del estándar (`evaluarEscalera()`). El límite de
 * USD 1.000 del predictor no corre acá: es del ingreso total, y el adicional es una parte (su mínimo tiene una mediana de USD 273).
 */
function peldanoCompuesto(estimacion: RespuestaDeEstimacion, p1: PeldanoDelIngreso): { p4: PeldanoDelIngreso; p6: PeldanoDelIngreso } {
  const p6 = peldanoVacio(6, "referencia_del_tipo_de_persona", "no_medido", "tabla_de_referencia_sin_construir");
  const adicional = estimacion.adicional!;
  if (!adicional.aplica) return { p4: peldanoVacio(4, "minimo_certificado", "no_medido", `adicional_${adicional.motivo}`, true), p6 };
  if (p1.estado !== "con_monto" || p1.ingresoNeto === null || p1.ingresoNeto <= 0) {
    return { p4: peldanoVacio(4, "minimo_certificado", "no_medido", "adicional_sin_sueldo_verificado", true), p6 };
  }
  const sueldoC = centavos(p1.ingresoNeto);
  const adicionalC = centavos(adicional.minimoCertificado.monto);
  const aFecha = estimacion.consultadoEl.slice(0, 10);
  const sueldo = p1.componentes.find((c) => c.clave === "sueldo_iess");
  return {
    p4: {
      ...peldanoVacio(4, "minimo_certificado", "con_monto", null, true),
      montoMensual: dolares(sueldoC + adicionalC),
      montoQueCreaEspacio: dolares(sueldoC + adicionalC),
      ingresoNeto: dolares(sueldoC + adicionalC),
      componentes: [
        {
          clave: "sueldo_iess",
          montoMensual: dolares(sueldoC),
          regla: "sueldo_neto_del_peldano_1",
          creaEspacio: true,
          aFecha: sueldo?.aFecha ?? null,
          hechos: ["ing.reportado.por_tercero"],
          avisos: sueldo?.avisos ?? [],
        },
        {
          clave: "adicional_estimado",
          montoMensual: dolares(adicionalC),
          regla: `minimo_del_adicional_al_90/${adicional.modelo}`,
          creaEspacio: true, // con la fracción del estándar
          aFecha,
          hechos: [],
          avisos: ["estimado", "sin_verificar"],
        },
      ],
    },
    p6,
  };
}

// ---------------------------------------------------------------- el predictor (F11): peldaños 4 y 6

const ESTADO_SIN_ESTIMACION: Record<string, EstadoDelPeldano> = {
  ingreso_verificado: "no_aplica", // un dependiente con sueldo: lo verificado manda y no se estima
  jubilado: "no_aplica", // sin la tabla de pensiones no se estima
  dependiente_sin_monto: "no_aplica",
  sin_datos: "no_medido", // la fuente no contestó: no es un juicio sobre la persona
  consulta_incompleta: "no_medido",
};

/**
 * El mínimo certificado como peldaño 4 y, si no distingue a la persona de los solicitantes (USD 1.000 o menos,
 * `MINIMO_PARA_ROTULAR_COMO_ESTIMADO`), como referencia en el 6, que nunca entra a la capacidad ni a la coherencia.
 * `undefined` es «el predictor no se pidió» (F10); `null`, «no hay estimación guardada».
 */
function peldanosDelPredictor(estimacion: RespuestaDeEstimacion | null | undefined): { p4: PeldanoDelIngreso; p6: PeldanoDelIngreso } {
  const p6Vacio = peldanoVacio(6, "referencia_del_tipo_de_persona", "no_medido", "tabla_de_referencia_sin_construir");
  if (estimacion === undefined) return { p4: peldanoVacio(4, "minimo_certificado", "no_medido", "predictor_sin_conectar", true), p6: p6Vacio };
  if (estimacion === null) return { p4: peldanoVacio(4, "minimo_certificado", "no_medido", "sin_estimacion", true), p6: p6Vacio };
  if (!estimacion.estimado.aplica) {
    const motivo = estimacion.estimado.motivo;
    return { p4: peldanoVacio(4, "minimo_certificado", ESTADO_SIN_ESTIMACION[motivo] ?? "no_medido", motivo, true), p6: p6Vacio };
  }
  const monto = estimacion.estimado.minimoCertificado.monto;
  const aFecha = estimacion.consultadoEl.slice(0, 10);
  if (monto > MINIMO_PARA_ROTULAR_COMO_ESTIMADO) {
    return {
      p4: {
        ...peldanoVacio(4, "minimo_certificado", "con_monto", null, true),
        montoMensual: monto,
        montoQueCreaEspacio: monto,
        ingresoNeto: monto,
        componentes: [{
          clave: "predictor",
          montoMensual: monto,
          regla: "minimo_certificado_al_90",
          creaEspacio: true, // si lo acepta el estándar: sin buró 0%, no sostiene (D6)
          aFecha,
          hechos: [],
          avisos: ["estimado", "sin_verificar"],
        }],
      },
      p6: p6Vacio,
    };
  }
  // No pasa de USD 1.000: no distingue a la persona de los solicitantes. Baja al 6 como referencia.
  return {
    p4: peldanoVacio(4, "minimo_certificado", "sin_monto", "minimo_no_pasa_de_1000", true),
    p6: {
      ...peldanoVacio(6, "referencia_del_tipo_de_persona", "con_monto", null),
      montoMensual: monto,
      componentes: [{ clave: "referencia", montoMensual: monto, regla: "minimo_del_predictor_no_pasa_de_1000", creaEspacio: false, aFecha, hechos: [], avisos: ["referencia_de_solicitantes"] }],
    },
  };
}
