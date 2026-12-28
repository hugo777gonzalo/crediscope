// La lista negra que viene vacía no borra un bloqueo que ya se vio. Datos inventados.
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import { conElBloqueoDeListaNegra, mantenerElBloqueo } from "./bloqueo-de-lista-negra.ts";
import type { ResultadoControlBloqueo } from "./types.ts";

const LIBRE: ResultadoControlBloqueo = { bloqueado: false, hallazgos: [], salidaMaxima: "revisar" };
const EN_LA_LISTA: ResultadoControlBloqueo = {
  bloqueado: true, salidaMaxima: null,
  hallazgos: [{ code: "lista_negra", message: "Aparece en la lista negra interna", bloqueante: true }],
};

function base(filas: unknown[], error: unknown = null) {
  const visto = { consultas: 0, filtro: null as unknown, cliente: null as unknown };
  const q = {
    select: () => q,
    eq: (_c: string, v: unknown) => (visto.cliente = v, q),
    contains: (_c: string, v: unknown) => (visto.filtro = v, q),
    order: () => q,
    limit: () => Promise.resolve({ data: error ? null : filas, error }),
  };
  return { visto, from: () => (visto.consultas++, q) };
}

Deno.test("estuvo en la lista y ahora viene vacía: sigue bloqueada, con la fecha de Ecuador en que se la vio", async () => {
  // 02:00 UTC del 29 es la noche del 28 en Ecuador.
  const db = base([{ created_at: "2026-10-29T02:00:00Z", control_bloqueo: EN_LA_LISTA }]);
  const c = await conElBloqueoDeListaNegra(db, "persona", LIBRE, { listaNegra: "ok_vacio" });
  assertEquals([c.bloqueado, c.salidaMaxima, c.hallazgos.length, c.hallazgos[0].vistoEl], [true, null, 1, "2026-10-28"]);
  assert(c.hallazgos[0].message.includes("28/10/2026"));
  assertEquals([db.visto.cliente, db.visto.filtro], ["persona", { hallazgos: [{ code: "lista_negra", bloqueante: true }] }]);
  assertEquals(LIBRE.hallazgos.length, 0);
});

Deno.test("un bloqueo ya mantenido conserva la fecha original", () => {
  const primero = mantenerElBloqueo(LIBRE, EN_LA_LISTA, "2026-10-28T21:00:00Z");
  const segundo = mantenerElBloqueo(LIBRE, primero, "2026-12-28T21:00:00Z");
  assertEquals(segundo.hallazgos, primero.hallazgos);
});

Deno.test("no cambia nada si nunca estuvo, si la lista la trae hoy o si la fuente no contestó", async () => {
  assertEquals(await conElBloqueoDeListaNegra(base([]), "p", LIBRE, { listaNegra: "ok_vacio" }), LIBRE);
  for (const [control, estado] of [[EN_LA_LISTA, "ok"], [LIBRE, "error"], [LIBRE, "faltante"], [LIBRE, "deshabilitado"]] as const) {
    const db = base([{ created_at: "2026-10-28T21:00:00Z", control_bloqueo: EN_LA_LISTA }]);
    assertEquals(await conElBloqueoDeListaNegra(db, "p", control, { listaNegra: estado }), control);
    assertEquals(db.visto.consultas, 0, estado);
  }
});

Deno.test("conserva los demás hallazgos", () => {
  const pep: ResultadoControlBloqueo = { bloqueado: false, salidaMaxima: null, hallazgos: [{ code: "pep", message: "PEP", bloqueante: false }] };
  assertEquals(mantenerElBloqueo(pep, EN_LA_LISTA, "2026-10-28T21:00:00Z").hallazgos.map((h) => h.code), ["pep", "lista_negra"]);
});

Deno.test("si la base falla no se da por libre", async () => {
  await assertRejects(async () => await conElBloqueoDeListaNegra(base([], new Error("sin base")), "p", LIBRE, { listaNegra: "ok_vacio" }));
});
