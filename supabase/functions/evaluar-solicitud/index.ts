// Evaluar una solicitud de crédito, por pasos (133; decisiones del negocio
// del 2026-10-17: el orquestador vive en el servidor y sirve igual a la
// pantalla y a la API).
//
// Por qué por pasos: consultar Proveedor_Info_1 (hasta ~2 min) y el modelo (hasta
// ~2 min) juntos pasan los 150 s que una función puede correr seguidos. Cada
// llamada a `avanzar` corre UN paso y lo anota en la solicitud; quien llama
// (la pantalla, o la IFI por la API) vuelve a llamar hasta que no quede
// ninguno.
//
// Los pasos son los mismos que corre el trabajador de la API
// (_shared/pasos-de-evaluacion.ts), llamados directamente: hasta 2026-12 ésta tenía
// su propia copia y llamaba a cada función por HTTP. De la pantalla son dos cosas:
//   - el tope diario de consultas por cuenta, que el paso revisa antes de consultar;
//   - Equifax SE COBRA y es sólo de admin (negocio, 2026-10-17): quien no es admin
//     recibe el paso fallido con el motivo, nunca una consulta pagada a su nombre.
// Un paso que pudo dejar algo en vuelo no se deja reintentar hasta que terminó seguro.
//
// Acciones (body):
//   { "accion": "crear", "cedula": "...", "modalidad": "pro",
//     "solicitudDeCredito": { "monto": 5000, "plazoMeses": 36, "tasaNominalAnualPorcentaje": 15,
//                             "ingresoDeclarado": 1800 },
//     "vieneDe": "<uuid>",
//     "autorizacion": {...}, "referencia": "...", "operador": {...},
//     "prioridad": "interactiva", "reemplazaA": "<uuid>" }
// Los nombres son los de PedidoDeEvaluacion en api/openapi.yaml. Autorización,
// referencia, operador, prioridad y reemplazaA son opcionales acá (la pantalla
// del analista no los manda) y los guarda la solicitud (135); los exige la
// puerta de la API de la Fase 1. De la autorización se guarda la huella del
// documento, nunca el documento (datos-de-la-solicitud.ts).
//   { "accion": "avanzar", "id": "<uuid>" }
//   { "accion": "reintentar", "id": "<uuid>" }
//   { "accion": "responder", "id": "<uuid>", "respuesta": "aprobado_con_condiciones", "condiciones": { "monto": 3000 }, "motivo": "..." }
//   { "accion": "seguir", "id": "<uuid>", "seguimiento": "acepta", "motivo": "..." }
//   { "accion": "reabrir", "id": "<uuid>", "motivo": "..." }
//   { "accion": "decidir", "id": "<uuid>", "decision": "aprobado", "motivo": "..." }
//   { "accion": "marcar_requisito", "id": "<uuid>", "codigo": "sustento_de_ingreso", "recibido": true }
// Todas devuelven la solicitud entera.
//
// `responder`, `seguir` y `reabrir` (169; docs/definiciones-estados-y-respuestas.md):
// lo que contestó la institución, con motivo y sus condiciones; lo que decidió
// quien pidió el crédito, sin tapar esa Respuesta (si desiste, la evaluación no
// sigue); y volver a Por decidir, con motivo. `vieneDe` crea la solicitud que
// continúa otra ya respondida y deja a la anterior marcada.
//
// `decidir` es la acción de antes de la 169 (aprobar, rechazar o desistir en un
// solo dato): la usa la pantalla publicada hasta que se publique la nueva.
//
// `marcar_requisito` anota que un requisito se recibió, o que no (162; negocio,
// 2026-12-26). Uno sin recibir no frena la decisión: la pantalla lo avisa.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";
import { cabecerasCors } from "../_shared/cors.ts";
import { exigirEsquema } from "../_shared/version-esquema.ts";
import { exigirRol, identificarActor } from "../_shared/autorizacion.ts";
import { clasificarIdentificacion } from "../_shared/identificacion.ts";
import { validarDecision } from "../_shared/estado-de-la-persona.ts";
import { respuestaVigente, validarReapertura, validarRespuesta, validarSeguimiento, yaNoSigue } from "../_shared/respuesta-de-la-solicitud.ts";
import { validarMarcaDeRequisito } from "../_shared/requisitos-de-la-solicitud.ts";
import { buroDeLaBase } from "../_shared/buro-de-la-institucion.ts";
import { correrPasoConPlazo } from "../_shared/pasos-de-evaluacion.ts";
import {
  type FalloDeUnPaso,
  marcarFallido,
  marcarPaso,
  MODALIDADES,
  MODALIDADES_VERSION,
  PASO_CAIDO_MS,
  pasosIniciales,
  type RegistroDePaso,
  reintentarPasos,
  siguientePaso,
  todosHechos,
  validarPedidoDeSolicitud,
} from "../_shared/modalidades.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// La función corta la respuesta a los 150 s: queda margen para anotar el paso.
const PLAZO_DE_UN_PASO_MS = 130_000;

type Fila = Record<string, any>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

declare const EdgeRuntime: { waitUntil(promesa: Promise<unknown>): void } | undefined;
const sostener = (trabajo: Promise<unknown>) => {
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(trabajo);
};

Deno.serve(async (req) => {
  const corsHeaders = cabecerasCors(req);
  const responder = (cuerpo: unknown, status = 200) =>
    new Response(JSON.stringify(cuerpo), { status, headers: { ...corsHeaders, "content-type": "application/json" } });

  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return responder({ error: "Sólo POST." }, 405);

  const autorizacion = req.headers.get("Authorization") ?? "";
  const actor = await identificarActor(autorizacion, SUPABASE_URL, SUPABASE_ANON_KEY, serviceClient, createClient);
  const rechazo = exigirRol(actor, ["analista", "admin"], corsHeaders);
  if (rechazo) return rechazo;

  const sinEsquema = await exigirEsquema(serviceClient, corsHeaders);
  if (sinEsquema) return sinEsquema;

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return responder({ error: "El cuerpo tiene que ser JSON." }, 400);
  }
  if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) return responder({ error: "El cuerpo tiene que ser un objeto." }, 400);

  if (cuerpo.accion === "crear") {
    const ident = clasificarIdentificacion(String(cuerpo.cedula ?? cuerpo.identificacion ?? ""));
    if (!ident.consultable) return responder({ error: ident.mensaje }, 400);
    const validado = validarPedidoDeSolicitud(cuerpo);
    if (!validado.ok) return responder({ error: "La solicitud no es válida.", errores: validado.errores }, 400);
    const { modalidad, condiciones, ingresoDeclarado, datos } = validado.pedido;
    if (modalidad === "plus" && (await buroDeLaBase(serviceClient)) !== "equifax") {
      return responder({ error: "La modalidad Plus usa Equifax, y el buró de esta institución no es Equifax (Configuración › Buró)." }, 400);
    }
    const cedula = ident.cedula as string;
    // Reemplazar es pedir de nuevo la evaluación de la misma persona. Una id que
    // no existe o es de otra persona se rechaza igual, sin decir cuál de las dos:
    // no se confirma que la solicitud de otra persona existe.
    if (datos.reemplazaA) {
      const { data: anterior, error: errorAnterior } = await serviceClient.from("solicitudes").select("identificacion").eq("id", datos.reemplazaA).maybeSingle();
      if (errorAnterior) return responder({ error: "No se pudo leer la solicitud que se reemplaza." }, 500);
      if (!anterior || anterior.identificacion !== cedula) {
        return responder({ error: "La solicitud no es válida.", errores: ["reemplazaA tiene que ser una solicitud de la misma persona."] }, 400);
      }
    }
    // La que continúa otra ya respondida, con otras condiciones. La base lo vuelve a mirar y marca a la anterior al crear ésta (169).
    const vieneDe = cuerpo.vieneDe ?? null;
    if (vieneDe !== null) {
      const { data: anterior } = typeof vieneDe === "string" && UUID.test(vieneDe)
        ? await serviceClient.from("solicitudes").select("identificacion, decision, decisiones").eq("id", vieneDe).maybeSingle()
        : { data: null };
      if (!anterior || anterior.identificacion !== cedula || !respuestaVigente(anterior)) {
        return responder({ error: "La solicitud no es válida.", errores: ["La solicitud anterior tiene que ser de la misma persona y tener una respuesta."] }, 400);
      }
    }
    const { data: cliente } = await serviceClient.from("clients").select("id").eq("cedula", cedula).maybeSingle();
    const { data: creada, error } = await serviceClient
      .from("solicitudes")
      .insert({
        identificacion: cedula,
        client_id: cliente?.id ?? null,
        creada_por: actor!.id,
        modalidad,
        monto: condiciones?.monto ?? null,
        plazo_meses: condiciones?.plazoMeses ?? null,
        tasa_nominal_anual: condiciones?.tasaNominalAnualPorcentaje ?? null,
        sistema: condiciones?.sistema ?? null,
        desgravamen: condiciones?.desgravamen ?? null,
        ingreso_declarado: ingresoDeclarado,
        autorizacion_id: datos.autorizacion?.id ?? null,
        autorizacion_otorgada_el: datos.autorizacion?.otorgadaEl ?? null,
        autorizacion_vigente_hasta: datos.autorizacion?.vigenteHasta ?? null,
        autorizacion_canal: datos.autorizacion?.canal ?? null,
        autorizacion_finalidad: datos.autorizacion?.finalidad ?? null,
        autorizacion_huella: datos.autorizacion?.huellaDelDocumento ?? null,
        referencia: datos.referencia,
        operador_id: datos.operador?.id ?? null,
        operador_agencia: datos.operador?.agencia ?? null,
        prioridad: datos.prioridad,
        reemplaza_a: datos.reemplazaA,
        viene_de: vieneDe,
        pasos: pasosIniciales(modalidad),
        resultado: { version: MODALIDADES_VERSION },
      })
      .select("*")
      .single();
    // La referencia es única en la base (una base por institución): repetirla es
    // un conflicto, no un error nuestro. La IFI que reintenta con la misma
    // referencia lo sabe por acá; devolverle la solicitud ya creada (idempotencia)
    // es de la puerta de la API.
    if (error?.code === "23505" && datos.referencia) return responder({ error: "Ya existe una solicitud con esa referencia." }, 409);
    if (error || !creada) return responder({ error: "No se pudo guardar la solicitud." }, 500);
    await serviceClient.from("audit_log").insert({
      actor: actor!.id,
      action: "solicitud.crear",
      client_id: cliente?.id ?? null,
      // Sin la referencia, el operador ni la autorización: son texto libre donde cabe
      // una cédula, y la auditoría no se borra con la supresión. Están en la solicitud.
      meta: { solicitud_id: creada.id, modalidad, ...(vieneDe ? { viene_de: vieneDe } : {}) },
    });
    return responder(creada);
  }

  if (!["avanzar", "reintentar", "responder", "seguir", "reabrir", "decidir", "marcar_requisito"].includes(cuerpo.accion as string)) {
    return responder({ error: "La acción es «crear», «avanzar», «reintentar», «responder», «seguir», «reabrir» o «marcar_requisito»." }, 400);
  }
  if (typeof cuerpo.id !== "string") return responder({ error: "Falta el id de la solicitud." }, 400);

  const { data: s } = await serviceClient.from("solicitudes").select("*").eq("id", cuerpo.id).maybeSingle();
  if (!s) return responder({ error: "No existe esa solicitud." }, 404);

  if (cuerpo.accion === "responder") {
    const validada = validarRespuesta({ respuesta: cuerpo.respuesta, condiciones: cuerpo.condiciones, motivo: cuerpo.motivo }, s);
    if (!validada.ok) return responder({ error: "No se pudo anotar la respuesta.", errores: validada.errores }, 400);
    const { respuesta, condiciones, motivo } = validada;
    return await anotar("responder_solicitud", { p_id: s.id, p_respuesta: respuesta, p_condiciones: condiciones, p_motivo: motivo, p_actor: actor!.id }, "solicitud.responder", { respuesta });
  }

  if (cuerpo.accion === "seguir") {
    const errores = validarSeguimiento(cuerpo.seguimiento, cuerpo.motivo, s);
    if (errores.length) return responder({ error: "No se pudo anotar el seguimiento.", errores }, 400);
    return await anotar("seguir_solicitud", { p_id: s.id, p_seguimiento: cuerpo.seguimiento, p_motivo: cuerpo.motivo ?? null, p_actor: actor!.id }, "solicitud.seguimiento", { seguimiento: cuerpo.seguimiento, anterior: s.seguimiento ?? null });
  }

  if (cuerpo.accion === "reabrir") {
    const errores = validarReapertura(cuerpo.motivo, s);
    if (errores.length) return responder({ error: "No se pudo reabrir la solicitud.", errores }, 400);
    return await anotar("reabrir_solicitud", { p_id: s.id, p_motivo: cuerpo.motivo, p_actor: actor!.id }, "solicitud.reabrir", { respuesta: s.decision ?? null, seguimiento: s.seguimiento ?? null });
  }

  if (cuerpo.accion === "decidir") {
    const errores = validarDecision(cuerpo.decision, cuerpo.motivo, s.estado);
    if (errores.length) return responder({ error: "La decisión no es válida.", errores }, 400);
    // La base vuelve a mirar el estado: entre la lectura y acá la evaluación pudo fallar.
    const { data, error } = await serviceClient.rpc("decidir_solicitud", {
      p_id: s.id,
      p_decision: cuerpo.decision,
      p_motivo: cuerpo.motivo,
      p_actor: actor!.id,
    });
    const decidida = Array.isArray(data) ? data[0] : null;
    if (error || !decidida) return responder({ error: "No se pudo anotar la decisión. Volvé a abrir la solicitud y probá de nuevo." }, 409);
    // El motivo no va a la auditoría: es texto libre y puede traer datos de la persona.
    await serviceClient.from("audit_log").insert({
      actor: actor!.id,
      action: "solicitud.decidir",
      client_id: decidida.client_id ?? null,
      meta: { solicitud_id: s.id, decision: cuerpo.decision, anterior: s.decision ?? null },
    });
    return responder(decidida);
  }

  if (cuerpo.accion === "marcar_requisito") {
    const errores = validarMarcaDeRequisito(cuerpo.codigo, cuerpo.recibido, s.resultado?.analisis?.requisitos, s.estado);
    if (errores.length) return responder({ error: "No se pudo marcar el requisito.", errores }, 400);
    const { data, error } = await serviceClient.rpc("marcar_requisito", { p_id: s.id, p_codigo: cuerpo.codigo, p_recibido: cuerpo.recibido, p_actor: actor!.id });
    const marcada = Array.isArray(data) ? data[0] : null;
    if (error || !marcada) return responder({ error: "No se pudo marcar el requisito. Volvé a abrir la solicitud y probá de nuevo." }, 409);
    // Marcar lo que ya estaba marcado no cambia nada, y tampoco deja constancia.
    if ((marcada.requisitos_recibidos?.length ?? 0) !== (s.requisitos_recibidos?.length ?? 0)) {
      await serviceClient.from("audit_log").insert({
        actor: actor!.id,
        action: "solicitud.requisito",
        client_id: marcada.client_id ?? null,
        meta: { solicitud_id: s.id, requisito: cuerpo.codigo, recibido: cuerpo.recibido },
      });
    }
    return responder(marcada);
  }

  // Una evaluación de la API la hace avanzar el trabajador, con sus reintentos y su
  // plazo (139). La pantalla sólo la lee y anota lo de arriba: si tomara
  // pasos, un analista que no es admin fallaría el del buró, y reabrir una
  // `fallida` cambiaría un estado que para la API es final.
  if (s.origen === "api") return responder({ error: "Esta evaluación la hace avanzar el trabajador de la API: acá sólo se lee, se responde y se anota el seguimiento." }, 409);

  // Quien desistió no sigue: los pasos que faltan pueden consultar fuentes o cobrarse.
  if (yaNoSigue(s)) return responder(s);

  if (cuerpo.accion === "reintentar") {
    if (s.estado !== "fallida") return responder(s);
    const pasos = reintentarPasos(s.pasos);
    // Un paso que pudo dejar algo en vuelo todavía espera: su detalle lo dice.
    if (pasos.some((p) => p.estado === "fallido")) return responder(s);
    const { data } = await serviceClient
      .from("solicitudes")
      .update({ pasos, estado: "en_evaluacion", actualizada_el: new Date().toISOString() })
      .eq("id", s.id)
      .eq("actualizada_el", s.actualizada_el)
      .select("*");
    return responder(data?.[0] ?? s);
  }

  const pasos = s.pasos as RegistroDePaso[];
  const paso = siguientePaso(pasos);
  if (!paso) {
    if (s.estado === "en_evaluacion" && todosHechos(pasos)) {
      const { data } = await serviceClient.from("solicitudes").update({ estado: "evaluada", evaluada_el: new Date().toISOString() }).eq("id", s.id).select("*").single();
      return responder(data ?? s);
    }
    return responder(s);
  }

  // Tomar el paso: sólo si nadie cambió la solicitud desde que se leyó. Se
  // usan las filas que devolvió la actualización (CLAUDE.md): con dos
  // pestañas abiertas, un paso que se cobra (Equifax) se pagaba dos veces.
  const { data: tomadas } = await serviceClient
    .from("solicitudes")
    .update({ pasos: marcarPaso(pasos, paso, "en_curso"), actualizada_el: new Date().toISOString() })
    .eq("id", s.id)
    .eq("actualizada_el", s.actualizada_el)
    .select("*");
  const tomada = tomadas?.[0];
  if (!tomada) {
    const { data: actual } = await serviceClient.from("solicitudes").select("*").eq("id", s.id).maybeSingle();
    return responder(actual ?? s);
  }

  try {
    const r = await correrPasoConPlazo(paso, tomada, { db: serviceClient, desde: "pantalla", actorId: actor!.id, puedeCobrarEquifax: actor!.rol === "admin" }, PLAZO_DE_UN_PASO_MS, sostener);
    if (!r.ok) return await anotarElFallo(tomada, r.fallo);
    const nuevosPasos = marcarPaso(tomada.pasos, paso, "hecho", r.detalle);
    const { data } = await serviceClient
      .from("solicitudes")
      .update({
        ...r.cambios,
        pasos: nuevosPasos,
        resultado: { ...(tomada.resultado ?? {}), ...r.resultado },
        estado: todosHechos(nuevosPasos) ? "evaluada" : "en_evaluacion",
        evaluada_el: todosHechos(nuevosPasos) ? new Date().toISOString() : (tomada.evaluada_el ?? null),
        actualizada_el: new Date().toISOString(),
      })
      .eq("id", s.id)
      .select("*")
      .single();
    // Lo que hizo el paso ya quedó guardado: sin la anotación, el paso sigue en
    // curso, se da por caído a los 3 minutos y se retoma reutilizándolo.
    if (!data) return responder({ error: "El paso terminó pero no se pudo anotar en la solicitud. Se retoma solo en unos minutos." }, 500);
    if (todosHechos(nuevosPasos)) {
      await serviceClient.from("audit_log").insert({
        actor: actor!.id,
        action: "solicitud.evaluada",
        client_id: data?.client_id ?? null,
        meta: { solicitud_id: s.id, modalidad: s.modalidad, pasos: MODALIDADES[s.modalidad as keyof typeof MODALIDADES].pasos },
      });
    }
    return responder(data);
  } catch (err) {
    console.error("evaluar-solicitud:", paso, (err as Error)?.name);
    // Un error nuestro a mitad del paso del buró puede llegar después de pagar.
    return await anotarElFallo(tomada, { detalle: "Algo falló en este paso.", codigo: "error_interno", esperarMs: paso === "buro" ? PASO_CAIDO_MS : 0 });
  }

  // La base vuelve a mirar si se puede: entre la lectura y acá otra persona pudo responderla o pudo fallar la evaluación.
  async function anotar(funcion: string, parametros: Fila, accion: string, meta: Fila) {
    const { data, error } = await serviceClient.rpc(funcion, parametros);
    const fila = Array.isArray(data) ? data[0] : null;
    if (error || !fila) return responder({ error: "La solicitud cambió mientras la mirabas. Volvé a abrirla y probá de nuevo." }, 409);
    // Ni el motivo ni las condiciones van a la auditoría: son texto libre, puede traer datos de la persona y la auditoría no se borra con la supresión.
    await serviceClient.from("audit_log").insert({ actor: actor!.id, action: accion, client_id: fila.client_id ?? null, meta: { solicitud_id: fila.id, ...meta } });
    return responder(fila);
  }

  async function anotarElFallo(tomada: Fila, fallo: FalloDeUnPaso) {
    const { data } = await serviceClient
      .from("solicitudes")
      .update({ pasos: marcarFallido(tomada.pasos, paso!, fallo.detalle, fallo.codigo, fallo.esperarMs), estado: "fallida", actualizada_el: new Date().toISOString() })
      .eq("id", tomada.id)
      .select("*")
      .single();
    // Quién corrió el paso que falló: el del buró pudo cobrarse.
    await serviceClient.from("audit_log").insert({
      actor: actor!.id,
      action: "solicitud.paso_fallido",
      client_id: tomada.client_id ?? null,
      meta: { solicitud_id: tomada.id, paso, codigo: fallo.codigo },
    });
    return data ? responder(data) : responder({ error: "El paso falló y no se pudo anotar en la solicitud. Se retoma solo en unos minutos." }, 500);
  }
});
