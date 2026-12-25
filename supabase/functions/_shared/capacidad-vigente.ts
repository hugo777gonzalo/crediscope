// La capacidad de pago de una persona (capacidad-v10): la escalera del ingreso armada desde su perfil y
// medida con el estándar vigente. La usan la función `capacidad-de-pago` (la pantalla), el paso de la
// solicitud y de la API, y el sandbox: una sola manera de armarla.
//
// Aparte de capacidad-de-pago.ts y de escalera-del-ingreso.ts porque esos dos se importan entre sí.

import { type DatosDeCapacidad, evaluarEscalera, type ParametrosCapacidad, type ResultadoDeEscalera } from "./capacidad-de-pago.ts";
import { armarIngresoDelPerfil } from "./escalera-del-ingreso.ts";
import type { RespuestaDeEstimacion } from "./estimacion-de-ingreso.ts";
import type { EstandarDeLaInstitucion } from "./estandar/estandar.ts";
import { lecturaDeLaEscalera } from "./estandar/lectura-de-la-escalera.ts";
import { cargarEstandar } from "./estandar/validar-estandar.ts";
import { montoMaximoParaCuota, type PedidoDeSimulacion } from "./simulador-credito.ts";
import { fraseYaPagaMasQueLoVerificado } from "./textos-de-la-capacidad.ts";

export interface EntradaDeLaCapacidad {
  /** `client_profiles.standard_profile`; null si no hay una persona consultada (los datos vienen en el pedido). */
  perfil: Record<string, unknown> | null;
  /** De `datosDeCapacidad()`, o los del pedido. */
  datos: DatosDeCapacidad;
  estructuraEquifax?: Record<string, unknown> | null;
  /** La respuesta guardada del predictor para ese perfil (`leerLaEstimacionDelPerfil()`); null si no hay. */
  estimacion?: RespuestaDeEstimacion | null;
  condiciones: PedidoDeSimulacion;
  ingresoDeclarado?: number | null;
  /** Lo que el pedido cambia de la carga, del margen de «justo» y del aporte. Pisa al estándar. */
  parametros?: Partial<ParametrosCapacidad>;
  estandar: EstandarDeLaInstitucion;
}

export interface CapacidadVigente extends ResultadoDeEscalera {
  /**
   * El mayor monto que alcanza con algún peldaño habilitado, al mismo plazo y tasa; 0 sin margen para ninguna cuota.
   * Puede salir de otro peldaño que el de las cifras: cuando lo pedido no alcanza, esas son las del más fuerte y lo
   * que paga al día puede admitir un monto que el sueldo no.
   */
  montoMaximo: number | null;
  /** Paga por mes más que lo verificado: el margen sobre lo que paga al día no creó espacio. */
  yaPagaMasQueLoVerificado: boolean;
}

/** Lo verificado: el sueldo que reporta un tercero, neto, o lo que ya se comprobó (peldaños 1 y 2). 0 si no hay. */
export function ingresoVerificado(c: Pick<ResultadoDeEscalera, "ingreso">): number {
  return Math.max(0, ...c.ingreso.escalera.filter((f) => f.numero <= 2 && !f.hipotetico).map((f) => f.ingresoAceptado ?? 0));
}

// El mismo estándar sin el margen del 3a: lo que paga sigue probando ingreso, pero justo el que necesita para lo que ya debe.
const sinElMargen = new WeakMap<EstandarDeLaInstitucion, EstandarDeLaInstitucion>();
function estandarSinElMargen(e: EstandarDeLaInstitucion): EstandarDeLaInstitucion {
  let s = sinElMargen.get(e);
  if (!s) sinElMargen.set(e, s = cargarEstandar({ ...e, ingreso: { ...e.ingreso, margenSobreLoQuePagaAlDia: 0 } }));
  return s;
}

/**
 * Quien paga al día más que lo verificado (negocio, 2026-12-23): sin esto, pagar una cuota mayor que el sueldo siempre dejaba lugar para
 * otro crédito. Sin nada verificado (un independiente) no hay con qué comparar y el margen vale como siempre. Hasta capacidad-v9 la
 * regla la aplicaba sólo la salida base: la pantalla decía que alcanzaba y la recomendación, que había que confirmar el ingreso.
 */
export function capacidadVigente(e: EntradaDeLaCapacidad): CapacidadVigente {
  const con = capacidadConElMargen(e);
  const verificado = ingresoVerificado(con);
  if (!(verificado > 0 && con.obligacionesActuales > verificado * e.estandar.ingreso.margenSinSustentoHastaVecesLoVerificado)) return con;
  const sin = capacidadConElMargen({ ...e, estandar: estandarSinElMargen(e.estandar) });
  const ingreso = sin.veredicto === "no_alcanza" ? { ...sin.ingreso, explicacion: fraseYaPagaMasQueLoVerificado(sin.ingreso.ingresoNecesario) } : sin.ingreso;
  return { ...sin, ingreso, yaPagaMasQueLoVerificado: true };
}

/** La cuenta sin la regla de arriba. Aparte sólo para la salida base, que no deja a nadie mejor que con el margen. */
export function capacidadConElMargen(e: EntradaDeLaCapacidad): CapacidadVigente {
  const lectura = lecturaDeLaEscalera(e.estandar);
  const ingreso = armarIngresoDelPerfil(e.perfil, e.datos, {
    ingresoDeclarado: e.ingresoDeclarado,
    estimacion: e.estimacion ?? null,
    estructuraEquifax: e.estructuraEquifax ?? null,
    // El 3a con margen divide por la carga con que se mide la cuota: si el pedido la cambia, también acá.
    parametros: { ...lectura.parametrosDeLaEscalera, cargaMaximaDelMargen: e.parametros?.cargaMaxima ?? lectura.parametros.cargaMaxima },
    aportePersonalIess: e.parametros?.aportePersonalIess ?? lectura.parametros.aportePersonalIess,
  });
  const resultado = evaluarEscalera({ datos: e.datos, ingreso, condiciones: e.condiciones, parametros: e.parametros, estandar: e.estandar });
  const { monto: _monto, ...sinMonto } = e.condiciones;
  // Pidiendo cualquier monto hasta éste, alguno de los peldaños que pueden sostener alcanza.
  const cuotaTope = Math.max(
    resultado.capacidad.cuotaMaximaAdmisible,
    ...resultado.ingreso.escalera.filter((c) => !c.hipotetico && c.veredicto !== "no_sostiene").map((c) => c.cuotaMaximaAdmisible ?? 0),
  );
  return { ...resultado, montoMaximo: montoMaximoParaCuota(cuotaTope, sinMonto), yaPagaMasQueLoVerificado: false };
}

/**
 * La estimación del predictor para ese perfil: la última fila guardada de `estimaciones_de_ingreso`, nunca una de otra
 * consulta ni una calculada al vuelo (lo que sostiene un veredicto tiene que quedar guardado). Sin fila, null.
 */
// deno-lint-ignore no-explicit-any
export async function leerLaEstimacionDelPerfil(db: any, clientProfileId: string): Promise<RespuestaDeEstimacion | null> {
  const { data, error } = await db
    .from("estimaciones_de_ingreso")
    .select("respuesta")
    .eq("client_profile_id", clientProfileId)
    .order("creada_el", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer la estimación de ingresos: ${error.message ?? "error sin detalle"}`);
  return (data?.respuesta as RespuestaDeEstimacion | undefined) ?? null;
}
