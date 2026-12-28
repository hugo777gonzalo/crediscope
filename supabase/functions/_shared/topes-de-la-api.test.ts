// Los topes de la API, de punta a punta con el sandbox y la base en memoria.
//
// deno test --no-lock --node-modules-dir=none --allow-env --allow-read=supabase/functions,api supabase/functions/

import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1.0.19";
import { baseEnMemoria } from "./base-en-memoria-de-prueba.ts";
import { crearPuertaDeLaApi } from "./puerta-de-la-api.ts";
import { consumirTopes, esperaEstimada, noLlegaAlPlazo } from "./topes-de-la-api.ts";

const ADMIN = { id: "11111111-1111-4111-8111-111111111111", rol: "admin" } as const;
// El mediodía de Ecuador: lejos del cambio de minuto y del de día.
const MEDIODIA = Date.parse("2026-10-09T17:00:10.000Z");

async function entorno(config: Record<string, number> = {}) {
  let hora = MEDIODIA;
  const db = baseEnMemoria(() => new Date(hora));
  for (const [clave, valor] of Object.entries(config)) await db.from("config_operativa").insert({ clave, valor });
  const puerta = crearPuertaDeLaApi({ db, identificar: () => Promise.resolve(ADMIN), despertar: () => Promise.resolve(null), sandboxActivo: true });
  let n = 0;
  const pedir = (clave: string = crypto.randomUUID(), cambios: Record<string, unknown> = {}) =>
    puerta(new Request("https://prueba.local/functions/v1/api-v1/evaluaciones", {
      method: "POST",
      headers: { "content-type": "application/json", "Idempotency-Key": clave },
      body: JSON.stringify({
        persona: { tipoIdentificacion: "cedula", identificacion: "0000000001" },
        autorizacion: { id: "a-1", otorgadaEl: "2026-10-09T10:02:00-05:00", canal: "firma_electronica", finalidad: "evaluacion_de_credito", huellaDelDocumento: `sha256:${"a".repeat(64)}` },
        modalidad: "basico",
        referencia: `tope-${++n}`,
        operador: { id: "u-0001" },
        ...cambios,
      }),
    }));
  return { db, pedir, adelantar: (ms: number) => (hora += ms) };
}

Deno.test("cada evaluación aceptada informa los topes y lo que queda; pasado el del minuto, 429 hasta que se renueva", async () => {
  const e = await entorno({ api_tope_por_minuto: 2, api_tope_por_dia: 100 });
  const primera = await e.pedir();
  assertEquals(primera.status, 202);
  assertEquals(primera.headers.get("RateLimit-Policy"), '"por-minuto";q=2;w=60, "por-dia";q=100;w=86400');
  assertEquals(primera.headers.get("RateLimit"), '"por-minuto";r=1;t=50, "por-dia";r=99;t=43190');
  assertEquals((await e.pedir()).status, 202);
  const tercera = await e.pedir();
  assertEquals([tercera.status, (await tercera.json()).codigo, tercera.headers.get("Retry-After")], [429, "limite-de-velocidad", "50"]);
  // La rechazada no gastó el tope del día ni dejó nada guardado.
  assertEquals(tercera.headers.get("RateLimit"), '"por-minuto";r=0;t=50, "por-dia";r=98;t=43190');
  assertEquals(e.db.filas("solicitudes").length, 2);
  e.adelantar(50_000);
  assertEquals((await e.pedir()).status, 202);
});

Deno.test("agotado el tope del día contesta cuota-agotada hasta la medianoche de Ecuador", async () => {
  const e = await entorno({ api_tope_por_minuto: 1, api_tope_por_dia: 1 });
  assertEquals((await e.pedir()).status, 202);
  const r = await e.pedir();
  assertEquals([r.status, (await r.json()).codigo, r.headers.get("Retry-After")], [429, "cuota-agotada", "43190"]);
  e.adelantar(43_190_000);
  assertEquals((await e.pedir()).status, 202);
});

Deno.test("un pedido repetido o mal hecho no gasta el tope", async () => {
  const e = await entorno({ api_tope_por_minuto: 1 });
  assertEquals((await e.pedir(undefined, { modalidad: "otra" })).status, 400);
  const clave = crypto.randomUUID();
  assertEquals((await e.pedir(clave, { referencia: "la-misma" })).status, 202);
  const repetida = await e.pedir(clave, { referencia: "la-misma" });
  assertEquals([repetida.status, repetida.headers.get("Idempotent-Replayed")], [202, "true"]);
});

Deno.test("si no va a llegar a su plazo contesta 503 a tiempo; las diferidas de adelante no cuentan para una interactiva", async () => {
  const e = await entorno({ api_tope_en_curso: 1_000 });
  const cola = (prioridad: string) => e.db.from("solicitudes").insert({ origen: "api", prioridad, pasos: [], identificacion: "0000000001" });
  for (let i = 0; i < 120; i++) await cola("diferida");
  assertEquals((await e.pedir()).status, 202);
  for (let i = 0; i < 120; i++) await cola("interactiva");
  const r = await e.pedir();
  const cuerpo = await r.json();
  assertEquals([r.status, cuerpo.codigo], [503, "capacidad-agotada"]);
  assert(/17 minutos y el plazo es de 15/.test(cuerpo.detail), cuerpo.detail);
  assert(Number(r.headers.get("Retry-After")) >= 60);
  assertEquals((await e.pedir(undefined, { prioridad: "diferida" })).status, 202);
});

Deno.test("la espera crece con la cola y el plazo depende de la prioridad", () => {
  assertEquals([esperaEstimada("basico", 0), esperaEstimada("plus", 8)], [90, 165]);
  assertEquals(noLlegaAlPlazo("basico", null, 0), null);
  assert(noLlegaAlPlazo("basico", "interactiva", 200));
  assertEquals(noLlegaAlPlazo("basico", "diferida", 200), null);
});

Deno.test("sin poder contar, no se deja pasar", async () => {
  const db = { rpc: () => Promise.resolve({ data: null, error: { code: "X" } }) };
  await assertRejects(() => consumirTopes(db, "x", [{ nombre: "por-minuto", tope: 1, segundos: 60 }]));
});
