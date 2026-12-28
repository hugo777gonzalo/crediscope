import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { avisosPorVolumen, revisarElTope, TOPE_POR_USUARIO_POR_DEFECTO, topeValido, usoDeHoy } from "./tope-por-usuario.ts";

type Fila = { actor: string; action: string; origen: string | null; created_at: string };
// Aplica los filtros de verdad: una base que devolviera un número fijo no vería un filtro olvidado.
function base(filas: Fila[], valor: unknown, falla = false) {
  return {
    from(tabla: string) {
      if (tabla === "config_operativa") return { select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: valor === undefined ? null : { valor }, error: null }) }) }) };
      if (tabla === "profiles") return { select: () => ({ in: () => Promise.resolve({ data: [{ id: "a", rol: "analista" }, { id: "b", rol: "admin" }], error: null }) }) };
      let r = filas;
      const q = {
        select: () => q,
        eq: (_: string, v: string) => { r = r.filter((f) => f.actor === v); return q; },
        in: (_: string, v: string[]) => { r = r.filter((f) => v.includes(f.action)); return q; },
        gte: (_: string, v: string) => { r = r.filter((f) => f.created_at >= v); return q; },
        is: () => { r = r.filter((f) => f.origen === null); return q; },
        then: (ok: (x: unknown) => unknown) => ok(falla ? { count: null, error: { message: "caída" } } : { count: r.length, error: null }),
      };
      return q;
    },
  };
}
// 28/12 a las 03:00 UTC: en Ecuador todavía es el 27 a las 22:00.
const AHORA = new Date("2026-12-28T03:00:00Z");
const una = (x: Partial<Fila> = {}): Fila => ({ actor: "a", action: "client.structure", origen: null, created_at: "2026-12-28T02:00:00Z", ...x });
const n = (k: number, x: Partial<Fila> = {}) => Array.from({ length: k }, () => una(x));

Deno.test("debajo del tope pasa; en el tope, 429", async () => {
  assertEquals(await revisarElTope(base(n(2), 3), "a", "client.structure", AHORA), { ok: true });
  const r = await revisarElTope(base(n(3), 3), "a", "client.structure", AHORA);
  assertEquals(r.ok === false && r.status, 429);
});

Deno.test("no cuenta otra cuenta, otra fuente, un guion ni el día anterior de Ecuador", async () => {
  const ajenas = [...n(5, { actor: "b" }), ...n(5, { action: "aval.consulta" }), ...n(5, { origen: "guion" }), ...n(5, { created_at: "2026-12-27T04:59:00Z" })];
  assertEquals(await revisarElTope(base(ajenas, 1), "a", "client.structure", AHORA), { ok: true });
  // Las 05:00 UTC del 27 ya son el 27 en Ecuador.
  assertEquals((await revisarElTope(base([una({ created_at: "2026-12-27T05:00:00.000Z" })], 1), "a", "client.structure", AHORA)).ok, false);
});

Deno.test("si no se puede contar, no se consulta", async () => {
  const r = await revisarElTope(base([], 3, true), "a", "client.structure", AHORA);
  assertEquals(r.ok === false && r.status, 503);
});

Deno.test("un valor inválido o ausente no apaga el tope", () => {
  for (const v of [undefined, null, 0, -1, 2.5, "50", true, {}]) assertEquals(topeValido(v), TOPE_POR_USUARIO_POR_DEFECTO);
  assertEquals(topeValido(1), 1);
});

Deno.test("el uso separa la sesión de lo masivo", async () => {
  const filas = [...n(4), ...n(3, { action: "aval.consulta" }), ...n(6, { actor: "b", origen: "guion" }), ...n(2, { actor: "b", action: "lote.consulta", origen: null })];
  assertEquals(await usoDeHoy(base(filas, 5), AHORA), [{ id: "a", rol: "analista", pantalla: 4, total: 4 }, { id: "b", rol: "admin", pantalla: 0, total: 8 }]);
});

Deno.test("avisa a la mitad, en el tope y por consulta masiva, una vez por nivel", () => {
  const de = (pantalla: number, total = pantalla) => avisosPorVolumen([{ id: "12345678-x", rol: "analista", pantalla, total }], 10, "2026-12-28").map((a) => a.referencia.split(":")[2]);
  assertEquals([de(4), de(5), de(9), de(10), de(0, 9), de(0, 10), de(10, 20)], [[], ["mitad"], ["mitad"], ["tope"], [], ["masiva"], ["tope", "masiva"]]);
  assertStringIncludes(avisosPorVolumen([{ id: "12345678-x", rol: "analista", pantalla: 10, total: 10 }], 10, "d")[0].titulo, "12345678 (analista)");
});
