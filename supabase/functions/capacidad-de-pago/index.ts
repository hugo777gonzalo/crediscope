// Capacidad de pago como servicio propio: si la cuota de un crédito entra en
// el ingreso de una persona, sumada a lo que ya paga. Se llama sola, sin
// pasar por la evaluación entera (pedido del negocio del 2026-10-17: cada
// módulo con su propia puerta).
//
// Dos maneras de llamarla:
//   - Con una cédula: lee el último perfil de la persona y, si el buró de la
//     institución es Equifax, su última consulta. NO consulta a ninguna fuente
//     (no cuesta y no se cobra): si la persona no se consultó, lo dice.
//   - Con los datos: { ingresos, obligaciones, deudasSinCuota } armados por
//     quien llama (una institución que ya tiene el rol de pagos). No lee la
//     base.
// En las dos, la cuota sale de simularCredito() y la capacidad de la escalera
// del ingreso (capacidadVigente()), con el estándar vigente: lo mismo que ve el
// analista en la pantalla. Lo que se lee y la cuenta viven en _shared/modulo-capacidad.ts,
// que también usa la puerta de la API.
//
// La carga máxima es la del nivel de riesgo de la persona (60/50/40 en la Base), que sale del crudo guardado. La pantalla calcula sola en
// cada tecla y no puede leer el crudo: pide sólo el nivel con { cedula, soloNivelDeRiesgo: true }.
//
// Exige sesión (analista o admin) antes de leer el cuerpo (regla 6).
//
// Body: { "cedula": "...", "solicitud": { "monto": 5000, "plazoMeses": 36,
//         "tasaNominalAnualPorcentaje": 15 }, "ingresoDeclarado": 2500,
//         "parametros": { "cargaMaxima": 0.4 } }
// ingresoDeclarado (opcional) es lo que la persona dice que recibe por mes. Es
// un peldaño más de la escalera, no verificado: sólo sostiene si no hay sueldo
// reportado ni documento y es coherente con lo demás.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";
import { cabecerasCors } from "../_shared/cors.ts";
import { exigirEsquema } from "../_shared/version-esquema.ts";
import { exigirRol, identificarActor } from "../_shared/autorizacion.ts";
import { clasificarIdentificacion } from "../_shared/identificacion.ts";
import { condicionesDelPedidoExterno, simularCredito } from "../_shared/simulador-credito.ts";
import type { ParametrosCapacidad } from "../_shared/capacidad-de-pago.ts";
import { type EstandarAplicado, leerElEstandarVigente } from "../_shared/estandar/estandar-vigente.ts";
import { leerLaPersonaParaLaCapacidad, leerSoloElNivel, type PersonaDeLaCapacidad, personaDelPedido, respuestaDeCapacidad } from "../_shared/modulo-capacidad.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const comoLista = (v: unknown) => (Array.isArray(v) ? v : []);

// Sólo se aceptan números entre 0 y 1: una carga de 40 (en vez de 0,40)
// aprobaba todo.
function parametrosDelCuerpo(v: unknown): Partial<ParametrosCapacidad> {
  const p = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const fraccion = (x: unknown) => (typeof x === "number" && x >= 0 && x <= 1 ? x : undefined);
  const salida: Partial<ParametrosCapacidad> = {};
  for (const clave of ["cargaMaxima", "margenJusto", "aportePersonalIess"] as const) {
    const valor = fraccion(p[clave]);
    if (valor !== undefined) salida[clave] = valor;
  }
  return salida;
}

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

  // Sin la tasa máxima del cuerpo: el tope es del producto (condicionesDelPedidoExterno).
  const solicitud = condicionesDelPedidoExterno(cuerpo.solicitud);
  const simulacion = simularCredito(solicitud);
  const soloNivel = cuerpo.soloNivelDeRiesgo === true;
  if (soloNivel && typeof cuerpo.cedula !== "string") return responder({ error: "Para el nivel de riesgo hace falta la cédula de la persona." }, 400);
  if (!simulacion.ok && !soloNivel) return responder({ error: "Las condiciones del crédito no son válidas.", errores: simulacion.errores, detalles: simulacion.detalles }, 400);
  const parametros = parametrosDelCuerpo(cuerpo.parametros);

  const declarado = cuerpo.ingresoDeclarado;
  if (declarado !== undefined && declarado !== null && (typeof declarado !== "number" || !Number.isFinite(declarado) || declarado < 0)) {
    return responder({ error: "ingresoDeclarado va en dólares por mes, como número." }, 400);
  }
  let ingresoDeclarado = (declarado ?? null) as number | null;

  let estandar: EstandarAplicado;
  try {
    estandar = await leerElEstandarVigente(serviceClient);
  } catch (e) {
    console.error("capacidad-de-pago:", e instanceof Error ? e.message : e);
    return responder({ error: "No se pudo leer el estándar con que se calcula." }, 500);
  }

  let persona: PersonaDeLaCapacidad;
  if (typeof cuerpo.cedula === "string" || typeof cuerpo.identificacion === "string") {
    const sinEsquema = await exigirEsquema(serviceClient, corsHeaders);
    if (sinEsquema) return sinEsquema;

    const ident = clasificarIdentificacion(String(cuerpo.cedula ?? cuerpo.identificacion));
    if (!ident.consultable) return responder({ error: ident.mensaje }, 400);
    const pedido = { cedula: ident.cedula as string, estandar, actorId: actor!.id };
    if (soloNivel) {
      const r = await leerSoloElNivel(serviceClient, pedido);
      return r.ok ? responder({ nivelDeRiesgo: r.nivelDeRiesgo }) : responder({ error: r.error }, r.status);
    }
    const r = await leerLaPersonaParaLaCapacidad(serviceClient, pedido);
    if (!r.ok) return responder({ error: r.error }, r.status);
    persona = r.persona;
  } else {
    // deno-lint-ignore no-explicit-any
    const lista = (v: unknown) => comoLista(v) as any[];
    const datos = { ingresos: lista(cuerpo.ingresos), obligaciones: lista(cuerpo.obligaciones), deudasSinCuota: lista(cuerpo.deudasSinCuota) };
    if (datos.ingresos.some((x) => typeof x?.montoMensual !== "number" || !["sueldo", "aporte_propio", "declarado"].includes(x.tipo))) {
      return responder({ error: "Cada ingreso lleva montoMensual (número) y tipo («sueldo», «aporte_propio» o «declarado»)." }, 400);
    }
    // evaluarCapacidad() deja afuera una cuota que no es número: con un "350"
    // en texto, la obligación contaba como cero y el crédito «alcanzaba».
    if (datos.obligaciones.some((x) => typeof x?.montoMensual !== "number" || !Number.isFinite(x.montoMensual) || x.montoMensual < 0)) {
      return responder({ error: "Cada obligación lleva montoMensual: lo que paga por mes, como número." }, 400);
    }
    if (datos.deudasSinCuota.some((x) => !x || typeof x !== "object")) {
      return responder({ error: "Cada deuda sin cuota va como objeto: { concepto, saldo, origen }." }, 400);
    }
    ({ persona, ingresoDeclarado } = personaDelPedido(datos, ingresoDeclarado));
  }

  if (!simulacion.ok) return responder({ error: "Las condiciones del crédito no son válidas." }, 400);
  return responder(respuestaDeCapacidad({ persona, condiciones: solicitud, simulacion: simulacion.simulacion, ingresoDeclarado, parametros, estandar }));
});
