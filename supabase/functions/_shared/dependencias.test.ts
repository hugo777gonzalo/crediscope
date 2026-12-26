// Lo que se carga de internet en las funciones va con su versión exacta (auditoría externa, E12): con «@2» suelto, cada despliegue traía la
// que hubiera ese día, sin que nadie la revisara. Subir una versión es un cambio como cualquier otro: por PR y con los controles.
//
// Las pruebas (*.test.ts) no se despliegan y quedan afuera.

import { assertEquals } from "jsr:@std/assert@1";

const FUNCIONES = new URL("../", import.meta.url);

async function* archivos(dir: URL): AsyncGenerator<URL> {
  for await (const e of Deno.readDir(dir)) {
    if (e.isDirectory) yield* archivos(new URL(`${e.name}/`, dir));
    else if (e.name.endsWith(".ts") && !e.name.endsWith(".test.ts")) yield new URL(e.name, dir);
  }
}

Deno.test("toda dependencia externa de las funciones lleva la versión exacta, y supabase-js es una sola", async () => {
  const sueltas: string[] = [];
  const deSupabase = new Set<string>();
  let vistas = 0;
  for await (const archivo of archivos(FUNCIONES)) {
    for (const [, url] of (await Deno.readTextFile(archivo)).matchAll(/(?:from|import\()\s*["']((?:https?|npm|jsr):[^"']+)["']/g)) {
      vistas++;
      if (!/@\d+\.\d+\.\d+(?=[/?]|$)/.test(url)) sueltas.push(`${archivo.pathname.split("/functions/")[1]}: ${url}`);
      if (url.includes("supabase-js")) deSupabase.add(url);
    }
  }
  assertEquals(sueltas, []);
  assertEquals(deSupabase.size, 1);
  assertEquals(vistas > 10, true);
});
