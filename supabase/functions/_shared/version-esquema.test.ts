import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { ESQUEMA_MINIMO } from "./version-esquema.ts";

// El módulo recuerda la versión mientras vive la instancia: cada caso lo importa de nuevo, como una instancia recién levantada.
let instancia = 0;
const levantar = () => import(`./version-esquema.ts?instancia=${++instancia}`) as Promise<typeof import("./version-esquema.ts")>;
const base = (contesta: () => { data: unknown; error: unknown }) => {
  const b = { preguntas: 0, rpc: (nombre: string) => { assertEquals(nombre, "version_del_esquema"); b.preguntas++; return Promise.resolve(contesta()); } };
  return b;
};
const enVersion = (v: unknown) => base(() => ({ data: v, error: null }));

Deno.test("una base atrasada recibe 503, dice cuál le falta y conserva las cabeceras de CORS", async () => {
  const { exigirEsquema } = await levantar();
  const r = await exigirEsquema(enVersion(ESQUEMA_MINIMO - 1), { "Access-Control-Allow-Origin": "https://sitio.example" });
  assertEquals(r?.status, 503);
  assertEquals(r?.headers.get("Access-Control-Allow-Origin"), "https://sitio.example");
  const { error } = await r!.json();
  assertStringIncludes(error, String(ESQUEMA_MINIMO - 1));
  assertStringIncludes(error, String(ESQUEMA_MINIMO));
});

Deno.test("una base sin control de versión, o que no contesta, recibe 503", async () => {
  for (const b of [enVersion(null), base(() => ({ data: null, error: { message: "function does not exist" } }))]) {
    const { exigirEsquema } = await levantar();
    assertEquals((await exigirEsquema(b, {}))?.status, 503);
  }
});

Deno.test("en el mínimo o más adelante, atiende y no vuelve a preguntar", async () => {
  for (const v of [ESQUEMA_MINIMO, ESQUEMA_MINIMO + 5]) {
    const { exigirEsquema } = await levantar();
    const b = enVersion(v);
    assertEquals(await exigirEsquema(b, {}), null);
    assertEquals(await exigirEsquema(b, {}), null);
    assertEquals(b.preguntas, 1);
  }
});

Deno.test("si migran la base mientras la instancia vive, vuelve a atender sola", async () => {
  const { exigirEsquema } = await levantar();
  let v = ESQUEMA_MINIMO - 1;
  const b = base(() => ({ data: v, error: null }));
  assertEquals((await exigirEsquema(b, {}))?.status, 503);
  v = ESQUEMA_MINIMO;
  assertEquals(await exigirEsquema(b, {}), null);
});
