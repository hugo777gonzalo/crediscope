// El estado de calificación de la persona (docs/definiciones-estados-y-respuestas.md,
// sección 1) y lo que la institución responde a una solicitud (134).
//
// El estado se calcula desde los hechos y no se escribe a mano en ningún lado
// (negocio, 2026-10-12): uno guardado aparte se desfasa de los hechos el primer
// día que alguien corrige una respuesta. Lo importan la pantalla y las
// funciones: una sola implementación.
//
// Hasta el 2026-12-29 eran Prospecto, En proceso, Preaprobado, Aprobado y No
// aprobado. El negocio los separó: aprobar o negar es una respuesta, y es de la
// solicitud. El otro dato de la persona, su tipo (Prospecto, Cliente activo,
// Cliente inactivo), sale de los créditos, que todavía no existen: no se calcula.

import { estadoDeLaApi, type FilaDeLaCola } from "./cola-de-evaluaciones.ts";

export type EstadoDeCalificacion = "sin_analizar" | "en_analisis" | "analizado" | "calificado";

export const NOMBRE_DEL_ESTADO_DE_CALIFICACION: Record<EstadoDeCalificacion, string> = {
  sin_analizar: "Sin analizar",
  en_analisis: "En análisis",
  analizado: "Analizado",
  calificado: "Calificado",
};

export type Decision = "aprobado" | "rechazado" | "desistido";
/** Lo que contesta la institución. Desistir no es una respuesta: lo hace quien pidió el crédito. */
export type Respuesta = Exclude<Decision, "desistido">;

// En femenino: la respuesta es de la solicitud, no de la persona (docs/definiciones-estados-y-respuestas.md). Las claves guardadas no cambian.
export const NOMBRE_DE_LA_DECISION: Record<Decision, string> = {
  aprobado: "Aprobada",
  rechazado: "Negada",
  desistido: "Desistió",
};

/**
 * ¿Entró y todavía no empezó a analizarse? Es la «recibida» de la API, con su misma regla: ningún paso corrió ni se intentó. Le pasa a la que
 * espera en la cola y a la que se guardó sin analizar; decir «En análisis» de ésas era decir que alguien las estaba mirando (negocio, 2026-12-29).
 */
export function sinEmpezar(s: Partial<FilaDeLaCola> | null | undefined): boolean {
  return Boolean(s?.pasos?.length) && estadoDeLaApi(s as FilaDeLaCola) === "recibida";
}

// Lo que hace falta de una solicitud para saber en qué está la persona.
export interface HechosDeUnaSolicitud {
  id: string;
  creada_el: string;
  estado: string;
  /** Entró y ningún paso de su evaluación empezó. */
  ingresada: boolean;
  /** Tiene un análisis, aunque después fallara otro paso o la persona desistiera. */
  analizada: boolean;
  desistio: boolean;
  respuesta: Respuesta | null;
  respondida_el: string | null;
}

export interface CalificacionDeLaPersona {
  estado: EstadoDeCalificacion;
  /** Sólo en Calificado: decir que alguien la revisó sin decir qué contestó se lee como que es apta. */
  respuesta: Respuesta | null;
}

const marca = (iso: string | null | undefined) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : -Infinity;
};

// La última por esa fecha; el id desempata para que el resultado no dependa del orden en que llegaron las filas.
function ultimaPor(solicitudes: HechosDeUnaSolicitud[], fecha: "creada_el" | "respondida_el"): HechosDeUnaSolicitud | null {
  return [...solicitudes].sort((a, b) => marca(b[fecha]) - marca(a[fecha]) || (a.id < b.id ? 1 : -1))[0] ?? null;
}

// Abierta: se está analizando o espera la respuesta. Una Ingresada todavía no
// dice nada de la persona; una evaluación que no se completó o se canceló,
// tampoco: contarlas la dejaba En proceso para siempre.
const estaAbierta = (s: HechosDeUnaSolicitud) => !s.respuesta && !s.desistio && (s.estado === "evaluada" || (s.estado === "en_evaluacion" && !s.ingresada));

/**
 * Con varias solicitudes manda la última que siga abierta y, si no hay ninguna, la última respondida (negocio, 2026-12-29): con una negada y
 * otra en análisis, la persona está En análisis. `tieneAnalisis`: si hay un análisis completo de la persona hecho sin solicitud, con el crédito
 * de referencia o en un lote; sin eso, a quien sólo pasó por un lote se la daba por no analizada.
 */
export function estadoDeCalificacion(solicitudes: HechosDeUnaSolicitud[], { tieneAnalisis = false }: { tieneAnalisis?: boolean } = {}): CalificacionDeLaPersona {
  const abierta = ultimaPor(solicitudes.filter(estaAbierta), "creada_el");
  if (abierta) return { estado: abierta.estado === "evaluada" ? "analizado" : "en_analisis", respuesta: null };
  const respondida = ultimaPor(solicitudes.filter((s) => s.respuesta), "respondida_el");
  if (respondida) return { estado: "calificado", respuesta: respondida.respuesta };
  return { estado: tieneAnalisis || solicitudes.some((s) => s.analizada) ? "analizado" : "sin_analizar", respuesta: null };
}

const esRespuesta = (d: unknown): d is Respuesta => d === "aprobado" || d === "rechazado";

// Desde una fila de `solicitudes` tal como la lee la pantalla o la función. La
// respuesta es la última que dio la institución aunque después la persona
// desistiera: desistir se guarda todavía como una decisión más (134) y taparía
// que alguien ya la había revisado.
export function hechosDeLaFila(fila: Record<string, any>): HechosDeUnaSolicitud {
  const decisiones: Record<string, any>[] = fila.decisiones?.length ? fila.decisiones : [{ decision: fila.decision, decididaEl: fila.decidida_el }];
  const respuesta = decisiones.filter((d) => esRespuesta(d?.decision)).pop() ?? null;
  return {
    id: fila.id,
    creada_el: fila.creada_el,
    estado: fila.estado,
    ingresada: sinEmpezar(fila),
    analizada: Boolean(fila.analysis_result_id),
    desistio: fila.decision === "desistido",
    respuesta: respuesta?.decision ?? null,
    respondida_el: respuesta?.decididaEl ?? null,
  };
}

// Qué decisiones se pueden marcar sobre una solicitud. La regla es la misma que
// aplica decidir_solicitud() en la base (134).
export function decisionesPosibles(estadoDeLaSolicitud: string): Decision[] {
  return estadoDeLaSolicitud === "evaluada" ? ["aprobado", "rechazado", "desistido"] : ["desistido"];
}

export const MOTIVO_MINIMO = 5;
export const MOTIVO_MAXIMO = 1000;

export function validarDecision(decision: unknown, motivo: unknown, estadoDeLaSolicitud: string): string[] {
  const errores: string[] = [];
  if (decision !== "aprobado" && decision !== "rechazado" && decision !== "desistido") {
    errores.push("La decisión es «aprobado», «rechazado» o «desistido».");
  } else if (!decisionesPosibles(estadoDeLaSolicitud).includes(decision)) {
    errores.push("Aprobar o rechazar se puede sólo con la evaluación terminada.");
  }
  const texto = typeof motivo === "string" ? motivo.trim() : "";
  if (texto.length < MOTIVO_MINIMO) errores.push("Escribí el motivo de la decisión.");
  if (texto.length > MOTIVO_MAXIMO) errores.push("El motivo puede tener hasta 1.000 caracteres.");
  return errores;
}
