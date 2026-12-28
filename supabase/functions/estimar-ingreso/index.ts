// El predictor de ingresos como servicio propio: el ingreso que verifica un
// tercero y, para quien no lo tiene, el mínimo estimado (cada módulo con su propia
// puerta, negocio, 2026-10-17). Lo que se decide está en
// _shared/estimacion-de-ingreso.ts, y lo que se lee y se guarda, en
// _shared/modulo-estimacion.ts, que también usa la puerta de la API.
//
// Lee el último perfil de la persona. NO consulta a ninguna fuente ni al modelo de
// lenguaje, y no se cobra: si la persona no se consultó, lo dice. Tampoco hay un
// límite por sesión: una estimación tarda menos de un milisegundo.
//
// Exige sesión (analista o admin) antes de leer el cuerpo (regla 6).
//
// El modelo vigente se lee por tipo y nivel (156): el del ingreso total para quien no tiene el
// ingreso verificado, y el del adicional para el dependiente con sueldo verificado y RUC activo
// (docs/propuesta-adicional-del-dependiente.md, 9; paso 2 del plan de marco-v37). El adicional se
// pide siempre, pero sólo se estima si su modelo está vigente: sin él la respuesta es la de antes
// (lo verificado y nada más), así que activarlo es publicarlo con `--vigente`, sin desplegar. Con una
// consulta de Equifax de la persona va el modelo con buró (nivel 2) y, sin ella, el sin buró (nivel 1).
//
// Body: { "identificacion": "...", "solicitudId": "<uuid, opcional>" }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";
import { cabecerasCors } from "../_shared/cors.ts";
import { exigirEsquema } from "../_shared/version-esquema.ts";
import { exigirRol, identificarActor } from "../_shared/autorizacion.ts";
import { clasificarIdentificacion } from "../_shared/identificacion.ts";
import { estimarElIngreso } from "../_shared/modulo-estimacion.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const corsHeaders = cabecerasCors(req);
  const responder = (cuerpo: unknown, status = 200) =>
    new Response(JSON.stringify(cuerpo), { status, headers: { ...corsHeaders, "content-type": "application/json" } });

  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return responder({ error: "Sólo POST." }, 405);

  const actor = await identificarActor(
    req.headers.get("Authorization"),
    SUPABASE_URL,
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    serviceClient,
    createClient,
  );
  const rechazo = exigirRol(actor, ["analista", "admin"], corsHeaders);
  if (rechazo) return rechazo;

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return responder({ error: "El cuerpo tiene que ser JSON." }, 400);
  }
  if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) return responder({ error: "El cuerpo tiene que ser un objeto." }, 400);

  const sinEsquema = await exigirEsquema(serviceClient, corsHeaders);
  if (sinEsquema) return sinEsquema;

  if (typeof cuerpo.identificacion !== "string") return responder({ error: "Falta la identificación de la persona." }, 400);
  const ident = clasificarIdentificacion(cuerpo.identificacion);
  if (!ident.consultable) return responder({ error: ident.mensaje }, 400);
  const cedula = ident.cedula as string;
  const solicitudId = cuerpo.solicitudId ?? null;
  if (solicitudId !== null && (typeof solicitudId !== "string" || !UUID.test(solicitudId))) return responder({ error: "solicitudId no es un identificador válido." }, 400);

  const r = await estimarElIngreso(serviceClient, { cedula, solicitudId: solicitudId as string | null, actorId: actor!.id, conAdicional: true });
  return r.ok ? responder(r.respuesta) : responder({ error: r.error }, r.status);
});
