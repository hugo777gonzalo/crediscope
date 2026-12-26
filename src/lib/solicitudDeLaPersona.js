import { completitudDeLaConsulta, FUENTES, obligatoriasSinRespuesta, porQueElAnalisisSeMarca, recomendacionDeLaEntrega } from "../../supabase/functions/_shared/calidad-de-la-consulta.ts";
import { NOMBRE_DE_LA_DECISION } from "../../supabase/functions/_shared/estado-de-la-persona.ts";
import { NOMBRE_DEL_NIVEL_DE_RIESGO, NOMBRE_DE_LA_SALIDA } from "../../supabase/functions/_shared/textos-de-la-salida.ts";
import { MODALIDADES } from "../../supabase/functions/_shared/modalidades.ts";
import { simularCredito } from "../../supabase/functions/_shared/simulador-credito.ts";
import { ETIQUETA_ORIGEN, origenDeFuente } from "./ingresosCampos.js";
import { diaEcuador, formatearFecha, formatearFechaHora } from "./fechas.js";
import { moneda, plural } from "./formatos.js";

// Lo que la pantalla de la persona calcula sin React (scripts/probar-persona.mjs lo prueba).
//
// El centro es la solicitud de crédito y una persona puede tener varias (negocio, 2026-12-25): la recomendación, la capacidad, los
// requisitos y la decisión son de UNA solicitud; los ingresos, las deudas y el perfil son de la persona. Un análisis hecho sin solicitud
// se mide con el crédito de referencia y se elige aparte, con esta clave en la dirección.
export const REFERENCIA = "referencia";

export const PESTANAS = [
  { id: "resumen", texto: "Resumen", grupo: "solicitud" },
  { id: "capacidad", texto: "Capacidad de pago", grupo: "solicitud" },
  { id: "ingresos", texto: "Fuentes de Ingreso", grupo: "persona" },
  { id: "deudas", texto: "Deudas", grupo: "persona" },
  { id: "perfil", texto: "Perfil de la Persona", grupo: "persona" },
  { id: "cronologia", texto: "Cronología", grupo: "persona" },
];

// Las secciones del Expediente anterior eran anclas (#ingresos): los enlaces guardados siguen llevando al mismo tema.
const PESTANA_DEL_ANCLA = { analisis: "resumen", tiempo: "cronologia", auditoria: "cronologia" };

export function pestanaDeLaDireccion(tab, ancla) {
  const existe = (id) => PESTANAS.some((p) => p.id === id);
  if (existe(tab)) return tab;
  const a = String(ancla ?? "").replace("#", "");
  if (existe(a)) return a;
  return PESTANA_DEL_ANCLA[a] ?? "resumen";
}

export const mayuscula = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

export const textoDelCredito = (monto, plazoMeses) => `${moneda(Number(monto))} a ${plural(Number(plazoMeses), "mes", "meses")}`;

/** El último análisis que no salió de una solicitud, o null. `analisisPrevios`: del más nuevo al más viejo. */
export function analisisDeReferencia(analisisPrevios, solicitudes) {
  const deSolicitudes = new Set((solicitudes ?? []).map((s) => s.analysis_result_id).filter(Boolean));
  return (analisisPrevios ?? []).find((a) => !deSolicitudes.has(a.id)) ?? null;
}

/** Qué se muestra: la solicitud de la dirección, la última, o el crédito de referencia. `solicitudes`: de la más nueva a la más vieja. */
export function elegida(solicitudes, pedida) {
  if (pedida === REFERENCIA) return REFERENCIA;
  return solicitudes.find((s) => s.id === pedida)?.id ?? solicitudes[0]?.id ?? REFERENCIA;
}

function cuota(solicitud, credito) {
  if (!solicitud?.monto || !credito?.monto || !credito?.plazoMeses) return null;
  const r = simularCredito({
    monto: Number(credito.monto),
    plazoMeses: Number(credito.plazoMeses),
    tasaNominalAnualPorcentaje: Number(solicitud.tasa_nominal_anual),
    sistema: solicitud.sistema,
    desgravamen: solicitud.desgravamen,
  });
  return r.ok ? r.simulacion.cuotaPrimerMes : null;
}

/**
 * La recomendación a la vista, venga de una solicitud o de un análisis con el crédito de referencia. `analisis` es la fila de
 * analysis_results y puede faltar en una solicitud cuyo análisis se borró: entonces vale el resumen que guardó la solicitud.
 */
export function casoDeLaPersona({ solicitud = null, analisis = null, estadoDeLaConsulta = null }) {
  const r = solicitud?.resultado?.analisis ?? null;
  if (!r && !analisis) return null;
  if (analisis?.fallo) return { fallo: true };
  const completitud = r?.completitud ?? (analisis?.veredicto_origen === "modelo" ? completitudDeLaConsulta(estadoDeLaConsulta) : null);
  const oferta = r?.oferta ?? analisis?.oferta ?? null;
  const pedido = solicitud?.monto
    ? { monto: Number(solicitud.monto), plazoMeses: solicitud.plazo_meses, esDeReferencia: false }
    : (r?.condiciones ?? analisis?.condiciones_medidas ?? null);
  return {
    fallo: false,
    score: r?.score ?? analisis?.crediscope_score ?? null,
    rango: analisis?.banda_del_score ?? null,
    salida: r?.salida ?? analisis?.salida ?? null,
    recomendacion: r?.recomendacion ?? recomendacionDeLaEntrega(analisis?.recomendacion ?? null, completitud),
    motivo: r?.motivo ?? analisis?.motivo_de_la_salida_base ?? null,
    requisitos: r?.requisitos ?? analisis?.requisitos ?? [],
    movimiento: r?.movimiento ?? analisis?.movimiento_de_la_ia ?? null,
    porUnControl: (r?.veredictoOrigen ?? analisis?.veredicto_origen) === "control_bloqueo",
    completitud,
    pedido,
    oferta,
    // Con una oferta manda su cuota: es la que entra.
    cuota: oferta ? cuota(solicitud, oferta) : (solicitud?.resultado?.capacidad?.capacidad?.cuotaNueva ?? cuota(solicitud, pedido)),
  };
}

/** El estado de una solicitud en el selector: la decisión de la institución y, sin ella, cómo va la evaluación. */
export function estadoDeLaSolicitud(s) {
  if (s.decision) return NOMBRE_DE_LA_DECISION[s.decision] ?? s.decision;
  if (s.estado === "en_evaluacion") return "En evaluación";
  if (s.estado === "fallida") return "No se completó";
  return "Sin decidir";
}

/**
 * De qué vive la persona, una línea por fuente: la que tiene monto lo dice. Sólo las vigentes: una fuente que cesó no explica el ingreso
 * de hoy. La que se deduce de la nómina que paga va con el nombre de la clasificación: «Nómina» a secas se leía como un sueldo que cobra, y
 * es lo que les paga a otros (c-5aaeeae1, 2026-12-26).
 */
export function fuentesIdentificadas(f) {
  return (f?.fuentes ?? [])
    .filter((x) => x.vigenteAlCorte !== false)
    .map((x) => {
      const origen = origenDeFuente(x);
      const tipo = mayuscula(x.tipo) || null;
      return {
        nombre: ["iess", "nomina", "otra"].includes(origen) ? (tipo ?? ETIQUETA_ORIGEN[origen]) : ETIQUETA_ORIGEN[origen],
        detalle: x.empleador ?? null,
        monto: x.montoMensualReportado ? Number(x.montoMensualReportado) : null,
      };
    });
}

// De dónde sale cada hallazgo del control (hechos/controles.ts). `basesInternas` trae además los aportes: acá importa por sus listas.
const FUENTES_DEL_CONTROL = ["general", "listasControl", "listaNegra", "basesInternas", "demandas", "denuncias", "antecedentesPenales"];
const temaDelControl = (fuente) => (fuente === "basesInternas" ? "las listas internas" : FUENTES[fuente].tema);

/**
 * Lo que no se pudo mirar al buscar en las listas de control. `faltan`: sin eso no se puede decir «Sin hallazgos» (salía en verde con la
 * identidad sin contestar: c-8b595446, 2026-12-26). `sinDato`: el impedimento, que el negocio aceptó como secundario; se dice y nada más.
 */
export function controlesSinRespuesta(estadoPorFuente) {
  const sinRespuesta = obligatoriasSinRespuesta(estadoPorFuente);
  return {
    faltan: FUENTES_DEL_CONTROL.filter((x) => sinRespuesta.includes(x)).map(temaDelControl),
    sinDato: estadoPorFuente?.impedimentoCargosPublicos === "error" ? [FUENTES.impedimentoCargosPublicos.tema] : [],
  };
}

/**
 * Con qué consulta de Equifax se evaluó la solicitud, si no es la última. La capacidad de pago queda con la de ese día y Deudas muestra la
 * última: sin decirlo, la cuota mensual parecía un error (c-5aaeeae1). null si es la misma o si no usó Equifax.
 */
export function equifaxDeLaSolicitud(solicitud, ultima) {
  const usada = solicitud?.resultado?.buro;
  if (!usada?.consultaId || !ultima?.id || usada.consultaId === ultima.id) return null;
  return { fecha: usada.consultadoEl, ultima: ultima.created_at, cuota: solicitud.resultado.capacidad?.capacidad?.obligacionesActuales ?? null };
}

const CONSULTAS_A_BUROS = { "equifax.consulta": "Consulta a Equifax", "aval.consulta": "Consulta a Aval" };

/**
 * La cronología: consultas, análisis, solicitudes y decisiones, de lo último a lo primero. Hasta el 2026-12-25 cerraba siempre con «Nadie
 * registró qué se resolvió», aunque la decisión estuviera anotada en la solicitud: el Expediente no leía las solicitudes.
 */
export function cronologia({ client, consultas, analisisPrevios, auditoria, solicitudes }) {
  const estadoPorPerfil = new Map((consultas ?? []).map((c) => [c.id, c.estado_por_fuente]));
  const deConsultas = (consultas ?? []).map((c) => ({
    clave: `perfil-${c.id}`,
    tipo: "consulta",
    cuando: c.created_at,
    que: c.origen === "lote" ? "Consulta dentro de una corrida por lote" : "Consulta a la fuente de datos",
    segmento: c.fuente_segmento ?? null,
    ingreso: c.fuente_piso_ingreso ?? null,
    corte: c.fuente_corte ?? null,
    enlace: `/historial/perfil/${c.id}`,
  }));
  const deAnalisis = (analisisPrevios ?? []).map((a) => ({
    clave: `analisis-${a.id}`,
    tipo: "analisis",
    cuando: a.created_at,
    que: a.fallo_tipo ? "Análisis con IA: no se completó" : "Análisis con IA",
    fallo: a.fallo_tipo ?? null,
    score: a.fallo_tipo ? null : a.crediscope_score,
    salida: a.fallo_tipo ? null : (NOMBRE_DE_LA_SALIDA[a.salida] ?? null),
    recomendacion: a.fallo_tipo ? null : recomendacionDeLaEntrega(a.recomendacion, completitudDeLaConsulta(estadoPorPerfil.get(a.client_profile_id))),
    incompleta: Boolean(!a.fallo_tipo && porQueElAnalisisSeMarca(estadoPorPerfil.get(a.client_profile_id))),
    porUnControl: a.veredicto_origen === "control_bloqueo",
    enlace: `/historial/analisis/${a.id}`,
  }));
  const deSolicitudes = (solicitudes ?? []).flatMap((s) => {
    const credito = s.monto ? textoDelCredito(s.monto, s.plazo_meses) : null;
    const decisiones = s.decisiones?.length ? s.decisiones : s.decision ? [{ decision: s.decision, decididaEl: s.decidida_el, motivo: s.decision_motivo }] : [];
    return [
      { clave: `solicitud-${s.id}`, tipo: "solicitud", cuando: s.creada_el, que: "Solicitud de crédito", detalle: credito, solicitudId: s.id },
      ...decisiones.map((d, i) => ({
        clave: `decision-${s.id}-${i}`,
        tipo: "solicitud",
        cuando: d.decididaEl,
        que: `Decisión: ${NOMBRE_DE_LA_DECISION[d.decision] ?? d.decision}`,
        detalle: [credito, d.motivo].filter(Boolean).join(" · "),
        solicitudId: s.id,
      })),
    ];
  });
  const deBuros = (auditoria ?? [])
    .filter((a) => CONSULTAS_A_BUROS[a.action])
    .map((a) => ({ clave: `buro-${a.id}`, tipo: "consulta", cuando: a.created_at, que: CONSULTAS_A_BUROS[a.action] }));
  // El alta cierra la lista por abajo: distingue «entró y se la consultó el mismo día» de «estaba cargada hace meses».
  const alta = client ? [{ clave: "alta", tipo: "consulta", cuando: client.created_at, que: "Primera vez en el sistema" }] : [];
  return [...deConsultas, ...deAnalisis, ...deSolicitudes, ...deBuros, ...alta].sort((a, b) => new Date(b.cuando) - new Date(a.cuando));
}

/** Los últimos análisis completos, del más viejo al más nuevo, para leer qué cambió. Con uno solo no hay nada que comparar. */
export function comparacionDeAnalisis({ analisisPrevios, solicitudes, consultas }, cuantos = 3) {
  const porAnalisis = new Map((solicitudes ?? []).filter((s) => s.analysis_result_id).map((s) => [s.analysis_result_id, s]));
  const porPerfil = new Map((consultas ?? []).map((c) => [c.id, c]));
  const elegidos = (analisisPrevios ?? [])
    .filter((a) => !a.fallo_tipo && !a.fallo)
    .slice(0, cuantos)
    .reverse();
  const deEseDia = (a) => elegidos.filter((x) => diaEcuador(x.created_at) === diaEcuador(a.created_at)).length;
  const columnas = elegidos.map((a) => {
    const s = porAnalisis.get(a.id) ?? null;
    const c = porPerfil.get(a.client_profile_id) ?? null;
    const referencia = a.condiciones_medidas?.esDeReferencia ? a.condiciones_medidas : null;
    return {
      id: a.id,
      // Tres análisis del mismo día salían con el mismo encabezado: ahí va también la hora, y siempre de qué solicitud es.
      cuando: deEseDia(a) > 1 ? formatearFechaHora(a.created_at) : formatearFecha(a.created_at),
      modalidad: s ? (MODALIDADES[s.modalidad]?.nombre ?? s.modalidad ?? null) : "Sin solicitud",
      credito: s?.monto ? textoDelCredito(s.monto, s.plazo_meses) : referencia ? `${textoDelCredito(referencia.monto, referencia.plazoMeses)} (referencia)` : null,
      salida: a.salida ?? null,
      recomendacion: recomendacionDeLaEntrega(a.recomendacion, completitudDeLaConsulta(c?.estado_por_fuente ?? null)),
      score: a.crediscope_score,
      // Antes de marco-v37 el riesgo lo decía el modelo: el Resumen lo mostraba y la comparación no.
      riesgo: NOMBRE_DEL_NIVEL_DE_RIESGO[a.veredicto_riesgo] ?? mayuscula(a.indicador_riesgo) ?? null,
      ingreso: c?.fuente_piso_ingreso ?? null,
      corte: c?.fuente_corte ?? null,
      decision: s ? estadoDeLaSolicitud(s) : null,
    };
  });
  return columnas.length > 1 ? columnas : [];
}
