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
// analista en la pantalla.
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
import { buroDeLaPersonaParaElAnalisis } from "../_shared/buro-de-la-institucion.ts";
import { type DatosDeCapacidad, datosDeCapacidad, type ParametrosCapacidad } from "../_shared/capacidad-de-pago.ts";
import { capacidadVigente, leerLaEstimacionDelPerfil } from "../_shared/capacidad-vigente.ts";
import { type EstandarAplicado, leerElEstandarVigente } from "../_shared/estandar/estandar-vigente.ts";
import type { NivelDeRiesgo } from "../_shared/estandar/estandar.ts";
import { parametrosSegunElRiesgo } from "../_shared/estandar/lectura-de-la-escalera.ts";
import { leerElNivelDeRiesgo } from "../_shared/riesgo/nivel-de-la-persona.ts";
import type { RespuestaDeEstimacion } from "../_shared/estimacion-de-ingreso.ts";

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

  let datos: DatosDeCapacidad;
  let perfilEstandar: Record<string, unknown> | null = null;
  let estructuraEquifax: Record<string, unknown> | null = null;
  let estimacion: RespuestaDeEstimacion | null = null;
  let nivelDeRiesgo: NivelDeRiesgo | null = null;
  let procedencia: Record<string, unknown> = { modo: "datos_del_pedido" };

  if (typeof cuerpo.cedula === "string" || typeof cuerpo.identificacion === "string") {
    const sinEsquema = await exigirEsquema(serviceClient, corsHeaders);
    if (sinEsquema) return sinEsquema;

    const ident = clasificarIdentificacion(String(cuerpo.cedula ?? cuerpo.identificacion));
    if (!ident.consultable) return responder({ error: ident.mensaje }, 400);
    const cedula = ident.cedula as string;

    const { data: cliente, error: errorCliente } = await serviceClient.from("clients").select("id").eq("cedula", cedula).maybeSingle();
    if (errorCliente) return responder({ error: "No se pudo leer la persona." }, 500);
    if (!cliente) return responder({ error: "La persona todavía no se consultó: primero hay que consultarla." }, 404);

    const { data: perfil, error: errorPerfil } = await serviceClient
      .from("client_profiles")
      .select("id, created_at, standard_profile, estado_por_fuente, crudo_ruta")
      .eq("client_id", cliente.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (errorPerfil) return responder({ error: "No se pudo leer el perfil." }, 500);
    if (!perfil) return responder({ error: "La persona no tiene un perfil guardado: primero hay que consultarla." }, 404);

    // El buró de la institución decide si las cuotas salen de Equifax. Una
    // consulta del ambiente de prueba contesta por otra persona: no sirve.
    // La misma regla que la pantalla (CapacidadDePago.jsx): la última consulta,
    // y sólo si es de producción y tiene su estructura. Buscar la última que
    // las cumpla daba otra cuota que la pantalla cuando la más nueva no tenía
    // estructura: la función tomaba una de un mes anterior.
    const { data: buro, error: errorBuro } = await serviceClient.from("proveedores").select("clave").eq("es_buro", true).maybeSingle();
    // Sin saber cuál es el buró, las cuotas saldrían de Proveedor_Info_1 sin que nadie se entere.
    if (errorBuro) return responder({ error: "No se pudo leer cuál es el buró de la institución." }, 500);
    let equifax: { id: string; created_at: string; estructura: Record<string, unknown> | null } | null = null;
    if (buro?.clave === "equifax") {
      const { data, error } = await serviceClient
        .from("consultas_equifax")
        .select("id, created_at, ambiente, estructura")
        .eq("identificacion", cedula)
        .eq("tipo_identificacion", "C")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) return responder({ error: "No se pudo leer la consulta de Equifax." }, 500);
      equifax = data?.ambiente === "produccion" && data?.estructura ? data : null;
    }

    perfilEstandar = perfil.standard_profile as Record<string, unknown>;
    estructuraEquifax = equifax?.estructura ?? null;
    try {
      // El mismo reporte que lee el análisis, también si es uno migrado de AWS: el nivel no puede ser otro que el de la recomendación.
      const delAnalisis = await buroDeLaPersonaParaElAnalisis(serviceClient, { id: cliente.id, cedula });
      nivelDeRiesgo = await leerElNivelDeRiesgo(serviceClient, perfil, cedula, delAnalisis, estandar.estandar);
    } catch (e) {
      console.error("capacidad-de-pago:", e instanceof Error ? e.message : e);
      return responder({ error: "No se pudo leer el nivel de riesgo de la persona." }, 500);
    }
    if (soloNivel) return responder({ nivelDeRiesgo });
    datos = datosDeCapacidad(perfilEstandar, estructuraEquifax, new Date(), (perfil.estado_por_fuente ?? null) as Record<string, string> | null);
    try {
      estimacion = await leerLaEstimacionDelPerfil(serviceClient, perfil.id);
    } catch (e) {
      console.error("capacidad-de-pago:", e instanceof Error ? e.message : e);
      return responder({ error: "No se pudo leer la estimación de ingresos." }, 500);
    }
    procedencia = {
      modo: "persona",
      perfilDel: perfil.created_at,
      buroDeLaInstitucion: buro?.clave ?? null,
      equifaxDel: equifax?.created_at ?? null,
    };

    await serviceClient.from("audit_log").insert({
      actor: actor!.id,
      action: "capacidad.evaluar",
      client_id: cliente.id,
      meta: { client_profile_id: perfil.id, consulta_equifax_id: equifax?.id ?? null },
    });
  } else {
    datos = {
      ingresos: comoLista(cuerpo.ingresos),
      obligaciones: comoLista(cuerpo.obligaciones),
      deudasSinCuota: comoLista(cuerpo.deudasSinCuota),
      fuenteDeLasCuotas: "proveedor_info_1",
      corteIess: null,
    } as DatosDeCapacidad;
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
    // Un ingreso «declarado» en la lista es lo mismo que ingresoDeclarado: va a su peldaño y no se suma a los demás.
    const declaradosEnLaLista = datos.ingresos.filter((x) => x.tipo === "declarado");
    if (ingresoDeclarado === null && declaradosEnLaLista.length > 0) ingresoDeclarado = declaradosEnLaLista.reduce((a, x) => a + x.montoMensual, 0);
    datos = { ...datos, ingresos: datos.ingresos.filter((x) => x.tipo !== "declarado") };
  }

  if (!simulacion.ok) return responder({ error: "Las condiciones del crédito no son válidas." }, 400);
  const r = capacidadVigente({
    perfil: perfilEstandar, datos, estructuraEquifax, estimacion, condiciones: solicitud, ingresoDeclarado,
    parametros: parametrosSegunElRiesgo(estandar.estandar, nivelDeRiesgo, parametros), estandar: estandar.estandar,
  });
  const { tabla: _tabla, ...resumenSimulacion } = simulacion.simulacion;
  const { origen, plantilla, version, huella } = estandar;
  return responder({
    capacidad: r.capacidad,
    ingreso: r.ingreso,
    simulacion: resumenSimulacion,
    montoMaximo: r.montoMaximo,
    // Desde capacidad-v9 el declarado no reemplaza al sueldo: no hay un «sólo con el IESS» que comparar.
    capacidadSoloIess: null,
    nivelDeRiesgo,
    datos,
    procedencia,
    estandar: { origen, plantilla, version, huella },
  });
});
