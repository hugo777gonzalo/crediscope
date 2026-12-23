// El adicional del dependiente con RUC activo como peldaño 4 compuesto (docs/propuesta-adicional-del-dependiente.md, 9; sesión 2 de 9.2).
// Con modelos chicos inventados de adicional-v1 (con buró) y adicional-v1-sin-buro: los de verdad viven fuera de git. Perfiles y respuesta de
// Equifax inventados: el repositorio es público.
//
// deno test --allow-env supabase/functions/

import { assert, assertEquals, assertFalse, assertThrows } from "jsr:@std/assert@1";
import { datosDeCapacidad, evaluarEscalera } from "./capacidad-de-pago.ts";
import { respuestaDePrueba } from "./equifax-respuesta-de-prueba.ts";
import { armarIngresoDelPerfil, esPeldanoCompuesto, type IngresoDelPerfil } from "./escalera-del-ingreso.ts";
import {
  armarEstimacion,
  decidirEstimacion,
  type ModeloVigente,
  type OpcionesDeLaDecision,
  queHacerConElAdicional,
  type RespuestaDeEstimacion,
} from "./estimacion-de-ingreso.ts";
import { plantillaCompleta } from "./estandar/configurar-estandar.ts";
import { aplicarCambios } from "./estandar/cambios.ts";
import { PLANTILLA_BASE } from "./estandar/plantillas.ts";
import { validarEstandar } from "./estandar/validar-estandar.ts";
import { FORMATO_DE_ARBOLES, type ModeloExportado, prepararModelo } from "./predictor-ingresos.ts";
import {
  VARIABLES_CATEGORICAS,
  VARIABLES_DEL_ADICIONAL_CON_BURO,
  VARIABLES_DEL_ADICIONAL_SIN_BURO,
  VARIABLES_DEL_SRI_DE_EQUIFAX,
  vectorDelAdicionalConBuro,
} from "./variables-de-ingreso.ts";

// deno-lint-ignore no-explicit-any
type Perfil = Record<string, any>;

const NIVELES = [0.05, 0.10, 0.15, 0.20, 0.30, 0.40, 0.50, 0.60, 0.70, 0.80, 0.90, 0.95];
const CONSULTA = "2026-10-15T17:00:00Z";
const AHORA = new Date("2026-10-30T12:00:00Z");
const ID = "11111111-1111-4111-8111-111111111111";
const CONDICIONES = { monto: 3500, plazoMeses: 36, tasaNominalAnualPorcentaje: 15 };
// Sueldo bruto de 1.000: el neto del peldaño 1 es 1.000 menos el 9,45% del aporte personal.
const NETO = 905.5;

// Una hoja por cuantil: el mínimo (cuantil 0,10) es `base`, con lo que entre. Las variables, las que se digan.
function vigenteDelAdicional(
  base: number,
  o: { nivel?: 1 | 2; variables?: readonly string[]; tipo?: ModeloVigente["tipo"]; version?: string } = {},
): ModeloVigente {
  const nivel = o.nivel ?? 1;
  const variables = o.variables ?? (nivel === 1 ? VARIABLES_DEL_ADICIONAL_SIN_BURO : VARIABLES_DEL_ADICIONAL_CON_BURO);
  const categoricas = new Set<string>(VARIABLES_CATEGORICAS);
  const archivo: ModeloExportado = {
    formato: FORMATO_DE_ARBOLES, version: o.version ?? (nivel === 1 ? "adicional-prueba-sin-buro" : "adicional-prueba"), nivel,
    entrenado_el: "2026-11-29", cuantiles: NIVELES, arboles_por_cuantil: 1,
    variables: variables.map((nombre) => (categoricas.has(nombre) ? { nombre, tipo: "categorica" as const, categorias: ["A", "B"] } : { nombre, tipo: "numerica" as const })),
    arboles: NIVELES.map((_, k) => -1 - k),
    nodos: { variable: [], umbral: [], categorica: [], falta: [], falta_izquierda: [], izquierda: [], derecha: [] },
    conjuntos: [],
    hojas: NIVELES.map((_, k) => base * (1 + 0.1 * (k - 1))).map(Math.log),
  };
  return { id: "33333333-3333-4333-8333-333333333333", poblacion: "dependientes con RUC activo", calibracion: null, modelo: prepararModelo(archivo), tipo: "tipo" in o ? o.tipo : "adicional" };
}

const sueldo = (monto: number) => ({ evidencia: "reportada_por_tercero", naturaleza: "privado", montoMensualReportado: monto, vigenteAlCorte: true });
const aportePropio = (monto: number) => ({ evidencia: "autodeclarada_sobre_minimo", naturaleza: "cuenta_propia", montoMensualReportado: monto, vigenteAlCorte: true });

function perfil(o: { ruc?: boolean; fuentes?: Array<Record<string, unknown>>; cuotaCoop?: number; segmento?: string } = {}): Perfil {
  const cuotaCoop = o.cuotaCoop ?? 0;
  return {
    cedula: "0000000001",
    identidad: { nombreCompleto: "PERSONA INVENTADA", edad: 38, genero: "MASCULINO" },
    laboral: { tieneRucActivo: o.ruc ?? true, obligadoALlevarContabilidadRuc: false, estadoActividadEconomica: "activa_sin_interrupciones", fechaInicioActividadesRuc: "2019-06-01" },
    comportamientoBancario: {
      saldoTotalVigente: 0, saldoEnMoraBuroCredito: 0, saldoNoDevengaIntereses: 0, deudaEnAtraso: 0, operacionesEnAtrasoSinMonto: 0, tieneOperacionCastigada: false,
      tieneOperacionConDemanda: false, totalDeudaRetail: 0, diasMoraMaximaRetail: 0, valorVencidoRetail: 0, tieneCreditoIessBiess: false, diasMoraCreditoIessBiess: 0,
    },
    comportamientoCooperativas: { numeroOperaciones: cuotaCoop > 0 ? 1 : 0, diasMoraMaxima: 0, saldoEnMora: 0, tieneOperacionConDemanda: false, tieneOperacionCastigada: false, cuotaMensualTotal: cuotaCoop },
    riesgoJudicialCivil: {},
    fuentesIngreso: { segmento: o.segmento ?? "dependiente_privado", corteIessUsado: "2026-08", fuentes: o.fuentes ?? [sueldo(1000)], detalle: { impuestoRentaPorAnio: [] } },
    metaConsulta: { fuentesConDatos: ["contribuyente"], fuentesSinDatos: [], fuentesNoMedidas: [] },
  };
}

const CON_ADICIONAL: OpcionesDeLaDecision = { conAdicional: true };
const CON_BURO: OpcionesDeLaDecision = { conAdicional: true, conConsultaDeEquifax: true };

function estimar(p: Perfil, o: { decision?: OpcionesDeLaDecision; vigente?: ModeloVigente | null; equifax?: boolean; estado?: Record<string, string> } = {}) {
  return armarEstimacion({
    id: ID, perfil: p, decision: decidirEstimacion(p, o.estado, o.decision ?? CON_ADICIONAL), consultadoEl: CONSULTA, ahora: AHORA,
    vigente: o.vigente !== undefined ? o.vigente : vigenteDelAdicional(300),
    equifax: o.equifax ? { respuestaCruda: respuestaDePrueba(), consultadoEl: CONSULTA } : null,
  });
}

function escalera(p: Perfil, estimacion: RespuestaDeEstimacion | undefined, extra: Partial<Parameters<typeof evaluarEscalera>[0]> = {}) {
  const datos = datosDeCapacidad(p, null);
  const ingreso = armarIngresoDelPerfil(p, datos, { estimacion });
  return { ingreso, resultado: evaluarEscalera({ datos, ingreso, condiciones: CONDICIONES, ...extra }) };
}

const peldano4 = (i: IngresoDelPerfil) => i.peldanos[3];

// ---------------------------------------------------------------- decidirEstimacion()

Deno.test("decidirEstimacion(): sin pedir el adicional, el dependiente con RUC sigue con lo verificado y nada más", () => {
  const d = decidirEstimacion(perfil());
  assertEquals(d, { nivel: 0, motivo: "ingreso_verificado", verificado: d.verificado });
  assertFalse("adicional" in d);
});

Deno.test("decidirEstimacion(): el dependiente con sueldo y RUC activo pide el adicional, con buró si tiene una consulta de Equifax", () => {
  const sin = decidirEstimacion(perfil(), null, CON_ADICIONAL);
  assertEquals([sin.nivel, sin.motivo, sin.verificado?.ingresoNeto], [0, "ingreso_verificado", NETO]);
  assertEquals(sin.adicional, { estima: true, modelo: "sin_buro" });
  assertEquals(decidirEstimacion(perfil(), null, CON_BURO).adicional, { estima: true, modelo: "con_buro" });
  // Los públicos también: son dependientes con sueldo.
  assertEquals(decidirEstimacion(perfil({ segmento: "publico" }), null, CON_ADICIONAL).adicional, { estima: true, modelo: "sin_buro" });
});

Deno.test("decidirEstimacion(): sin RUC activo no hay adicional, aunque el aporte propio lo haga «con ingreso extra»", () => {
  assertFalse("adicional" in decidirEstimacion(perfil({ ruc: false }), null, CON_ADICIONAL));
  assertFalse("adicional" in decidirEstimacion(perfil({ ruc: false, fuentes: [sueldo(1000), aportePropio(482)] }), null, CON_ADICIONAL));
  // Sin sueldo verificado (el peldaño 1 sin monto) tampoco: no hay a qué sumarle.
  const sinMonto = decidirEstimacion(perfil({ fuentes: [] }), null, CON_ADICIONAL);
  assertEquals([sinMonto.motivo, "adicional" in sinMonto], ["dependiente_sin_monto", false]);
  // Un independiente sigue con el nivel 1, con o sin el pedido.
  assertEquals(decidirEstimacion(perfil({ segmento: "independiente", fuentes: [] }), null, CON_ADICIONAL), { nivel: 1, motivo: null, verificado: null });
});

Deno.test("decidirEstimacion(): el freno de la consulta incompleta sigue igual", () => {
  const sinAportes = decidirEstimacion(perfil(), { general: "ok", basesInternas: "error", contribuyente: "ok" }, CON_ADICIONAL);
  assertEquals(sinAportes, { nivel: null, motivo: "consulta_incompleta", verificado: null });
  // Sin la identidad o el RUC lo verificado se entrega igual, pero el adicional no se estima: son entradas del modelo.
  for (const caida of ["general", "contribuyente"]) {
    const d = decidirEstimacion(perfil(), { general: "ok", basesInternas: "ok", contribuyente: "ok", [caida]: "error" }, CON_ADICIONAL);
    assertEquals([d.nivel, d.motivo, d.verificado?.ingresoNeto], [0, "ingreso_verificado", NETO]);
    assertEquals(d.adicional, { estima: false, motivo: "consulta_incompleta" });
  }
  const { respuesta, fila } = estimar(perfil(), { estado: { general: "error", basesInternas: "ok", contribuyente: "ok" } });
  assertEquals([respuesta.adicional, fila], [{ aplica: false, motivo: "consulta_incompleta" }, null]);
  assert(respuesta.calidad.avisos.some((a) => a.includes("ingreso adicional no se estima")));
});

Deno.test("queHacerConElAdicional(): sin su modelo vigente la respuesta es la de antes; activarlo es publicarlo (paso 2 de marco-v37)", () => {
  const ninguno = new Set<number>(), sinBuro = new Set([1]), conBuro = new Set([2]), los2 = new Set([1, 2]);
  const sin = decidirEstimacion(perfil(), null, CON_ADICIONAL).adicional;
  const con = decidirEstimacion(perfil(), null, CON_BURO).adicional;
  const incompleta = decidirEstimacion(perfil(), { general: "error", basesInternas: "ok", contribuyente: "ok" }, CON_ADICIONAL).adicional;
  // Hoy, con los dos publicados como candidatos: nada cambia para nadie, tampoco el aviso de la consulta incompleta.
  assertEquals([sin, con, incompleta].map((a) => queHacerConElAdicional(a, ninguno)), ["quitar", "quitar", "quitar"]);
  // Con los dos vigentes, cada uno con el suyo.
  assertEquals([sin, con, incompleta].map((a) => queHacerConElAdicional(a, los2)), ["estimar", "estimar", "avisar"]);
  // Con sólo uno vigente, quien necesita el otro sigue como antes: nunca se evalúa con el modelo del otro nivel.
  assertEquals([queHacerConElAdicional(sin, conBuro), queHacerConElAdicional(con, sinBuro)], ["quitar", "quitar"]);
  assertEquals([queHacerConElAdicional(sin, sinBuro), queHacerConElAdicional(con, conBuro)], ["estimar", "estimar"]);
  // Sin el pedido (un independiente, o un dependiente sin RUC) no hay nada que decidir.
  assertEquals(queHacerConElAdicional(decidirEstimacion(perfil({ ruc: false }), null, CON_ADICIONAL).adicional, los2), null);
});

// ---------------------------------------------------------------- armarEstimacion()

Deno.test("armarEstimacion(): el adicional sin buró da su mínimo, qué modelo lo dio y una fila sin identificadores", () => {
  const { respuesta, fila } = estimar(perfil());
  assertEquals(respuesta.estimado, { aplica: false, motivo: "ingreso_verificado" }, "el ingreso total no se estima: manda lo verificado");
  assertEquals([respuesta.nivel, respuesta.version, respuesta.verificado?.ingresoNeto], [0, "adicional-prueba-sin-buro", NETO]);
  assert(respuesta.adicional?.aplica);
  if (!respuesta.adicional?.aplica) return;
  assertEquals(respuesta.adicional.modelo, "sin_buro");
  assertEquals(respuesta.adicional.minimoCertificado, { seguridad: 0.9, monto: 300, limiteDeMedioSbuAplicado: false });
  assertEquals(respuesta.adicional.sueldoDeEntrada, NETO);
  assertEquals(respuesta.adicional.avisos, ["estimado", "sin_verificar"]);
  assert(fila);
  assertEquals([fila.nivel, fila.modelo_id, fila.minimo_90], [1, "33333333-3333-4333-8333-333333333333", 300]);
  assertEquals(fila.variables.sueldo, NETO);
  assertEquals([fila.variables.edad, fila.variables.genero, fila.variables.sri_ruc, fila.variables.sri_estado], [38, "MASCULINO", 1, "ACTIVO"]);
  // Las 9 de adicional-v1-sin-buro (propuesta, 10.4): sin la clase ni el CIIU, que sin buró pedirían el catastro del SRI.
  assertEquals(Object.keys(fila.variables).sort(), ["anio_mes", "edad", "genero", "sri_antig", "sri_estado", "sri_obligado", "sri_ruc", "sri_susp", "sueldo"]);
  for (const k of VARIABLES_DEL_SRI_DE_EQUIFAX) assertFalse(k in fila.variables);
  const texto = JSON.stringify(fila);
  assertFalse(texto.includes("0000000001") || texto.includes("PERSONA INVENTADA"), "la fila no lleva cédula ni nombre");
});

Deno.test("armarEstimacion(): el mínimo del adicional no se sube a medio salario básico (es una parte del ingreso)", () => {
  const { respuesta } = estimar(perfil(), { vigente: vigenteDelAdicional(150) });
  assert(respuesta.adicional?.aplica);
  if (respuesta.adicional?.aplica) assertEquals(respuesta.adicional.minimoCertificado, { seguridad: 0.9, monto: 150, limiteDeMedioSbuAplicado: false });
});

Deno.test("armarEstimacion(): un modelo sin buró que pida la clase y el CIIU no se evalúa (el vector no los arma)", () => {
  const conClase = [...VARIABLES_DEL_ADICIONAL_SIN_BURO, ...VARIABLES_DEL_SRI_DE_EQUIFAX];
  assertThrows(() => estimar(perfil(), { vigente: vigenteDelAdicional(300, { variables: conClase }) }), Error, "pide sri_clase, sri_ciiu_secc, sri_ciiu_div");
});

Deno.test("armarEstimacion(): el adicional con buró lee la respuesta cruda de Equifax y la carga de cuotas sobre el sueldo", () => {
  const { respuesta, fila } = estimar(perfil(), { decision: CON_BURO, vigente: vigenteDelAdicional(320, { nivel: 2 }), equifax: true });
  assert(respuesta.adicional?.aplica);
  if (respuesta.adicional?.aplica) assertEquals([respuesta.adicional.modelo, respuesta.adicional.minimoCertificado.monto], ["con_buro", 320]);
  assertEquals(fila!.nivel, 2);
  assertEquals(Object.keys(fila!.variables).sort(), [...VARIABLES_DEL_ADICIONAL_CON_BURO].sort());
  const v = vectorDelAdicionalConBuro(perfil() as never, NETO, respuestaDePrueba(), { ahora: CONSULTA, consultadoEl: CONSULTA });
  assertEquals(fila!.variables, v.variables);
  assert(typeof v.variables.cuota_fin === "number", "la respuesta de prueba trae la cuota financiera");
  assertEquals(v.variables.carga_cuotas, (v.variables.cuota_fin as number) / NETO);
  // El nivel 2 no se arrastra entero: sin el estado civil, la zona ni el IESS, que el adicional no entrenó.
  for (const k of ["estado_civil", "prov_dom", "aporte", "meses_aporte"]) assertFalse(k in v.variables);
});

Deno.test("la cifra de ingreso de Equifax nunca es entrada del adicional", () => {
  // Las prohibidas de comun.py (PROHIBIDAS): el predictor de Equifax, lo validado y lo verificado con su nombre de AWS.
  const prohibida = /^(activo_|egreso_|pasivo_|incumplimiento_|pred$|ind_ingreso|resp$|med_|tot|unver|ver_|income)/;
  for (const k of [...VARIABLES_DEL_ADICIONAL_SIN_BURO, ...VARIABLES_DEL_ADICIONAL_CON_BURO]) assertFalse(prohibida.test(k), k);
});

Deno.test("armarEstimacion(): se niega a evaluar el adicional con un modelo que no es el suyo", () => {
  assertThrows(() => estimar(perfil(), { vigente: vigenteDelAdicional(300, { tipo: "ingreso" }) }), Error, "del tipo «adicional»");
  assertThrows(() => estimar(perfil(), { vigente: vigenteDelAdicional(300, { tipo: undefined }) }), Error, "del tipo «adicional»");
  assertThrows(() => estimar(perfil(), { vigente: vigenteDelAdicional(300, { nivel: 2 }) }), Error, "es del nivel 1");
  assertThrows(() => estimar(perfil(), { decision: CON_BURO, vigente: vigenteDelAdicional(300, { nivel: 2 }) }), Error, "respuesta cruda");
  assertThrows(() => estimar(perfil(), { vigente: null }), Error, "su modelo vigente");
  // Una variable que el modelo espera y el vector no arma, o al revés.
  assertThrows(() => estimar(perfil(), { vigente: vigenteDelAdicional(300, { variables: [...VARIABLES_DEL_ADICIONAL_SIN_BURO, "carga_cuotas"] }) }), Error, "pide carga_cuotas");
  assertThrows(() => estimar(perfil(), { vigente: vigenteDelAdicional(300, { variables: VARIABLES_DEL_ADICIONAL_SIN_BURO.filter((k) => k !== "sueldo") }) }), Error, "no conoce sueldo");
});

Deno.test("el nivel 1 se niega a evaluar con un modelo del adicional", () => {
  const p = perfil({ segmento: "independiente", fuentes: [] });
  assertThrows(() => armarEstimacion({ id: ID, perfil: p, decision: decidirEstimacion(p), consultadoEl: CONSULTA, ahora: AHORA, vigente: vigenteDelAdicional(300) }), Error, "modelo del ingreso");
});

// ---------------------------------------------------------------- armarIngresoDelPerfil(): el 4 compuesto

Deno.test("el 4 compuesto: el sueldo neto verificado y el adicional, como dos componentes de una lectura del total", () => {
  const { respuesta } = estimar(perfil());
  const { ingreso } = escalera(perfil(), respuesta);
  const [p1, p4] = [ingreso.peldanos[0], peldano4(ingreso)];
  assertEquals(ingreso.tipoDePersona, "dependiente_con_ingreso_extra");
  // El 1 no cambia: sigue siendo el sueldo solo.
  assertEquals([p1.estado, p1.ingresoNeto], ["con_monto", NETO]);
  assertEquals([p4.estado, p4.esCota, p4.montoMensual, p4.ingresoNeto], ["con_monto", true, NETO + 300, NETO + 300]);
  assert(esPeldanoCompuesto(p4));
  assertEquals(p4.componentes.map((c) => [c.clave, c.montoMensual, c.creaEspacio, c.avisos]), [
    ["sueldo_iess", NETO, true, []],
    ["adicional_estimado", 300, true, ["estimado", "sin_verificar"]],
  ]);
  assertEquals(p4.componentes[1].regla, "minimo_del_adicional_al_90/sin_buro");
  // Sin central: la mediana del adicional es la de quien sí lo tiene.
  assertEquals(ingreso.estimacionCentral, null);
});

Deno.test("el 4 compuesto: el adicional que no se estimó por la consulta incompleta queda «no medido»", () => {
  const { respuesta } = estimar(perfil(), { estado: { general: "ok", basesInternas: "ok", contribuyente: "error" } });
  const p4 = peldano4(escalera(perfil(), respuesta).ingreso);
  assertEquals([p4.estado, p4.motivo, p4.componentes], ["no_medido", "adicional_consulta_incompleta", []]);
});

Deno.test("un dependiente sin RUC no cambia: el 4 sigue «no aplica» y la escalera da lo mismo", () => {
  const p = perfil({ ruc: false, cuotaCoop: 280 });
  const sinPedir = estimar(p, { decision: {} }).respuesta;
  const pidiendo = estimar(p).respuesta;
  assertEquals(pidiendo, sinPedir);
  const a = escalera(p, sinPedir);
  const b = escalera(p, pidiendo);
  assertEquals(b, a);
  assertEquals([peldano4(b.ingreso).estado, peldano4(b.ingreso).motivo], ["no_aplica", "ingreso_verificado"]);
});

// ---------------------------------------------------------------- evaluarEscalera(): la fracción sólo del adicional

Deno.test("con el sueldo que ya alcanza nada cambia: sostiene el 1", () => {
  const p = perfil(); // sin cuotas: el neto de 905,50 alcanza para una cuota de unos 125
  const sin = escalera(p, estimar(p, { decision: {} }).respuesta).resultado;
  const con = escalera(p, estimar(p).respuesta).resultado;
  assertEquals(con.ingreso.sostieneElCalculo, sin.ingreso.sostieneElCalculo);
  assertEquals([con.veredicto, con.ingreso.sostieneElCalculo?.numero], [sin.veredicto, 1]);
  assertEquals(con.ingreso.oferta, sin.ingreso.oferta);
  assertEquals(con.ingreso.explicacion, sin.ingreso.explicacion);
});

Deno.test("la fracción del estándar se aplica sólo al adicional: el sueldo cuenta entero", () => {
  const p = perfil({ cuotaCoop: 280 });
  const est = estimar(p).respuesta;
  for (const [fraccion, esperado] of [[0.75, NETO + 225], [0.5, NETO + 150], [1, NETO + 300], [0.33, NETO + 99]] as const) {
    const fila4 = escalera(p, est, { fracciones: { adicional_del_dependiente: fraccion } }).resultado.ingreso.escalera.find((c) => c.numero === 4)!;
    assertEquals([fila4.fraccionAceptada, fila4.ingresoAceptado], [fraccion, esperado]);
    assertEquals(fila4.componentes, [
      { clave: "sueldo_iess", montoMensual: NETO, fraccionAceptada: 1, ingresoAceptado: NETO },
      { clave: "adicional_estimado", montoMensual: 300, fraccionAceptada: fraccion, ingresoAceptado: esperado - NETO },
    ]);
  }
  // La fracción del mínimo del independiente no lo toca: en 0 o en 1, el 4 compuesto da lo mismo.
  const conMinimo = escalera(p, est, { fracciones: { minimo_certificado: 1 } }).resultado.ingreso.escalera.find((c) => c.numero === 4)!;
  assertEquals(conMinimo.ingresoAceptado, NETO + 225);
});

Deno.test("el 4 compuesto sostiene sólo cuando el 1 no alcanza", () => {
  // Una cuota de cooperativa de 280 y la nueva de unos 125 pasan el 40% del neto (362,20): el sueldo solo no alcanza.
  const p = perfil({ cuotaCoop: 280 });
  const est = estimar(p).respuesta;
  const r = escalera(p, est).resultado;
  const fila1 = r.ingreso.escalera.find((c) => c.numero === 1)!;
  assertEquals(fila1.veredicto, "no_alcanza");
  assertEquals(r.ingreso.sostieneElCalculo?.numero, 4);
  assertEquals(r.ingreso.sostieneElCalculo?.ingresoAceptado, NETO + 225);
  // Las cifras de cada parte van en los componentes del peldaño, no en la frase (V8).
  assertEquals(r.ingreso.explicacion, "Alcanza con el sueldo reportado al IESS y un ingreso adicional estimado (sin verificar).");
  // Con la fracción en 0 el 4 no sostiene: el veredicto es el del sueldo solo.
  const cero = escalera(p, est, { fracciones: { adicional_del_dependiente: 0 } }).resultado;
  const sinAdicional = escalera(p, estimar(p, { decision: {} }).respuesta).resultado;
  assertEquals([cero.veredicto, cero.ingreso.sostieneElCalculo], [sinAdicional.veredicto, null]);
  assertEquals(cero.ingreso.escalera.find((c) => c.numero === 4)?.veredicto, "no_sostiene");
});

Deno.test("las tres plantillas: Conservadora 50%, Base 75% y Optimista 100% del adicional", () => {
  // Con 300 de cooperativa el sueldo solo no alcanza ni con el 45% de la Optimista (407,47 contra unos 425).
  const p = perfil({ cuotaCoop: 300 });
  const est = estimar(p).respuesta;
  const resultado = (n: "conservadora" | "base" | "optimista") => escalera(p, est, { estandar: plantillaCompleta(n) }).resultado;
  const [c, b, o] = [resultado("conservadora"), resultado("base"), resultado("optimista")];
  assertEquals([c, b, o].map((r) => r.ingreso.escalera.find((x) => x.numero === 4)?.ingresoAceptado), [NETO + 150, NETO + 225, NETO + 300]);
  // Con la carga de cada una (35%, 40% y 45%): la Conservadora no llega; la Base y la Optimista sí, con el 4.
  for (const r of [c, b, o]) assertEquals(r.ingreso.escalera.find((x) => x.numero === 1)?.veredicto, "no_alcanza");
  assertEquals(c.ingreso.sostieneElCalculo, null);
  assertEquals([b.ingreso.sostieneElCalculo?.numero, o.ingreso.sostieneElCalculo?.numero], [4, 4]);
  // Sin estándar, las constantes de siempre son las de la Base.
  assertEquals(escalera(p, est).resultado, b);
});

Deno.test("invariante: nunca se suma entre peldaños", () => {
  for (const bruto of [600, 1000, 1800]) {
    for (const cuotaCoop of [0, 150, 280, 500]) {
      for (const base of [80, 300, 700]) {
        for (const fraccion of [0, 0.5, 0.75, 1]) {
          const p = perfil({ fuentes: [sueldo(bruto)], cuotaCoop });
          const est = estimar(p, { vigente: vigenteDelAdicional(base) }).respuesta;
          const { ingreso, resultado } = escalera(p, est, { fracciones: { adicional_del_dependiente: fraccion } });
          const neto = ingreso.peldanos[0].ingresoNeto as number;
          // El 1 es el sueldo solo; el 4, el sueldo más el adicional aceptado, y nada más: ni el 3 ni el 1 otra vez.
          const filas = resultado.ingreso.escalera.filter((x) => !x.hipotetico);
          assertEquals(filas.find((x) => x.numero === 1)?.ingresoAceptado, neto);
          const fila4 = filas.find((x) => x.numero === 4)!;
          assertEquals(Math.round(fila4.ingresoAceptado! * 100), Math.round(neto * 100) + Math.round(base * 100 * fraccion));
          // Lo que sostiene es el ingreso de UN peldaño, nunca una combinación.
          const s = resultado.ingreso.sostieneElCalculo;
          if (s) assertEquals(s.ingresoAceptado, filas.find((x) => x.numero === s.numero)?.ingresoAceptado);
          // Y si el 1 alcanza, sostiene el 1.
          if (["alcanza", "justo"].includes(filas.find((x) => x.numero === 1)!.veredicto)) assertEquals(s?.numero, 1);
        }
      }
    }
  }
});

// ---------------------------------------------------------------- el estándar

Deno.test("el estándar: la fracción del adicional va de 0 a 1, sin y con buró, y no se puede omitir", () => {
  const conFraccion = (f: unknown, conBuro = false) => validarEstandar(aplicarCambios(PLANTILLA_BASE, { conBuroDeLaInstitucion: conBuro, ingreso: { aceptadoDelAdicionalDelDependiente: f } } as never));
  for (const f of [0, 0.5, 0.75, 1]) {
    assert(conFraccion(f).ok, `sin buró, ${f}`);
    assert(conFraccion(f, true).ok, `con buró, ${f}`);
  }
  for (const f of [-0.1, 1.2, "0,75", null]) assertFalse(conFraccion(f).ok, String(f));
  const porcentaje = conFraccion(75);
  assert(!porcentaje.ok && porcentaje.errores.some((e) => e.includes("¿quiso decir 0,75?")));
  const { aceptadoDelAdicionalDelDependiente: _f, ...sinLaClave } = PLANTILLA_BASE.ingreso;
  const r = validarEstandar({ ...PLANTILLA_BASE, ingreso: sinLaClave });
  assert(!r.ok && r.errores.some((e) => e.includes("aceptadoDelAdicionalDelDependiente")));
});
