// La capacidad de pago como módulo suelto: lo que atienden la función `capacidad-de-pago` (la pantalla) y
// `POST /capacidades-de-pago` de la API. Cada puerta autentica y valida a su manera; lo que se lee de la
// persona y la cuenta son éstos, una sola vez.
//
// NO consulta a ninguna fuente ni cobra: lee el último perfil y, si el buró de la institución es Equifax,
// su última consulta.

import { buroDeLaPersonaParaElAnalisis } from "./buro-de-la-institucion.ts";
import { type DatosDeCapacidad, datosDeCapacidad, type ParametrosCapacidad } from "./capacidad-de-pago.ts";
import { capacidadVigente, leerLaEstimacionDelPerfil } from "./capacidad-vigente.ts";
import type { EstandarAplicado } from "./estandar/estandar-vigente.ts";
import type { NivelDeRiesgo } from "./estandar/estandar.ts";
import { parametrosSegunElRiesgo } from "./estandar/lectura-de-la-escalera.ts";
import type { RespuestaDeEstimacion } from "./estimacion-de-ingreso.ts";
import { leerElNivelDeRiesgo } from "./riesgo/nivel-de-la-persona.ts";
import { type PedidoDeSimulacion, type Simulacion } from "./simulador-credito.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;

/** Un módulo que no pudo contestar. El texto es nuestro: nunca copia el error de la base ni el de una fuente. */
export interface FalloDeModulo {
  ok: false;
  status: 404 | 500 | 503;
  error: string;
}
export const falloDeModulo = (status: FalloDeModulo["status"], error: string): FalloDeModulo => ({ ok: false, status, error });

export interface PersonaDeLaCapacidad {
  perfil: Record<string, unknown> | null;
  estructuraEquifax: Record<string, unknown> | null;
  estimacion: RespuestaDeEstimacion | null;
  nivelDeRiesgo: NivelDeRiesgo | null;
  datos: DatosDeCapacidad;
  procedencia: Record<string, unknown>;
}

export interface PedidoDeLectura {
  cedula: string;
  estandar: EstandarAplicado;
  actorId: string;
  /** Va a `audit_log.meta` junto con el perfil y la consulta que se leyeron. */
  metaDeAuditoria?: Record<string, unknown>;
}

async function leerPerfilYNivel(db: Fila, { cedula, estandar }: PedidoDeLectura) {
  const { data: cliente, error: errorCliente } = await db.from("clients").select("id").eq("cedula", cedula).maybeSingle();
  if (errorCliente) return falloDeModulo(500, "No se pudo leer la persona.");
  if (!cliente) return falloDeModulo(404, "La persona todavía no se consultó: primero hay que consultarla.");

  const { data: perfil, error: errorPerfil } = await db
    .from("client_profiles")
    .select("id, created_at, standard_profile, estado_por_fuente, crudo_ruta")
    .eq("client_id", cliente.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (errorPerfil) return falloDeModulo(500, "No se pudo leer el perfil.");
  if (!perfil) return falloDeModulo(404, "La persona no tiene un perfil guardado: primero hay que consultarla.");

  // El buró de la institución decide si las cuotas salen de Equifax. Una
  // consulta del ambiente de prueba contesta por otra persona: no sirve.
  // La misma regla que la pantalla (CapacidadDePago.jsx): la última consulta,
  // y sólo si es de producción y tiene su estructura. Buscar la última que
  // las cumpla daba otra cuota que la pantalla cuando la más nueva no tenía
  // estructura: la función tomaba una de un mes anterior.
  const { data: buro, error: errorBuro } = await db.from("proveedores").select("clave").eq("es_buro", true).maybeSingle();
  // Sin saber cuál es el buró, las cuotas saldrían de Proveedor_Info_1 sin que nadie se entere.
  if (errorBuro) return falloDeModulo(500, "No se pudo leer cuál es el buró de la institución.");
  let equifax: Fila | null = null;
  if (buro?.clave === "equifax") {
    const { data, error } = await db
      .from("consultas_equifax")
      .select("id, created_at, ambiente, estructura")
      .eq("identificacion", cedula)
      .eq("tipo_identificacion", "C")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return falloDeModulo(500, "No se pudo leer la consulta de Equifax.");
    equifax = data?.ambiente === "produccion" && data?.estructura ? data : null;
  }

  let nivelDeRiesgo: NivelDeRiesgo | null;
  try {
    // El mismo reporte que lee el análisis, también si es uno migrado de AWS: el nivel no puede ser otro que el de la recomendación.
    const delAnalisis = await buroDeLaPersonaParaElAnalisis(db, { id: cliente.id, cedula });
    nivelDeRiesgo = await leerElNivelDeRiesgo(db, perfil, cedula, delAnalisis, estandar.estandar);
  } catch (e) {
    console.error("modulo-capacidad:", e instanceof Error ? e.message : e);
    return falloDeModulo(500, "No se pudo leer el nivel de riesgo de la persona.");
  }
  return { ok: true as const, clientId: cliente.id as string, perfil: perfil as Fila, buro: (buro?.clave ?? null) as string | null, equifax, nivelDeRiesgo };
}

/** Sólo el nivel de riesgo: la pantalla calcula sola en cada tecla y no puede leer el crudo del que sale. */
export async function leerSoloElNivel(db: Fila, pedido: PedidoDeLectura): Promise<{ ok: true; nivelDeRiesgo: NivelDeRiesgo | null } | FalloDeModulo> {
  const r = await leerPerfilYNivel(db, pedido);
  return r.ok ? { ok: true, nivelDeRiesgo: r.nivelDeRiesgo } : r;
}

export async function leerLaPersonaParaLaCapacidad(db: Fila, pedido: PedidoDeLectura): Promise<{ ok: true; persona: PersonaDeLaCapacidad } | FalloDeModulo> {
  const r = await leerPerfilYNivel(db, pedido);
  if (!r.ok) return r;
  const { perfil, equifax } = r;
  const perfilEstandar = perfil.standard_profile as Record<string, unknown>;
  const estructuraEquifax = (equifax?.estructura ?? null) as Record<string, unknown> | null;
  let estimacion: RespuestaDeEstimacion | null;
  try {
    estimacion = await leerLaEstimacionDelPerfil(db, perfil.id);
  } catch (e) {
    console.error("modulo-capacidad:", e instanceof Error ? e.message : e);
    return falloDeModulo(500, "No se pudo leer la estimación de ingresos.");
  }
  await db.from("audit_log").insert({
    actor: pedido.actorId,
    action: "capacidad.evaluar",
    client_id: r.clientId,
    meta: { client_profile_id: perfil.id, consulta_equifax_id: equifax?.id ?? null, ...(pedido.metaDeAuditoria ?? {}) },
  });
  return {
    ok: true,
    persona: {
      perfil: perfilEstandar,
      estructuraEquifax,
      estimacion,
      nivelDeRiesgo: r.nivelDeRiesgo,
      datos: datosDeCapacidad(perfilEstandar, estructuraEquifax, new Date(), (perfil.estado_por_fuente ?? null) as Record<string, string> | null),
      procedencia: { modo: "persona", perfilDel: perfil.created_at, buroDeLaInstitucion: r.buro, equifaxDel: equifax?.created_at ?? null },
    },
  };
}

/** Los datos que manda quien llama, ya validados por su puerta: no se lee nada de CrediScope. */
export function personaDelPedido(cuerpo: { ingresos: unknown[]; obligaciones: unknown[]; deudasSinCuota: unknown[] }, ingresoDeclarado: number | null): { persona: PersonaDeLaCapacidad; ingresoDeclarado: number | null } {
  const datos = { ...cuerpo, fuenteDeLasCuotas: "proveedor_info_1", corteIess: null } as unknown as DatosDeCapacidad;
  // Un ingreso «declarado» en la lista es lo mismo que ingresoDeclarado: va a su peldaño y no se suma a los demás.
  const declarados = datos.ingresos.filter((x) => (x.tipo as string) === "declarado");
  const declarado = ingresoDeclarado === null && declarados.length > 0 ? declarados.reduce((a, x) => a + x.montoMensual, 0) : ingresoDeclarado;
  return {
    ingresoDeclarado: declarado,
    persona: {
      perfil: null, estructuraEquifax: null, estimacion: null, nivelDeRiesgo: null, procedencia: { modo: "datos_del_pedido" },
      datos: { ...datos, ingresos: datos.ingresos.filter((x) => (x.tipo as string) !== "declarado") },
    },
  };
}

export function respuestaDeCapacidad(e: {
  persona: PersonaDeLaCapacidad;
  condiciones: PedidoDeSimulacion;
  simulacion: Simulacion;
  ingresoDeclarado: number | null;
  parametros: Partial<ParametrosCapacidad>;
  estandar: EstandarAplicado;
}) {
  const { persona: p, estandar } = e;
  const r = capacidadVigente({
    perfil: p.perfil, datos: p.datos, estructuraEquifax: p.estructuraEquifax, estimacion: p.estimacion, condiciones: e.condiciones, ingresoDeclarado: e.ingresoDeclarado,
    parametros: parametrosSegunElRiesgo(estandar.estandar, p.nivelDeRiesgo, e.parametros), estandar: estandar.estandar,
  });
  const { tabla: _tabla, ...simulacion } = e.simulacion;
  const { origen, plantilla, version, huella } = estandar;
  return {
    capacidad: r.capacidad,
    ingreso: r.ingreso,
    simulacion,
    montoMaximo: r.montoMaximo,
    // Desde capacidad-v9 el declarado no reemplaza al sueldo: no hay un «sólo con el IESS» que comparar.
    capacidadSoloIess: null,
    nivelDeRiesgo: p.nivelDeRiesgo,
    datos: p.datos,
    procedencia: p.procedencia,
    estandar: { origen, plantilla, version, huella },
  };
}
