// El ingreso total estimado: qué se estima, con qué confianza, y que nunca entre donde no va. Todo inventado: ninguna persona real.
//
// La paridad con el modelo congelado de Python se mide fuera de git, con las 600 personas del segundo examen (propuesta, sección 13).

import { assert, assertEquals, assertThrows } from "jsr:@std/assert@1";
import { estimarElIngresoTotal } from "./ingreso-total.ts";
import { estimarYGuardarElIngresoTotal, reestimarElIngresoTotalConEquifax } from "./ingreso-total-guardado.ts";
import { type ModeloExportado, prepararModelo } from "./predictor-ingresos.ts";
import { variablesDelBuroDeEquifax } from "./variables-de-ingreso.ts";
import { type CrudoPorFuente, faltaParaElIngresoTotal, fechaDelCrudo, variablesDelIngresoTotal } from "./variables-del-ingreso-total.ts";

const CEDULA = "0000000000";
const FECHA = "2026-10-15";
const CORTE = "2026-08";
const ok = (data: unknown) => ({ status: "ok", data });
const aporte = (anio: number, mes: number, salario: number, mas: Record<string, unknown> = {}) => ({ anio, mes, salario, rucEmp: "1790000000001", tipEmp: "01-PRIVADO", ...mas });
const persona = (mas: CrudoPorFuente = {}): CrudoPorFuente => ({
  general: ok({ personaNatural: { fechaNacimiento: "1986-10-15" } }),
  basesInternas: ok({ tiess: [] }),
  contribuyente: { status: "sin_datos", data: null },
  ...mas,
});
const sueldo = ok({ tiess: [aporte(2026, 7, 964), aporte(2026, 8, 964)] });
const rucActivo = ok({ datosContribuyente: [{ fecha_inicio_actividades: "2016/10/15", obligado: "N" }] });

// Tres árboles de una sola hoja: 1.000, 1.500 y 2.500 dólares para cualquiera. Lo que se prueba es lo que se hace con ellos.
const CAMINOS = ["1 dependiente", "2 dependiente con RUC", "3 independiente", "4 obligado", "5 sin sueldo ni RUC"];
function modelo(nivel: number, sesgoLog = 0, anchoLog = 0, variables = ["edad", "saldo"]) {
  const vacio = { variable: [], umbral: [], categorica: [], falta: [], falta_izquierda: [], izquierda: [], derecha: [] };
  const m: ModeloExportado = {
    formato: "crediscope-arboles-1", version: "total-prueba", nivel, entrenado_el: "2026-12-24", cuantiles: [0.1, 0.5, 0.9], arboles_por_cuantil: 1,
    variables: variables.map((nombre) => ({ nombre, tipo: "numerica" })), arboles: [-1, -2, -3], nodos: vacio, conjuntos: [],
    hojas: [1000, 1500, 2500].map((x) => Math.log(x * (nivel === 2 ? 2 : 1))),
    correcciones: Object.fromEntries(CAMINOS.map((c) => [c, { sesgoLog, anchoLog, casos: 100 }])),
  };
  return prepararModelo(m);
}
const estimar = (crudo: CrudoPorFuente, mas: Partial<Parameters<typeof estimarElIngresoTotal>[0]> = {}) =>
  estimarElIngresoTotal({ crudo, identificacion: CEDULA, fecha: FECHA, corteIess: CORTE, modeloSinEquifax: modelo(1), ...mas });

Deno.test("toda persona consultada lleva una estimación, y la confianza dice cuánto se sabe de ella", () => {
  const casos: Array<[CrudoPorFuente, string, string]> = [
    [persona({ basesInternas: sueldo }), "alta", "1 dependiente"],
    [persona({ basesInternas: sueldo, contribuyente: rucActivo }), "media", "2 dependiente con RUC"],
    [persona({ contribuyente: rucActivo }), "media", "3 independiente"],
    [persona({ jubilados: ok({ trabajos: [{ nombre: "x" }] }) }), "media", "5 sin sueldo ni RUC"],
    [persona({ buroCreditoSuper: ok({ datosSuper: [{ riesgo: "T", saldoVigente: 3000 }] }) }), "media", "5 sin sueldo ni RUC"],
    [persona({ vehiculos: ok({ personaVehiculo: [{ anioModelo: 2015, fechaCompraRegistro: "2015-01-10" }] }) }), "media", "5 sin sueldo ni RUC"],
    [persona(), "baja", "5 sin sueldo ni RUC"],
  ];
  for (const [crudo, confianza, camino] of casos) {
    const { estimado } = estimar(crudo);
    assertEquals([estimado?.confianza, estimado?.camino], [confianza, camino]);
    assert(estimado!.desde <= estimado!.total && estimado!.total <= estimado!.hasta);
  }
});

Deno.test("sin la edad, los aportes o el RUC falta la consulta: no se estima, y se dice qué faltó", () => {
  assertEquals(estimar(persona({ general: { status: "error" } })), { estimado: null, falta: ["general"] });
  assertEquals(estimar(persona({ general: ok({ personaNatural: {} }) })), { estimado: null, falta: ["general"] });
  assertEquals(faltaParaElIngresoTotal(persona({ basesInternas: { status: "error" }, contribuyente: { status: "error" } })), ["basesInternas", "contribuyente"]);
  // «No tiene RUC» es una respuesta.
  assertEquals(faltaParaElIngresoTotal(persona()), []);
});

Deno.test("el total nunca queda por debajo del sueldo que ya le pagan, tampoco con la corrección", () => {
  const alto = persona({ basesInternas: ok({ tiess: [aporte(2026, 8, 4820)] }) });
  const { estimado } = estimar(alto, { modeloSinEquifax: modelo(1, -0.1, 0.03) });
  assertEquals(estimado!.total, Math.round(4820 * 0.9055));
  assert(estimado!.desde < estimado!.total && estimado!.hasta >= estimado!.total);
  // Sin un sueldo que lo sostenga, la corrección se aplica entera.
  assertEquals(estimar(persona(), { modeloSinEquifax: modelo(1, -0.1) }).estimado!.total, Math.round(1500 * Math.exp(-0.1)));
});

Deno.test("un sueldo de 2027 no baja al volver a dólares, y los anteriores siguen como antes", () => {
  const neto = (anio: number, salario: number, fecha: string) =>
    variablesDelIngresoTotal(persona({ basesInternas: ok({ tiess: [aporte(anio, 2, salario)] }) }), CEDULA, fecha, `${anio}-02`)!;
  const de2027 = neto(2027, 1000, "2027-03-15");
  assertEquals(de2027.variables.sal_ult, 2);
  assertEquals(Math.round(de2027.sueldoNeto! * 100) / 100, 905.5);
  assertEquals(Math.round(neto(2026, 1000, "2026-03-15").sueldoNeto! * 100) / 100, 905.5);
  // Uno de 2025 se sigue llevando al salario básico de 2026, como en el entrenamiento.
  assertEquals(Math.round(neto(2025, 470, "2025-03-15").sueldoNeto! * 100) / 100, Math.round(482 * 0.9055 * 100) / 100);
});

Deno.test("los meses sin aporte se cuentan contra lo que el IESS ya informó, no contra el calendario", () => {
  const v = (corte: string | null) => variablesDelIngresoTotal(persona({ basesInternas: sueldo }), CEDULA, FECHA, corte)!.variables;
  assertEquals(v(CORTE).sal_hace, 1);
  assertEquals(v(null).sal_hace, 2);
  assertEquals(v("2026-12").sal_hace, 2); // un corte posterior a la consulta no la adelanta
});

Deno.test("el aporte propio no es un sueldo, y el vehículo recién comprado no es un bien", () => {
  const propio = ok({ tiess: [aporte(2026, 8, 964, { rucEmp: `${CEDULA}001` }), aporte(2026, 8, 482, { tipEmp: "33-VOLUNTARIA" })] });
  const v = variablesDelIngresoTotal(persona({ basesInternas: propio, vehiculos: ok({ personaVehiculo: [{ anioModelo: 2026, fechaCompraRegistro: "2026-09-20" }] }) }), CEDULA, FECHA, CORTE)!;
  assertEquals([v.variables.sueldo_vigente, v.variables.sal_n, v.variables.propio_n, v.variables.propio_ult, v.variables.veh], [0, 0, 1, 3, 0]);
});

Deno.test("las fechas del crudo vienen en cuatro formatos", () => {
  const dia = Date.UTC(2020, 2, 5);
  for (const s of ["2020-03-05", "2020/03/05", "05/03/2020", "05-03-2020"]) assertEquals(fechaDelCrudo(s), dia, s);
  for (const s of [null, undefined, "", "sin dato"]) assertEquals(fechaDelCrudo(s), null);
});

Deno.test("una consulta de Equifax sin ningún dato de deudas no cambia de modelo", () => {
  assert(Object.values(variablesDelBuroDeEquifax({}, "2026-10-01")).every((v) => v === null));
  const { estimado } = estimar(persona(), { equifax: { respuestaCruda: {}, consultadoEl: "2026-10-01T12:00:00Z", modelo: modelo(2) } });
  assertEquals([estimado!.conEquifax, estimado!.total], [false, 1500]);
});

Deno.test("un modelo que pide una variable que nadie arma se niega, y uno sin correcciones también", () => {
  assertThrows(() => estimar(persona(), { modeloSinEquifax: modelo(1, 0, 0, ["edad", "sexo"]) }), Error, "sexo");
  assertThrows(() => estimar(persona(), { modeloSinEquifax: { ...modelo(1), correcciones: null } }), Error, "corrección");
});

Deno.test("una falla de la base no llega a la consulta ni al análisis", async () => {
  const caida = { from: () => { throw new Error("base caída"); } };
  const anterior = console.error;
  console.error = () => {};
  try {
    assertEquals(await estimarYGuardarElIngresoTotal(caida, { clientId: "a", clientProfileId: "b", cedula: CEDULA, raw: {}, capturadoEl: "2026-10-15T12:00:00Z", corteIess: CORTE }), null);
  } finally {
    console.error = anterior;
  }
});

Deno.test("al entrar una consulta de Equifax se estima de nuevo el último perfil, y nada de eso puede romper la consulta pagada", async () => {
  const pedidos: string[] = [];
  const base = (perfil: unknown) => {
    const q = { select: () => q, eq: (c: string, v: string) => (pedidos.push(`${c}=${v}`), q), order: (c: string, o: { ascending: boolean }) => (pedidos.push(`${c} ${o.ascending ? "asc" : "desc"}`), q), limit: () => q, maybeSingle: () => Promise.resolve({ data: perfil, error: null }) };
    return { from: (t: string) => (pedidos.push(t), q), storage: { from: () => ({ download: (ruta: string) => (pedidos.push(ruta), Promise.resolve({ data: null, error: { message: "caído" } })) }) } };
  };
  const uno = { id: "a", cedula: CEDULA };
  assertEquals(await reestimarElIngresoTotalConEquifax(base(null), uno), null);
  assertEquals(pedidos, ["client_profiles", "client_id=a", "created_at desc"]);
  assertEquals(await reestimarElIngresoTotalConEquifax(base({ id: "b", crudo_ruta: null }), uno), null);
  const anterior = console.error;
  console.error = () => {};
  try {
    assertEquals(await reestimarElIngresoTotalConEquifax(base({ id: "b", crudo_ruta: "a/b.json.gz" }), uno), null);
    assertEquals(pedidos.at(-1), "a/b.json.gz");
  } finally {
    console.error = anterior;
  }
});
