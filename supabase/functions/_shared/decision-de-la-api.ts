// La decisión que informa la institución (api/openapi.yaml, `Decision`): qué se acepta y cómo se guarda. Función pura.
//
// En la base la decisión vigente es una de tres (134). `aprobado_con_condiciones` se guarda como Aprobado, con la palabra que mandó la
// institución al lado (`informada.decision`): el negocio todavía no decidió si es un estado propio, y así no se pierde nada si lo es.

import { type Campo, type PedidoInvalido, validarForma } from "./pedido-de-modulo-api.ts";
import type { Decision } from "./estado-de-la-persona.ts";

export interface DecisionInformada {
  decision: Decision;
  decididaEl: string;
  motivo: string | null;
  informada: { decision: string; decididaPor: string; montoAprobado?: number; plazoMesesAprobado?: number };
}

// El reloj de la institución puede ir unos minutos adelantado.
const TOLERANCIA_DEL_RELOJ_MS = 5 * 60_000;
const FECHA_Y_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const largo = (v: unknown, min: number, max: number) => typeof v === "string" && [...v].length >= min && [...v].length <= max;

const FORMA: Record<string, Campo> = {
  decision: { vale: (v) => ["aprobado", "rechazado", "aprobado_con_condiciones", "desistido"].includes(v as string), motivo: "Es «aprobado», «rechazado», «aprobado_con_condiciones» o «desistido».", obligatorio: true },
  decididaEl: { vale: (v) => typeof v === "string" && FECHA_Y_HORA.test(v) && !Number.isNaN(Date.parse(v)), motivo: "Es la fecha y hora de la decisión, por ejemplo 2026-10-09T11:30:00-05:00.", obligatorio: true },
  decididaPor: { vale: (v) => largo(v, 1, 64), motivo: "Es el id de quien decidió, de 1 a 64 caracteres.", obligatorio: true },
  montoAprobado: { vale: (v) => typeof v === "number" && Number.isFinite(v) && v > 0 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-4, motivo: "Es un monto en dólares mayor que cero, con dos decimales como máximo." },
  plazoMesesAprobado: { vale: (v) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 480, motivo: "Son meses enteros, de 1 a 480." },
  motivo: { vale: (v) => largo(v, 0, 1000), motivo: "Es un texto de hasta 1.000 caracteres." },
};

export function validarDecisionInformada(cuerpo: unknown, ahora: Date = new Date()): { ok: true; pedido: DecisionInformada } | PedidoInvalido {
  const invalido = validarForma(cuerpo, FORMA);
  if (invalido) return invalido;
  const c = cuerpo as Record<string, unknown>;
  if (Date.parse(c.decididaEl as string) > ahora.getTime() + TOLERANCIA_DEL_RELOJ_MS) {
    return { ok: false, codigo: "cuerpo-invalido", detalle: "La fecha de la decisión está en el futuro.", errores: [{ campo: "/decididaEl", motivo: "No puede ser una fecha futura." }] };
  }
  const palabra = c.decision as string;
  return {
    ok: true,
    pedido: {
      decision: (palabra === "aprobado_con_condiciones" ? "aprobado" : palabra) as Decision,
      decididaEl: new Date(c.decididaEl as string).toISOString(),
      motivo: (c.motivo as string | undefined)?.trim() || null,
      informada: {
        decision: palabra,
        decididaPor: c.decididaPor as string,
        ...(c.montoAprobado === undefined ? {} : { montoAprobado: c.montoAprobado as number }),
        ...(c.plazoMesesAprobado === undefined ? {} : { plazoMesesAprobado: c.plazoMesesAprobado as number }),
      },
    },
  };
}
