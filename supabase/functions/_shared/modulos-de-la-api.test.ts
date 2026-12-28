// Los módulos sueltos de la API contra `api/openapi.yaml`: lo que la especificación rechaza lo rechaza la puerta, los
// ejemplos de la especificación pasan, y cada respuesta tiene la forma que promete.

import { assert, assertEquals } from "jsr:@std/assert@1";
import { cumpleLaEspecificacion, erroresContraLaEspecificacion, especificacion } from "./especificacion-de-prueba.ts";
import { baseEnMemoria } from "./base-en-memoria-de-prueba.ts";
import { crearPuertaDeLaApi } from "./puerta-de-la-api.ts";
import { idDeLaEvaluacion } from "./cola-de-evaluaciones.ts";
import { validarPedidoDeCapacidad, validarPedidoDeEstimacion, validarPedidoDeSimulacion } from "./pedido-de-modulo-api.ts";
import { estadoPorFuente } from "./calidad-de-la-consulta.ts";
import { buildStandardProfile } from "./process.ts";
import { CORTE_IESS_CONOCIDO } from "./fuentes-ingreso.ts";
import { proveedorInfo1Simulado } from "./sandbox-simuladores.ts";
import type { Actor } from "./autorizacion.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;

const ADMIN: Actor = { id: "11111111-1111-4111-8111-111111111111", rol: "admin" };
// Inventada, con el dígito verificador que le toca a la secuencia cero: sin él la puerta la rechaza antes de leer la base.
const CEDULA_INVENTADA = "0100000009";
const SOLICITUD = { monto: 5000, plazoMeses: 36, tasaNominalAnualPorcentaje: 15 };

function entorno({ sandboxActivo = true, actor = ADMIN as Actor | null } = {}) {
  const db = baseEnMemoria();
  const puerta = crearPuertaDeLaApi({ db, identificar: () => Promise.resolve(actor), despertar: () => Promise.resolve(null), sandboxActivo });
  const pedir = async (ruta: string, cuerpo: unknown, encabezados: Record<string, string> = {}) => {
    const r = await puerta(new Request(`https://prueba.local/functions/v1/api-v1${ruta}`, {
      method: "POST",
      headers: { "content-type": "application/json", "Idempotency-Key": crypto.randomUUID(), ...encabezados },
      body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
    }));
    const json = await r.json();
    if (r.status >= 400) cumpleLaEspecificacion("Problema", json);
    // Lo que la operación contesta tiene que estar declarado en ella.
    assert(String(r.status) in especificacion.paths[ruta].post.responses, `${ruta} contestó ${r.status}, que la especificación no declara`);
    return { status: r.status, json: json as Fila, encabezados: r.headers };
  };
  return { db, pedir };
}

const RUTAS: [string, Fila][] = [
  ["/simulaciones", SOLICITUD],
  ["/capacidades-de-pago", { ingresos: [{ montoMensual: 1200, tipo: "sueldo" }], solicitud: SOLICITUD }],
  ["/estimaciones-de-ingreso", { identificacion: "0000000001" }],
];

Deno.test("los tres módulos piden sesión de administrador, clave de idempotencia y JSON", async () => {
  for (const [ruta, cuerpo] of RUTAS) {
    assertEquals((await entorno({ actor: null }).pedir(ruta, cuerpo)).json.codigo, "no-autenticado");
    assertEquals((await entorno({ actor: { ...ADMIN, rol: "analista" } }).pedir(ruta, cuerpo)).json.codigo, "sin-permiso");
    const e = entorno();
    assertEquals((await e.pedir(ruta, cuerpo, { "Idempotency-Key": "corta" })).json.codigo, "falta-clave-de-idempotencia");
    assertEquals((await e.pedir(ruta, "{")).json.codigo, "cuerpo-invalido");
    assertEquals((await e.pedir(ruta, [])).json.codigo, "cuerpo-invalido");
    assertEquals((await e.pedir(ruta, cuerpo)).status, 200, ruta);
  }
});

Deno.test("el tipo y el tamaño del cuerpo se rechazan con lo que declara la especificación", async () => {
  for (const [ruta, cuerpo] of RUTAS) {
    const e = entorno();
    assertEquals((await e.pedir(ruta, cuerpo, { "content-type": "text/plain" })).status, 415);
    assertEquals((await e.pedir(ruta, JSON.stringify({ ...cuerpo, relleno: "x".repeat(70_000) }))).status, 413);
  }
});

Deno.test("una ruta que hereda todo objeto no es un módulo", async () => {
  const puerta = crearPuertaDeLaApi({ db: baseEnMemoria(), identificar: () => Promise.resolve(ADMIN), despertar: () => Promise.resolve(null) });
  assertEquals((await puerta(new Request("https://prueba.local/functions/v1/api-v1/constructor", { method: "POST" }))).status, 404);
});

// --- La validación, contra el esquema ----------------------------------------

const VALIDADORES: Record<string, (c: unknown) => { ok: boolean }> = {
  PedidoDeSimulacion: validarPedidoDeSimulacion,
  PedidoDeCapacidad: (c) => validarPedidoDeCapacidad(c, { sandbox: true }),
  PedidoDeEstimacion: (c) => validarPedidoDeEstimacion(c, { sandbox: true }),
};

const ingreso = { montoMensual: 1200, tipo: "sueldo" };
const CASOS: Record<string, unknown[]> = {
  PedidoDeSimulacion: [
    SOLICITUD, { ...SOLICITUD, incluirTabla: false }, { monto: 1000, plazoMeses: 6 }, { monto: 120000, plazoMeses: 120 },
    { ...SOLICITUD, sistema: "aleman", desgravamen: { tasaPorcentaje: 0, periodicidad: "mensual", base: "monto" } },
    {}, { monto: 5000 }, { ...SOLICITUD, monto: 999.99 }, { ...SOLICITUD, monto: 120000.01 }, { ...SOLICITUD, monto: "5000" }, { ...SOLICITUD, plazoMeses: 6.5 },
    { ...SOLICITUD, plazoMeses: 121 }, { ...SOLICITUD, tasaNominalAnualPorcentaje: 15.61 }, { ...SOLICITUD, tasaNominalAnualPorcentaje: -1 },
    { ...SOLICITUD, tasaNominalAnualPorcentaje: null }, { ...SOLICITUD, tasaNominalAnualPorcentaje: "" }, { ...SOLICITUD, sistema: null }, { ...SOLICITUD, sistema: "ingles" },
    { ...SOLICITUD, desgravamen: null }, { ...SOLICITUD, desgravamen: {} }, { ...SOLICITUD, desgravamen: [] }, { ...SOLICITUD, desgravamen: { tasaPorcentaje: 1, periodicidad: "anual", base: "saldo", mas: 1 } },
    { ...SOLICITUD, incluirTabla: "no" }, { ...SOLICITUD, tasaNominalMaximaPorcentaje: 40 }, null, [], "texto",
  ],
  PedidoDeCapacidad: [
    { solicitud: SOLICITUD }, { identificacion: "0000000001", solicitud: SOLICITUD }, { ingresos: [ingreso], obligaciones: [{ montoMensual: 0 }], deudasSinCuota: [{ concepto: "x", saldo: null }], solicitud: SOLICITUD },
    { solicitud: SOLICITUD, parametros: { cargaMaxima: 0, margenJusto: 1, aportePersonalIess: 0.0945 } }, { solicitud: SOLICITUD, ingresoDeclarado: 0 },
    { ingresos: [ingreso] }, { solicitud: SOLICITUD, parametros: { cargaMaxima: 40 } }, { solicitud: SOLICITUD, parametros: { cargaMaxima: -0.1 } }, { solicitud: SOLICITUD, parametros: { otro: 1 } }, { solicitud: SOLICITUD, parametros: null },
    { solicitud: SOLICITUD, ingresoDeclarado: -1 }, { solicitud: SOLICITUD, ingresoDeclarado: null }, { solicitud: SOLICITUD, cedula: "0000000001" }, { solicitud: SOLICITUD, soloNivelDeRiesgo: true },
    { solicitud: SOLICITUD, ingresos: Array(20).fill(ingreso) }, { solicitud: SOLICITUD, ingresos: Array(21).fill(ingreso) }, { solicitud: SOLICITUD, ingresos: {} }, { solicitud: SOLICITUD, ingresos: [null] },
    { solicitud: SOLICITUD, ingresos: [{ ...ingreso, montoMensual: -5 }] }, { solicitud: SOLICITUD, ingresos: [{ ...ingreso, tipo: "pension" }] }, { solicitud: SOLICITUD, ingresos: [{ ...ingreso, concepto: "x".repeat(201) }] },
    { solicitud: SOLICITUD, obligaciones: Array(50).fill({ montoMensual: 1 }) }, { solicitud: SOLICITUD, obligaciones: Array(51).fill({ montoMensual: 1 }) }, { solicitud: SOLICITUD, obligaciones: [{ montoMensual: "350" }] },
    { solicitud: SOLICITUD, obligaciones: [{ montoMensual: 1, metodoDeEstimacion: "otro" }] }, { solicitud: SOLICITUD, obligaciones: [{ montoMensual: 1, estimada: 1 }] },
    { solicitud: SOLICITUD, deudasSinCuota: [{ saldo: 1 }] }, { solicitud: SOLICITUD, deudasSinCuota: [{ concepto: "x", saldo: "1" }] }, { solicitud: SOLICITUD, deudasSinCuota: Array(51).fill({ concepto: "x" }) },
    { identificacion: "123", solicitud: SOLICITUD }, { identificacion: null, solicitud: SOLICITUD }, { solicitud: { ...SOLICITUD, monto: 1 } }, { solicitud: null }, null,
  ],
  PedidoDeEstimacion: [
    { identificacion: "0000000001" }, { identificacion: "0000000001", evaluacion: idDeLaEvaluacion(ADMIN.id) },
    {}, { identificacion: 1 }, { identificacion: "00000000010" }, { identificacion: "0000000001", evaluacion: ADMIN.id }, { identificacion: "0000000001", evaluacion: null }, { identificacion: "0000000001", solicitudId: ADMIN.id }, null,
  ],
};

for (const [esquema, casos] of Object.entries(CASOS)) {
  Deno.test(`${esquema}: la puerta acepta y rechaza lo mismo que la especificación`, () => {
    let aceptados = 0;
    for (const c of casos) {
      const segunLaEspecificacion = erroresContraLaEspecificacion(esquema, c).length === 0;
      assertEquals(VALIDADORES[esquema](c).ok, segunLaEspecificacion, JSON.stringify(c)?.slice(0, 200));
      if (segunLaEspecificacion) aceptados++;
    }
    // Sin esto, un esquema mal nombrado que rechaza todo pasaría la prueba.
    assert(aceptados >= 2 && aceptados < casos.length);
  });
}

Deno.test("un número que no es finito no pasa: 1e999 es JSON válido", async () => {
  const e = entorno();
  const r = await e.pedir("/capacidades-de-pago", `{"ingresos":[{"montoMensual":1e999,"tipo":"sueldo"}],"solicitud":${JSON.stringify(SOLICITUD)}}`);
  assertEquals(r.json.errores[0].campo, "/ingresos/0/montoMensual");
});

Deno.test("cada error dice el campo con su puntero y el código de las condiciones", async () => {
  const e = entorno();
  const s = await e.pedir("/simulaciones", { ...SOLICITUD, tasaNominalAnualPorcentaje: 20, plazoMeses: 3 });
  assertEquals(s.json.errores.map((x: Fila) => [x.campo, x.codigo]), [["/plazoMeses", "plazo-fuera-de-limites"], ["/tasaNominalAnualPorcentaje", "tasa-mayor-que-la-maxima"]]);
  const c = await e.pedir("/capacidades-de-pago", { solicitud: { ...SOLICITUD, monto: 1 }, parametros: { cargaMaxima: 40 } });
  assertEquals(c.json.errores.map((x: Fila) => x.campo), ["/parametros/cargaMaxima", "/solicitud/monto"]);
});

// --- Los ejemplos y las respuestas -------------------------------------------

Deno.test("los ejemplos de la especificación pasan, y la cuenta con los datos de la IFI es la que muestra", async () => {
  const e = entorno();
  const simulacion = especificacion.paths["/simulaciones"].post;
  const r = await e.pedir("/simulaciones", simulacion.requestBody.content["application/json"].example);
  assertEquals(r.status, 200);
  assertEquals(r.json.simulacion.cuotaPrimerMes, simulacion.responses["200"].content["application/json"].example.simulacion.cuotaPrimerMes);
  assertEquals(r.json.simulacion.tabla, undefined);
  assertEquals((await e.pedir("/simulaciones", SOLICITUD)).json.simulacion.tabla.length, 36);

  const capacidad = especificacion.paths["/capacidades-de-pago"].post;
  const pedido = capacidad.requestBody.content["application/json"].examples.conLosDatosDeLaIfi.value;
  const esperado = capacidad.responses["200"].content["application/json"].examples.conLosDatosDeLaIfi.value;
  const c = await e.pedir("/capacidades-de-pago", pedido);
  cumpleLaEspecificacion("RespuestaDeCapacidad", c.json);
  assertEquals(c.json.capacidad, esperado.capacidad);
  assertEquals(c.json.procedencia, { modo: "datos_del_pedido" });
  // Con los datos de la IFI no se leyó ni se escribió nada de nadie.
  assertEquals(e.db.tablasEscritas(), []);
});

Deno.test("cada respuesta cumple su esquema", async () => {
  const e = entorno();
  cumpleLaEspecificacion("RespuestaDeSimulacion", (await e.pedir("/simulaciones", SOLICITUD)).json);
  for (const id of ["0000000001", "0000000002", "0000000003", "0000000004", "0000000007", "0000000008"]) {
    const c = await e.pedir("/capacidades-de-pago", { identificacion: id, solicitud: SOLICITUD, ingresoDeclarado: 1800 });
    assertEquals(c.status, 200, id);
    cumpleLaEspecificacion("RespuestaDeCapacidad", c.json);
    assertEquals(c.json.procedencia.modo, "persona");
    const i = await e.pedir("/estimaciones-de-ingreso", { identificacion: id });
    assertEquals(i.status, 200, id);
    cumpleLaEspecificacion("EstimacionDeIngreso", i.json);
    assertEquals([i.json.id, i.json.nivel, i.json.verificado.salarioReportado], [null, 0, 1500]);
  }
  assertEquals(e.db.tablasEscritas(), ["audit_log"]);
  assert(e.db.filas("audit_log").every((f) => f.client_id === null && f.meta.sandbox === true));
});

Deno.test("la capacidad suelta da la misma cuenta que la de una evaluación Plus del sandbox", async () => {
  const { capacidadDeLaSolicitud } = await import("./capacidad-de-la-solicitud.ts");
  const { personaSimuladaParaLaCapacidad } = await import("./sandbox-pasos.ts");
  const { estandarDeLaPlantilla } = await import("./estandar/estandar-vigente.ts");
  const p = personaSimuladaParaLaCapacidad("0000000001", new Date())!;
  const dentro = capacidadDeLaSolicitud({ monto: 5000, plazo_meses: 36, tasa_nominal_anual: 15, ingreso_declarado: null }, p.perfil as Fila, p.estructuraEquifax, { estandar: estandarDeLaPlantilla(), nivelDeRiesgo: p.nivelDeRiesgo });
  const suelta = await entorno().pedir("/capacidades-de-pago", { identificacion: "0000000001", solicitud: SOLICITUD });
  assert(dentro.ok);
  assertEquals(suelta.json.capacidad, JSON.parse(JSON.stringify((dentro.resultado.capacidad as Fila).capacidad)));
});

Deno.test("sin una consulta guardada es 404: la que la fuente no conoce, la que no contestó nadie y una persona sin consultar", async () => {
  const e = entorno();
  for (const id of ["0000000005", "0000000006", CEDULA_INVENTADA]) {
    assertEquals((await e.pedir("/capacidades-de-pago", { identificacion: id, solicitud: SOLICITUD })).json.codigo, "no-encontrada", id);
    assertEquals((await e.pedir("/estimaciones-de-ingreso", { identificacion: id })).json.codigo, "no-encontrada", id);
  }
  assertEquals(e.db.tablasEscritas(), []);
});

Deno.test("con el sandbox apagado, una identificación de prueba es inválida también en los módulos", async () => {
  const e = entorno({ sandboxActivo: false });
  assertEquals((await e.pedir("/capacidades-de-pago", { identificacion: "0000000001", solicitud: SOLICITUD })).json.codigo, "identificacion-invalida");
  assertEquals((await e.pedir("/estimaciones-de-ingreso", { identificacion: "0000000001" })).json.codigo, "identificacion-invalida");
});

// Una persona real ya consultada, con un perfil inventado: el camino de la base.
function conUnaPersona(e: ReturnType<typeof entorno>) {
  const raw = proveedorInfo1Simulado("0000000001");
  e.db.sembrar("clients", { id: "cliente-1", cedula: CEDULA_INVENTADA });
  e.db.sembrar("client_profiles", {
    id: "perfil-1", client_id: "cliente-1", created_at: new Date().toISOString(), crudo_ruta: null, estado_por_fuente: estadoPorFuente(raw),
    standard_profile: JSON.parse(JSON.stringify(buildStandardProfile(raw, CEDULA_INVENTADA, CORTE_IESS_CONOCIDO).profile)),
  });
}

Deno.test("una persona consultada: la estimación sale de su perfil y queda auditada con su origen", async () => {
  const e = entorno();
  conUnaPersona(e);
  const r = await e.pedir("/estimaciones-de-ingreso", { identificacion: CEDULA_INVENTADA });
  assertEquals(r.status, 200);
  cumpleLaEspecificacion("EstimacionDeIngreso", r.json);
  const [auditoria] = e.db.filas("audit_log");
  assertEquals([auditoria.action, auditoria.client_id, auditoria.meta.origen], ["ingreso.estimar", "cliente-1", "api"]);
});

Deno.test("la evaluación que se cita tiene que ser de la API y de la misma persona", async () => {
  const e = entorno();
  conUnaPersona(e);
  const [propia, ajena, pantalla] = [1, 2, 3].map((n) => `${n}1111111-1111-4111-8111-111111111111`);
  e.db.sembrar("solicitudes",
    { id: propia, origen: "api", identificacion: CEDULA_INVENTADA, client_id: "cliente-1" },
    { id: ajena, origen: "api", identificacion: "0000000001", client_id: null },
    { id: pantalla, origen: "pantalla", identificacion: CEDULA_INVENTADA, client_id: "cliente-1" });
  const estado = async (id: string) => (await e.pedir("/estimaciones-de-ingreso", { identificacion: CEDULA_INVENTADA, evaluacion: idDeLaEvaluacion(id) })).status;
  assertEquals([await estado(propia), await estado(ajena), await estado(pantalla)], [200, 404, 404]);
});
