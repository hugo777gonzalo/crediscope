// El análisis de una persona, sin pasar por HTTP: ingesta Proveedor_Info_1 (o el
// perfil que ya se guardó) -> controles de bloqueo duros -> scoring por el
// modelo (o el análisis idéntico que ya se hizo) -> persiste en Supabase.
//
// Antes vivía entero en el handler de `analyze-client`. Se sacó acá para que
// el trabajador de la API (`procesar-evaluaciones`) lo llame directo, sin dar
// la vuelta por HTTP a su propia base. `analyze-client` quedó como la
// envoltura: CORS, quién llama, el cuerpo y la validación de la
// identificación.
//
// Lanza ante cualquier error; quien llama lo convierte en su 500.
//
// profileId (opcional, usado por "Análisis con IA" en la web): id de un
// client_profiles ya generado por structure-client. Si viene, se
// reutiliza ese standard_profile/control_bloqueo tal cual — SIN volver
// a consultar Proveedor_Info_1 — para que el análisis explique exactamente lo
// que el analista vio en Perfil del Cliente (ventana de reutilización:
// 7 días, decisión de la UI, no de este endpoint). Si no viene (uso
// típico de sistemas externos vía API), se consulta Proveedor_Info_1 en fresco
// y el perfil resultante SE GUARDA igual — el análisis siempre queda
// atado a la data estructurada que lo produjo (ver 032).

import type { RespuestaProveedorInfo1, ResultadoControlBloqueo, StandardClientProfile } from "./types.ts";
import { consultarTodasLasFuentes, duracionesPorFuente } from "./proveedor-info-1-client.ts";
import { buildStandardProfile, PROCESS_VERSION } from "./process.ts";
import { CORTE_IESS_CONOCIDO } from "./fuentes-ingreso.ts";
import { columnasDelPerfil } from "./columnas-del-perfil.ts";
import { guardarCrudoProveedorInfo1, leerCrudoGuardadoDelPerfil } from "./crudo-proveedor-info-1.ts";
import { estimarYGuardarElIngresoTotal } from "./ingreso-total-guardado.ts";
import { evaluarControlesBloqueo } from "./controles-bloqueo.ts";
import { conElBloqueoDeListaNegra } from "./bloqueo-de-lista-negra.ts";
import {
  completitudDeLaConsulta,
  cuantasFuentesContestaron,
  decisionDeLaConsulta,
  estadoPorFuente,
  LISTA_DE_FUENTES_VERSION,
  obligatoriasSinRespuesta,
  porQueNoSePuedeAnalizar,
  requiereRevisionManual,
  temasSinRespuesta,
} from "./calidad-de-la-consulta.ts";
import { CONFIG_LLM, huellaDelPedido } from "./llm-scoring.ts";
import { columnasDeLaV37, puntuarV37 } from "./analisis-v37.ts";
import { MARCO_V37_VERSION } from "./marco-interpretativo-v37.ts";
import { prepararAnalisisV37 } from "./preparar-analisis-v37.ts";
import { leerLaEstimacionDelPerfil } from "./capacidad-vigente.ts";
import { huellaDelEstandar } from "./estandar/configurar-estandar.ts";
import { leerElEstandarVigente } from "./estandar/estandar-vigente.ts";
import { conLasOperaciones, corteDelPerfil } from "./riesgo/nivel-de-la-persona.ts";
import type { PedidoDeSimulacion } from "./simulador-credito.ts";
import { buroDeLaPersonaParaElAnalisis } from "./buro-de-la-institucion.ts";
import { COLUMNAS_DE_LA_NEGATIVA_SIN_MODELO, COLUMNAS_PARA_REUTILIZAR, filaDelAnalisis, resultadoReutilizadoV37, resultadoSinModelo } from "./fila-del-analisis.ts";
import { loadCorteIess, loadDisabledFields, loadDisabledResources } from "./runtime-config.ts";
import { registrarLlamadaLlm } from "./llm-log.ts";
import { impedirLaSalidaDeUnaSimulada } from "./identificacion.ts";

export interface OpcionesDeAnalisis {
  // Cliente con privilegios de servicio: es el único que puede escribir en
  // ingestion_runs / analysis_results / audit_log (ver RLS en schema.sql).
  // La service role key vive solo en las secrets de la función, nunca
  // llega al navegador.
  // deno-lint-ignore no-explicit-any
  db: any;
  // Ya normalizada por clasificarIdentificacion.
  cedula: string;
  // Si viene, se reutiliza ese perfil sin consultar Proveedor_Info_1.
  profileId?: string;
  actorId: string | null;
  // Marca las corridas de verificación del equipo técnico para que su
  // consumo quede identificado en vez de borrarse (ver llm_llamadas).
  esPrueba?: boolean;
  // Se mezcla en el `contexto` de llm_llamadas y en audit_log.meta
  // ("client.analyze"). Las claves propias del análisis mandan sobre estas.
  contextoExtra?: Record<string, unknown>;
  // El crédito que pidió la persona, si el análisis es de una solicitud. Sin él las
  // reglas miden con el crédito de referencia de la institución, y se dice. Igual con
  // `condiciones` en null: una solicitud en Básico que no las trae.
  credito?: { condiciones: PedidoDeSimulacion | null; ingresoDeclarado: number | null } | null;
}

// El modelo no corrió porque faltan fuentes obligatorias. Quien llama la separa de
// un error: el mensaje es para el analista. Reconsultar lo resuelve, salvo con
// `revisionManual`.
export class ConsultaIncompleta extends Error {
  readonly temas: string[];
  constructor(estado: Record<string, string>, readonly revisionManual = false) {
    super(porQueNoSePuedeAnalizar(estado, revisionManual));
    this.name = "ConsultaIncompleta";
    this.temas = temasSinRespuesta(estado);
  }
}

// Devuelve la fila de analysis_results (select *) y `completitud`, que no es una
// columna: la entrega la calcula desde el perfil que se analizó.
// deno-lint-ignore no-explicit-any
export async function analizarPersona(o: OpcionesDeAnalisis): Promise<Record<string, any>> {
  const { db, cedula, actorId } = o;
  // Acá y no en `puntuarPedido`: el pedido al modelo ya no lleva la identificación
  // (E27), así que es el último lugar donde todavía se la puede ver.
  impedirLaSalidaDeUnaSimulada(cedula, "el modelo");

  // 1. Cliente: obtener o crear
  let { data: client } = await db.from("clients").select("id").eq("cedula", cedula).maybeSingle();
  if (!client) {
    const { data: created, error: createError } = await db
      .from("clients")
      .insert({ cedula })
      .select("id")
      .single();
    if (createError) throw createError;
    client = created;
  }

  // 2. Corrida de ingesta
  const { data: run, error: runError } = await db
    .from("ingestion_runs")
    .insert({ client_id: client.id, status: "en_progreso", requested_by: actorId })
    .select("id")
    .single();
  if (runError) throw runError;
  try {
    return await analizarEnLaCorrida(o, client, run);
  } catch (err) {
    // Sin esto la corrida quedaba «en_progreso» para siempre (2026-12-30). Sólo si sigue abierta: después de guardado el análisis ya se
    // cerró como corresponde. Y el error que sale es el del análisis, aunque tampoco se pueda cerrar.
    try {
      await db.from("ingestion_runs").update({ status: "fallido", completed_at: new Date().toISOString() }).eq("id", run.id).eq("status", "en_progreso");
    } catch {
      console.error("analisis-de-la-persona: no se pudo cerrar la corrida");
    }
    throw err;
  }
}

// Todo lo que sigue a la apertura de la corrida (`run`), que cierra quien llama si algo falla.
// deno-lint-ignore no-explicit-any
async function analizarEnLaCorrida(o: OpcionesDeAnalisis, client: { id: string }, run: { id: string }): Promise<Record<string, any>> {
  const { db, cedula, profileId, actorId } = o;
  const esPrueba = o.esPrueba === true;

  // 3-5. Estructura Estandarizada + controles de bloqueo: reutilizados
  // de un client_profiles existente si viene profileId (ver nota de
  // cabecera), o calculados en fresco si no.
  let profile: StandardClientProfile;
  let controlBloqueo: ResultadoControlBloqueo;
  // null si se reutiliza un client_profiles existente (no hay ingesta
  // en esta corrida, ver duracion_ingesta_ms en la migración).
  let duracionIngestaMs: number | null;
  // Qué contestó cada fuente: el de esta ingesta o, al reutilizar un
  // perfil, el que quedó guardado en su fila.
  let estadoDeCadaFuente: Record<string, string> = {};
  // Perfil al que queda atado este análisis. Siempre existe: si no se
  // reutiliza uno, se persiste el que se acaba de calcular (ver 032).
  let clientProfileId: string;
  // El crudo de esa consulta: de él salen los hechos que leen las reglas de
  // marco-v37 (la mora con días y dólares no está en el perfil).
  let leerConsulta: () => Promise<{ raw: RespuestaProveedorInfo1; capturadoEl: string }>;

  if (profileId) {
    const { data: reused, error: reusedError } = await db
      .from("client_profiles")
      .select("standard_profile, control_bloqueo, estado_por_fuente, crudo_ruta")
      .eq("id", profileId)
      .eq("client_id", client.id)
      .maybeSingle();
    if (reusedError) throw reusedError;
    if (!reused) throw new Error("No se encontró el perfil a reutilizar (profileId) para esta cédula");
    profile = reused.standard_profile;
    estadoDeCadaFuente = reused.estado_por_fuente ?? {};
    // También acá: un perfil guardado antes de esta regla pudo quedar sin su bloqueo.
    controlBloqueo = await conElBloqueoDeListaNegra(db, client.id, reused.control_bloqueo, estadoDeCadaFuente);
    duracionIngestaMs = null;
    clientProfileId = profileId;
    leerConsulta = () => {
      if (!reused.crudo_ruta) throw new Error("La consulta de esta persona no quedó guardada completa y no se puede analizar: volvé a consultarla.");
      return leerCrudoGuardadoDelPerfil(db, reused.crudo_ruta);
    };
  } else {
    // Ingesta Proveedor_Info_1 (las 52 fuentes en paralelo, ver
    // _shared/proveedor-info-1-client.ts). Las fuentes deshabilitadas en
    // proveedor_info_1_resource_config se saltan (ver _shared/runtime-config.ts)
    // — fuentes públicas/externas que pueden fallar o deshabilitarse.
    const disabledResources = await loadDisabledResources(db);
    const inicioIngesta = Date.now();
    const raw = await consultarTodasLasFuentes(cedula, undefined, disabledResources);
    const capturadoEl = new Date().toISOString();
    leerConsulta = () => Promise.resolve({ raw, capturadoEl });

    // Estructura Estandarizada (ver _shared/process.ts): campos ya
    // calculados, mucho más liviana para el LLM que el crudo.
    const corteIess = await loadCorteIess(db, CORTE_IESS_CONOCIDO);
    const built = buildStandardProfile(raw, cedula, corteIess);
    profile = built.profile;
    estadoDeCadaFuente = estadoPorFuente(raw);

    // Controles de bloqueo determinísticos (fallecido, listas de
    // control/PEP/OFAC, cédula inconsistente) — NO se delegan al LLM,
    // ver _shared/controles-bloqueo.ts
    controlBloqueo = await conElBloqueoDeListaNegra(db, client.id, evaluarControlesBloqueo(raw, cedula), estadoDeCadaFuente);
    duracionIngestaMs = Date.now() - inicioIngesta;

    // Se persiste ANTES de llamar al LLM, a propósito: el crudo de
    // Proveedor_Info_1 se descarta y esta es la única copia de la información
    // con la que se evaluó al cliente. Si el LLM falla, el perfil
    // igual queda guardado (auditable, reprocesable, y analizable
    // después contra el resultado real del crédito). Ver 032.
    const { data: guardado, error: perfilError } = await db
      .from("client_profiles")
      .insert({
        client_id: client.id,
        standard_profile: profile,
        // Segmento, perfil laboral e indicios, copiados para que la base
        // cuente y filtre. El JSON sigue siendo la fuente de verdad.
        ...columnasDelPerfil(profile),
        duracion_fuentes_ms: built.duracionFuentesMs,
        control_bloqueo: controlBloqueo,
        // Sin esto el perfil quedaba con ejes_ok = 0 --el valor por
        // defecto-- y la bandeja lo mostraba como "consulta fallida"
        // aunque la consulta hubiera salido bien. Las otras dos
        // puertas (structure-client y el lote) sí lo guardaban.
        estado_por_fuente: estadoDeCadaFuente,
        fuentes_ok: cuantasFuentesContestaron(estadoDeCadaFuente),
        fuentes_totales: Object.keys(estadoDeCadaFuente).length,
        structure_version: PROCESS_VERSION,
        requested_by: actorId,
        duracion_ms: duracionIngestaMs,
        duracion_por_fuente_ms: duracionesPorFuente(raw),
      })
      .select("id")
      .single();
    if (perfilError) throw perfilError;
    clientProfileId = guardado.id;
    await guardarCrudoProveedorInfo1(db, client.id, guardado.id, cedula, raw);
    await estimarYGuardarElIngresoTotal(db, { clientId: client.id, clientProfileId: guardado.id, cedula, raw, capturadoEl, corteIess });
  }

  // Sin las obligatorias no se llama al modelo: el perfil queda guardado, pero
  // un score sobre él afirma una deuda y un ingreso que nadie leyó. Una llamada
  // de prueba (esPrueba) sigue: existe para ejercitar la llamada, y el vigía no
  // debe dar una alarma por una caída de Proveedor_Info_1.
  const decision = esPrueba ? "analizar" : decisionDeLaConsulta(estadoDeCadaFuente, controlBloqueo);
  const fuentesSinRespuesta = obligatoriasSinRespuesta(estadoDeCadaFuente);
  if (decision === "frenar") {
    const revisionManual = await requiereRevisionManual(db, client.id);
    await db.from("audit_log").insert({
      actor: actorId,
      action: "client.analyze_frenado",
      client_id: client.id,
      meta: {
        ...o.contextoExtra,
        ingestion_run_id: run.id,
        client_profile_id: clientProfileId,
        fuentes: fuentesSinRespuesta,
        lista: LISTA_DE_FUENTES_VERSION,
        revision_manual: revisionManual,
      },
    });
    throw new ConsultaIncompleta(estadoDeCadaFuente, revisionManual);
  }
  if (decision === "negar_por_control") {
    const { data: negativa, error: negativaError } = await db
      .from("analysis_results")
      .insert({
        ...filaDelAnalisis({
          runId: run.id,
          clientId: client.id,
          clientProfileId,
          marcoVersion: MARCO_V37_VERSION,
          llmResult: resultadoSinModelo(controlBloqueo, temasSinRespuesta(estadoDeCadaFuente)),
          controlBloqueo,
          duracionIngestaMs,
          duracionLlmMs: null,
        }),
        ...COLUMNAS_DE_LA_NEGATIVA_SIN_MODELO,
      })
      .select("*")
      .single();
    if (negativaError) throw negativaError;
    await db.from("ingestion_runs").update({ status: "completado", completed_at: new Date().toISOString() }).eq("id", run.id);
    await db.from("audit_log").insert({
      actor: actorId,
      action: "client.analyze",
      client_id: client.id,
      meta: {
        ...o.contextoExtra,
        ingestion_run_id: run.id,
        client_profile_id: clientProfileId,
        crediscope_score: negativa.crediscope_score,
        recomendacion: negativa.recomendacion,
        control_bloqueado: true,
        sin_modelo: true,
        fuentes: fuentesSinRespuesta,
        lista: LISTA_DE_FUENTES_VERSION,
      },
    });
    return { ...negativa, completitud: completitudDeLaConsulta(estadoDeCadaFuente) };
  }

  // 6. Scoring aproximado por LLM (ver _shared/llm-scoring.ts). Se
  // consulta igual aunque haya un control de bloqueo bloqueante, para
  // tener razonamiento/contexto — pero el score final se fuerza abajo.
  // Campos deshabilitados en standard_profile_field_config no se le
  // mandan al LLM (dato considerado poco confiable). Los oculta el
  // perfil del modelo (perfil-del-modelo.ts), la única puerta al LLM.
  // Desde el 2026-10-06 no hay "ajustes del criterio": todo cambio a lo que
  // lee el modelo es una versión nueva del marco (decisión del negocio).
  const disabledFields = await loadDisabledFields(db);
  // El buró de la institución (marco-v33): con el interruptor apagado no se
  // lee nada y el pedido es el de v30. Encendido, la deuda de bancos y
  // cooperativas sale de la última consulta del buró de la persona, vigente o
  // no (negocio, 2026-11-09); nunca se consulta a Equifax desde acá (cada
  // consulta se cobra).
  const buro = CONFIG_LLM.buroDeLaInstitucion ? await buroDeLaPersonaParaElAnalisis(db, { id: client.id, cedula }) : null;
  const marcoVersion = MARCO_V37_VERSION;
  // Desde marco-v37 las reglas calculan primero la salida (riesgo, capacidad e
  // ingreso, con el estándar de la institución) y el modelo parte de ella.
  const [consulta, estandar, estimacion, estructura] = await Promise.all([
    leerConsulta(),
    leerElEstandarVigente(db),
    leerLaEstimacionDelPerfil(db, clientProfileId),
    buro ? conLasOperaciones(db, buro, cedula) : null,
  ]);
  // Sin una fila cargada rige una plantilla del código, que no trae su huella: se calcula, para que el análisis diga siempre con qué parámetros.
  const estandarConHuella = { ...estandar, huella: estandar.huella ?? await huellaDelEstandar(estandar.estandar) };
  // El ingreso total, con la misma consulta del buró que lee el análisis. Sin estimación, el bloque del ingreso dice «no_calculado».
  const ingresoTotal = await estimarYGuardarElIngresoTotal(db, { clientId: client.id, clientProfileId, cedula, ...consulta, corteIess: corteDelPerfil(profile), consultaDelBuro: buro });
  const { pedido, base, condiciones, leer } = prepararAnalisisV37({
    cedula,
    raw: consulta.raw,
    capturadoEl: consulta.capturadoEl,
    corteIess: corteDelPerfil(profile),
    perfil: profile as unknown as Record<string, unknown>,
    // Una prueba corre aunque falte una fuente obligatoria (arriba): sin el estado, las reglas no la dan por incompleta.
    estadoPorFuente: esPrueba ? null : estadoDeCadaFuente,
    controlBloqueo,
    buro: buro && estructura ? { ...buro, estructura } : null,
    estandar,
    credito: o.credito?.condiciones ?? null,
    ingresoDeclarado: o.credito?.ingresoDeclarado ?? null,
    estimacion,
    ingresoEstimado: ingresoTotal,
    camposDeshabilitados: disabledFields,
    config: CONFIG_LLM,
  });

  // ¿Ya se le hizo a esta persona exactamente este pedido? Entonces el
  // resultado es el de entonces (auditoría externa, E1): el mismo perfil
  // analizado dos veces movía el score ~40 puntos y cambiaba 1 de cada 13
  // recomendaciones. Sólo para la misma persona y sólo de un análisis que
  // terminó bien; uno fallido se vuelve a pedir. Una llamada de prueba
  // (esPrueba) siempre va al modelo: existe para ejercitar la llamada.
  const huella = await huellaDelPedido(pedido);
  const { data: previo } = esPrueba
    ? { data: null }
    : await db
      .from("analysis_results")
      .select(COLUMNAS_PARA_REUTILIZAR)
      .eq("client_id", client.id)
      .eq("huella_pedido", huella)
      // El estándar decide cosas que el pedido no lleva (el catálogo de requisitos).
      .eq("estandar_huella", estandarConHuella.huella)
      .is("fallo", null)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
  // Defensa: con la misma huella el bloqueo tiene que coincidir. Si no
  // coincide, algo cambió fuera del pedido y no se reutiliza.
  const reutilizable = previo && (previo.veredicto_origen === "control_bloqueo") === controlBloqueo.bloqueado;

  const inicioLlm = Date.now();
  const llmResult = reutilizable ? resultadoReutilizadoV37(previo) : await puntuarV37(pedido, leer);
  const duracionLlmMs = reutilizable ? null : Date.now() - inicioLlm;
  const reutilizaAnalisisId = reutilizable ? (previo.reutiliza_analisis_id ?? previo.id) : null;
  const fila = {
    ...filaDelAnalisis({
      runId: run.id,
      clientId: client.id,
      clientProfileId,
      marcoVersion,
      llmResult,
      controlBloqueo,
      duracionIngestaMs,
      duracionLlmMs,
      reutilizaAnalisisId,
    }),
    ...columnasDeLaV37(llmResult, base, estandarConHuella, condiciones),
  };
  const finalScore = fila.crediscope_score;
  const finalRecomendacion = fila.recomendacion;

  // Registro de consumo del LLM. Se hace pase lo que pase con la
  // inserción del análisis: la llamada ya se pagó, y si el insert
  // falla es justamente cuando más importa que quede el rastro.
  // Un scoring puede ser 1 o 2 llamadas (cascada: modelo base y, si el
  // caso cae en la zona gris, escalamiento a Sonnet). Se registran por
  // separado: si se guardara solo la última, el costo de un caso
  // escalado quedaría a la mitad y la medición del ahorro sería falsa.
  const registrarConsumo = async (analysisResultId: string | null) => {
    for (const llamada of llmResult.llamadas) {
      await registrarLlamadaLlm(db, {
        // El nombre no cambia aunque ahora también lo llame el trabajador de
        // la API: la vista llm_costos clasifica como «consulta» o «prueba»
        // sólo lo que dice 'analyze-client' (093); cualquier otro nombre cae
        // en «calibración».
        funcion: "analyze-client",
        modelo: llamada.modelo,
        exito: llamada.exito,
        error: llamada.error ?? null,
        stopReason: llamada.stopReason ?? null,
        uso: llamada.uso as Record<string, number> | undefined,
        duracionMs: llamada.duracionMs,
        requestId: llamada.requestId ?? null,
        clientId: client.id,
        analysisResultId,
        // Sin la cédula: la persona ya queda en client_id, y una copia en
        // contexto sobrevivía a la supresión del titular (que sólo vacía
        // client_id).
        contexto: {
          ...o.contextoExtra,
          reutilizoPerfil: Boolean(profileId),
          escalamiento: Boolean(llamada.escalamiento),
          intento: llamada.intento ?? 1,
          // Con qué versión del criterio corrió. Es lo que permite
          // ver en Costos que el gasto sube con cada marco nuevo y no
          // con el volumen.
          marco: marcoVersion,
          // Qué consulta del buró leyó (marco-v33). El id, nunca la cédula; una
          // de AWS sin fila, por su objeto en el depósito.
          ...(buro ? { consultaBuro: buro.consultaId ?? buro.crudoAws } : {}),
        },
        esPrueba,
        razonamiento: CONFIG_LLM.razonamiento,
        maxTokens: CONFIG_LLM.maxTokens,
        actor: actorId,
      });
    }
  };

  // 7. Persistir resultado
  const { data: analysis, error: analysisError } = await db
    .from("analysis_results")
    .insert(fila)
    .select("*")
    .single();
  if (analysisError) {
    await registrarConsumo(null);
    throw analysisError;
  }
  await registrarConsumo(analysis.id);

  await db
    .from("ingestion_runs")
    .update({ status: "completado", completed_at: new Date().toISOString() })
    .eq("id", run.id);

  // 8. Auditoría
  await db.from("audit_log").insert({
    actor: actorId,
    action: "client.analyze",
    client_id: client.id,
    meta: {
      ...o.contextoExtra,
      ingestion_run_id: run.id,
      crediscope_score: finalScore,
      recomendacion: finalRecomendacion,
      control_bloqueado: controlBloqueo.bloqueado,
      ...(reutilizaAnalisisId ? { reutiliza_analisis_id: reutilizaAnalisisId } : {}),
      ...(buro ? { consulta_equifax_id: buro.consultaId, ...(buro.crudoAws ? { crudo_equifax_aws: buro.crudoAws } : {}) } : {}),
    },
  });

  return { ...analysis, completitud: completitudDeLaConsulta(estadoDeCadaFuente) };
}
