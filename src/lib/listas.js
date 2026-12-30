import { NOMBRE_DEL_ESTADO_DE_CALIFICACION } from "../../supabase/functions/_shared/estado-de-la-persona.ts";
import { MODALIDADES, NOMBRE_DEL_PASO } from "../../supabase/functions/_shared/modalidades.ts";
import { faltanAntesDeAprobar, requisitosConSuMarca } from "../../supabase/functions/_shared/requisitos-de-la-solicitud.ts";
import { NOMBRE_DE_LA_RESPUESTA, NOMBRE_DEL_SEGUIMIENTO, reabierta, respuestaVigente, textoDeLaSolicitud } from "../../supabase/functions/_shared/respuesta-de-la-solicitud.ts";
import { NOMBRE_DE_LA_SALIDA } from "../../supabase/functions/_shared/textos-de-la-salida.ts";
import { diaEcuador, formatearFecha, haceCuanto } from "./fechas.js";
import { entero, plural } from "./formatos.js";
import { textoDelCredito } from "./solicitudDeLaPersona.js";

// Lo que la bandeja de solicitudes y la pantalla Personas deciden sin React (scripts/probar-persona.mjs lo prueba): qué filtros valen, qué se
// lee de cada fila y a dónde lleva. Las cuentas, el orden y en qué está cada una los da la base (171).
//
// Los filtros viven en la dirección: la vista se puede compartir, sobrevive a una recarga y al volver del Expediente está como se la dejó.

export const POR_PAGINA = 50;
export const TODAS = "todas";

const pares = (nombres) => Object.entries(nombres);

// ---------- La bandeja: una fila por solicitud ----------

export const ETAPAS_DE_LA_BANDEJA = [
  ["por_decidir", "Por decidir"],
  ["ingresada", "Ingresadas"],
  ["en_analisis", "En análisis"],
  ["respondida", "Respondidas"],
  ["anulada", "Anuladas"],
  [TODAS, "Todas"],
];

export const FILTROS_DE_LA_BANDEJA = {
  recomendada: pares(NOMBRE_DE_LA_SALIDA),
  origen: [["pantalla", "Pantalla"], ["api", "API"]],
  respuesta: pares(NOMBRE_DE_LA_RESPUESTA),
  seguimiento: pares(NOMBRE_DEL_SEGUIMIENTO),
};

export const ORDENES_DE_LA_BANDEJA = [
  ["vence", "Vence antes", ["vigente_hasta", true]],
  ["antigua", "Más antigua", ["creada_el", true]],
  ["reciente", "Más reciente", ["creada_el", false]],
  ["monto", "Monto más alto", ["monto", false]],
];

// Un valor que no es de la lista no filtra: una dirección vieja o mal copiada daría una tabla vacía sin que ningún filtro se vea puesto.
const elegido = (params, clave, opciones, porOmision = "") => (opciones.some(([valor]) => valor === params.get(clave)) ? params.get(clave) : porOmision);
const pagina = (params) => Math.max(0, Math.trunc(Number(params.get("pagina"))) || 0);
const dia = (params, clave) => (/^\d{4}-\d{2}-\d{2}$/.test(params.get(clave) ?? "") ? params.get(clave) : "");
const busqueda = (params) => (params.get("q") ?? "").trim();

export function filtrosDeLaBandeja(params) {
  const estado = elegido(params, "estado", ETAPAS_DE_LA_BANDEJA, "por_decidir");
  // La Respuesta y el Seguimiento sólo se eligen donde los hay, y las fechas donde la lista crece sin fin.
  const hayRespuestas = ["respondida", TODAS].includes(estado);
  const hayFechas = hayRespuestas || estado === "anulada";
  return {
    estado,
    busqueda: busqueda(params),
    recomendada: elegido(params, "recomendada", FILTROS_DE_LA_BANDEJA.recomendada),
    origen: elegido(params, "origen", FILTROS_DE_LA_BANDEJA.origen),
    respuesta: hayRespuestas ? elegido(params, "respuesta", FILTROS_DE_LA_BANDEJA.respuesta) : "",
    seguimiento: hayRespuestas ? elegido(params, "seguimiento", FILTROS_DE_LA_BANDEJA.seguimiento) : "",
    desde: hayFechas ? dia(params, "desde") : "",
    hasta: hayFechas ? dia(params, "hasta") : "",
    orden: elegido(params, "orden", ORDENES_DE_LA_BANDEJA, estado === "por_decidir" ? "vence" : "reciente"),
    pagina: pagina(params),
    hayRespuestas,
    hayFechas,
  };
}

/** ¿Hay algo que limpiar? El estado y el orden no cuentan: no esconden nada que no se vea arriba. */
export const hayFiltros = (f) => ["busqueda", "recomendada", "origen", "respuesta", "seguimiento", "desde", "hasta", "segmento", "consulta", "solicitudes"].some((k) => f[k] && f[k] !== f.porOmision?.[k]);

export const SIN_SOLICITUDES = {
  por_decidir: "No hay solicitudes por decidir.",
  ingresada: "No hay solicitudes esperando que empiece el análisis.",
  en_analisis: "No hay solicitudes en análisis.",
  respondida: "Todavía no se respondió ninguna solicitud.",
  anulada: "No hay solicitudes anuladas.",
  [TODAS]: "Todavía no hay solicitudes.",
};

const enLaBandeja = (cedula) => `/solicitudes?${new URLSearchParams({ estado: TODAS, q: cedula })}`;

/** Las demás solicitudes de la misma persona, o null. Lleva a la bandeja y no al Expediente: ahí están también las de quien nunca se consultó. */
export const otrasDeLaFila = (f) => (f.otras > 0 ? { texto: f.otras === 1 ? "Otra solicitud" : `Otras ${entero(f.otras)} solicitudes`, a: enLaBandeja(f.identificacion) } : null);

export const rutaDeLaPersona = (cedula) => `/personas/${encodeURIComponent(cedula)}`;

/** La que espera o está corriendo se abre en su pantalla, donde se empieza y se ve cada paso; las demás, en el Expediente. */
export function rutaDeLaSolicitud(f) {
  if (!f.client_id || ["ingresada", "en_analisis"].includes(f.en_que_esta)) return `/solicitud/${f.id}`;
  return `${rutaDeLaPersona(f.identificacion)}?solicitud=${f.id}`;
}

export const creditoDeLaFila = (f) => (f.monto ? textoDelCredito(f.monto, f.plazo_meses) : "Sin condiciones de crédito");
export const detalleDelCredito = (f) => [MODALIDADES[f.modalidad]?.nombre ?? f.modalidad, f.origen === "api" ? "API" : "Pantalla", formatearFecha(f.creada_el)].join(" · ");

/** Lo que hace falta saber junto a la recomendación: con qué monto entra, o cuántos requisitos faltan para poder aprobarla. */
export function detalleDeLaRecomendacion(f) {
  // Una evaluación de la API se entrega así si el modelo no contestó a tiempo: la decide una persona, y la celda vacía parecía un error.
  if (!f.recomendada) return ["por_decidir", "respondida"].includes(f.en_que_esta) ? "Sin recomendación" : null;
  if (f.oferta?.monto && f.oferta?.plazoMeses) return `Entra con ${textoDelCredito(f.oferta.monto, f.oferta.plazoMeses)}`;
  if (f.en_que_esta !== "por_decidir") return null;
  const antes = requisitosConSuMarca(f.requisitos, f.requisitos_recibidos).filter((r) => r.momento !== "antes_de_desembolsar");
  const faltan = faltanAntesDeAprobar(antes).length;
  if (!antes.length) return null;
  if (!faltan) return "Requisitos completos";
  return `${faltan === 1 ? "Falta" : "Faltan"} ${faltan < antes.length ? `${entero(faltan)} de ` : ""}${plural(antes.length, "requisito")}`;
}

/** Hasta cuándo vale la calificación de una que espera respuesta. `tono`: cuidado o mal, si apura. */
export function vigenciaDeLaFila(f, ahora = new Date()) {
  if (f.en_que_esta !== "por_decidir" || !f.vigente_hasta) return null;
  const hasta = new Date(f.vigente_hasta);
  if (hasta < ahora) return { texto: `Venció el ${formatearFecha(hasta)}`, tono: "mal" };
  if (diaEcuador(hasta) === diaEcuador(ahora)) return { texto: "Vence hoy", tono: "cuidado" };
  if (diaEcuador(hasta) === diaEcuador(new Date(ahora.getTime() + 86_400_000))) return { texto: "Vence mañana", tono: "cuidado" };
  return { texto: `Vale hasta el ${formatearFecha(hasta)}`, tono: null };
}

/**
 * En qué está, partido para la tabla: { respuesta, estado, detalle }. La primera parte de `textoDeLaSolicitud()` va arriba y el resto abajo,
 * con lo que hace falta para saber si apura: hace cuánto espera, en qué paso va, cuándo se contestó.
 */
export function enQueEstaLaFila(f) {
  const [arriba, ...resto] = textoDeLaSolicitud(f).split(" · ");
  const conFecha = (...partes) => partes.filter(Boolean).join(" · ") || null;
  const respuesta = respuestaVigente(f);
  if (respuesta) {
    return { respuesta: respuesta.respuesta, estado: arriba, detalle: conFecha(...resto, formatearFecha(f.seguimiento_el ?? f.decidida_el)) };
  }
  let detalle = null;
  if (f.en_que_esta === "por_decidir") {
    const hace = haceCuanto(f.evaluada_el ?? f.creada_el);
    if (reabierta(f)) detalle = `Reabierta ${haceCuanto(f.decisiones.at(-1).decididaEl)}`;
    else if (f.viene_de) detalle = f.viene_de_creada_el ? `Continúa la del ${formatearFecha(f.viene_de_creada_el)}` : "Continúa una anterior";
    else detalle = hace === "recién" ? "Recién evaluada" : `Espera ${hace}`;
  } else if (f.en_que_esta === "ingresada") {
    detalle = f.origen === "api" ? "En la cola" : "Guardada sin analizar";
  } else if (f.en_que_esta === "en_analisis") {
    const paso = f.pasos?.find((p) => p.estado === "fallido") ?? f.pasos?.find((p) => p.estado !== "hecho");
    detalle = paso ? (NOMBRE_DEL_PASO[paso.paso] ?? null) : null;
  } else {
    const el = f.seguimiento_el ?? f.decidida_el;
    detalle = conFecha(...resto, el ? formatearFecha(el) : null);
  }
  return { respuesta: null, estado: arriba, detalle };
}

// ---------- Personas: una fila por persona ----------

export const ESTADOS_DE_PERSONAS = [[TODAS, "Todas"], ...pares(NOMBRE_DEL_ESTADO_DE_CALIFICACION)];

export const FILTROS_DE_PERSONAS = {
  consulta: [["consultadas", "Consultadas"], ["volver", "Para volver a consultar"], ["manual", "Revisión manual"], ["nunca", "Nunca consultadas"], [TODAS, "Todas"]],
  solicitudes: [["con", "Con solicitudes"], ["varias", "Con más de una"], ["sin", "Sin solicitudes"]],
};

export const ORDENES_DE_PERSONAS = [
  ["reciente", "Más reciente", ["ultima_actividad", false]],
  ["score", "Score más alto", ["score", false]],
  ["ingreso", "Mayor ingreso reportado al IESS", ["fuente_piso_ingreso", false]],
  ["nombre", "Nombre", ["nombre", true]],
];

export function filtrosDePersonas(params) {
  const q = busqueda(params);
  const solicitudes = elegido(params, "solicitudes", FILTROS_DE_PERSONAS.solicitudes);
  // Al entrar se ven sólo las ya consultadas (negocio, 2026-12-29): las otras 15.000 taparían el trabajo. Quien busca a alguien, o pide las que
  // tienen solicitudes, busca en todas: si no, «no coincide» sería falso.
  const consulta = q || ["con", "varias"].includes(solicitudes) ? TODAS : "consultadas";
  return {
    estado: elegido(params, "estado", ESTADOS_DE_PERSONAS, TODAS),
    busqueda: q,
    // Los segmentos salen de la cartera: se comprueba sólo la forma.
    segmento: /^[a-z_]+$/.test(params.get("segmento") ?? "") ? params.get("segmento") : "",
    consulta: elegido(params, "consulta", FILTROS_DE_PERSONAS.consulta, consulta),
    solicitudes,
    orden: elegido(params, "orden", ORDENES_DE_PERSONAS, "reciente"),
    pagina: pagina(params),
    porOmision: { consulta },
  };
}

/**
 * Los estados de calificación en Monitoreo: cuántas personas consultadas hay en cada uno, qué parte son y la lista de Personas que las muestra.
 * Un estado sin nadie va igual, con su cero: que ninguna esté calificada es un dato. Con alguna calificada, además qué se le contestó: decir
 * que alguien la revisó sin decir la Respuesta se lee como que es apta.
 */
export function estadosParaMonitoreo({ conteos, respuestas }) {
  const parte = (n, total) => (total ? (n / total) * 100 : 0);
  return {
    estados: pares(NOMBRE_DEL_ESTADO_DE_CALIFICACION).map(([estado, nombre]) => ({ estado, nombre, n: conteos[estado] ?? 0, pct: parte(conteos[estado] ?? 0, conteos[TODAS]), enlace: `/personas?estado=${estado}` })),
    respuestas: conteos.calificado ? pares(NOMBRE_DE_LA_RESPUESTA).map(([respuesta, nombre]) => ({ respuesta, nombre, n: respuestas[respuesta] ?? 0, pct: parte(respuestas[respuesta] ?? 0, conteos.calificado) })) : [],
  };
}

/** Las solicitudes que se ven en la fila de una persona: primero las que esperan algo y después las más nuevas. `filas`: de la más nueva a la más vieja. */
export function solicitudesALaVista(filas, cuantas = 2) {
  const abierta = (f) => !["respondida", "anulada"].includes(f.en_que_esta);
  const lista = [...(filas ?? []).filter(abierta), ...(filas ?? []).filter((f) => !abierta(f))];
  return { aLaVista: lista.slice(0, cuantas), total: lista.length, irATodas: lista.length > cuantas ? enLaBandeja(lista[0].identificacion) : null };
}

/** Lo que hay que saber de la última consulta, o null si está completa. */
export function avisoDeLaConsulta(p) {
  const avisos = { consulta_fallida: "La consulta falló", consulta_incompleta: "Consulta incompleta", revision_manual: "Revisión manual" };
  return avisos[p.estado_de_la_consulta] ?? (p.consulta_posterior_incompleta ? "La consulta más reciente vino incompleta" : null);
}
