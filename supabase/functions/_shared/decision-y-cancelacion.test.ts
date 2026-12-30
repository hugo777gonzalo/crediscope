// `POST /evaluaciones/{id}/decision` y `/cancelacion` de punta a punta, con el
// sandbox y la base en memoria, contra api/openapi.yaml.
//
// deno test --no-lock --node-modules-dir=none --allow-env --allow-read=supabase/functions,api supabase/functions/

import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { baseEnMemoria } from "./base-en-memoria-de-prueba.ts";
import { sePuedeCancelar } from "./cola-de-evaluaciones.ts";
import { validarDecisionInformada } from "./decision-de-la-api.ts";
import { erroresContraLaEspecificacion, cumpleLaEspecificacion } from "./especificacion-de-prueba.ts";
import { estadoDeCalificacion, hechosDeLaFila } from "./estado-de-la-persona.ts";
import { pasosIniciales } from "./modalidades.ts";
import { crearPuertaDeLaApi } from "./puerta-de-la-api.ts";
import { rondaDeEvaluaciones } from "./trabajador-de-evaluaciones.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;
const ADMIN = { id: "11111111-1111-4111-8111-111111111111", rol: "admin" } as const;
const DECISION = { decision: "aprobado", decididaEl: "2026-10-09T11:30:00-05:00", decididaPor: "u-0077", montoAprobado: 6000, plazoMesesAprobado: 24, motivo: "Se aprobó un monto menor." };

function entorno() {
  const db = baseEnMemoria();
  const despertar = () => Promise.resolve(null);
  const puerta = crearPuertaDeLaApi({ db, identificar: () => Promise.resolve(ADMIN), despertar, sandboxActivo: true });
  const post = (ruta: string, cuerpo?: unknown, encabezados: Record<string, string> = { "Idempotency-Key": crypto.randomUUID() }) =>
    puerta(new Request(`https://prueba.local/functions/v1/api-v1${ruta}`, { method: "POST", headers: { ...(cuerpo === undefined ? {} : { "content-type": "application/json" }), ...encabezados }, ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }) }));
  const leer = async (id: string) => (await puerta(new Request(`https://prueba.local/functions/v1/api-v1/evaluaciones/${id}`))).json();
  let n = 0;
  async function pedir(identificacion = "0000000001"): Promise<string> {
    const r = await post("/evaluaciones", {
      persona: { tipoIdentificacion: "cedula", identificacion },
      autorizacion: { id: "a-1", otorgadaEl: "2026-10-09T10:02:00-05:00", canal: "firma_electronica", finalidad: "evaluacion_de_credito", huellaDelDocumento: `sha256:${"a".repeat(64)}` },
      modalidad: "basico",
      referencia: `decision-${++n}`,
      operador: { id: "u-0001" },
    });
    assertEquals(r.status, 202);
    return (await r.json()).id;
  }
  async function trabajar() {
    while ((await rondaDeEvaluaciones({ db, despertar })).reclamadas > 0);
  }
  return { db, post, leer, pedir, trabajar };
}

const codigo = async (r: Response) => [r.status, (await r.json()).codigo];

Deno.test("cancelar antes de empezar: queda cancelada, el trabajador no la toca y repetirlo contesta igual", async () => {
  const e = entorno();
  const id = await e.pedir();
  const r = await e.post(`/evaluaciones/${id}/cancelacion`);
  assertEquals([r.status, r.headers.get("Idempotent-Replayed")], [202, null]);
  const cuerpo = await r.json();
  cumpleLaEspecificacion("EvaluacionAceptada", cuerpo);
  assertEquals([cuerpo.id, cuerpo.estado], [id, "cancelada"]);

  await e.trabajar();
  const leida = await e.leer(id);
  cumpleLaEspecificacion("Evaluacion", leida);
  assertEquals([leida.estado, leida.resultado, leida.fallo], ["cancelada", undefined, undefined]);
  assert(leida.terminadaEl);

  const otraVez = await e.post(`/evaluaciones/${id}/cancelacion`);
  assertEquals([otraVez.status, otraVez.headers.get("Idempotent-Replayed")], [202, "true"]);
  assertEquals(e.db.filas("audit_log").filter((f) => f.action === "solicitud.cancelar").length, 1);
});

Deno.test("no se cancela lo que ya consultó, lo que terminó ni lo que no existe, y la clave es obligatoria", async () => {
  const e = entorno();
  const id = await e.pedir();
  assertEquals(await codigo(await e.post(`/evaluaciones/${id}/cancelacion`, undefined, {})), [400, "falta-clave-de-idempotencia"]);
  await rondaDeEvaluaciones({ db: e.db, despertar: () => Promise.resolve(null) });
  assertEquals((await e.leer(id)).estado, "en_proceso");
  assertEquals(await codigo(await e.post(`/evaluaciones/${id}/cancelacion`)), [409, "estado-no-permite"]);
  await e.trabajar();
  assertEquals(await codigo(await e.post(`/evaluaciones/${id}/cancelacion`)), [409, "estado-no-permite"]);
  assertEquals((await e.leer(id)).estado, "completada");
  assertEquals(await codigo(await e.post("/evaluaciones/ev_01JABCD2EFGH3JKMN4PQRS5TVW/cancelacion")), [404, "no-encontrada"]);
});

Deno.test("si el trabajador la reclamó pero no empezó, se cancela y el trabajador pierde la toma", async () => {
  const e = entorno();
  const id = await e.pedir();
  const [reclamada] = (await e.db.rpc("reclamar_evaluaciones", { p_max: 1, p_tope_en_vuelo: 8, p_segundos: 180 })).data;
  await new Promise((r) => setTimeout(r, 2));
  assertEquals((await e.post(`/evaluaciones/${id}/cancelacion`)).status, 202);
  // El trabajador sigue con la fila que reclamó: su toma no puede revivirla.
  const db = { ...e.db, rpc: () => Promise.resolve({ data: [reclamada], error: null }) };
  const r = await rondaDeEvaluaciones({ db, despertar: () => Promise.resolve(null) });
  assertEquals(r.sigue, 0);
  assertEquals((await e.leer(id)).estado, "cancelada");
});

Deno.test("se puede cancelar sólo si ningún paso empezó; el perfil heredado de un reanálisis no cuenta", () => {
  const nueva = { estado: "en_evaluacion" as const, intentos: 0, pasos: pasosIniciales("plus"), resultado: {} as Fila };
  assert(sePuedeCancelar(nueva));
  const heredada = { ...nueva, pasos: nueva.pasos.map((p) => (p.paso === "perfil" ? { ...p, estado: "hecho" as const, detalle: "Se reutilizó" } : p)) };
  assert(sePuedeCancelar({ ...heredada, resultado: { perfil: { reutilizado: true } } }));
  assert(!sePuedeCancelar({ ...heredada, resultado: { perfil: { reutilizado: false } } }));
  assert(!sePuedeCancelar({ ...nueva, intentos: 1 }));
  assert(!sePuedeCancelar({ ...nueva, pasos: nueva.pasos.map((p) => (p.paso === "perfil" ? { ...p, estado: "en_curso" as const } : p)) }));
});

Deno.test("la decisión se registra una vez por clave; la última vale y todas quedan", async () => {
  const e = entorno();
  const id = await e.pedir();
  const ruta = `/evaluaciones/${id}/decision`;
  assertEquals(await codigo(await e.post(ruta, DECISION)), [409, "estado-no-permite"]);
  await e.trabajar();

  const clave = { "Idempotency-Key": "decision-uno" };
  const r = await e.post(ruta, DECISION, clave);
  assertEquals([r.status, await r.text(), Boolean(r.headers.get("x-request-id"))], [204, "", true]);
  const repetida = await e.post(ruta, DECISION, clave);
  assertEquals([repetida.status, repetida.headers.get("Idempotent-Replayed")], [204, "true"]);
  assertEquals(await codigo(await e.post(ruta, { ...DECISION, decision: "rechazado" }, clave)), [409, "clave-reutilizada"]);
  assertEquals((await e.post(ruta, { decision: "rechazado", decididaEl: "2026-10-10T09:00:00-05:00", decididaPor: "u-0078" })).status, 204);

  const [s] = e.db.filas("solicitudes");
  assertEquals([s.decision, s.decidida_el, s.decision_motivo], ["rechazado", "2026-10-10T14:00:00.000Z", null]);
  assertEquals(s.decisiones.map((d: Fila) => d.decision), ["aprobado", "rechazado"]);
  assertEquals(s.decisiones[0].informada, { decision: "aprobado", decididaPor: "u-0077", montoAprobado: 6000, plazoMesesAprobado: 24 });
  // La evaluación no cambia, y la auditoría no lleva los textos de la institución.
  assertEquals((await e.leer(id)).estado, "completada");
  const auditoria = e.db.filas("audit_log").filter((f) => f.action === "solicitud.decidir");
  assertEquals(auditoria.map((f) => [f.meta.decision, f.meta.anterior]), [["aprobado", null], ["rechazado", "aprobado"]]);
  assert(!/u-007|monto menor/.test(JSON.stringify(auditoria)));
});

Deno.test("aprobado_con_condiciones se guarda como aprobado, con la palabra de la institución", async () => {
  const e = entorno();
  const id = await e.pedir();
  await e.trabajar();
  assertEquals((await e.post(`/evaluaciones/${id}/decision`, { ...DECISION, decision: "aprobado_con_condiciones" })).status, 204);
  const [s] = e.db.filas("solicitudes");
  assertEquals([s.decision, s.decisiones[0].informada.decision], ["aprobado", "aprobado_con_condiciones"]);
});

Deno.test("la puerta acepta y rechaza la misma decisión que la especificación", () => {
  const casos: unknown[] = [
    DECISION,
    { decision: "desistido", decididaEl: "2026-10-09T11:30:00Z", decididaPor: "x" },
    { ...DECISION, motivo: "" },
    { ...DECISION, montoAprobado: 1234.5 },
    { ...DECISION, montoAprobado: 1234.567 },
    { ...DECISION, montoAprobado: 0 },
    { ...DECISION, montoAprobado: "6000" },
    { ...DECISION, plazoMesesAprobado: 481 },
    { ...DECISION, plazoMesesAprobado: 1.5 },
    { ...DECISION, motivo: "a".repeat(1001) },
    { ...DECISION, motivo: null },
    { ...DECISION, decision: "aprobar" },
    { ...DECISION, decididaEl: "2026-10-09" },
    { ...DECISION, decididaPor: "" },
    { ...DECISION, decididaPor: "a".repeat(65) },
    { ...DECISION, nota: "de más" },
    { decision: "aprobado", decididaEl: DECISION.decididaEl },
    [],
    null,
    "aprobado",
  ];
  for (const c of casos) {
    const errores = erroresContraLaEspecificacion("Decision", c);
    assertEquals(validarDecisionInformada(c).ok, errores.length === 0, JSON.stringify(c)?.slice(0, 160));
  }
  // ajv divide por 0,01 en coma flotante y rechaza 1234.56, que tiene dos decimales y vale.
  assert(validarDecisionInformada({ ...DECISION, montoAprobado: 1234.56 }).ok);
  // La especificación no puede decirlo, pero una decisión todavía no tomada no se registra.
  assert(!validarDecisionInformada({ ...DECISION, decididaEl: new Date(Date.now() + 3_600_000).toISOString() }).ok);
});

Deno.test("una evaluación cancelada no mueve el estado de calificación de la persona", () => {
  const cancelada = { id: "b", creada_el: "2026-10-02T00:00:00Z", estado: "cancelada" };
  assertEquals(estadoDeCalificacion([cancelada].map(hechosDeLaFila)).estado, "sin_analizar");
  const respondida = { id: "a", creada_el: "2026-10-01T00:00:00Z", estado: "evaluada", decision: "aprobado", decidida_el: "2026-10-01T01:00:00Z" };
  assertEquals(estadoDeCalificacion([respondida, cancelada].map(hechosDeLaFila)), { estado: "calificado", respuesta: "aprobado" });
});
