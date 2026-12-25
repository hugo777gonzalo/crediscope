// La estimación de ingreso de una persona: del perfil guardado a la respuesta y a la
// fila de `estimaciones_de_ingreso`. La función `estimar-ingreso` sólo lee, guarda y
// contesta; lo que se decide está acá, para probarlo sin base (especificación del
// predictor, secciones 2 y 3.2).
//
// Reglas que salieron de una medida o de una decisión del negocio (2026-10-30):
//   - El reloj es la fecha de la consulta, no la de hoy. Sólo así se habla de la misma
//     fecha en la edad del perfil (los recálculos fijan el reloj en la captura), en
//     `anio_mes`, en la antigüedad del RUC y en el salario básico de los tramos. Servidas
//     con el reloj de hoy contra un ingreso de uno a tres años antes, 532 personas
//     cubrieron dos puntos menos (investigación, 12.30). Además, el mismo perfil y el
//     mismo modelo dan siempre lo mismo.
//   - Una consulta antigua se estima igual, con un aviso: reconsultar lo decide quien mira.
//   - El nivel 2 todavía no existe: quien tiene Equifax usa el nivel 1.
//   - Sin la tabla de pensiones (especificación, 3.3), un jubilado no recibe estimación.
//   - Una consulta sin la identidad, los aportes o el RUC no se estima (negocio,
//     2026-11-05): son las entradas del nivel 1. Sin edad ni sexo, el mínimo al 90%
//     cambiaba de lado de USD 1.000 en el 39% de 694 perfiles completos, y sin aportes no
//     se sabe si la persona tiene un ingreso verificado. Las demás obligatorias no
//     frenan: con sólo esas caídas, la estimación quedaba igual (razón mediana 0,97 en
//     23 personas). Sin el freno se estimaban 624 consultas incompletas de 2.061.
//
// Lo verificado y lo estimado nunca se suman (especificación, 2.2): cada uno va en su bloque.
//
// El adicional del dependiente con RUC activo (docs/propuesta-adicional-del-dependiente.md, 9; negocio, 2026-11-28): a quien tiene el
// sueldo verificado y además RUC activo se le estima lo que gana APARTE del sueldo, con otro modelo (adicional-v1 con buró,
// adicional-v1-sin-buro sin él). Va en su propio bloque (`adicional`), no en `estimado`: el ingreso total no se estima y lo verificado
// manda. La suma es una lectura del peldaño 4 de la escalera, no de esta respuesta. Se pide con `conAdicional`: sin él, todo queda como
// estaba. La función `estimar-ingreso` lo pide siempre desde el paso 2 del plan de marco-v37, y `queHacerConElAdicional()` lo deja fuera
// mientras su modelo (del tipo «adicional», 156) no esté vigente en la base.

import { obligatoriasSinRespuesta } from "./calidad-de-la-consulta.ts";
import { conLosValoresDeAntes } from "./campos-sin-dato.ts";
import { datosDeCapacidad, PARAMETROS_CAPACIDAD } from "./capacidad-de-pago.ts";
import { fechaEnEcuador } from "./equifax-estructura.ts";
import { tipoDePersona } from "./escalera-del-ingreso.ts";
import { type Calibracion, estimarIngreso, leerModeloComprimido, type MinimoDeIngreso, type ModeloDeIngreso, type Tramo } from "./predictor-ingresos.ts";
import {
  type PerfilParaIngreso,
  type ValorDeVariable,
  VARIABLES_DE_INGRESO_VERSION,
  vectorDeNivel1,
  vectorDelAdicionalConBuro,
  vectorDelAdicionalSinBuro,
  type VectorDeIngreso,
} from "./variables-de-ingreso.ts";

// Pasado esto la respuesta avisa: es la ventana con que se mide el corte vigente del IESS.
export const DIAS_DE_UNA_CONSULTA_RECIENTE = 90;

// Mientras el mínimo no pase de esto, el nivel 1 no distingue a la persona de la población
// de solicitantes y no se rotula como estimación suya (especificación, 3.1; corte exacto
// decidido el 2026-10-30). La mediana del mínimo del 90% es 995: rige para cerca de la mitad.
export const MINIMO_PARA_ROTULAR_COMO_ESTIMADO = 1000;
const ROTULO_ESTIMADO = "Ingreso estimado, sin verificar";
const ROTULO_REFERENCIA = "Referencia de solicitantes";

const SEGMENTOS_VERIFICADOS = new Set(["publico", "diplomatico", "dependiente_privado", "empleo_domestico"]);
const SEGMENTOS_DE_PENSION = new Set(["jubilado", "jubilado_con_ingreso_adicional"]);
const SEGMENTOS_QUE_SE_ESTIMAN = new Set(["independiente", "ingresos_mixtos", "agricola", "trabajo_hogar", "informal_o_sin_actividad"]);

const AVISO_DEL_VERIFICADO = "Puede tener ingresos que no constan.";
const AVISO_DE_PENSION = "La referencia de pensión por tipo de afiliación todavía no está disponible.";
const AVISO_DE_CONSULTA_INCOMPLETA =
  "No se pudo obtener la identidad, los aportes al IESS o el RUC de la persona: reconsultala para estimar su ingreso.";
const AVISO_DE_CONSULTA_ANTIGUA = `La consulta tiene más de ${DIAS_DE_UNA_CONSULTA_RECIENTE} días: el resultado es a esa fecha.`;
const AVISO_DEL_ADICIONAL_INCOMPLETO =
  "No se pudo obtener la identidad o el RUC de la persona: el ingreso adicional no se estima. Reconsultala para estimarlo.";

// ---------------------------------------------------------------- lo que entra y lo que sale

export type MotivoSinEstimacion = "ingreso_verificado" | "jubilado" | "dependiente_sin_monto" | "sin_datos" | "consulta_incompleta";

// Las fuentes de las que sale la entrada del nivel 1: la edad y el sexo (`general`), de qué
// vive y lo verificado (`basesInternas`) y el SRI (`contribuyente`). Las tres son
// obligatorias; si contestaron se decide con la regla del freno (`obligatoriasSinRespuesta`).
export const FUENTES_DEL_PREDICTOR = ["general", "basesInternas", "contribuyente"] as const;

/** Las fuentes del predictor que no contestaron en esa consulta. Un estado vacío (un perfil viejo) no frena. */
export function fuentesDelPredictorSinRespuesta(estado: Record<string, string> | null | undefined): string[] {
  const sinRespuesta = new Set(obligatoriasSinRespuesta(estado));
  return FUENTES_DEL_PREDICTOR.filter((f) => sinRespuesta.has(f));
}

export interface IngresoVerificado {
  origen: "IESS";
  salarioReportado: number;
  aportePersonal: number;
  ingresoNeto: number;
  mes: string | null;
}

/** Qué modelo del adicional: con buró si la persona tiene una consulta de Equifax (9.1). */
export type ModeloDelAdicional = "con_buro" | "sin_buro";
/** El nivel de cada uno en `modelos_de_ingreso` (156): el sin buró lee lo del nivel 1 y el con buró, lo del nivel 2. */
export const NIVEL_DEL_ADICIONAL: Record<ModeloDelAdicional, 1 | 2> = { sin_buro: 1, con_buro: 2 };

export type DecisionDelAdicional =
  | { estima: true; modelo: ModeloDelAdicional }
  // Sin la identidad o el RUC (el freno de 2026-11-05): son entradas del modelo. Lo verificado se entrega igual.
  | { estima: false; motivo: "consulta_incompleta" };

export interface DecisionDeLaEstimacion {
  nivel: 0 | 1 | null;
  motivo: MotivoSinEstimacion | null;
  verificado: IngresoVerificado | null;
  /** Sólo con `conAdicional` y para el dependiente con sueldo verificado y RUC activo. */
  adicional?: DecisionDelAdicional;
}

export interface OpcionesDeLaDecision {
  /** Pedir el adicional del dependiente con RUC activo. Sin decirlo, como hasta el 2026-11-29: lo verificado y nada más. */
  conAdicional?: boolean;
  /** La persona tiene una consulta de Equifax: el adicional se estima con el modelo con buró. */
  conConsultaDeEquifax?: boolean;
}

export type BloqueEstimado =
  | {
    aplica: true;
    rotulo: string;
    minimoCertificado: MinimoDeIngreso;
    minimoAlternativo: MinimoDeIngreso;
    valorCentral: number;
    tramos: Tramo[];
    certificaAlMenos: number[];
  }
  | { aplica: false; motivo: MotivoSinEstimacion };

/** Lo que gana aparte del sueldo verificado: el mínimo al 90%, estimado y sin verificar. Nunca se suma acá al sueldo. */
export type BloqueDelAdicional =
  | {
    aplica: true;
    modelo: ModeloDelAdicional;
    /** El mínimo calibrado del adicional, sin el límite de medio SBU (es una parte del ingreso). */
    minimoCertificado: MinimoDeIngreso;
    minimoAlternativo: MinimoDeIngreso;
    /** La mediana del modelo, que se entrenó con quien SÍ tiene un adicional: no es la de la persona y no se usa para medir. */
    valorCentral: number;
    /** El sueldo neto del peldaño 1 con que se evaluó. */
    sueldoDeEntrada: number;
    avisos: ["estimado", "sin_verificar"];
  }
  | { aplica: false; motivo: "consulta_incompleta" };

export interface RespuestaDeEstimacion {
  id: string | null; // null si no se evaluó el modelo: no quedó ninguna fila
  version: string | null;
  nivel: 0 | 1 | null;
  consultadoEl: string;
  verificado: IngresoVerificado | null;
  estimado: BloqueEstimado;
  referencia: null;
  calidad: { variablesUsadas: number; variablesSinDato: number; avisos: string[] };
  modelo: { poblacion: string; calibradoPara: string | null; entrenadoEl: string } | null;
  /** Sólo si se pidió el adicional (`conAdicional`) y la persona es un dependiente con sueldo verificado y RUC activo. */
  adicional?: BloqueDelAdicional;
}

// Una fila de `estimaciones_de_ingreso`, sin lo que pone quien la guarda: la persona, el
// perfil, la solicitud y quién pidió. Sin identificadores: la prueba lo comprueba.
export interface FilaDeEstimacion {
  id: string;
  modelo_id: string;
  nivel: number;
  version_variables: string;
  consultada_el: string;
  variables: Record<string, ValorDeVariable>;
  sin_dato: string[];
  cuantiles_log: number[];
  minimo_90: number;
  minimo_85: number;
  valor_central: number;
  calibracion: Calibracion | null;
  respuesta: RespuestaDeEstimacion;
}

/** `modelos_de_ingreso.tipo` (156): el ingreso total o el adicional del dependiente. Antes de la 156 todos eran del ingreso. */
/** «total»: el ingreso total estimado (160, ingreso-total.ts). No pasa por este archivo ni entra en la capacidad; sólo comparte el cargador. */
export type TipoDeModelo = "ingreso" | "adicional" | "total";

export interface ModeloVigente {
  id: string;
  poblacion: string;
  calibracion: Calibracion | null;
  modelo: ModeloDeIngreso;
  /** Sin decirlo, «ingreso». */
  tipo?: TipoDeModelo;
}

// ---------------------------------------------------------------- lo verificado y el selector

const aCentavos = (n: number) => Math.round(n * 100);

/** El salario que reporta un tercero al IESS, con su neto: el mismo descuento que la capacidad de pago. */
export function ingresoVerificado(perfil: Record<string, unknown>): IngresoVerificado | null {
  const datos = datosDeCapacidad(perfil, null);
  const sueldos = datos.ingresos.filter((x) => x.tipo === "sueldo");
  if (sueldos.length === 0) return null;
  // En centavos y sumando partes ya redondeadas, como evaluarCapacidad(): lo que se muestra suma.
  const salario = sueldos.reduce((a, x) => a + aCentavos(x.montoMensual), 0);
  const aporte = sueldos.reduce((a, x) => a + aCentavos(x.montoMensual * PARAMETROS_CAPACIDAD.aportePersonalIess), 0);
  return { origen: "IESS", salarioReportado: salario / 100, aportePersonal: aporte / 100, ingresoNeto: (salario - aporte) / 100, mes: datos.corteIess };
}

/**
 * El selector de la especificación (3.2): toma el primer caso que aplica. `estado` es
 * `client_profiles.estado_por_fuente` de la misma consulta.
 */
export function decidirEstimacion(
  perfilGuardado: Record<string, unknown>,
  estado?: Record<string, string> | null,
  opciones: OpcionesDeLaDecision = {},
): DecisionDeLaEstimacion {
  // El selector lee los valores de antes: un campo sin dato (campos-sin-dato.ts) no cambia el nivel de nadie.
  const perfil = conLosValoresDeAntes(perfilGuardado);
  const caidas = fuentesDelPredictorSinRespuesta(estado);
  // Sin los aportes, el segmento sale de su ausencia y no se sabe si hay un sueldo verificado.
  if (caidas.includes("basesInternas")) return { nivel: null, motivo: "consulta_incompleta", verificado: null };
  const fuentes = perfil.fuentesIngreso as { segmento?: unknown } | null | undefined;
  const segmento = typeof fuentes?.segmento === "string" ? fuentes.segmento : null;
  const verificado = ingresoVerificado(perfil);
  if (segmento !== null && SEGMENTOS_VERIFICADOS.has(segmento)) {
    if (!verificado) return { nivel: null, motivo: "dependiente_sin_monto", verificado };
    const decision: DecisionDeLaEstimacion = { nivel: 0, motivo: "ingreso_verificado", verificado };
    // El adicional: sólo al dependiente con el sueldo verificado (el peldaño 1 con monto) y RUC activo. El tipo de persona es el de la
    // escalera; con buró o sin él da «con ingreso extra» igual, así que se pregunta sin buró. El aporte propio o la nómina también dan ese
    // tipo, pero el modelo se entrenó y se midió sólo con RUC activo (9.4): sin RUC no se estima.
    const rucActivo = (perfil.laboral as { tieneRucActivo?: unknown } | null | undefined)?.tieneRucActivo === true;
    if (opciones.conAdicional && rucActivo && tipoDePersona(perfilGuardado, false) === "dependiente_con_ingreso_extra" && verificado.ingresoNeto > 0) {
      decision.adicional = caidas.length > 0
        ? { estima: false, motivo: "consulta_incompleta" }
        : { estima: true, modelo: opciones.conConsultaDeEquifax ? "con_buro" : "sin_buro" };
    }
    return decision;
  }
  // Sin estimación, el nivel dice si al menos hay algo verificado: un jubilado puede tener además un sueldo.
  const nivelSinEstimar = verificado ? 0 : null;
  if (segmento !== null && SEGMENTOS_DE_PENSION.has(segmento)) return { nivel: nivelSinEstimar, motivo: "jubilado", verificado };
  if (segmento !== null && SEGMENTOS_QUE_SE_ESTIMAN.has(segmento)) {
    // Lo verificado no depende de la identidad ni del RUC: se entrega igual.
    return caidas.length > 0 ? { nivel: nivelSinEstimar, motivo: "consulta_incompleta", verificado } : { nivel: 1, motivo: null, verificado };
  }
  // `sin_datos` y `no_clasificado`, o un perfil sin clasificar: es la ausencia de la consulta, no un juicio sobre la persona.
  return { nivel: nivelSinEstimar, motivo: "sin_datos", verificado };
}

/**
 * Qué hace `estimar-ingreso` con el adicional según los modelos del tipo «adicional» vigentes en la base (los niveles). El adicional se
 * pide siempre, pero sin su modelo vigente la respuesta queda como antes de la 156: así activarlo es publicarlo, sin desplegar.
 *  - «estimar»: le toca un modelo (con buró, nivel 2; sin buró, nivel 1) y ese está vigente.
 *  - «avisar»: hay un adicional vigente y la consulta está incompleta: la respuesta dice que no se estimó.
 *  - «quitar»: no hay ninguno vigente, o no el que le toca: lo verificado y nada más.
 */
export function queHacerConElAdicional(adicional: DecisionDelAdicional | undefined, nivelesVigentes: ReadonlySet<number>): "estimar" | "avisar" | "quitar" | null {
  if (!adicional) return null;
  if (adicional.estima) return nivelesVigentes.has(NIVEL_DEL_ADICIONAL[adicional.modelo]) ? "estimar" : "quitar";
  return nivelesVigentes.size > 0 ? "avisar" : "quitar";
}

// ---------------------------------------------------------------- la respuesta y la fila

export interface PedidoDeEstimacion {
  id: string; // el de la fila: va también dentro de la respuesta que se guarda
  perfil: Record<string, unknown>;
  decision: DecisionDeLaEstimacion;
  consultadoEl: string; // client_profiles.created_at
  ahora: Date;
  vigente: ModeloVigente | null; // hace falta en el nivel 1 y en el adicional (su modelo, del tipo «adicional»)
  /** El adicional con buró: la respuesta cruda de la consulta de Equifax y cuándo se hizo (la fecha contra la que se compara la concesión). */
  equifax?: { respuestaCruda: unknown; consultadoEl: string } | null;
}

function esConsultaAntigua(consultadoEl: string, ahora: Date): boolean {
  const dias = (ahora.getTime() - new Date(consultadoEl).getTime()) / 86_400_000;
  return dias > DIAS_DE_UNA_CONSULTA_RECIENTE;
}

export function armarEstimacion(pedido: PedidoDeEstimacion): { respuesta: RespuestaDeEstimacion; fila: FilaDeEstimacion | null } {
  const { id, perfil, decision, consultadoEl, ahora, vigente } = pedido;
  const avisos = esConsultaAntigua(consultadoEl, ahora) ? [AVISO_DE_CONSULTA_ANTIGUA] : [];

  if (decision.adicional?.estima === true) return armarElAdicional(pedido, decision.adicional.modelo, avisos);

  if (decision.nivel !== 1) {
    if (decision.nivel === 0) avisos.unshift(AVISO_DEL_VERIFICADO);
    if (decision.motivo === "jubilado") avisos.unshift(AVISO_DE_PENSION);
    if (decision.motivo === "consulta_incompleta") avisos.unshift(AVISO_DE_CONSULTA_INCOMPLETA);
    if (decision.adicional?.estima === false) avisos.push(AVISO_DEL_ADICIONAL_INCOMPLETO);
    return {
      respuesta: {
        id: null, version: null, nivel: decision.nivel, consultadoEl, verificado: decision.verificado,
        estimado: { aplica: false, motivo: decision.motivo ?? "sin_datos" },
        referencia: null, calidad: { variablesUsadas: 0, variablesSinDato: 0, avisos }, modelo: null,
        ...(decision.adicional?.estima === false ? { adicional: { aplica: false, motivo: decision.adicional.motivo } } : {}),
      },
      fila: null,
    };
  }

  if (!vigente) throw new Error("El nivel 1 necesita el modelo vigente.");
  if ((vigente.tipo ?? "ingreso") !== "ingreso") throw new Error(`El nivel 1 se evalúa con un modelo del ingreso; llegó ${vigente.modelo.version}, del tipo ${vigente.tipo}.`);
  const vector = vectorDeNivel1(perfil as PerfilParaIngreso, { ahora: consultadoEl });
  // La de la institución (la fila) manda; sin ella, la que trae el modelo (ingreso-v2 viene calibrado con OK FACTURAR y condicionado,
  // 12.35). Pasar el null de la fila habría servido ingreso-v2 sin calibrar sin que nada lo dijera.
  const calibracion = vigente.calibracion ?? vigente.modelo.calibracion;
  const e = estimarIngreso(vigente.modelo, vector.variables, { anio: Number(fechaEnEcuador(consultadoEl).slice(0, 4)), calibracion });
  const calidad = {
    variablesUsadas: Object.values(vector.variables).filter((v) => v !== null).length,
    variablesSinDato: vector.sinDato.length,
    avisos: [...vector.avisos, ...avisos],
  };
  const respuesta: RespuestaDeEstimacion = {
    id, version: e.modelo.version, nivel: 1, consultadoEl, verificado: decision.verificado,
    estimado: {
      aplica: true,
      rotulo: e.minimoCertificado.monto > MINIMO_PARA_ROTULAR_COMO_ESTIMADO ? ROTULO_ESTIMADO : ROTULO_REFERENCIA,
      minimoCertificado: e.minimoCertificado,
      minimoAlternativo: e.minimoAlternativo,
      valorCentral: e.valorCentral,
      tramos: e.tramos,
      certificaAlMenos: e.certificaAlMenos,
    },
    referencia: null,
    calidad,
    modelo: { poblacion: vigente.poblacion, calibradoPara: e.calibradoPara, entrenadoEl: e.modelo.entrenadoEl },
  };
  return {
    respuesta,
    fila: {
      id, modelo_id: vigente.id, nivel: 1, version_variables: VARIABLES_DE_INGRESO_VERSION, consultada_el: consultadoEl,
      variables: vector.variables, sin_dato: vector.sinDato, cuantiles_log: e.cuantilesLog,
      minimo_90: e.minimoCertificado.monto, minimo_85: e.minimoAlternativo.monto, valor_central: e.valorCentral,
      calibracion, respuesta,
    },
  };
}

/**
 * Las entradas que van al modelo del adicional: el vector entero, que tiene que ser exactamente las variables del modelo (las 9 sin buró y
 * las 48 con buró, propuesta 10.4). Una diferencia es un error de quien armó uno de los dos, y se dice: una variable que el modelo espera y
 * no llega se evaluaría como faltante sin que nadie lo note.
 */
function entradasDelAdicional(vector: VectorDeIngreso, modelo: ModeloDeIngreso): Record<string, ValorDeVariable> {
  const delModelo = new Set(modelo.variables.map((v) => v.nombre));
  const entradas = { ...vector.variables };
  const faltan = [...delModelo].filter((k) => !(k in entradas));
  const sobran = Object.keys(entradas).filter((k) => !delModelo.has(k));
  if (faltan.length > 0 || sobran.length > 0) {
    throw new Error(`El modelo ${modelo.version} no calza con el vector del adicional: pide ${faltan.join(", ") || "nada más"}; no conoce ${sobran.join(", ") || "nada"}.`);
  }
  return entradas;
}

function armarElAdicional(pedido: PedidoDeEstimacion, modelo: ModeloDelAdicional, avisos: string[]): { respuesta: RespuestaDeEstimacion; fila: FilaDeEstimacion } {
  const { id, perfil, decision, consultadoEl, vigente } = pedido;
  const sueldo = decision.verificado?.ingresoNeto;
  if (sueldo === undefined || !(sueldo > 0)) throw new Error("El adicional necesita el sueldo neto verificado del peldaño 1.");
  if (!vigente) throw new Error("El adicional necesita su modelo vigente.");
  // Evaluar el adicional con el modelo del ingreso total (o al revés) daría un monto con sentido aparente y sin ninguno.
  if (vigente.tipo !== "adicional") throw new Error(`El adicional se evalúa con un modelo del tipo «adicional»; llegó ${vigente.modelo.version}, del tipo ${vigente.tipo ?? "ingreso"}.`);
  if (vigente.modelo.nivel !== NIVEL_DEL_ADICIONAL[modelo]) {
    throw new Error(`El adicional ${modelo === "con_buro" ? "con" : "sin"} buró es del nivel ${NIVEL_DEL_ADICIONAL[modelo]}; llegó ${vigente.modelo.version}, del nivel ${vigente.modelo.nivel}.`);
  }
  let vector: VectorDeIngreso;
  if (modelo === "con_buro") {
    if (!pedido.equifax) throw new Error("El adicional con buró necesita la respuesta cruda de la consulta de Equifax.");
    vector = vectorDelAdicionalConBuro(perfil as PerfilParaIngreso, sueldo, pedido.equifax.respuestaCruda, { ahora: consultadoEl, consultadoEl: pedido.equifax.consultadoEl });
  } else {
    vector = vectorDelAdicionalSinBuro(perfil as PerfilParaIngreso, sueldo, { ahora: consultadoEl });
  }
  const entradas = entradasDelAdicional(vector, vigente.modelo);
  const calibracion = vigente.calibracion ?? vigente.modelo.calibracion;
  const e = estimarIngreso(vigente.modelo, entradas, { anio: Number(fechaEnEcuador(consultadoEl).slice(0, 4)), calibracion, limiteDeMedioSbu: false });
  const sinDato = Object.entries(entradas).filter(([, v]) => v === null).map(([k]) => k);
  const respuesta: RespuestaDeEstimacion = {
    id, version: e.modelo.version, nivel: 0, consultadoEl, verificado: decision.verificado,
    // El ingreso total no se estima: lo verificado manda. El adicional va aparte.
    estimado: { aplica: false, motivo: "ingreso_verificado" },
    referencia: null,
    calidad: { variablesUsadas: Object.values(entradas).filter((v) => v !== null).length, variablesSinDato: sinDato.length, avisos: [...vector.avisos, ...avisos] },
    modelo: { poblacion: vigente.poblacion, calibradoPara: e.calibradoPara, entrenadoEl: e.modelo.entrenadoEl },
    adicional: {
      aplica: true, modelo, minimoCertificado: e.minimoCertificado, minimoAlternativo: e.minimoAlternativo, valorCentral: e.valorCentral,
      sueldoDeEntrada: sueldo, avisos: ["estimado", "sin_verificar"],
    },
  };
  return {
    respuesta,
    fila: {
      id, modelo_id: vigente.id, nivel: vigente.modelo.nivel, version_variables: VARIABLES_DE_INGRESO_VERSION, consultada_el: consultadoEl,
      variables: entradas, sin_dato: sinDato, cuantiles_log: e.cuantilesLog,
      minimo_90: e.minimoCertificado.monto, minimo_85: e.minimoAlternativo.monto, valor_central: e.valorCentral,
      calibracion, respuesta,
    },
  };
}

// ---------------------------------------------------------------- el modelo vigente

export interface FilaDeModelo {
  id: string;
  version: string;
  nivel: number;
  huella_sha256: string;
  ruta_archivo: string;
  poblacion: string;
  calibracion: Calibracion | null;
  /** Desde la 156. Una fila leída sin la columna es del ingreso. */
  tipo?: TipoDeModelo;
}

export async function huellaSha256(bytes: Uint8Array): Promise<string> {
  const resumen = await crypto.subtle.digest("SHA-256", bytes.slice());
  return Array.from(new Uint8Array(resumen)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Baja el archivo sólo la primera vez o si cambió la huella de la fila vigente: la fila se lee en
 * cada pedido, así que cambiar de modelo o encender una calibración no pide desplegar, y ninguna
 * instancia sigue sirviendo el modelo anterior.
 */
export function crearCargadorDeModelo(bajar: (ruta: string) => Promise<Uint8Array>): (fila: FilaDeModelo) => Promise<ModeloVigente> {
  let enMemoria: { huella: string; modelo: ModeloDeIngreso } | null = null;
  return async (fila) => {
    if (enMemoria?.huella !== fila.huella_sha256) {
      const bytes = await bajar(fila.ruta_archivo);
      const huella = await huellaSha256(bytes);
      // Un archivo que no es el de la fila daría montos sin que nada lo avise.
      if (huella !== fila.huella_sha256) throw new Error(`El archivo ${fila.ruta_archivo} no tiene la huella de su fila.`);
      const modelo = await leerModeloComprimido(new Blob([bytes.slice()]));
      if (modelo.version !== fila.version || modelo.nivel !== fila.nivel) throw new Error(`El archivo ${fila.ruta_archivo} no es el modelo ${fila.version} del nivel ${fila.nivel}.`);
      enMemoria = { huella, modelo };
    }
    return { id: fila.id, poblacion: fila.poblacion, calibracion: fila.calibracion, modelo: enMemoria.modelo, tipo: fila.tipo ?? "ingreso" };
  };
}
