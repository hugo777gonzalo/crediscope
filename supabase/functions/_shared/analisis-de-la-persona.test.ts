// El freno del análisis con una consulta incompleta. Lo que importa es que el
// modelo no se llame: cada llamada se paga y su score afirma lo que nadie leyó.
import { condicionesParaElAnalisis, ingresoDeclaradoDeLaSolicitud } from "./capacidad-de-la-solicitud.ts";
import { tasaDelPedido } from "./simulador-credito.ts";
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import { analizarPersona, ConsultaIncompleta } from "./analisis-de-la-persona.ts";
import { correrPaso } from "./pasos-de-evaluacion.ts";
import { estadoPorFuente, FUENTES } from "./calidad-de-la-consulta.ts";
import { COLUMNAS_PARA_REUTILIZAR } from "./fila-del-analisis.ts";
import { CORTE_IESS_CONOCIDO } from "./fuentes-ingreso.ts";
import { buildStandardProfile } from "./process.ts";
import { proveedorInfo1Simulado } from "./sandbox-simuladores.ts";

// Provincia 99, que no existe: no es la cédula de nadie, y con 00 la evaluación
// se iría al sandbox antes de llegar al freno.
const CEDULA = "9900000000";
const completo = (): Record<string, string> => Object.fromEntries(Object.keys(FUENTES).map((f) => [f, "ok"]));
const BLOQUEADA = { bloqueado: true, hallazgos: [{ code: "lista_negra", message: "Aparece en la lista negra interna.", bloqueante: true }] };

type Escritura = { tabla: string; accion: string; fila: Record<string, unknown> };

// Lo justo para el recorrido hasta el freno. Copia lo que recibe: una prueba no
// comparte filas con otra (supabase/CLAUDE.md, «Pruebas»). `consultas` es lo que
// se lee de la historia de la persona, y `analysis_results` devuelve lo insertado.
function baseFalsa(
  estado: Record<string, string> | null,
  controlBloqueo: Record<string, unknown> = { bloqueado: false, hallazgos: [] },
  consultas: Array<Record<string, unknown>> = [],
) {
  const escrito: Escritura[] = [];
  const filas: Record<string, unknown> = {
    clients: { id: "persona" },
    ingestion_runs: { id: "corrida" },
    client_profiles: { standard_profile: {}, control_bloqueo: controlBloqueo, estado_por_fuente: estado ? { ...estado } : null },
  };
  const from = (tabla: string) => {
    let insertada: Record<string, unknown> | null = null;
    const q = {
      select: () => q,
      eq: () => q,
      neq: () => q,
      in: () => q,
      contains: () => q,
      order: () => q,
      limit: () => Promise.resolve({ data: tabla === "audit_log" ? [] : consultas, error: null }),
      insert: (fila: Record<string, unknown>) => {
        escrito.push({ tabla, accion: "insert", fila });
        insertada = fila;
        return q;
      },
      update: (fila: Record<string, unknown>) => {
        escrito.push({ tabla, accion: "update", fila });
        return q;
      },
      maybeSingle: () => Promise.resolve({ data: filas[tabla] ?? null, error: null }),
      single: () => Promise.resolve({ data: filas[tabla] ?? (insertada ? { id: "fila", ...insertada } : null), error: null }),
      then: (resolver: (r: unknown) => void) => resolver({ data: null, error: null }),
    };
    return q;
  };
  return { from, escrito };
}

// Una llamada a la red acá sería al modelo: la prueba falla en vez de gastar.
async function sinRed(prueba: (llamadas: () => number) => Promise<void>) {
  const original = globalThis.fetch;
  let llamadas = 0;
  globalThis.fetch = () => {
    llamadas++;
    return Promise.reject(new Error("no debía salir a la red"));
  };
  try {
    await prueba(() => llamadas);
  } finally {
    globalThis.fetch = original;
  }
}

Deno.test("con la consulta incompleta no se llama al modelo y queda constancia", async () => {
  await sinRed(async (llamadas) => {
    const db = baseFalsa({ ...completo(), creditoHipotecario: "error" });
    await assertRejects(
      () => analizarPersona({ db, cedula: CEDULA, profileId: "perfil", actorId: "analista" }),
      ConsultaIncompleta,
      "préstamos del BIESS",
    );
    assertEquals(llamadas(), 0);
    assert(db.escrito.some((e) => e.tabla === "ingestion_runs" && e.accion === "update" && e.fila.status === "fallido"));
    const constancia = db.escrito.find((e) => e.tabla === "audit_log");
    assertEquals(constancia?.fila.action, "client.analyze_frenado");
    const meta = constancia?.fila.meta as { fuentes: string[]; lista: string; revision_manual: boolean };
    assertEquals(meta.fuentes, ["creditoHipotecario"]);
    assertEquals(meta.lista, "fuentes-obligatorias-v3");
    assertEquals(meta.revision_manual, false);
    assert(!db.escrito.some((e) => e.tabla === "analysis_results"));
  });
});

Deno.test("una de las 16 obligatorias nuevas también frena antes del modelo", async () => {
  await sinRed(async (llamadas) => {
    for (const fuente of ["listaNegra", "demandas", "buroCreditoDiners", "pensionAlimenticiaProveedorInfo1"]) {
      const db = baseFalsa({ ...completo(), [fuente]: "error" });
      await assertRejects(() => analizarPersona({ db, cedula: CEDULA, profileId: "perfil", actorId: "analista" }), ConsultaIncompleta);
    }
    assertEquals(llamadas(), 0);
  });
});

Deno.test("una persona cuya falla no se va queda sin score y a revisión manual", async () => {
  await sinRed(async (llamadas) => {
    const estado = { ...completo(), listaNegra: "faltante" };
    const consultas = [
      { created_at: "2026-10-03T12:00:00.000Z", estado_por_fuente: estado },
      { created_at: "2026-09-25T12:00:00.000Z", estado_por_fuente: estado },
    ];
    const db = baseFalsa(estado, undefined, consultas);
    const error = await assertRejects(() => analizarPersona({ db, cedula: CEDULA, profileId: "perfil", actorId: "analista" }), ConsultaIncompleta, "revisión manual");
    assertEquals((error as ConsultaIncompleta).revisionManual, true);
    assertEquals(llamadas(), 0);
    const constancia = db.escrito.find((e) => e.tabla === "audit_log");
    assertEquals(constancia?.fila.meta, { ingestion_run_id: "corrida", client_profile_id: "perfil", fuentes: ["listaNegra"], lista: "fuentes-obligatorias-v3", revision_manual: true });
    assert(!db.escrito.some((e) => e.tabla === "analysis_results"));

    // En la API no se reintenta: la evaluación se cierra con el motivo.
    const r = await correrPaso("analisis", { identificacion: CEDULA, client_profile_id: "perfil" }, { db: baseFalsa(estado, undefined, consultas), actorId: "institucion", puedeCobrarEquifax: false, desde: "api" as const });
    assert(!r.ok);
    if (r.ok) return;
    assertEquals([r.fallo.codigo, r.fallo.noReintentar], ["fuentes_no_disponibles", true]);
  });
});

Deno.test("un bloqueo con la consulta incompleta niega por control, sin modelo", async () => {
  await sinRed(async (llamadas) => {
    const db = baseFalsa({ ...completo(), denuncias: "error", vehiculos: "error" }, BLOQUEADA);
    const analisis = await analizarPersona({ db, cedula: CEDULA, profileId: "perfil", actorId: "analista" });
    assertEquals(llamadas(), 0);
    assertEquals([analisis.crediscope_score, analisis.recomendacion, analisis.veredicto_origen], [1, "negar", "control_bloqueo"]);
    assertEquals([analisis.fallo, analisis.llm_model, analisis.huella_pedido, analisis.narrative_summary], [null, null, null, null]);
    assertEquals(analisis.negatives, ["Aparece en la lista negra interna."]);
    assertEquals(analisis.missing_info, ["No se pudo obtener las denuncias."]);
    assertEquals(analisis.completitud, "parcial");
    assert(db.escrito.some((e) => e.tabla === "ingestion_runs" && e.fila.status === "completado"));
    const constancia = db.escrito.find((e) => e.tabla === "audit_log");
    assertEquals(constancia?.fila.action, "client.analyze");
    assertEquals(constancia?.fila.meta, {
      ingestion_run_id: "corrida",
      client_profile_id: "perfil",
      crediscope_score: 1,
      recomendacion: "negar",
      control_bloqueado: true,
      sin_modelo: true,
      fuentes: ["denuncias"],
      lista: "fuentes-obligatorias-v3",
    });
  });
});

Deno.test("una evaluación de la API frenada queda con un fallo que se reintenta", async () => {
  await sinRed(async () => {
    const db = baseFalsa({ ...completo(), general: "faltante" });
    const r = await correrPaso("analisis", { identificacion: CEDULA, client_profile_id: "perfil" }, { db, actorId: "institucion", puedeCobrarEquifax: false, desde: "api" as const });
    assert(!r.ok);
    if (r.ok) return;
    assertEquals(r.fallo.codigo, "fuentes_no_disponibles");
    assertEquals(r.fallo.noReintentar, undefined);
    assert(/identidad/.test(r.fallo.detalle), r.fallo.detalle);
  });
});

Deno.test("una evaluación de la API con un bloqueo y la consulta incompleta termina negada", async () => {
  await sinRed(async () => {
    const db = baseFalsa({ ...completo(), demandas: "error" }, BLOQUEADA);
    const r = await correrPaso("analisis", { identificacion: CEDULA, client_profile_id: "perfil" }, { db, actorId: "institucion", puedeCobrarEquifax: false, desde: "api" as const });
    assert(r.ok);
    if (!r.ok) return;
    const { recomendacion, veredictoOrigen, completitud } = r.resultado.analisis as Record<string, unknown>;
    assertEquals([recomendacion, veredictoOrigen, completitud], ["negar", "control_bloqueo", "parcial"]);
  });
});

// ---- marco-v37 de punta a punta: el crudo guardado, las reglas, el pedido y la fila, con un modelo simulado.

async function analizarSimulado(o: { salida: string; credito?: Parameters<typeof analizarPersona>[0]["credito"]; crudoRuta?: string | null }) {
  const id = "0000000001";
  const raw = proveedorInfo1Simulado(id);
  const crudo = { capturadoEl: new Date().toISOString(), raw };
  const bytes = await new Response(new Blob([JSON.stringify(crudo)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  const escrito: Escritura[] = [];
  const perfil = {
    standard_profile: buildStandardProfile(raw, id, CORTE_IESS_CONOCIDO).profile, control_bloqueo: { bloqueado: false, hallazgos: [] },
    estado_por_fuente: estadoPorFuente(raw), crudo_ruta: o.crudoRuta === undefined ? "x" : o.crudoRuta,
  };
  const from = (tabla: string) => {
    let insertada: Record<string, unknown> | null = null;
    // deno-lint-ignore no-explicit-any
    const q: any = {};
    for (const m of ["select", "eq", "contains", "is", "in", "order", "limit", "update"]) q[m] = () => q;
    q.insert = (fila: Record<string, unknown>) => (escrito.push({ tabla, accion: "insert", fila }), insertada = fila, q);
    q.maybeSingle = () => Promise.resolve({ data: tabla === "clients" ? { id: "persona" } : tabla === "client_profiles" ? perfil : null, error: null });
    q.single = () => Promise.resolve({ data: { id: "fila", ...insertada }, error: null });
    q.then = (r: (x: unknown) => void) => r({ data: [], error: null });
    return q;
  };
  const db = {
    from,
    rpc: () => Promise.resolve({ data: [], error: null }),
    storage: { from: () => ({ download: () => Promise.resolve({ data: new Blob([bytes]), error: null }) }) },
  };
  const original = globalThis.fetch;
  const clave = Deno.env.get("ANTHROPIC_API_KEY");
  Deno.env.set("ANTHROPIC_API_KEY", "simulada");
  const pedidos: Array<Record<string, unknown>> = [];
  globalThis.fetch = (_u, init) => {
    pedidos.push(JSON.parse(String(init?.body)));
    const texto = JSON.stringify({
      salida: o.salida, movimiento: { motivo: "", dato: "", atenuante: "ninguno", requisito: "ninguno" }, score: 990, accionesSugeridas: ["Una."],
      indicadorRiesgo: "bajo", indicadorHistorial: "bueno", positives: [], negatives: [], missingInfo: [], reasoning: "Texto.",
    });
    return Promise.resolve(new Response(JSON.stringify({ id: "m", model: "simulado", stop_reason: "end_turn", usage: {}, content: [{ type: "text", text: texto }] })));
  };
  try {
    // 0000000001 es del sandbox y no sale al modelo: se analiza con otra, que tampoco existe.
    const fila = await analizarPersona({ db, cedula: CEDULA, profileId: "perfil", actorId: "analista", credito: o.credito });
    return { fila, pedidos, escrito };
  } finally {
    if (clave === undefined) Deno.env.delete("ANTHROPIC_API_KEY");
    else Deno.env.set("ANTHROPIC_API_KEY", clave);
    globalThis.fetch = original;
  }
}

Deno.test("marco-v37: la fila lleva la salida, las reglas y el crédito de referencia; el modelo lee de dónde parte", async () => {
  const { fila, pedidos } = await analizarSimulado({ salida: "cambio_de_condiciones" });
  assertEquals(
    [fila.rules_version, fila.salida, fila.salida_base, fila.veredicto_riesgo, fila.fallo],
    ["marco-v37", "cambio_de_condiciones", "cambio_de_condiciones", "bajo", null],
  );
  assert(fila.oferta, JSON.stringify([fila.salida, fila.oferta, fila.requisitos]));
  assert(/^[0-9a-f]{64}$/.test(fila.estandar_huella));
  assertEquals([fila.condiciones_medidas, fila.estandar_version], [{ monto: 5000, plazoMeses: 36, esDeReferencia: true }, "plantilla-base"]);
  assert(fila.crediscope_score >= fila.banda_del_score[0] && fila.crediscope_score <= fila.banda_del_score[1]);
  const mensaje = String((pedidos[0].messages as Array<{ content: string }>)[0].content);
  assert(mensaje.includes("salidaBase"));
  assert(!mensaje.includes(CEDULA) && !mensaje.includes("0000000001"));
});

Deno.test("marco-v37: con una solicitud se mide el crédito pedido", async () => {
  const credito = { condiciones: { monto: 60000, plazoMeses: 36, tasaNominalAnualPorcentaje: 15 }, ingresoDeclarado: null };
  const { fila } = await analizarSimulado({ salida: "revisar", credito });
  assertEquals(fila.condiciones_medidas, { monto: 60000, plazoMeses: 36, esDeReferencia: false });
  assert(fila.salida_base !== "aprobar", String(fila.salida_base));
});

Deno.test("marco-v37: una solicitud en Básico sin condiciones se mide con el crédito de referencia", async () => {
  // Como la guarda la pantalla: todo en null. Se convertía en un crédito de 0 dólares y el análisis fallaba antes de llamar al modelo.
  const solicitud = { monto: null, plazo_meses: null, tasa_nominal_anual: null, sistema: null, desgravamen: null, ingreso_declarado: null };
  const credito = { condiciones: condicionesParaElAnalisis(solicitud), ingresoDeclarado: ingresoDeclaradoDeLaSolicitud(solicitud) };
  const { fila, pedidos } = await analizarSimulado({ salida: "cambio_de_condiciones", credito });
  assertEquals([fila.condiciones_medidas, fila.fallo, pedidos.length], [{ monto: 5000, plazoMeses: 36, esDeReferencia: true }, null, 1]);
});

Deno.test("en Básico las condiciones se usan sólo si forman un crédito, y sin tasa rige la máxima", () => {
  // El ejemplo de Básico de api/openapi.yaml: monto y plazo, sin tasa.
  const c = condicionesParaElAnalisis({ monto: "8000", plazo_meses: 36, tasa_nominal_anual: null, sistema: null, desgravamen: null })!;
  assertEquals([c.monto, c.plazoMeses, tasaDelPedido(c)], [8000, 36, 15.6]);
  // Un 0% pedido es financiamiento sin interés, no una tasa que falta.
  assertEquals(tasaDelPedido(condicionesParaElAnalisis({ monto: 8000, plazo_meses: 36, tasa_nominal_anual: 0 })!), 0);
  assertEquals(condicionesParaElAnalisis({ monto: 8000, plazo_meses: null, tasa_nominal_anual: null }), null);
  assertEquals(condicionesParaElAnalisis({ monto: 500, plazo_meses: 36, tasa_nominal_anual: null }), null);
});

Deno.test("marco-v37: sin el crudo guardado no se analiza ni se llama al modelo", async () => {
  await assertRejects(() => analizarSimulado({ salida: "aprobar", crudoRuta: null }), Error, "volvé a consultarla");
});

Deno.test("las columnas que guarda el código son las de la migración 159", async () => {
  const sql = await Deno.readTextFile(new URL("../../migrations/159_marco_v37.sql", import.meta.url));
  const { fila } = await analizarSimulado({ salida: "aprobar" });
  const nuevas = [...sql.matchAll(/add column (\w+)/g)].map((m) => m[1]);
  assertEquals(nuevas.length, 14);
  for (const c of nuevas) assert(c in fila, c);
  for (const c of COLUMNAS_PARA_REUTILIZAR.split(", ").slice(-6)) assert(nuevas.includes(c), c);
});

Deno.test("un perfil guardado sin el bloqueo, con la lista negra vacía, se niega por control si la persona ya estuvo en la lista", async () => {
  await sinRed(async (llamadas) => {
    const db = baseFalsa({ ...completo(), listaNegra: "ok_vacio", denuncias: "error" }, undefined, [{ created_at: "2026-10-28T21:00:00Z", control_bloqueo: BLOQUEADA }]);
    const analisis = await analizarPersona({ db, cedula: CEDULA, profileId: "perfil", actorId: "analista" });
    assertEquals([llamadas(), analisis.crediscope_score, analisis.recomendacion, analisis.veredicto_origen], [0, 1, "negar", "control_bloqueo"]);
  });
});

Deno.test("un error a mitad del análisis cierra la corrida como fallida y sale el mismo error", async () => {
  await sinRed(async (llamadas) => {
    // Sin `crudo_ruta` el análisis falla después de abrir la corrida y antes del modelo.
    const db = baseFalsa(completo());
    await assertRejects(() => analizarPersona({ db, cedula: CEDULA, profileId: "perfil", actorId: "analista" }), Error, "no quedó guardada completa");
    assertEquals(llamadas(), 0);
    const cierres = db.escrito.filter((e) => e.tabla === "ingestion_runs" && e.accion === "update");
    assertEquals(cierres.map((e) => e.fila.status), ["fallido"]);
    assert(cierres[0].fila.completed_at);
  });
});

Deno.test("si tampoco se puede cerrar la corrida, sale el error del análisis y no el de la base", async () => {
  await sinRed(async () => {
    const db = baseFalsa(completo());
    const original = db.from;
    db.from = (tabla: string) => {
      const q = original(tabla);
      if (tabla === "ingestion_runs") q.update = () => { throw new Error("la base no contesta"); };
      return q;
    };
    await assertRejects(() => analizarPersona({ db, cedula: CEDULA, profileId: "perfil", actorId: "analista" }), Error, "no quedó guardada completa");
  });
});
