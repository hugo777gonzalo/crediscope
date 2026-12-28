// El trabajador con dos cosas a la vez: un paso que se retoma con el original
// todavía vivo, dos evaluaciones de la misma persona y una ronda despareja. Las
// personas son inventadas y nada sale a la red.
//
// deno test --no-lock --node-modules-dir=none --allow-env supabase/functions/

import { assert, assertEquals, assertNotEquals } from "jsr:@std/assert@1.0.19";
import { type BaseEnMemoria, baseEnMemoria } from "./base-en-memoria-de-prueba.ts";
import { correrPaso } from "./pasos-de-evaluacion.ts";
import { type Paso, pasosIniciales, type RegistroDePaso } from "./modalidades.ts";
import { rondaDeEvaluaciones } from "./trabajador-de-evaluaciones.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;

const SIMULADA = "0000000001";
// Provincia 99, que no existe: no es de nadie y tampoco va al sandbox.
const DE_NADIE = "9900000000";

async function solicitud(db: BaseEnMemoria, cambios: Fila = {}): Promise<Fila> {
  const { data } = await db.from("solicitudes").insert({
    origen: "api",
    identificacion: SIMULADA,
    modalidad: "basico",
    prioridad: "interactiva",
    pasos: pasosIniciales("basico"),
    resultado: {},
    plazo_hasta: new Date(Date.now() + 15 * 60_000).toISOString(),
    creada_por: "11111111-1111-4111-8111-111111111111",
    ...cambios,
  }).select().single();
  return data;
}

const enCurso = (paso: Paso, el: string): RegistroDePaso[] => pasosIniciales("basico").map((p) => (p.paso === paso ? { ...p, estado: "en_curso", el } : p));

async function sinRed<T>(trabajo: () => Promise<T>): Promise<{ r: T; salidas: number }> {
  const original = globalThis.fetch;
  let salidas = 0;
  globalThis.fetch = (() => {
    salidas++;
    return Promise.reject(new Error("salida a la red"));
  }) as typeof fetch;
  try {
    return { r: await trabajo(), salidas };
  } finally {
    globalThis.fetch = original;
  }
}

Deno.test("un paso que termina cuando otro ya lo retomó no pisa lo que el otro anotó", async () => {
  let hora = Date.now();
  let vueltas = 0;
  let retomada: Promise<unknown> | null = null;
  const db = baseEnMemoria(() => new Date(hora));
  const s = await solicitud(db);
  // La segunda vez que el trabajador mira la hora es al terminar el paso: ahí ya
  // pasaron más de 180 s, y otro trabajador reclamó la fila y la terminó.
  const ahora = () => {
    if (++vueltas === 2) {
      hora += 200_000;
      retomada = Promise.resolve(db.from("solicitudes").update({ estado: "evaluada", resultado: { de: "el otro" }, actualizada_el: new Date(hora - 1).toISOString() }).eq("id", s.id));
    }
    return new Date(hora);
  };
  let avisos = 0;
  const r = await rondaDeEvaluaciones({ db, ahora, despertar: () => Promise.resolve(++avisos) });
  await retomada;
  assert(retomada, "la prueba no llegó a simular la retomada");
  assertEquals(r, { reclamadas: 1, sigue: 0 });
  assertEquals(avisos, 0);
  const [fila] = db.filas("solicitudes");
  assertEquals([fila.estado, fila.resultado], ["evaluada", { de: "el otro" }]);
  // Ni deja constancia de algo que no quedó.
  assertEquals(db.filas("audit_log"), []);
});

Deno.test("sin nadie en el medio, el paso se anota y despierta al que sigue", async () => {
  const db = baseEnMemoria();
  await solicitud(db);
  let avisos = 0;
  const r = await rondaDeEvaluaciones({ db, despertar: () => Promise.resolve(++avisos) });
  assertEquals([r, avisos], [{ reclamadas: 1, sigue: 1 }, 1]);
  assertEquals(db.filas("solicitudes")[0].pasos[0].estado, "hecho");
});

Deno.test("una evaluación rápida no espera a la más lenta de su ronda para seguir", async () => {
  const base = baseEnMemoria();
  await solicitud(base);
  await solicitud(base, { identificacion: DE_NADIE });
  // La lenta queda detenida leyendo a la persona hasta que alguien despierte al
  // trabajador: si el aviso saliera al final de la ronda, no terminaría nunca.
  let soltar = () => {};
  const detenida = new Promise<never>((_, rechazar) => (soltar = () => rechazar(new Error("suelta"))));
  const lenta: Fila = { select: () => lenta, eq: () => lenta, maybeSingle: () => detenida };
  const db = { ...base, from: (tabla: string) => (tabla === "clients" ? lenta : base.from(tabla)) };
  let porTiempo = false;
  const reloj = setTimeout(() => {
    porTiempo = true;
    soltar();
  }, 2_000);
  const { salidas } = await sinRed(() => rondaDeEvaluaciones({ db, despertar: () => Promise.resolve(soltar()) }));
  clearTimeout(reloj);
  assertEquals([porTiempo, salidas], [false, 0]);
});

Deno.test("que falle el aviso no suelta ni cambia lo que quedó anotado", async () => {
  const db = baseEnMemoria();
  await solicitud(db);
  const r = await rondaDeEvaluaciones({ db, despertar: () => Promise.reject(new Error("sin red")) });
  assertEquals(r.sigue, 1);
  assertEquals(db.filas("solicitudes")[0].pasos[0].estado, "hecho");
});

for (const paso of ["perfil", "buro", "analisis"] as const) {
  Deno.test(`${paso}: con dos evaluaciones de la misma persona a la vez, sólo cede la que empezó después`, async () => {
    const db = baseEnMemoria();
    const antes = new Date(Date.now() - 2_000).toISOString();
    const despues = new Date(Date.now() - 1_000).toISOString();
    const comun = { identificacion: DE_NADIE, client_id: "persona", client_profile_id: "perfil" };
    const registro = (el: string) => paso === "buro" ? pasosIniciales("plus").map((p) => (p.paso === "buro" ? { ...p, estado: "en_curso", el } : p)) : enCurso(paso, el);
    const primera = await solicitud(db, { ...comun, pasos: registro(antes) });
    const segunda = await solicitud(db, { ...comun, pasos: registro(despues) });
    const contexto = { db: conNada(db), actorId: "institucion", puedeCobrarEquifax: true };

    const cede = await sinRed(() => correrPaso(paso, segunda, contexto));
    assert(!cede.r.ok);
    if (cede.r.ok) return;
    assert(/^Otra evaluación de esta persona/.test(cede.r.fallo.detalle), cede.r.fallo.detalle);
    assert(cede.r.fallo.esperarMs >= 30_000);
    assertEquals([cede.salidas, cede.r.fallo.noReintentar], [0, undefined]);

    // La primera sigue de largo: acá falla por otra cosa (no hay fuentes), no por ceder.
    const sigue = await sinRed(() => correrPaso(paso, primera, contexto));
    if (!sigue.r.ok) assert(!/^Otra evaluación de esta persona/.test(sigue.r.fallo.detalle), sigue.r.fallo.detalle);
  });
}

// La base en memoria no entiende `lte` ni `not`, que usa la búsqueda del buró
// vigente: esas consultas contestan que no hay nada.
function conNada(db: BaseEnMemoria) {
  const nada: Fila = { then: (ok: (r: unknown) => void) => ok({ data: [], error: null }), maybeSingle: () => Promise.resolve({ data: null, error: null }) };
  for (const m of ["select", "eq", "neq", "not", "lte", "gte", "in", "is", "order", "limit", "insert", "update"]) nada[m] = () => nada;
  return { from: (tabla: string) => (tabla === "solicitudes" ? db.from(tabla) : nada), rpc: () => Promise.resolve({ data: null, error: null }) };
}

Deno.test("si la otra se quedó colgada hace más de 3 minutos, no se cede", async () => {
  const db = baseEnMemoria();
  const comun = { identificacion: DE_NADIE };
  await solicitud(db, { ...comun, pasos: enCurso("perfil", new Date(Date.now() - 4 * 60_000).toISOString()) });
  const s = await solicitud(db, { ...comun, pasos: enCurso("perfil", new Date().toISOString()) });
  const { r } = await sinRed(() => correrPaso("perfil", s, { db: conNada(db), actorId: "institucion", puedeCobrarEquifax: true }));
  assertNotEquals(r.ok ? "" : r.fallo.detalle.slice(0, 15), "Otra evaluación");
});
