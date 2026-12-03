// La capacidad de pago de una persona (capacidad-v8): la escalera del ingreso armada desde su perfil y
// medida con el estándar vigente. La usan la función `capacidad-de-pago` (la pantalla), el paso de la
// solicitud y de la API, y el sandbox: una sola manera de armarla.
//
// Aparte de capacidad-de-pago.ts y de escalera-del-ingreso.ts porque esos dos se importan entre sí.

import { type DatosDeCapacidad, evaluarEscalera, type ParametrosCapacidad, type ResultadoDeEscalera } from "./capacidad-de-pago.ts";
import { armarIngresoDelPerfil } from "./escalera-del-ingreso.ts";
import type { RespuestaDeEstimacion } from "./estimacion-de-ingreso.ts";
import type { EstandarDeLaInstitucion } from "./estandar/estandar.ts";
import { lecturaDeLaEscalera } from "./estandar/lectura-de-la-escalera.ts";
import { montoMaximoParaCuota, type PedidoDeSimulacion } from "./simulador-credito.ts";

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
}

export function capacidadVigente(e: EntradaDeLaCapacidad): CapacidadVigente {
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
  return { ...resultado, montoMaximo: montoMaximoParaCuota(cuotaTope, sinMonto) };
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
