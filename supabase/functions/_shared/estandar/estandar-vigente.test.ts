// Con qué estándar se calcula la capacidad.
//
// deno test --allow-env --allow-read=supabase/functions supabase/functions/_shared/estandar/

import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { estandarDeLaPlantilla, leerElEstandarVigente, PLANTILLA_SIN_ESTANDAR_CARGADO } from "./estandar-vigente.ts";
import { plantillaCompleta } from "./configurar-estandar.ts";

const base = (data: unknown, error: { code?: string; message?: string } | null = null) => ({ rpc: (_nombre: string) => Promise.resolve({ data, error }) });

Deno.test("sin una fila cargada, o en una base sin la 155, rige la plantilla y se dice", async () => {
  for (const db of [base([]), base(null), base(null, { code: "PGRST202", message: "no se encontró la función" }), base(null, { code: "42883" })]) {
    const e = await leerElEstandarVigente(db);
    assertEquals(e.origen, "plantilla");
    assertEquals(e.plantilla, PLANTILLA_SIN_ESTANDAR_CARGADO);
    assertEquals([e.version, e.huella], [null, null]);
  }
  assertEquals(estandarDeLaPlantilla().estandar, plantillaCompleta("base"));
});

Deno.test("la fila vigente manda, con su versión y su huella", async () => {
  const e = await leerElEstandarVigente(base([{ version: "estandar-v3", huella: "abc", contenido: structuredClone(plantillaCompleta("conservadora")) }]));
  assertEquals([e.origen, e.plantilla, e.version, e.huella], ["institucion", "conservadora", "estandar-v3", "abc"]);
  assertEquals(e.estandar.ingreso.margenSobreLoQuePagaAlDia, 0.1);
});

Deno.test("un error que no es la migración, o una fila que no pasa el validador, no se disimulan con la plantilla", async () => {
  await assertRejects(() => leerElEstandarVigente(base(null, { code: "57014", message: "se agotó el tiempo" })), Error, "se agotó el tiempo");
  await assertRejects(() => leerElEstandarVigente(base([{ version: "estandar-v1", contenido: { forma: "estandar-forma-v1" } }])), Error, "no pasa el validador");
});
