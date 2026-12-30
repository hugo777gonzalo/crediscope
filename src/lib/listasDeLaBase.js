import { NOMBRE_DE_LA_RESPUESTA } from "../../supabase/functions/_shared/respuesta-de-la-solicitud.ts";
import { supabase } from "./supabaseClient.js";
import { PARA_NOMBRAR_LA_SOLICITUD } from "./api.js";
import { finDelDia, inicioDelDia } from "./fechas.js";
import { ORDENES_DE_LA_BANDEJA, ORDENES_DE_PERSONAS, POR_PAGINA, TODAS } from "./listas.js";
import { traerTodas } from "./paginar.js";

// Las lecturas de la bandeja de solicitudes y de Personas (171). Aparte de api.js para que los textos de la salida y el simulador, que usa
// listas.js, no viajen en el paquete principal.
//
// Una fila por solicitud y una fila por persona. Se filtran, se ordenan y se paginan en la base: con 2.000 solicitudes por mes no se puede traer
// todo al navegador. En qué está cada una lo calcula la vista con la misma regla que la pantalla.

// Una sola caja para cédula y nombre: el analista tiene uno de los dos y no tiene por qué decirnos cuál. Los dígitos se buscan por el principio
// de la cédula, las letras por cualquier parte del nombre. Es la misma regla de los conteos en la base.
const queCoincida = (q, busqueda, cedula) => (!busqueda ? q : /^\d+$/.test(busqueda) ? q.like(cedula, `${busqueda}%`) : q.ilike("nombre", `%${busqueda}%`));

async function paginaDeLaLista(armar, pagina) {
  const pedir = (n) => armar().range(n * POR_PAGINA, (n + 1) * POR_PAGINA - 1);
  let r = await pedir(pagina);
  // Un tramo que empieza después de la última fila es un error de PostgREST, no una lista vacía: pasa con una dirección guardada.
  if (r.error?.code === "PGRST103" && pagina > 0) {
    pagina = 0;
    r = await pedir(0);
  }
  if (r.error) throw r.error;
  return { filas: r.data ?? [], total: r.count ?? 0, pagina };
}

// Los números de arriba van aparte de la lista porque la lista viene paginada. Un estado sin filas no viene: es un cero.
async function contarPorEstado(funcion, clave, parametros) {
  const { data, error } = await supabase.rpc(funcion, Object.fromEntries(Object.entries(parametros).map(([k, v]) => [k, v || null])));
  if (error) throw error;
  const cuantas = Object.fromEntries((data ?? []).map((f) => [f[clave], Number(f.cuantas)]));
  return { ...cuantas, [TODAS]: Object.values(cuantas).reduce((a, b) => a + b, 0) };
}

export async function getBandejaDeSolicitudes(f) {
  // `desde` y `hasta` llegan como día suelto y se expanden al día completo en hora de Ecuador: si no, «hasta el 15» dejaba afuera el 15.
  const [desde, hasta] = [f.desde ? inicioDelDia(f.desde) : null, f.hasta ? finDelDia(f.hasta) : null];
  const [, , [columna, ascendente]] = ORDENES_DE_LA_BANDEJA.find(([clave]) => clave === f.orden);
  const armar = () => {
    let q = queCoincida(supabase.from("solicitudes_en_lista").select("*", { count: "exact" }), f.busqueda, "identificacion");
    if (f.estado !== TODAS) q = q.eq("en_que_esta", f.estado);
    if (f.recomendada) q = q.eq("recomendada", f.recomendada);
    if (f.origen) q = q.eq("origen", f.origen);
    if (f.respuesta) q = q.eq("decision", f.respuesta);
    if (f.seguimiento) q = q.eq("seguimiento", f.seguimiento);
    if (desde) q = q.gte("creada_el", desde);
    if (hasta) q = q.lte("creada_el", hasta);
    // Sin fecha o sin monto, al final. El id desempata: con un orden a medias, la misma fila puede salir en dos páginas y otra en ninguna.
    q = q.order(columna, { ascending: ascendente, nullsFirst: false });
    return (columna === "creada_el" ? q : q.order("creada_el", { ascending: false })).order("id");
  };
  const [lista, conteos] = await Promise.all([
    paginaDeLaLista(armar, f.pagina),
    contarPorEstado("solicitudes_por_estado", "en_que_esta", {
      p_busqueda: f.busqueda, p_recomendada: f.recomendada, p_origen: f.origen, p_respuesta: f.respuesta, p_seguimiento: f.seguimiento, p_desde: desde, p_hasta: hasta,
    }),
  ]);
  return { ...lista, conteos };
}

const POR_LA_CONSULTA = {
  consultadas: (q) => q.eq("consultada", true),
  volver: (q) => q.eq("volver_a_consultar", true),
  manual: (q) => q.eq("estado_de_la_consulta", "revision_manual"),
  nunca: (q) => q.eq("consultada", false),
};
const POR_LAS_SOLICITUDES = { con: (q) => q.gt("solicitudes", 0), varias: (q) => q.gt("solicitudes", 1), sin: (q) => q.eq("solicitudes", 0) };

/**
 * Para Monitoreo: cuántas personas consultadas hay en cada estado, con la misma cuenta que abre en Personas, y la Respuesta de las calificadas.
 * Lo segundo se pide sólo si hay alguna: son tres recorridos más de la lista de personas.
 */
export async function getEstadosDeCalificacion() {
  const conteos = await contarPorEstado("personas_por_estado", "estado_de_calificacion", { p_consulta: "consultadas" });
  if (!conteos.calificado) return { conteos, respuestas: {} };
  const contar = async (respuesta) => {
    const { count, error } = await supabase
      .from("personas_en_lista")
      .select("client_id", { count: "exact", head: true })
      .eq("es_sintetico", false)
      .eq("consultada", true)
      .eq("estado_de_calificacion", "calificado")
      .eq("respuesta", respuesta);
    if (error) throw error;
    return [respuesta, count ?? 0];
  };
  return { conteos, respuestas: Object.fromEntries(await Promise.all(Object.keys(NOMBRE_DE_LA_RESPUESTA).map(contar))) };
}

/** Cada fila trae `lasSolicitudes`, de la más nueva a la más vieja. */
export async function getPersonas(f) {
  const [, , [columna, ascendente]] = ORDENES_DE_PERSONAS.find(([clave]) => clave === f.orden);
  const armar = () => {
    // Sin las personas sintéticas de Aval (118); se siguen abriendo por su cédula.
    let q = queCoincida(supabase.from("personas_en_lista").select("*", { count: "exact" }).eq("es_sintetico", false), f.busqueda, "cedula");
    if (f.estado !== TODAS) q = q.eq("estado_de_calificacion", f.estado);
    if (f.segmento) q = q.eq("fuente_segmento", f.segmento);
    q = POR_LA_CONSULTA[f.consulta]?.(q) ?? q;
    q = POR_LAS_SOLICITUDES[f.solicitudes]?.(q) ?? q;
    // Las que hay que volver a consultar, al final en cualquier orden (QA del 2026-11-05).
    q = q.order("volver_a_consultar").order(columna, { ascending: ascendente, nullsFirst: false });
    return (columna === "ultima_actividad" ? q : q.order("ultima_actividad", { ascending: false })).order("client_id");
  };
  const [lista, conteos] = await Promise.all([
    paginaDeLaLista(armar, f.pagina),
    contarPorEstado("personas_por_estado", "estado_de_calificacion", { p_busqueda: f.busqueda, p_segmento: f.segmento, p_consulta: f.consulta, p_solicitudes: f.solicitudes }),
  ]);
  const conSolicitudes = lista.filas.filter((p) => p.solicitudes > 0).map((p) => p.cedula);
  const { filas } = conSolicitudes.length
    ? await traerTodas((opciones) =>
        supabase
          .from("solicitudes_en_lista")
          .select(`${PARA_NOMBRAR_LA_SOLICITUD}, client_id, en_que_esta`, opciones)
          .in("identificacion", conSolicitudes)
          .order("creada_el", { ascending: false })
          .order("id"),
      )
    : { filas: [] };
  return { ...lista, filas: lista.filas.map((p) => ({ ...p, lasSolicitudes: filas.filter((s) => s.identificacion === p.cedula) })), conteos };
}
