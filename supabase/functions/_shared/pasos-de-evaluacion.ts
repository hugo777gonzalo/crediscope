// Los pasos de una evaluación (perfil, buró, análisis y capacidad), llamados
// directamente y no por HTTP: es lo que corren el trabajador de la API
// (`procesar-evaluaciones`) y la pantalla (`evaluar-solicitud`). Lo que cambia entre
// los dos es `ctx.desde`: el tope por cuenta y la constancia que queda.
//
// Por qué no llaman a `structure-client`, `consultar-equifax` y `analyze-client`:
// esas funciones se autentican
// con la sesión de un analista, y para que el trabajador entrara habría que
// abrirles una puerta más (una clave de servicio) a la consulta que cobra al
// buró y a la que gasta modelo. Acá el trabajador es la única pieza con ese
// poder, y se autentica con su propia clave (VIGIA_CLAVE); las funciones de
// siempre siguen con una sola puerta cada una. Comparten el cuerpo
// (`consulta-de-perfil.ts`, `analisis-de-la-persona.ts`,
// `equifax-persistencia.ts`): una sola implementación.
//
// Cada paso devuelve su resultado o un fallo con el código de la especificación
// (`falloDeUnPaso`); nunca copia lo que contestó un tercero, que podría traer su
// mensaje (Proveedor_Info_1, Equifax, el modelo) o el de la base.

import { buroDeLaPersonaParaElAnalisis, consultaVigenteDeEquifax } from "./buro-de-la-institucion.ts";
import { analizarPersona, ConsultaIncompleta } from "./analisis-de-la-persona.ts";
import { consultarYGuardarPerfil } from "./consulta-de-perfil.ts";
import { decisionDeLaConsulta, elPerfilSirve, porQueNoSePuedeAnalizar, requiereRevisionManual, temasSinRespuesta } from "./calidad-de-la-consulta.ts";
import { guardarTablasDeLaConsulta, procesarConsultaEquifax } from "./equifax-persistencia.ts";
import { capacidadDeLaSolicitud, condicionesParaElAnalisis, ingresoDeclaradoDeLaSolicitud } from "./capacidad-de-la-solicitud.ts";
import { elBuroTraeDetalle } from "./capacidad-de-pago.ts";
import { leerLaEstimacionDelPerfil } from "./capacidad-vigente.ts";
import { leerElEstandarVigente } from "./estandar/estandar-vigente.ts";
import { type BuroParaElNivel, leerElNivelDeRiesgo } from "./riesgo/nivel-de-la-persona.ts";
import { esIdentificacionSimulada } from "./identificacion.ts";
import { type FalloDeUnPaso, falloDeUnPaso, type Paso, pasoEnCurso, type RegistroDePaso, resumenDelAnalisis } from "./modalidades.ts";
import type { ResultadoDelPaso } from "./cola-de-evaluaciones.ts";
import { reestimarElIngresoTotalConEquifax } from "./ingreso-total-guardado.ts";
import { DIAS_DE_VALIDEZ_POR_DEFECTO } from "./respuesta-de-la-solicitud.ts";
import { revisarElTope } from "./tope-por-usuario.ts";
import { correrPasoSimulado } from "./sandbox-pasos.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;

export interface ContextoDeLosPasos {
  // deno-lint-ignore no-explicit-any
  db: any;
  /** Quién la hace avanzar: la API con su trabajador, o una persona desde la pantalla. */
  desde: "api" | "pantalla";
  /** Quién se hace cargo de las consultas: el usuario que creó la evaluación. */
  actorId: string;
  /**
   * Si el paso del buró puede consultar Equifax cuando no hay una consulta
   * vigente, que se cobra. La API sí (negocio, 2026-10-21); la pantalla sólo si
   * quien evalúa es administrador.
   */
  puedeCobrarEquifax: boolean;
  /** La hora del trabajador: sólo la mira el sandbox, para la evaluación que tarda. */
  ahora?: Date;
}

const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-EC", { timeZone: "America/Guayaquil" });

const fallido = (paso: Paso, status: number, motivo?: string | null): ResultadoDelPaso => ({ ok: false, fallo: falloDeUnPaso(paso, status, motivo) });
const fallo = (detalle: string, codigo: FalloDeUnPaso["codigo"], esperarMs = 0): ResultadoDelPaso => ({ ok: false, fallo: { detalle, codigo, esperarMs } });

/**
 * Con qué constancia queda lo que se consulta. Lo de la pantalla va SIN `origen`: así
 * lo cuentan el tope por cuenta y el vigía (tope-por-usuario.ts), y así quedaba cuando
 * la pantalla pasaba por `structure-client` y `consultar-equifax`.
 */
export function constanciaDe(desde: ContextoDeLosPasos["desde"], solicitudId: string) {
  // Sin el id de la autorización ni la referencia: texto libre de la institución, y
  // esta base legal queda en la constancia de la consulta, que no se corrige. La
  // constancia ya enlaza a la persona; la evaluación, por su id, a su autorización.
  const baseLegal = "Contrato con la institución: autorización del titular garantizada por la IFI; consulta de buró Equifax para calificación crediticia, pedida ";
  return desde === "api"
    ? { meta: { origen: "api", solicitud_id: solicitudId }, equifax: { origen: "api" as const, baseLegal: baseLegal + "por la API (modalidad Plus)" } }
    : { meta: { solicitud_id: solicitudId }, equifax: { origen: "consulta" as const, baseLegal: baseLegal + "desde una solicitud de crédito (flujo Plus)" } };
}

// Reintentar no cambia nada: la misma consulta se reutiliza hasta el corte del mes.
const EQUIFAX_SIN_REPORTE = "Equifax contestó sin reporte de crédito: Plus no puede calcular la capacidad sin las cuotas del buró.";

// Un control ya niega a la persona y a su consulta le falta una obligatoria: el buró
// se cobraría para nada y la capacidad saldría de una deuda a medias, que parece menor.
const seNiegaPorControl = (s: Fila) => s.resultado?.perfil?.negadaPorControl === true;
const PASO_QUE_NO_HACE_FALTA = { ok: true as const, cambios: {}, detalle: "No hizo falta: un control de bloqueo ya niega a la persona.", resultado: {} };

export async function falloDeConsultaIncompleta(db: Fila, clientId: string, estado: Record<string, string>): Promise<FalloDeUnPaso> {
  const revisionManual = await requiereRevisionManual(db, clientId);
  return { detalle: porQueNoSePuedeAnalizar(estado, revisionManual), codigo: "fuentes_no_disponibles", esperarMs: 0, temas: temasSinRespuesta(estado), ...(revisionManual ? { noReintentar: true } : {}) };
}

// Cuántos días vale lo consultado, y con eso la calificación (`vigenteHasta()`), antes de volver a preguntarle a las fuentes: un parámetro
// de la institución que vive en la base (61), el mismo del lote. Se guarda en la evaluación, así cambiarlo no cambia lo ya entregado.
async function diasDeValidezDelPerfil(db: Fila): Promise<number> {
  const { data } = await db.from("config_operativa").select("valor").eq("clave", "dias_validez_perfil").maybeSingle();
  const n = Number(data?.valor ?? DIAS_DE_VALIDEZ_POR_DEFECTO);
  return Number.isFinite(n) && n > 0 ? n : DIAS_DE_VALIDEZ_POR_DEFECTO;
}

export async function correrPaso(paso: Paso, s: Fila, ctx: ContextoDeLosPasos): Promise<ResultadoDelPaso> {
  try {
    // Antes de mirar el paso y de tocar nada: una evaluación del sandbox no consulta,
    // no cobra ni gasta modelo, y tampoco deja filas en las tablas de las personas.
    // Las que se guardan cuentan para el tope diario de Equifax, para los costos y
    // para los totales de la cartera.
    if (esIdentificacionSimulada(s.identificacion)) return correrPasoSimulado(paso, s, ctx.ahora ?? new Date());
    if (paso === "perfil") return await pasoPerfil(s, ctx);
    if (paso === "buro") return await pasoBuro(s, ctx);
    if (paso === "analisis") return await pasoAnalisis(s, ctx);
    return await pasoCapacidad(s, ctx.db);
  } catch (err) {
    // Este mensaje es nuestro y sólo nombra temas: no trae nada de la fuente.
    if (err instanceof ConsultaIncompleta) {
      return { ok: false, fallo: { detalle: err.message, codigo: "fuentes_no_disponibles", esperarMs: 0, temas: err.temas, ...(err.revisionManual ? { noReintentar: true } : {}) } };
    }
    // Sin el mensaje: un error de la base o de una fuente puede traer datos.
    console.error("pasos-de-evaluacion:", paso, (err as Error)?.name);
    return fallido(paso, 500);
  }
}

/**
 * Un paso para quien espera la respuesta (la pantalla): si pasa el plazo se contesta que
 * no terminó, con la espera antes de reintentar, y el paso sigue por `sostener`: una
 * consulta a Equifax ya pagada tiene que llegar a guardarse. El reintento la reutiliza.
 */
export async function correrPasoConPlazo(paso: Paso, s: Fila, ctx: ContextoDeLosPasos, plazoMs: number, sostener: (trabajo: Promise<unknown>) => void): Promise<ResultadoDelPaso> {
  const trabajo = correrPaso(paso, s, ctx);
  sostener(trabajo);
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const vencido = new Promise<ResultadoDelPaso>((resolver) => (reloj = setTimeout(() => resolver(fallido(paso, 0)), plazoMs)));
  try {
    return await Promise.race([trabajo, vencido]);
  } finally {
    clearTimeout(reloj);
  }
}

// ¿Otra evaluación de la misma persona está haciendo este mismo paso ahora? La
// reutilización mira lo guardado, y lo que está en vuelo todavía no lo está: dos
// evaluaciones a la vez consultaban dos veces a la fuente, y pagaban dos veces el
// buró y el modelo.
//
// Sólo cede la que empezó después (o, a igual hora, la de id mayor): si las dos
// cedieran, cada una vería a la otra en curso, volverían juntas y fallarían sin
// haber consultado a nadie. Null: no se pudo saber.
async function otraLoEstaHaciendo(db: Fila, s: Fila, paso: Paso): Promise<boolean | null> {
  const { data: otras, error } = await db
    .from("solicitudes")
    .select("id, pasos")
    .eq("identificacion", s.identificacion)
    // También la cancelada: cancelar no corta la consulta que ya salió, y sin mirarla
    // una evaluación nueva de la misma persona pagaba Equifax por segunda vez.
    .in("estado", ["en_evaluacion", "cancelada"])
    .neq("id", s.id);
  if (error) return null;
  const empezo = (x: Fila) => ((x.pasos ?? []) as RegistroDePaso[]).find((p) => p.paso === paso)?.el ?? "";
  const mio = empezo(s);
  return ((otras ?? []) as Fila[]).some((o) => pasoEnCurso(o.pasos, paso) && (empezo(o) < mio || (empezo(o) === mio && String(o.id) < String(s.id))));
}

const SIN_LEER_LAS_OTRAS = "No se pudieron leer las otras evaluaciones de la persona.";

async function pasoPerfil(s: Fila, ctx: ContextoDeLosPasos): Promise<ResultadoDelPaso> {
  const { db } = ctx;
  let clientId = (s.client_id as string | null) ?? null;
  if (!clientId) {
    const { data } = await db.from("clients").select("id").eq("cedula", s.identificacion).maybeSingle();
    clientId = data?.id ?? null;
  }
  const dias = await diasDeValidezDelPerfil(db);
  if (clientId) {
    // El ÚLTIMO perfil, sirva o no (la lección del lote: uno bueno de hace cinco
    // días y uno vacío de ayer no se dan por vigente con el viejo). Y que sirva.
    const { data: ultimo } = await db
      .from("client_profiles")
      .select("id, created_at, fuentes_ok, ejes_ok, estado_por_fuente, control_bloqueo, standard_profile->fuentesIngreso->segmento, standard_profile->fuentesIngreso->pisoIngresoMensualReportado")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    // Uno que quedó incompleto no se reutiliza: reintentar leería siempre ese
    // mismo perfil y nunca volvería a preguntarle a la fuente.
    const decision = ultimo ? decisionDeLaConsulta(ultimo.estado_por_fuente, ultimo.control_bloqueo) : "frenar";
    if (ultimo && elPerfilSirve(ultimo) && decision !== "frenar" && Date.now() - Date.parse(ultimo.created_at) < dias * 86_400_000) {
      // También se audita reutilizar: no se consultó a la fuente, pero los datos
      // de esa persona entran igual al resultado que se le entrega a la institución.
      await db.from("audit_log").insert({
        actor: ctx.actorId,
        action: "evaluacion.reutiliza_perfil",
        client_id: clientId,
        meta: { solicitud_id: s.id, client_profile_id: ultimo.id, dias_validez: dias },
      });
      return {
        ok: true,
        cambios: { client_id: clientId, client_profile_id: ultimo.id },
        detalle: `Se reutilizó el perfil del ${fecha(ultimo.created_at)}.`,
        resultado: { perfil: { perfilId: ultimo.id, perfilDel: ultimo.created_at, diasDeValidez: dias, reutilizado: true, segmento: ultimo.segmento ?? null, ingresoReportadoIess: ultimo.pisoIngresoMensualReportado ?? null, negadaPorControl: decision === "negar_por_control" } },
      };
    }
  }
  const otra = await otraLoEstaHaciendo(db, s, "perfil");
  if (otra === null) return fallo(SIN_LEER_LAS_OTRAS, "error_interno");
  // Proveedor_Info_1 tarda del orden de un minuto: antes no hay nada para reutilizar.
  if (otra) return fallo("Otra evaluación de esta persona está consultando las fuentes en este momento. Al reintentar en un minuto se reutiliza lo que traiga.", "fuentes_no_disponibles", 60_000);

  // Una cuenta robada no puede recorrer la población desde la pantalla (auditoría E8).
  if (ctx.desde === "pantalla") {
    const tope = await revisarElTope(db, ctx.actorId, "client.structure");
    if (!tope.ok) return fallo(tope.error, tope.status === 429 ? "tope_diario_agotado" : "error_interno");
  }

  const r = await consultarYGuardarPerfil({
    db,
    cedula: s.identificacion,
    ingresado: s.identificacion,
    tipoIdentificacion: "cedula",
    actorId: ctx.actorId,
    metaDeAuditoria: constanciaDe(ctx.desde, s.id).meta,
  });
  if (!r.ok) return fallido("perfil", r.status);
  const g = r.guardado;
  // Acá y no en el paso del análisis: en Plus el buró va en el medio y se cobra.
  // Sin este corte se pagaría a Equifax para que después el modelo no corra.
  const decision = decisionDeLaConsulta(g.estado_por_fuente, g.control_bloqueo);
  if (decision === "frenar") return { ok: false, fallo: await falloDeConsultaIncompleta(db, g.client_id, g.estado_por_fuente) };
  const f = g.standard_profile?.fuentesIngreso ?? {};
  return {
    ok: true,
    cambios: { client_id: g.client_id, client_profile_id: g.id },
    detalle: "Se consultó a la persona en Proveedor_Info_1.",
    resultado: { perfil: { perfilId: g.id, perfilDel: g.created_at, diasDeValidez: dias, reutilizado: false, segmento: f.segmento ?? null, ingresoReportadoIess: f.pisoIngresoMensualReportado ?? null, negadaPorControl: decision === "negar_por_control" } },
  };
}

// Acá y no en la capacidad: el modelo corre en el medio y se paga.
const sinReporteDeEquifax = (): ResultadoDelPaso => ({ ok: false, fallo: { detalle: EQUIFAX_SIN_REPORTE, codigo: "buro_no_disponible", esperarMs: 0, noReintentar: true } });

async function pasoBuro(s: Fila, ctx: ContextoDeLosPasos): Promise<ResultadoDelPaso> {
  const { db } = ctx;
  if (seNiegaPorControl(s)) return PASO_QUE_NO_HACE_FALTA;
  if (!s.client_id) return fallo("Falta la persona: el buró se consulta después del perfil.", "error_interno");
  const vigente = await consultaVigenteDeEquifax(db, s.client_id);
  if (vigente) {
    if (!elBuroTraeDetalle(vigente.estructura)) return sinReporteDeEquifax();
    return {
      ok: true,
      cambios: { consulta_equifax_id: vigente.consultaId },
      detalle: `Se reutilizó la consulta de Equifax del ${fecha(vigente.consultadoEl)}, vigente hasta el 17.`,
      resultado: { buro: { consultaId: vigente.consultaId, consultadoEl: vigente.consultadoEl, reutilizada: true } },
    };
  }
  if (!ctx.puedeCobrarEquifax) return fallido("buro", 403);

  const otra = await otraLoEstaHaciendo(db, s, "buro");
  if (otra === null) return fallo(SIN_LEER_LAS_OTRAS, "error_interno");
  if (otra) {
    return fallo("Otra evaluación de esta persona está consultando Equifax en este momento. Al reintentar en un minuto se reutiliza, si quedó guardada.", "buro_no_disponible", 45_000);
  }

  const { origen, baseLegal } = constanciaDe(ctx.desde, s.id).equifax;
  const r = await procesarConsultaEquifax({
    db,
    cedula: s.identificacion,
    actorId: ctx.actorId,
    baseLegal,
    origen,
    transporte: { tipo: "funcion" },
  });
  if (r.resultado === "rechazada") {
    const f = falloDeUnPaso("buro", r.http, r.motivo);
    // Se cobró y no quedó nada guardado: reintentar pagaría otra vez sin traer nada.
    // Con una respuesta en mano que no sirvió, tampoco se sabe si se cobró.
    const cobrada = r.motivo === "otra_persona" ||
      (Boolean(r.respuesta) && (r.motivo === "no_se_pudo_guardar" || (r.motivo === "fallo" && r.respuesta?.puedeHaberCobrado === true)));
    return { ok: false, fallo: cobrada ? { ...f, noReintentar: true } : f };
  }
  if (r.resultado === "simulada") return fallido("buro", 500);
  // La consulta nueva mejora la estimación del ingreso, que lee la capacidad. Nunca lanza: lo pagado ya está guardado.
  if (r.resultado === "consultada") await reestimarElIngresoTotalConEquifax(db, { id: r.fila.client_id, cedula: s.identificacion });

  // La misma regla que el camino de arriba y que el modelo. La consulta se
  // reutiliza aunque no tenga su estructura (las tablas pueden fallar después de
  // pagar), y sin estructura la capacidad de Plus caería sin avisar a las cuotas
  // de Proveedor_Info_1. Una consulta vigente sin estructura se rehace acá desde su crudo,
  // sin volver a pagar: antes nada la rehacía y esa persona no podía hacer un Plus
  // hasta el corte del mes.
  let usable = await consultaVigenteDeEquifax(db, s.client_id);
  if (!usable || usable.consultaId !== r.fila.id) {
    await guardarTablasDeLaConsulta(db, r.fila);
    usable = await consultaVigenteDeEquifax(db, s.client_id);
  }
  if (!usable || usable.consultaId !== r.fila.id) {
    // Rehacerla no alcanzó (el crudo no se pudo interpretar, o la respuesta no era de
    // la persona): reintentar no cambia nada, y la consulta ya está pagada.
    return { ok: false, fallo: { ...falloDeUnPaso("buro", 500), detalle: "La consulta de Equifax de esta persona está guardada pero no se pudo leer. Reintentar no cambia nada: hay que revisarla con administración.", codigo: "buro_no_disponible", esperarMs: 0, noReintentar: true } };
  }
  if (!elBuroTraeDetalle(usable.estructura)) return sinReporteDeEquifax();
  return {
    ok: true,
    cambios: { consulta_equifax_id: usable.consultaId },
    detalle: r.resultado === "reutilizada" ? "Se reutilizó la consulta de Equifax vigente." : "Se consultó Equifax (la consulta se cobró).",
    resultado: { buro: { consultaId: usable.consultaId, consultadoEl: usable.consultadoEl, reutilizada: r.resultado === "reutilizada" } },
  };
}

async function pasoAnalisis(s: Fila, ctx: ContextoDeLosPasos): Promise<ResultadoDelPaso> {
  if (!s.client_profile_id) return fallo("Falta el perfil: el modelo analiza lo que dejó el paso anterior.", "error_interno");
  // El mismo pedido reutiliza el análisis guardado (`huellaDelPedido()`); con otras
  // condiciones de crédito no hay nada que reutilizar y la espera es de medio minuto.
  const otra = await otraLoEstaHaciendo(ctx.db, s, "analisis");
  if (otra === null) return fallo(SIN_LEER_LAS_OTRAS, "error_interno");
  if (otra) return fallo("Otra evaluación de esta persona se está analizando en este momento. Al reintentar en un minuto se reutiliza, si es el mismo pedido.", "error_interno", 30_000);
  const analisis = await analizarPersona({
    db: ctx.db,
    cedula: s.identificacion,
    profileId: s.client_profile_id,
    actorId: ctx.actorId,
    contextoExtra: { origen: ctx.desde, solicitudId: s.id },
    credito: { condiciones: condicionesParaElAnalisis(s), ingresoDeclarado: ingresoDeclaradoDeLaSolicitud(s) },
  });
  const resumen = resumenDelAnalisis(analisis);
  return {
    ok: true,
    cambios: { analysis_result_id: analisis.id },
    detalle: resumen.recomendacion ? "Hay una recomendación." : "No hay una recomendación.",
    resultado: { analisis: resumen },
  };
}

// La cuota y la capacidad son cálculos: los usan la API y la pantalla.
export async function pasoCapacidad(s: Fila, db: Fila): Promise<ResultadoDelPaso> {
  if (seNiegaPorControl(s)) return PASO_QUE_NO_HACE_FALTA;
  const { data: perfil } = await db.from("client_profiles").select("standard_profile, estado_por_fuente, crudo_ruta").eq("id", s.client_profile_id).maybeSingle();
  if (!perfil) return fallo("No se encontró el perfil de la persona.", "error_interno");
  let estructura: Record<string, unknown> | null = null;
  let buro: BuroParaElNivel | null = null;
  if (s.modalidad === "plus" && s.consulta_equifax_id) {
    const { data } = await db.from("consultas_equifax").select("estructura, created_at").eq("id", s.consulta_equifax_id).maybeSingle();
    estructura = data?.estructura ?? null;
    if (estructura) buro = { consultaId: s.consulta_equifax_id, consultadoEl: data.created_at, estructura };
  }
  // Pro no consulta ni cobra: lee la última consulta de Equifax guardada, vigente
  // o no, con la misma función que el análisis (F13). Antes Pro calculaba la
  // capacidad con las cuotas de Proveedor_Info_1 aunque hubiera un buró guardado,
  // y su veredicto difería del de Plus por la lectura y no por la persona. Sin
  // ninguna guardada sigue como antes.
  let avisoDelBuro = "";
  if (s.modalidad === "pro" && s.client_id) {
    const guardada = await buroDeLaPersonaParaElAnalisis(db, { id: s.client_id, cedula: s.identificacion });
    if (guardada) {
      estructura = guardada.estructura;
      buro = guardada;
      avisoDelBuro = ` Con la consulta de Equifax guardada del ${fecha(guardada.consultadoEl)}${guardada.vigente ? "" : " (vencida)"}.`;
    } else {
      avisoDelBuro = " No hay consulta de Equifax guardada: se usaron las cuotas de Proveedor_Info_1.";
    }
  }
  // La consulta del buró ya se hizo (o se reutilizó) en el paso anterior: que no
  // se pueda leer es un problema del buró, no un cálculo mal pedido.
  if (s.modalidad === "plus" && !estructura) {
    return fallo("Falta la consulta de Equifax de la persona: Plus calcula la capacidad con las cuotas del buró.", "buro_no_disponible");
  }
  // El paso del buró ya lo corta: esto queda para una evaluación que llegó acá antes.
  if (s.modalidad === "plus" && !elBuroTraeDetalle(estructura)) return fallo(EQUIFAX_SIN_REPORTE, "buro_no_disponible");
  // El estándar, la estimación guardada del predictor y el nivel de riesgo: sin poder leerlos no se calcula con otra cosa sin avisar.
  let contexto: Parameters<typeof capacidadDeLaSolicitud>[3];
  try {
    const estandar = await leerElEstandarVigente(db);
    contexto = {
      estandar,
      estimacion: await leerLaEstimacionDelPerfil(db, s.client_profile_id),
      estadoPorFuente: perfil.estado_por_fuente ?? null,
      nivelDeRiesgo: await leerElNivelDeRiesgo(db, perfil, s.identificacion, buro, estandar.estandar),
    };
  } catch (e) {
    console.error("pasoCapacidad:", e instanceof Error ? e.message : e);
    return fallo("No se pudo leer el estándar, la estimación de ingresos o el nivel de riesgo para calcular la capacidad.", "error_interno");
  }
  const r = capacidadDeLaSolicitud(s, perfil.standard_profile, estructura, contexto);
  return r.ok && avisoDelBuro ? { ...r, detalle: r.detalle + avisoDelBuro } : r;
}
