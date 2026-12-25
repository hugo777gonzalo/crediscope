// La cuota y la capacidad de pago de una solicitud, con el perfil y el buró ya en
// mano. Función pura: la usan el paso de la API y la pantalla (que primero leen
// la base, `pasoCapacidad` en pasos-de-evaluacion.ts) y el sandbox, que no tiene
// nada guardado y los arma con sus simuladores (sandbox-pasos.ts).

import { datosDeCapacidad } from "./capacidad-de-pago.ts";
import { capacidadVigente } from "./capacidad-vigente.ts";
import type { RespuestaDeEstimacion } from "./estimacion-de-ingreso.ts";
import type { NivelDeRiesgo } from "./estandar/estandar.ts";
import type { EstandarAplicado } from "./estandar/estandar-vigente.ts";
import { parametrosSegunElRiesgo } from "./estandar/lectura-de-la-escalera.ts";
import { type PedidoDeSimulacion, simularCredito } from "./simulador-credito.ts";
import type { ResultadoDelPaso } from "./cola-de-evaluaciones.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;

export interface ContextoDeLaCapacidad {
  estandar: EstandarAplicado;
  /** La estimación guardada del predictor para este perfil; null si no hay. */
  estimacion?: RespuestaDeEstimacion | null;
  /** `client_profiles.estado_por_fuente`: qué fuentes no contestaron. */
  estadoPorFuente?: Record<string, string> | null;
  /** De él sale la carga máxima (`leerElNivelDeRiesgo()`); null si no se conoce: rige la general. */
  nivelDeRiesgo: NivelDeRiesgo | null;
}

/** El crédito que pidió la persona: con él miden la capacidad y, desde marco-v37, las reglas del análisis. */
export function condicionesDeLaSolicitud(s: Fila): PedidoDeSimulacion {
  return { monto: Number(s.monto), plazoMeses: s.plazo_meses, tasaNominalAnualPorcentaje: Number(s.tasa_nominal_anual), sistema: s.sistema, desgravamen: s.desgravamen };
}

export function ingresoDeclaradoDeLaSolicitud(s: Fila): number | null {
  return s.ingreso_declarado === null || s.ingreso_declarado === undefined ? null : Number(s.ingreso_declarado);
}

export function capacidadDeLaSolicitud(s: Fila, perfil: Fila, estructura: Record<string, unknown> | null, contexto: ContextoDeLaCapacidad): ResultadoDelPaso {
  const condiciones = condicionesDeLaSolicitud(s);
  const simulacion = simularCredito(condiciones);
  if (!simulacion.ok) return { ok: false, fallo: { detalle: simulacion.errores.join(" "), codigo: "error_interno", esperarMs: 0 } };
  const datos = datosDeCapacidad(perfil, estructura, new Date(), contexto.estadoPorFuente ?? null);
  const declarado = ingresoDeclaradoDeLaSolicitud(s);
  const r = capacidadVigente({
    perfil, datos, estructuraEquifax: estructura, estimacion: contexto.estimacion, condiciones, ingresoDeclarado: declarado, estandar: contexto.estandar.estandar,
    parametros: parametrosSegunElRiesgo(contexto.estandar.estandar, contexto.nivelDeRiesgo),
  });
  const { tabla: _tabla, ...resumenSimulacion } = simulacion.simulacion;
  const { origen, plantilla, version, huella } = contexto.estandar;
  return {
    ok: true,
    cambios: {},
    detalle: "Se calcularon la cuota y la capacidad de pago.",
    resultado: {
      capacidad: {
        simulacion: resumenSimulacion,
        capacidad: r.capacidad,
        ingreso: r.ingreso,
        montoMaximo: r.montoMaximo,
        // Desde capacidad-v9 el declarado no reemplaza al sueldo: no hay un «sólo con el IESS» que comparar.
        capacidadSoloIess: null,
        nivelDeRiesgo: contexto.nivelDeRiesgo,
        datos,
        estandar: { origen, plantilla, version, huella },
      },
    },
  };
}
