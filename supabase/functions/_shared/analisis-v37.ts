// El pedido y la respuesta de marco-v37 (paso 4b de docs/plan-marco-v37.md). La arma
// `prepararAnalisisV37()` y la llama `analizarPersona()`.
//
// La IA propone y el código comprueba: parte de la salida base, y un movimiento vale sólo si está dentro del margen y cita un dato que
// existe en lo que leyó. Si no, queda la salida base y se guarda qué propuso y por qué no valió: es lo que mide si la matriz está mal.
//
// Las columnas de `columnasDeLaV37()` son las de la migración 159: una prueba las compara.

import { ATENUANTES, type EstandarDeLaInstitucion, REQUISITOS_FIJOS, type Salida, SALIDAS } from "./estandar/estandar.ts";
import { type CodigoDeRequisito, ESCALON, type OfertaDeLaSalida, type RequisitoPedido, type SalidaBase } from "./estandar/salida-base.ts";
import { armarPedidoScoring, CONFIG_LLM, type ConfigRazonamiento, ESQUEMA_RESPUESTA, interpretar, objetoDeLaRespuesta, puntuarPedido } from "./llm-scoring.ts";
import { MARCO_V37_VERSION, marcoV37 } from "./marco-interpretativo-v37.ts";
import { armarPerfilDelModeloV37, type EntradaDelPerfilV37 } from "./perfil-del-modelo-v37.ts";
import type { LlmScoringResult, RecomendacionAccion, ResultadoControlBloqueo } from "./types.ts";
import { salidasPosibles } from "./veredictos-del-modelo-v37.ts";

type Registro = Record<string, unknown>;

/**
 * Lo que siguen leyendo la bandeja, Monitoreo, el estado de la persona y la API: la equivalencia de `api/openapi.yaml` (S3: en la v1 un
 * Cambio de Condiciones equivale a aprobar; Aprobado con Requisitos es Revisar).
 */
export const RECOMENDACION_DE_LA_SALIDA: Record<Salida, RecomendacionAccion> = {
  aprobacion_directa: "aprobar",
  aprobar: "aprobar",
  cambio_de_condiciones: "aprobar",
  condicionado: "revisar",
  revisar: "revisar",
  negar: "negar",
};

const NINGUNO = "ninguno";
const { score, recomendacion: _laDaLaSalida, ...losDemas } = ESQUEMA_RESPUESTA.properties;
/** La salida va primero: el modelo escribe en este orden, y el score y el texto tienen que salir de ella. */
export const ESQUEMA_RESPUESTA_V37 = {
  type: "object",
  additionalProperties: false,
  required: ["salida", "movimiento", "score", ...Object.keys(losDemas)],
  properties: {
    salida: { type: "string", enum: [...SALIDAS] },
    movimiento: {
      type: "object",
      additionalProperties: false,
      required: ["motivo", "dato", "atenuante", "requisito"],
      properties: {
        motivo: { type: "string" },
        dato: { type: "string" },
        atenuante: { type: "string", enum: [NINGUNO, ...ATENUANTES] },
        requisito: { type: "string", enum: [NINGUNO, ...REQUISITOS_FIJOS] },
      },
    },
    score,
    ...losDemas,
  },
};

export interface EntradaDelPedidoV37 extends EntradaDelPerfilV37 {
  /** De `veredictosParaElModelo()`. Sin ellos no hay de dónde partir: con la consulta incompleta el modelo no corre. */
  veredictos: Registro;
  controlBloqueo: ResultadoControlBloqueo;
  ahora: Date;
  config?: ConfigRazonamiento;
}

/** El modelo, el razonamiento y los hallazgos son los de `armarPedidoScoring()`; cambian el marco, el perfil y la forma de la respuesta. */
export function armarPedidoV37(e: EntradaDelPedidoV37): Registro {
  const config = e.config ?? CONFIG_LLM;
  const buro = config.buroDeLaInstitucion ? e.buro ?? null : null;
  const pedido = armarPedidoScoring(e.perfil, e.controlBloqueo, e.camposDeshabilitados ?? new Set(), config, buro, e.ahora);
  const mensaje = JSON.parse((pedido.messages as Array<{ content: string }>)[0].content) as Registro;
  const perfilDelModelo = armarPerfilDelModeloV37({ ...e, buro });
  return {
    ...pedido,
    output_config: { ...(pedido.output_config as Registro), format: { type: "json_schema", schema: ESQUEMA_RESPUESTA_V37 } },
    system: [{ ...(pedido.system as Registro[])[0], text: marcoV37("buroEquifax" in perfilDelModelo) }],
    messages: [{ role: "user", content: JSON.stringify({ ...mensaje, perfilDelModelo }) }],
  };
}

// ---------------------------------------------------------------- la respuesta

export type PorQueNoVale =
  | "salida_fuera_de_la_lista"
  | "fuera_del_margen"
  | "sin_motivo"
  | "sin_un_dato_del_perfil"
  | "sin_el_atenuante"
  | "sin_un_requisito";

export interface MovimientoDeLaIA {
  desde: Salida;
  /** Lo que contestó el modelo; null si no es una de las seis. */
  propuso: Salida | null;
  /** Dónde quedó: lo propuesto o, si no vale, la salida base. */
  hasta: Salida;
  motivo: string | null;
  dato: string | null;
  atenuante: string | null;
  noVale: PorQueNoVale | null;
}

export interface ResultadoV37 extends LlmScoringResult {
  /** null si el modelo no contestó: no hay análisis. */
  salida: Salida | null;
  /** null si el modelo se quedó en la salida base. */
  movimiento: MovimientoDeLaIA | null;
  requisitos: RequisitoPedido[];
  oferta: OfertaDeLaSalida | null;
  /** El score del modelo cuando estaba fuera de la banda y se recortó (S2). */
  scoreFueraDeBanda: number | null;
}

/** ¿Existe, con un valor, en lo que leyó el modelo? Acepta la ruta con o sin `perfilDelModelo.` y con índices, y el código de una lectura. */
export function existeEnElMensaje(dato: string, mensaje: Registro): boolean {
  const perfil = (mensaje.perfilDelModelo ?? {}) as Registro;
  const limpio = dato.trim().replace(/^perfilDelModelo\./, "").replace(/\[(\d+)\]/g, ".$1").replace(/^lecturas\.(?=lec\.)/, "");
  if (!limpio) return false;
  if (limpio.startsWith("lec.")) return Array.isArray(perfil.lecturas) && perfil.lecturas.some((l) => (l as Registro)?.codigo === limpio);
  let v: unknown = limpio.startsWith("hallazgosControlBloqueo") ? mensaje : perfil;
  for (const parte of limpio.split(".")) {
    // Sólo lo propio: "constructor" no es un dato del perfil.
    if (v === null || typeof v !== "object" || !Object.hasOwn(v, parte)) return false;
    v = (v as Registro)[parte];
  }
  return v !== null && v !== undefined;
}

/**
 * De lo que citó, lo que existe; null si nada. El modelo cita a veces varios datos juntos: en la primera corrida del banco (2026-12-24)
 * citó tres reales separados con «;», se buscó la frase entera como una sola ruta y el movimiento se descartó.
 */
function loQueExiste(dato: string | null, mensaje: Registro): string | null {
  const partes = (dato ?? "").split(/[;,\n]|\s+y\s+/).map((x) => x.trim()).filter((x) => x && existeEnElMensaje(x, mensaje));
  return partes.length > 0 ? partes.join("; ") : null;
}

function resolver(crudo: Registro, base: Salida, s: SalidaBase, mensaje: Registro): { movimiento: MovimientoDeLaIA | null; requisito: CodigoDeRequisito | null } {
  const propuso = (SALIDAS as readonly string[]).includes(String(crudo.salida)) ? (crudo.salida as Salida) : null;
  if (propuso === base) return { movimiento: null, requisito: null };
  const m = (crudo.movimiento && typeof crudo.movimiento === "object" ? crudo.movimiento : {}) as Registro;
  const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const elegido = (v: unknown, lista: readonly string[]) => (lista.includes(String(v)) ? String(v) : null);
  const atenuante = elegido(m.atenuante, ATENUANTES);
  const requisito = elegido(m.requisito, REQUISITOS_FIJOS) as CodigoDeRequisito | null;
  const movimiento: MovimientoDeLaIA = {
    desde: base, propuso, hasta: base, motivo: texto(m.motivo), dato: texto(m.dato), atenuante, noVale: null,
  };
  const no = (noVale: PorQueNoVale) => ({ movimiento: { ...movimiento, noVale }, requisito: null });

  if (propuso === null) return no("salida_fuera_de_la_lista");
  if (!salidasPosibles(s).includes(propuso)) return no("fuera_del_margen");
  if (!movimiento.motivo) return no("sin_motivo");
  const dato = loQueExiste(movimiento.dato, mensaje);
  if (!dato) return no("sin_un_dato_del_perfil");
  const citables = s.margen.citaUnAtenuanteDe;
  if (ESCALON[propuso] > ESCALON[base] && citables.length > 0 && !(atenuante && citables.includes(atenuante))) return no("sin_el_atenuante");
  // Sin citarla queda la base y no el escalón del medio: ésa no la propuso nadie.
  if (propuso === "condicionado" && !requisito) return no("sin_un_requisito");
  return { movimiento: { ...movimiento, dato, hasta: propuso }, requisito };
}

/**
 * La respuesta del modelo, ya con las reglas encima. `mensaje` es lo que leyó (`mensajeAlModelo`), para comprobar el dato que cita.
 * Un fallo (sin respuesta, filtro, JSON cortado) sale como en la v36: sin salida y nunca «aprobar».
 */
export function interpretarV37(data: Registro, modelo: string, s: SalidaBase, estandar: EstandarDeLaInstitucion, mensaje: Registro): ResultadoV37 {
  const base = s.salida;
  if (base === null) throw new Error("La consulta está incompleta: no hay salida base y el modelo no debió correr");
  const comun = interpretar(data, modelo);
  if (comun.fallo) return { ...comun, salida: null, movimiento: null, requisitos: [], oferta: null, scoreFueraDeBanda: null };

  const { movimiento, requisito } = resolver(objetoDeLaRespuesta(data), base, s, mensaje);
  const salida = movimiento?.hasta ?? base;
  const [minimo, maximo] = s.bandaDelScore;
  const recortado = Math.max(minimo, Math.min(maximo, comun.score));

  // Lo que la base pedía sigue si la salida sigue siendo un sí. Al subir a Aprobar, lo que pedía ya está en el perfil, salvo la debida
  // diligencia de un PEP: es una obligación, no una duda.
  let requisitos = ESCALON[salida] < ESCALON.condicionado ? [] : s.requisitos;
  if (base === "condicionado" && salida === "aprobar") requisitos = requisitos.filter((r) => r.codigo === "debida_diligencia_reforzada");
  if (requisito && salida === "condicionado" && !requisitos.some((r) => r.codigo === requisito)) {
    const r = estandar.requisitos[requisito];
    requisitos = [...requisitos, { codigo: requisito, momento: r.momento, ...(r.llevaIngresoNecesario ? { ingresoNecesario: s.capacidad.ingreso.ingresoNecesario } : {}) }];
  }
  return {
    ...comun,
    score: recortado,
    scoreFueraDeBanda: recortado === comun.score ? null : comun.score,
    salida,
    recomendacion: RECOMENDACION_DE_LA_SALIDA[salida],
    movimiento,
    requisitos,
    oferta: salida === base ? s.oferta : salida === "cambio_de_condiciones" ? s.ofertaSiSube : null,
  };
}

/**
 * Llama al modelo. Si propuso un movimiento que no vale, la salida vuelve a la base pero su texto explica la otra (c-9f697868, primera corrida del
 * 2026-12-24): se pregunta una vez más, con la salida base como única respuesta posible. Se conserva qué había propuesto y por qué no valió.
 */
export async function puntuarV37(
  pedido: Registro,
  leer: (data: Registro, modelo: string) => ResultadoV37,
  puntuar: typeof puntuarPedido = puntuarPedido,
): Promise<ResultadoV37> {
  const primera = await puntuar(pedido, leer) as ResultadoV37;
  if (!primera.movimiento?.noVale) return primera;
  const config = pedido.output_config as { format: Registro };
  const properties = { ...ESQUEMA_RESPUESTA_V37.properties, salida: { type: "string", enum: [primera.movimiento.desde] } };
  const segunda = await puntuar({ ...pedido, output_config: { ...config, format: { ...config.format, schema: { ...ESQUEMA_RESPUESTA_V37, properties } } } }, leer) as ResultadoV37;
  return {
    ...segunda,
    movimiento: primera.movimiento,
    llamadas: [...(primera.llamadas ?? []), ...(segunda.llamadas ?? [])],
    // La del pedido original: es la que se busca para reutilizar el análisis.
    huellaPedido: primera.huellaPedido,
  };
}

/** Lo que la v37 suma a la fila de `filaDelAnalisis()` (columnas de la migración 159). */
export function columnasDeLaV37(
  r: ResultadoV37,
  s: SalidaBase,
  /** Sin un estándar cargado rige una plantilla: su versión es null y queda anotado cuál. */
  estandar: { version: string | null; plantilla?: string | null; huella: string },
  /** Sin él, la pantalla mostraría una oferta sin decir que se midió con un crédito que la persona no pidió. */
  condiciones: { monto: number; plazoMeses: number; esDeReferencia: boolean },
): Registro {
  return {
    rules_version: MARCO_V37_VERSION,
    // Un bloqueo niega aunque el modelo no haya contestado, igual que el score y la recomendación (filaDelAnalisis()).
    salida: s.motivo === "control_de_bloqueo" ? "negar" : r.salida,
    salida_base: s.salida,
    motivo_de_la_salida_base: s.motivo,
    requisitos: r.requisitos,
    oferta: r.oferta,
    estandar_version: estandar.version ?? (estandar.plantilla ? `plantilla-${estandar.plantilla}` : null),
    estandar_huella: estandar.huella,
    veredicto_riesgo: s.riesgo.nivel,
    veredicto_capacidad: s.capacidadParaLaMatriz,
    veredicto_celda: s.celda,
    movimiento_de_la_ia: r.movimiento,
    score_fuera_de_banda: r.scoreFueraDeBanda,
    banda_del_score: s.bandaDelScore,
    condiciones_medidas: { monto: condiciones.monto, plazoMeses: condiciones.plazoMeses, esDeReferencia: condiciones.esDeReferencia },
  };
}
