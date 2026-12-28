// La estimación de ingreso como módulo suelto: lo que atienden la función `estimar-ingreso` (la pantalla) y
// `POST /estimaciones-de-ingreso` de la API. Lee el último perfil, elige el modelo vigente, guarda la estimación y
// la audita. NO consulta a ninguna fuente ni al modelo de lenguaje, y no se cobra. Lo que se decide está en
// estimacion-de-ingreso.ts.

import { buroDeLaPersonaParaElAnalisis, crudoDeLaConsultaDelBuro } from "./buro-de-la-institucion.ts";
import { armarEstimacion, crearCargadorDeModelo, decidirEstimacion, type FilaDeModelo, type ModeloVigente, NIVEL_DEL_ADICIONAL, queHacerConElAdicional, type RespuestaDeEstimacion, type TipoDeModelo } from "./estimacion-de-ingreso.ts";
import { type FalloDeModulo, falloDeModulo } from "./modulo-capacidad.ts";

// deno-lint-ignore no-explicit-any
type Base = any;

const bajarModelo = (db: Base) => async (ruta: string) => {
  const { data, error } = await db.storage.from("modelos-de-ingreso").download(ruta);
  if (error || !data) throw new Error(`No se pudo bajar ${ruta}: ${error?.message ?? "sin contenido"}`);
  return new Uint8Array(await data.arrayBuffer());
};
// Viven mientras viva la instancia: cada modelo se baja una vez, no en cada pedido. Uno por tipo y nivel: con un solo
// cargador, el ingreso y el adicional se pisarían y cada pedido volvería a bajar el archivo.
const cargadores = new Map<string, (fila: FilaDeModelo) => Promise<ModeloVigente>>();
function cargarModelo(db: Base, fila: FilaDeModelo): Promise<ModeloVigente> {
  const clave = `${fila.tipo ?? "ingreso"}:${fila.nivel}`;
  if (!cargadores.has(clave)) cargadores.set(clave, crearCargadorDeModelo(bajarModelo(db)));
  return cargadores.get(clave)!(fila);
}

const COLUMNAS_DEL_MODELO = "id, version, nivel, huella_sha256, ruta_archivo, poblacion, calibracion, tipo";

/** Los modelos vigentes de un tipo, por nivel (uno por tipo y nivel, 156). */
async function vigentesDelTipo(db: Base, tipo: TipoDeModelo): Promise<Map<number, FilaDeModelo>> {
  const { data, error } = await db.from("modelos_de_ingreso").select(COLUMNAS_DEL_MODELO).eq("tipo", tipo).eq("estado", "vigente");
  if (error) throw new Error(`no se pudo leer los modelos del tipo ${tipo}: ${error.message}`);
  return new Map(((data ?? []) as FilaDeModelo[]).map((f) => [f.nivel, f]));
}

export interface PedidoDeEstimarIngreso {
  cedula: string;
  solicitudId: string | null;
  actorId: string;
  /** El adicional del dependiente con RUC activo: la pantalla lo pide; la especificación de la API todavía no lo tiene. */
  conAdicional: boolean;
  metaDeAuditoria?: Record<string, unknown>;
}

export async function estimarElIngreso(db: Base, { cedula, solicitudId, actorId, conAdicional, metaDeAuditoria }: PedidoDeEstimarIngreso): Promise<{ ok: true; respuesta: RespuestaDeEstimacion } | FalloDeModulo> {
  const { data: cliente, error: errorCliente } = await db.from("clients").select("id").eq("cedula", cedula).maybeSingle();
  if (errorCliente) return falloDeModulo(500, "No se pudo leer la persona.");
  if (!cliente) return falloDeModulo(404, "La persona todavía no se consultó: primero hay que consultarla.");

  if (solicitudId !== null) {
    // Con el id de la solicitud de otra persona, la estimación quedaría colgada de ella.
    const { data: solicitud, error } = await db.from("solicitudes").select("client_id, identificacion").eq("id", solicitudId).maybeSingle();
    if (error) return falloDeModulo(500, "No se pudo leer la solicitud.");
    if (!solicitud || (solicitud.client_id !== cliente.id && solicitud.identificacion !== cedula)) return falloDeModulo(404, "La solicitud no existe o es de otra persona.");
  }

  const { data: perfil, error: errorPerfil } = await db
    .from("client_profiles")
    .select("id, created_at, standard_profile, estado_por_fuente")
    .eq("client_id", cliente.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (errorPerfil) return falloDeModulo(500, "No se pudo leer el perfil.");
  if (!perfil) return falloDeModulo(404, "La persona no tiene un perfil guardado: primero hay que consultarla.");

  const perfilEstandar = perfil.standard_profile as Record<string, unknown>;
  const estado = perfil.estado_por_fuente as Record<string, string> | null;
  // Con el estado de la misma consulta: sin la identidad, los aportes o el RUC no se estima.
  let decision = decidirEstimacion(perfilEstandar, estado, { conAdicional });

  let vigente: ModeloVigente | null = null;
  let equifax: { respuestaCruda: unknown; consultadoEl: string } | null = null;
  let consultaDeEquifax: string | null = null;
  if (decision.adicional) {
    let delAdicional: Map<number, FilaDeModelo>;
    try {
      delAdicional = await vigentesDelTipo(db, "adicional");
    } catch (e) {
      console.error("modulo-estimacion:", e instanceof Error ? e.message : e);
      return falloDeModulo(500, "No se pudo leer el modelo de ingresos.");
    }
    const niveles = new Set(delAdicional.keys());
    // Sin un adicional vigente no se lee Equifax: hasta activarlo, la respuesta es la de antes.
    if (decision.adicional.estima && niveles.size > 0) {
      let consulta: Awaited<ReturnType<typeof buroDeLaPersonaParaElAnalisis>>;
      try {
        // La última consulta de la persona hasta hoy, vigente o no, como el análisis: en el flujo Plus el buró se consulta después del perfil.
        consulta = await buroDeLaPersonaParaElAnalisis(db, { id: cliente.id, cedula });
        if (consulta) equifax = { respuestaCruda: await crudoDeLaConsultaDelBuro(db, consulta), consultadoEl: consulta.consultadoEl };
      } catch (e) {
        console.error("modulo-estimacion: no se pudo leer la consulta de Equifax:", e instanceof Error ? e.message : e);
        return falloDeModulo(500, "No se pudo leer la consulta de Equifax de la persona.");
      }
      consultaDeEquifax = consulta?.consultaId ?? consulta?.crudoAws ?? null;
      decision = decidirEstimacion(perfilEstandar, estado, { conAdicional, conConsultaDeEquifax: equifax !== null });
    }
    const accion = queHacerConElAdicional(decision.adicional, niveles);
    if (accion === "estimar" && decision.adicional?.estima === true) {
      try {
        vigente = await cargarModelo(db, delAdicional.get(NIVEL_DEL_ADICIONAL[decision.adicional.modelo])!);
      } catch (e) {
        console.error("modulo-estimacion: no se pudo cargar el modelo del adicional:", e instanceof Error ? e.message : e);
        return falloDeModulo(503, "No se pudo cargar el modelo de ingresos.");
      }
    } else if (accion === "quitar") {
      decision = decidirEstimacion(perfilEstandar, estado);
      equifax = null;
      consultaDeEquifax = null;
    }
  }

  // A un dependiente sin adicional no se le evalúa el modelo: sin modelo publicado se le contesta igual.
  if (decision.nivel === 1) {
    let fila: FilaDeModelo | undefined;
    try {
      fila = (await vigentesDelTipo(db, "ingreso")).get(1);
    } catch (e) {
      console.error("modulo-estimacion:", e instanceof Error ? e.message : e);
      return falloDeModulo(500, "No se pudo leer el modelo de ingresos.");
    }
    if (!fila) {
      console.error("modulo-estimacion: no hay un modelo vigente del ingreso en el nivel 1. Publicarlo con scripts/publicar-modelo-de-ingreso.mjs.");
      return falloDeModulo(503, "El predictor de ingresos todavía no tiene un modelo publicado.");
    }
    try {
      vigente = await cargarModelo(db, fila);
    } catch (e) {
      console.error("modulo-estimacion: no se pudo cargar el modelo:", e instanceof Error ? e.message : e);
      return falloDeModulo(503, "No se pudo cargar el modelo de ingresos.");
    }
  }

  let estimacion: ReturnType<typeof armarEstimacion>;
  try {
    estimacion = armarEstimacion({ id: crypto.randomUUID(), perfil: perfilEstandar, decision, consultadoEl: perfil.created_at, ahora: new Date(), vigente, equifax });
  } catch (e) {
    console.error("modulo-estimacion: no se pudo evaluar el modelo:", e instanceof Error ? e.message : e);
    return falloDeModulo(500, "No se pudo calcular la estimación.");
  }

  // Lo que no quedó guardado no se contesta: la vigilancia del modelo mide estas filas.
  if (estimacion.fila) {
    const { error } = await db.from("estimaciones_de_ingreso").insert({
      ...estimacion.fila,
      creada_por: actorId,
      client_id: cliente.id,
      client_profile_id: perfil.id,
      solicitud_id: solicitudId,
    });
    if (error) {
      console.error("modulo-estimacion: no se pudo guardar:", error.message);
      return falloDeModulo(500, "No se pudo guardar la estimación.");
    }
  }

  await db.from("audit_log").insert({
    actor: actorId,
    action: "ingreso.estimar",
    client_id: cliente.id,
    meta: {
      client_profile_id: perfil.id, estimacion_id: estimacion.fila?.id ?? null, nivel: decision.nivel, motivo: decision.motivo,
      // De qué consulta de Equifax salió el adicional con buró: la fila de la estimación no la guarda.
      ...(decision.adicional ? { adicional: decision.adicional.estima ? decision.adicional.modelo : decision.adicional.motivo, consulta_equifax: consultaDeEquifax } : {}),
      ...(metaDeAuditoria ?? {}),
    },
  });

  return { ok: true, respuesta: estimacion.respuesta };
}
