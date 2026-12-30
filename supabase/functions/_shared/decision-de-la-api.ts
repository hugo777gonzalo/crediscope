// Lo que informa la institución después de revisar (api/openapi.yaml, `Decision`): qué se acepta y cómo se guarda. Función pura.
//
// La API dice `negado` y la base guarda `rechazado`: la clave de adentro no cambia. `desistido` entra por el mismo camino y se guarda como
// Seguimiento (169), porque lo decide quien pidió el crédito y no puede tapar la Respuesta.

import { type Campo, type PedidoInvalido, validarForma } from "./pedido-de-modulo-api.ts";
import { type CondicionesAprobadas, leerLasCondiciones, type Respuesta } from "./respuesta-de-la-solicitud.ts";

export interface DecisionInformada {
  decision: Respuesta | "desistido";
  decididaEl: string;
  motivo: string | null;
  informada: { decision: string; decididaPor: string; condiciones?: CondicionesAprobadas };
}

/** Cada palabra de la especificación y la clave que guarda la base. */
const CLAVE_DE_LA_PALABRA: Record<string, DecisionInformada["decision"]> = {
  aprobado: "aprobado",
  aprobado_con_condiciones: "aprobado_con_condiciones",
  negado: "rechazado",
  desistido: "desistido",
};

/** La Respuesta guardada, con la palabra de la especificación. */
export const palabraDeLaRespuesta = (r: Respuesta | null | undefined): string | null => (r ? (r === "rechazado" ? "negado" : r) : null);

// El reloj de la institución puede ir unos minutos adelantado.
const TOLERANCIA_DEL_RELOJ_MS = 5 * 60_000;
const FECHA_Y_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const largo = (v: unknown, min: number, max: number) => typeof v === "string" && [...v].length >= min && [...v].length <= max;

const FORMA: Record<string, Campo> = {
  decision: { vale: (v) => typeof v === "string" && Object.hasOwn(CLAVE_DE_LA_PALABRA, v), motivo: "Es «aprobado», «aprobado_con_condiciones», «negado» o «desistido».", obligatorio: true },
  decididaEl: { vale: (v) => typeof v === "string" && FECHA_Y_HORA.test(v) && !Number.isNaN(Date.parse(v)), motivo: "Es la fecha y hora de la decisión, por ejemplo 2026-10-09T11:30:00-05:00.", obligatorio: true },
  decididaPor: { vale: (v) => largo(v, 1, 64), motivo: "Es el id de quien decidió, de 1 a 64 caracteres.", obligatorio: true },
  // Cada una se mira abajo, con su puntero.
  condiciones: { vale: (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v), motivo: "Es un objeto con las condiciones aprobadas." },
  motivo: { vale: (v) => largo(v, 0, 1000), motivo: "Es un texto de hasta 1.000 caracteres." },
};

const invalida = (detalle: string, errores: PedidoInvalido["errores"]): PedidoInvalido => ({ ok: false, codigo: "cuerpo-invalido", detalle, errores });

export function validarDecisionInformada(cuerpo: unknown, ahora: Date = new Date()): { ok: true; pedido: DecisionInformada } | PedidoInvalido {
  const invalido = validarForma(cuerpo, FORMA);
  if (invalido) return invalido;
  const c = cuerpo as Record<string, unknown>;
  if (Date.parse(c.decididaEl as string) > ahora.getTime() + TOLERANCIA_DEL_RELOJ_MS) {
    return invalida("La fecha de la decisión está en el futuro.", [{ campo: "/decididaEl", motivo: "No puede ser una fecha futura." }]);
  }
  const palabra = c.decision as string;
  let condiciones: CondicionesAprobadas | null = null;
  if (palabra === "aprobado_con_condiciones") {
    const leidas = leerLasCondiciones(c.condiciones ?? {});
    if (leidas.errores.length) return invalida("Las condiciones aprobadas no son válidas.", leidas.errores.map((e) => ({ campo: `/condiciones${e.campo ? `/${e.campo}` : ""}`, motivo: e.motivo })));
    condiciones = leidas.condiciones;
  } else if (c.condiciones !== undefined) {
    return invalida("Las condiciones van sólo con «aprobado_con_condiciones».", [{ campo: "/condiciones", motivo: "Si se aprueba con otro monto, plazo o tasa, la decisión es «aprobado_con_condiciones»." }]);
  }
  return {
    ok: true,
    pedido: {
      decision: CLAVE_DE_LA_PALABRA[palabra],
      decididaEl: new Date(c.decididaEl as string).toISOString(),
      motivo: (c.motivo as string | undefined)?.trim() || null,
      informada: { decision: palabra, decididaPor: c.decididaPor as string, ...(condiciones ? { condiciones } : {}) },
    },
  };
}
