// La salida base del estándar (paso 3 del plan de marco-v37): la matriz casilla por casilla, los límites, la celda, la dependencia
// de una cuota estimada, la Aprobación Directa y el margen de la IA. Personas inventadas: el repositorio es público.
//
// deno test --allow-env --allow-read=supabase/functions supabase/functions/_shared/estandar/

import { assert, assertEquals } from "jsr:@std/assert@1";
import { FUENTES } from "../calidad-de-la-consulta.ts";
import type { DatosDeCapacidad, ObligacionMensual } from "../capacidad-de-pago.ts";
import type { EntradaDeRiesgo, OperacionDeRiesgo } from "../riesgo/entrada.ts";
import { moraGraveDelBuro } from "../riesgo/mora-del-buro.ts";
import type { HallazgoControlBloqueo } from "../types.ts";
import { configurarEstandar, plantillaCompleta } from "./configurar-estandar.ts";
import { veredictosParaElModelo } from "../veredictos-del-modelo-v37.ts";
import type { NivelDeRiesgo, Salida } from "./estandar.ts";
import { calcularSalidaBase, type EntradaDeLaSalidaBase, ESCALON, profundidadDelHistorial, type SalidaBase } from "./salida-base.ts";

const CONSULTA = "2026-11-22T15:00:00Z";
const TODAS = Object.fromEntries(Object.keys(FUENTES).map((f) => [f, "ok"]));
const de = (nivel: string) => Object.entries(FUENTES).find(([, f]) => f.nivel === nivel)![0];

let n = 0;
const op = (p: Partial<OperacionDeRiesgo> & Pick<OperacionDeRiesgo, "sistema">): OperacionDeRiesgo => ({
  clave: `op-${++n}`, sector: p.sistema === "cooperativas" ? "seps" : p.sistema === "comercial" ? "comercial" : "sbs", rol: "titular", calificacion: null, diasDeMora: null,
  saldoVencido: null, saldoNoDevenga: null, saldoEnDemanda: null, saldoCastigado: null, saldoVigente: null, cuotaMensual: null, saldoTotal: null, fechaDelDato: "2026-11-22", ...p,
});
const alDia = (saldo = 8000, cuotaMensual: number | null = 200) => op({ sistema: "bancos", calificacion: "A1", saldoVigente: saldo, saldoVencido: 0, cuotaMensual });
const banco = (calificacion: string) => op({ sistema: "bancos", calificacion, saldoVigente: 3000, saldoVencido: 0 });

interface Caso {
  sueldo?: number;
  perfil?: Record<string, unknown>;
  declarado?: number;
  operaciones?: OperacionDeRiesgo[];
  riesgo?: Partial<EntradaDeRiesgo>;
  obligaciones?: ObligacionMensual[];
  datos?: Partial<DatosDeCapacidad>;
  monto?: number;
  plazoMeses?: number;
  hallazgos?: HallazgoControlBloqueo[];
  estado?: Record<string, string>;
  estandar?: EntradaDeLaSalidaBase["estandar"];
  extra?: Partial<EntradaDeLaSalidaBase>;
}
const cuota = (montoMensual: number): ObligacionMensual => ({ concepto: "Cooperativas", montoMensual, origen: "Proveedor_Info_1" });
const estimada = (montoMensual: number): ObligacionMensual => ({ concepto: "Bancos (cuota estimada)", montoMensual, origen: "Proveedor_Info_1", estimada: true, metodoDeEstimacion: "factor_saldo" });

function calcular(c: Caso): SalidaBase {
  return calcularSalidaBase({
    estandar: c.estandar ?? plantillaCompleta("base"),
    hallazgos: c.hallazgos ?? [],
    estadoPorFuente: c.estado ?? TODAS,
    diasDeLaConsulta: 3,
    riesgo: {
      fechaDeLaConsulta: CONSULTA, conBuro: false, operaciones: c.operaciones ?? [alDia()], fuentesSinRespuesta: [], demandasDeCobro: [], listaDeMalPagador: false,
      pensionAlimenticia: { enMora: false, deudaUsd: null }, impedimentoParaCargosPublicos: false, rucSuspendidoNoDepurado: false, multasDeTransitoEnSalariosBasicos: 0,
      saldoTotalCooperativas: null, estabilidadMeses: 24, ingresoReportado: { promedioUltimos6: null, promedioUltimos12: null, ingresoMensual: null }, anioDelCorteDelIess: 2026,
      historialMensual: null, bajaDelEndeudamiento12Meses: null, deudaDeLaConsultaAnterior: null, ...c.riesgo,
    },
    capacidad: {
      perfil: c.perfil ?? null,
      datos: {
        ingresos: c.sueldo ? [{ concepto: "Sueldo", montoMensual: c.sueldo, tipo: "sueldo", origen: "IESS" }] : [],
        obligaciones: c.obligaciones ?? [], deudasSinCuota: [], fuenteDeLasCuotas: "proveedor_info_1", corteIess: "2026-08", ...c.datos,
      },
      condiciones: { monto: c.monto ?? 5000, plazoMeses: c.plazoMeses ?? 36, tasaNominalAnualPorcentaje: 15.6 },
      ingresoDeclarado: c.declarado ?? null,
    },
    esCreditoDeReferencia: false,
    diferenciasEntreFuentes: [],
    ...c.extra,
  });
}
const pide = (r: SalidaBase) => r.requisitos.map((x) => x.codigo);

// La cuota de USD 5.000 a 36 meses al 15,6% es cerca de 177. Sin otras cuotas, el sueldo decide el veredicto.
const SUELDOS = { alcanza: 1500, justo: 520, alcanza_con_cambio: 400, sin_medir: 0 };
const OPERACION: Record<NivelDeRiesgo, () => OperacionDeRiesgo[]> = {
  bajo: () => [alDia()],
  con_observaciones: () => [alDia(), banco("A2")],
  deteriorado: () => [alDia(), banco("B1")],
  mal_comportamiento: () => [alDia(), banco("E")],
};
const ESPERADO: Record<NivelDeRiesgo, Record<keyof typeof SUELDOS, Salida>> = {
  bajo: { alcanza: "aprobar", justo: "aprobar", alcanza_con_cambio: "cambio_de_condiciones", sin_medir: "condicionado" },
  con_observaciones: { alcanza: "aprobar", justo: "revisar", alcanza_con_cambio: "cambio_de_condiciones", sin_medir: "condicionado" },
  deteriorado: { alcanza: "condicionado", justo: "revisar", alcanza_con_cambio: "revisar", sin_medir: "revisar" },
  mal_comportamiento: { alcanza: "negar", justo: "negar", alcanza_con_cambio: "negar", sin_medir: "negar" },
};
for (const [nivel, fila] of Object.entries(ESPERADO) as Array<[NivelDeRiesgo, typeof ESPERADO.bajo]>) {
  for (const [capacidad, salida] of Object.entries(fila) as Array<[keyof typeof SUELDOS, Salida]>) {
    Deno.test(`matriz Base: ${nivel} y ${capacidad} da ${salida}`, () => {
      const r = calcular({ sueldo: SUELDOS[capacidad], operaciones: OPERACION[nivel]() });
      assertEquals([r.riesgo.nivel, r.capacidadParaLaMatriz, r.salida], [nivel, capacidad, salida]);
      if (salida === "condicionado") assert(r.requisitos.length > 0);
      if (salida === "cambio_de_condiciones") assert(r.oferta && r.oferta.monto >= 1000 && r.oferta.monto < 5000);
      if (salida === "negar" || salida === "revisar") assertEquals([r.requisitos, r.oferta], [[], null]);
    });
  }
}

// Con mora en el perfil, lo que paga no prueba ingreso (no hay 3a) y el sueldo es lo único que se midió.
const CON_MORA = { comportamientoCooperativas: { diasMoraMaxima: 5 } };
Deno.test("no alcanza: con el ingreso verificado, negar y la IA sube a Revisar; con uno inferido, el sustento de ingreso", () => {
  const r = calcular({ sueldo: 500, obligaciones: [cuota(190)], perfil: CON_MORA });
  assertEquals([r.celda, r.capacidadParaLaMatriz, r.salida, r.motivo], ["verificado/probado", "no_alcanza", "negar", "no_alcanza"]);
  assertEquals([r.margen.subeHasta, r.margen.bajaHasta], ["revisar", null]);
  // Paga 10 al día: prueba 30 de ingreso y no entra ni el mínimo del producto. No se niega por eso.
  const inferido = calcular({ obligaciones: [cuota(10)] });
  assertEquals([inferido.celda, inferido.capacidadParaLaMatriz, inferido.salida, inferido.motivo], ["inferido/probado", "no_alcanza", "condicionado", "no_alcanza_con_un_ingreso_sin_verificar"]);
  assertEquals(pide(inferido), ["sustento_de_ingreso"]);
  assert((inferido.requisitos[0].ingresoNecesario ?? 0) > 400);
});

Deno.test("no alcanza con riesgo deteriorado no queda mejor que sin medir", () => {
  const r = calcular({ obligaciones: [cuota(10)], operaciones: [alDia(), banco("B1")] });
  assertEquals([r.capacidadParaLaMatriz, r.salida], ["no_alcanza", "revisar"]);
});

// ---------------------------------------------------------------- los controles y la completitud

Deno.test("un bloqueo niega con score 1 y sin margen, también con la consulta incompleta", () => {
  const h: HallazgoControlBloqueo = { code: "fallecido", message: "", bloqueante: true };
  for (const estado of [TODAS, { ...TODAS, [de("obligatoria")]: "error" }]) {
    const r = calcular({ sueldo: 1500, hallazgos: [h], estado });
    assertEquals([r.salida, r.motivo, r.bandaDelScore], ["negar", "control_de_bloqueo", [1, 1]]);
    assertEquals([r.margen.subeHasta, r.margen.bajaHasta], [null, null]);
    assertEquals(r.riesgo.nivel, "bajo"); // el veredicto se guarda igual
  }
});

Deno.test("sin una obligatoria no se analiza; sin una secundaria de peso no pasa de Revisar ni la IA la sube", () => {
  const sin = calcular({ sueldo: 1500, estado: { ...TODAS, [de("obligatoria")]: "error" } });
  assertEquals([sin.salida, sin.motivo], [null, "consulta_incompleta"]);
  const parcial = calcular({ sueldo: 1500, estado: { ...TODAS, [de("secundaria_de_peso")]: "error" } });
  assertEquals([parcial.salida, parcial.motivo, parcial.margen.subeHasta], ["revisar", "consulta_parcial", null]);
});

Deno.test("un posible homónimo pide verificar la identidad; un PEP, debida diligencia; una providencia de certificación topa en Revisar", () => {
  const homonimo = calcular({ sueldo: 1500, hallazgos: [{ code: "posible_homonimo_en_demanda_penal", message: "", bloqueante: false }] });
  assertEquals([homonimo.salida, pide(homonimo), homonimo.margen.subeHasta], ["condicionado", ["verificacion_de_identidad"], null]);
  const pep = calcular({ sueldo: 1500, hallazgos: [{ code: "pep", message: "", bloqueante: false }] });
  assertEquals([pep.salida, pide(pep)], ["aprobar", ["debida_diligencia_reforzada"]]);
  const providencia = calcular({ sueldo: 1500, hallazgos: [{ code: "providencia_certificacion", message: "", bloqueante: false, salidaMaxima: "revisar" }] });
  assertEquals(providencia.salida, "revisar");
  const enLista = calcular({ sueldo: 1500, hallazgos: [{ code: "homonimo_en_lista_control", message: "", bloqueante: false }] });
  assertEquals([enLista.salida, enLista.limites], ["aprobar", []]);
});

// ---------------------------------------------------------------- la mora, la demanda y la pensión

Deno.test("deteriorado pide el documento de lo que lo causa", () => {
  assertEquals(pide(calcular({ sueldo: 1500, operaciones: [alDia(), banco("B1")] })), ["certificado_de_estar_al_dia"]);
  const demanda = calcular({ sueldo: 1500, operaciones: [], riesgo: { demandasDeCobro: [{ anio: 2023, quienDemanda: "institucion_financiera" }] } });
  assertEquals([demanda.riesgo.nivel, pide(demanda).includes("certificado_del_juicio")], ["deteriorado", true]);
  // R6: por encima de la tolerancia, Revisar aunque alcance.
  const pension = calcular({ sueldo: 1500, riesgo: { pensionAlimenticia: { enMora: true, deudaUsd: 900 } } });
  assertEquals([pension.salida, pension.motivo], ["revisar", "pension_alimenticia_en_mora"]);
});

// ---------------------------------------------------------------- la cuota estimada

Deno.test("si el resultado depende de una cuota estimada, pide el estado de cuenta de esa deuda y no manda a revisar", () => {
  // Con observaciones: con la cuota estimada queda justo (Revisar) y sin ella alcanza (Aprobar).
  const r = calcular({ sueldo: 700, obligaciones: [estimada(65)], operaciones: [alDia(), banco("A2")] });
  assertEquals([r.capacidadParaLaMatriz, r.dependeDeCuotasEstimadas, r.salida, r.motivo], ["justo", true, "condicionado", "depende_de_una_cuota_estimada"]);
  assert(pide(r).includes("detalle_de_la_deuda_sin_cuota"));
  // No alcanza con la cuota estimada y sin ella entra un monto menor: falta el documento, no se ofrece un monto calculado sin esa deuda.
  const menor = calcular({ sueldo: 400, obligaciones: [estimada(170)], perfil: CON_MORA });
  assertEquals([menor.capacidadParaLaMatriz, menor.salida, menor.motivo, menor.oferta], ["no_alcanza", "condicionado", "depende_de_una_cuota_estimada", null]);
  // Si no cambia nada, se menciona y no mueve la salida.
  const igual = calcular({ sueldo: 3000, obligaciones: [estimada(65)] });
  assertEquals([igual.dependeDeCuotasEstimadas, igual.salida, igual.requisitos], [false, "aprobar", []]);
  // Una cuota que se reproduce (la anualidad del BIESS) no cuenta como estimada para esto.
  const biess = calcular({ sueldo: 700, obligaciones: [{ ...estimada(65), metodoDeEstimacion: "anualidad" }], operaciones: [alDia(), banco("A2")] });
  assertEquals([biess.dependeDeCuotasEstimadas, biess.salida], [false, "revisar"]);
});

// ---------------------------------------------------------------- la celda

Deno.test("la profundidad del historial: probado, corto y sin historial", () => {
  const e = plantillaCompleta("base");
  const con = (operaciones: OperacionDeRiesgo[]) => profundidadDelHistorial({ operaciones } as EntradaDeRiesgo, e);
  assertEquals(con([]), "sin_historial");
  assertEquals(con([alDia(5000)]), "probado");
  assertEquals(con([alDia(4999)]), "corto");
  assertEquals(con([alDia(100), alDia(100)]), "probado");
  // Lo que no prueba: una en atraso, una como garante, una sin saldo y las casas comerciales de julio de 2025.
  assertEquals(con([banco("B1"), op({ sistema: "bancos", rol: "garante", calificacion: "A1", saldoVigente: 9000 }), alDia(0), op({ sistema: "comercial", diasDeMora: 0, saldoVigente: 9000 })]), "corto");
});

Deno.test("un primer crédito con sueldo: 24 meses y 6 ingresos; por encima, otra condición dentro del límite", () => {
  const plazo = calcular({ sueldo: 1500, operaciones: [], monto: 4000, plazoMeses: 36 });
  assertEquals([plazo.celda, plazo.salida, plazo.oferta], ["verificado/sin_historial", "cambio_de_condiciones", { monto: 4000, plazoMeses: 24 }]);
  const dentro = calcular({ sueldo: 1500, operaciones: [], monto: 4000, plazoMeses: 24 });
  assertEquals([dentro.salida, dentro.riesgo.scoreMaximo, dentro.bandaDelScore], ["aprobar", 799, [750, 799]]);
});

Deno.test("por encima de lo que se presta sin colateral: otro monto o el colateral, según la institución", () => {
  const caso: Caso = { sueldo: 4000, monto: 20000, plazoMeses: 60 };
  const base = calcular(caso);
  assertEquals([base.celda, base.salida, base.motivo, base.oferta?.monto], ["verificado/probado", "cambio_de_condiciones", "supera_el_monto_sin_colateral", 15000]);
  const c = configurarEstandar({ plantilla: "base", cambios: { siSeSuperaElMontoSinColateral: "condicionado" } });
  assert(c.ok);
  const conColateral = calcular({ ...caso, estandar: c.estandar });
  assertEquals([conColateral.salida, pide(conColateral)], ["condicionado", ["constitucion_de_colateral"]]);
});

Deno.test("ingreso inferido con historial probado: aprueba el reemplazo de cuota; para más, el sustento de ingreso", () => {
  // Paga 1.000 al día: prueba 3.000 y sobran 200 para una cuota nueva.
  const dentro = calcular({ obligaciones: [cuota(1000)], operaciones: [alDia(20000, 1000)] });
  assertEquals([dentro.celda, dentro.salida], ["inferido/probado", "aprobar"]);
  const pasa = calcular({ obligaciones: [cuota(1000)], operaciones: [alDia(20000, 100), alDia(20000, 90)] });
  assertEquals([pasa.salida, pasa.motivo, pide(pasa)], ["condicionado", "supera_la_mayor_cuota_que_ya_paga", ["sustento_de_ingreso"]]);
});

Deno.test("sin ingreso ni historial: sustento de ingreso hasta USD 3.000; en la Conservadora, revisar", () => {
  const r = calcular({ operaciones: [] });
  assertEquals([r.celda, r.salida, r.oferta], ["sin_evidencia/sin_historial", "condicionado", { monto: 3000, plazoMeses: 36 }]);
  assertEquals(pide(r), ["sustento_de_ingreso"]);
  assertEquals(calcular({ operaciones: [], estandar: plantillaCompleta("conservadora") }).salida, "revisar");
});

// ---------------------------------------------------------------- la Aprobación Directa

const DIRECTA: Caso = { sueldo: 1500, monto: 4000, plazoMeses: 24 };
Deno.test("la Aprobación Directa está apagada al lanzar (V4): cumple todo y queda en Aprobar", () => {
  const r = calcular(DIRECTA);
  assertEquals([r.salida, r.aprobacionDirecta.encendida, r.aprobacionDirecta.cumpleTodo], ["aprobar", false, true]);
  const on = calcular({ ...DIRECTA, extra: { aprobacionDirectaEncendida: true } });
  assertEquals([on.salida, on.margen], ["aprobacion_directa", { subeHasta: null, bajaHasta: "aprobar", citaUnAtenuanteDe: [], paraNegarCita: null }]);
  // La Conservadora la tiene apagada: encenderla de afuera no la abre.
  assertEquals(calcular({ ...DIRECTA, estandar: plantillaCompleta("conservadora"), extra: { aprobacionDirectaEncendida: true } }).salida, "aprobar");
});

Deno.test("cada criterio de la Aprobación Directa la quita solo", () => {
  const casos: Array<[string, Caso]> = [
    ["controles_limpios", { hallazgos: [{ code: "pep", message: "", bloqueante: false }] }],
    ["consulta_completa_y_reciente", { extra: { diasDeLaConsulta: 31 } }],
    ["riesgo", { riesgo: { demandasDeCobro: [{ anio: 2021, quienDemanda: "persona" }] } }],
    ["ingreso", { riesgo: { estabilidadMeses: 11 } }],
    ["historial", { operaciones: [alDia(1000)] }],
    ["capacidad_con_estres", { datos: { deudasSinCuota: [{ concepto: "Bancos", saldo: null, origen: "x" }] } }],
    ["monto_y_plazo", { monto: 5001 }],
    ["fuentes_que_coinciden", { extra: { diferenciasEntreFuentes: ["dif.lab.salario_del_mes"] } }],
    ["hay_una_solicitud", { extra: { esCreditoDeReferencia: true } }],
  ];
  for (const [codigo, cambio] of casos) {
    const r = calcular({ ...DIRECTA, ...cambio, extra: { aprobacionDirectaEncendida: true, ...cambio.extra } });
    assertEquals(r.aprobacionDirecta.criterios.filter((c) => !c.cumple).map((c) => c.codigo), [codigo]);
    assert(r.salida !== "aprobacion_directa", codigo);
  }
});

Deno.test("la prueba de estrés sube la deuda sin cuota al 6,5% del saldo", () => {
  // Una deuda de 12.000 estimada al 2,5% (300) pasa a 780: con un sueldo de 2.000 deja de alcanzar.
  const r = calcular({ ...DIRECTA, sueldo: 2000, obligaciones: [estimada(300)], datos: { deudasSinCuota: [{ concepto: "Bancos", saldo: 12000, origen: "x", cuotaEstimada: 300 }] } });
  assertEquals([r.capacidadParaLaMatriz, r.aprobacionDirecta.criterios.find((c) => c.codigo === "capacidad_con_estres")?.cumple], ["alcanza", false]);
});

// ---------------------------------------------------------------- el margen de la IA

Deno.test("el margen es de un escalón, no sube desde Cambio de Condiciones y nunca otorga la Aprobación Directa", () => {
  const margen = (c: Caso) => { const { subeHasta, bajaHasta } = calcular(c).margen; return [subeHasta, bajaHasta]; };
  assertEquals(margen({ sueldo: 1500 }), [null, "condicionado"]);
  assertEquals(margen({ sueldo: 400 }), [null, "revisar"]); // cambio de condiciones
  assertEquals(margen({ sueldo: 1500, operaciones: OPERACION.deteriorado() }), ["aprobar", "revisar"]); // condicionado
  assertEquals(margen({ sueldo: 520, operaciones: OPERACION.con_observaciones() }), ["condicionado", "negar"]); // revisar
  assertEquals(margen({}), [null, "revisar"]); // sin evidencia, la celda topa en Aprobado con Requisitos
  assertEquals(margen({ sueldo: 1500, operaciones: OPERACION.deteriorado(), estandar: plantillaCompleta("conservadora") }), [null, "negar"]);
});

Deno.test("desde un mal comportamiento: con mora de hoy, hasta Revisar y citando un atenuante de peso; sin él, no sube", () => {
  const con = calcular({ sueldo: 1500, operaciones: [alDia(), banco("E")] });
  assertEquals([con.salida, con.margen.subeHasta, con.margen.citaUnAtenuanteDe], ["negar", "revisar", ["deuda_al_dia_en_banco_o_biess"]]);
  const sin = calcular({ sueldo: 1500, operaciones: [banco("E")] });
  assertEquals([sin.salida, sin.margen.subeHasta], ["negar", null]);
  // Histórico y hoy al día: hasta Aprobar, salvo que lo pedido no entre.
  const demanda = { demandasDeCobro: [2024, 2025, 2026].map((anio) => ({ anio, quienDemanda: "empresa" as const })) };
  assertEquals(calcular({ sueldo: 1500, riesgo: demanda }).margen.subeHasta, "aprobar");
  assertEquals(calcular({ sueldo: 400, riesgo: demanda }).margen.subeHasta, "cambio_de_condiciones");
});

Deno.test("los escalones: Cambio de Condiciones y Aprobado con Requisitos comparten el suyo", () => {
  assertEquals(ESCALON.cambio_de_condiciones, ESCALON.condicionado);
});

// ---------------------------------------------------------------- las dos decisiones del 2026-12-23

Deno.test("quien paga al día más que todo su sueldo no toma deuda nueva sin sustento, y tampoco se le niega", () => {
  const r = calcular({ sueldo: 500, obligaciones: [cuota(600)] });
  assertEquals([r.yaPagaMasQueLoVerificado, r.salida, r.motivo, r.oferta], [true, "condicionado", "ya_paga_mas_que_lo_verificado", null]);
  assertEquals(pide(r), ["sustento_de_ingreso"]);
  // Con el riesgo deteriorado sigue siendo Revisar.
  assertEquals(calcular({ sueldo: 500, obligaciones: [cuota(600)], operaciones: [alDia(), banco("B1")] }).salida, "revisar");
  // Con observaciones y lo justo era Revisar: pagar de más no lo mejora.
  assertEquals(calcular({ sueldo: 500, obligaciones: [cuota(900)], operaciones: [alDia(), banco("A2")] }).salida, "revisar");
  // Paga menos que el sueldo, o no hay sueldo con qué comparar: el margen vale como siempre.
  for (const c of [{ sueldo: 700, obligaciones: [cuota(600)] }, { obligaciones: [cuota(600)] }]) {
    const igual = calcular(c);
    assertEquals([igual.yaPagaMasQueLoVerificado, igual.salida], [false, "cambio_de_condiciones"]);
    assert(igual.oferta);
  }
});

const reporte = (dias: number, vencido: number, tramo: string, mesesConMoraPorSistema?: unknown[]) => ({
  moraActual: { [tramo]: vencido }, mesesConMoraPorSistema,
  deudaActualTitular: {
    bancos: { maximoDiasDeMora: dias, saldoVencidoUsd: vencido, saldoPorVencerUsd: 2000 }, cooperativas: { maximoDiasDeMora: null, saldoVencidoUsd: 0 },
    comercial: { maximoDiasDeMora: 0, saldoVencidoUsd: 0 },
  },
});
const ELREPORTE = "2026-12-01T15:00:00Z";
const HOY_DEL_BURO = "2026-12-20T15:00:00Z";
Deno.test("mora grave del buró, la de hoy: más de 30 días y el tramo Negar de su sector, de un reporte reciente", () => {
  const e = plantillaCompleta("base");
  const { sbs } = e.riesgo.moraVigente.sectores;
  const grave = (dias: number, vencido: number, tramo: string, consultado = ELREPORTE) => moraGraveDelBuro(reporte(dias, vencido, tramo), consultado, e, HOY_DEL_BURO);
  assertEquals(grave(75, sbs.revisarHastaUsd + 1, "vencidoDe2a3MesesUsd"), {
    motivo: "por_el_monto", sector: "sbs", vencidoUsd: sbs.revisarHastaUsd + 1, diasDeMoraMaxima: 75, mes: null, fechaDelReporte: ELREPORTE,
  });
  assertEquals(grave(75, sbs.revisarHastaUsd, "vencidoDe2a3MesesUsd"), null);
  assertEquals(grave(20, sbs.revisarHastaUsd + 1, "vencidoDe0a1MesUsd"), null);
  assertEquals(grave(75, sbs.revisarHastaUsd + 1, "vencidoDe2a3MesesUsd", "2026-05-01T15:00:00Z"), null);
  assertEquals(moraGraveDelBuro(null, null, e, HOY_DEL_BURO), null);
});

Deno.test("mora grave del buró, la pasada (R4): lo que se debía entonces, en su sector y con su decaimiento", () => {
  const e = plantillaCompleta("base");
  const { sbs, comercial } = e.riesgo.moraVigente.sectores;
  const mes = (m: string, sistema: string, maximoDiasDeMora: number, vencidoUsd: number) => ({ mes: m, sistema, maximoDiasDeMora, vencidoUsd });
  // Hoy debe USD 95 a 31 días: tolerable. Lo que decide es lo de entonces.
  const pasada = (...meses: unknown[]) => moraGraveDelBuro(reporte(31, 95, "vencidoDe1a2MesesUsd", meses), ELREPORTE, e, HOY_DEL_BURO);
  const larga = pasada(mes("2026-02", "comercial", 152, 608), mes("2026-01", "comercial", 121, 544));
  assertEquals([larga?.motivo, larga?.sector, larga?.vencidoUsd, larga?.mes], ["por_la_historia", "comercial", 608, "2026-02"]);
  // El mismo monto pesa distinto según quién lo reporta.
  assertEquals(pasada(mes("2026-10", "comercial", 60, 200)), null);
  assertEquals(pasada(mes("2026-10", "bancos", 60, 200))?.sector, "sbs");
  assertEquals(pasada(mes("2026-10", "comercial", 60, comercial.revisarHastaUsd)), null);
  // Nueve meses de más de 90 días por un monto tolerable no son una mora grave.
  assertEquals(pasada(...Array.from({ length: 9 }, (_, i) => mes(`2026-0${i + 1}`, "bancos", 200, sbs.aceptarHastaUsd))), null);
  // Decae: hasta 6 meses pesa como hoy; más atrás, sólo si pasó de 90 días, y hasta 12.
  assertEquals(pasada(mes("2026-04", "bancos", 60, 900)), null);
  assertEquals(pasada(mes("2026-04", "bancos", 120, 900))?.mes, "2026-04");
  assertEquals(pasada(mes("2025-10", "bancos", 120, 900)), null);
  // Superado: hoy al día en todo, con una deuda formal al día y seis meses sin mora.
  const alDia = (m: unknown) => moraGraveDelBuro(reporte(0, 0, "vencidoDe0a1MesUsd", [m]), ELREPORTE, e, HOY_DEL_BURO);
  assertEquals(alDia(mes("2026-04", "bancos", 120, 900)), null);
  assertEquals(alDia(mes("2026-10", "bancos", 120, 900))?.motivo, "por_la_historia");
  // Una estructura anterior a la v3 no trae los meses: no se inventa.
  assertEquals(moraGraveDelBuro(reporte(31, 95, "vencidoDe1a2MesesUsd"), ELREPORTE, e, HOY_DEL_BURO), null);
});

Deno.test("con una mora grave en el buró la IA puede bajar hasta Negar citándola; la salida base no cambia", () => {
  const mora = { motivo: "por_el_monto" as const, sector: "sbs" as const, vencidoUsd: 900, diasDeMoraMaxima: 95, mes: null, fechaDelReporte: "2026-10-01" };
  const sin = calcular({ sueldo: 1500 });
  assertEquals([sin.salida, sin.margen.bajaHasta, sin.margen.paraNegarCita], ["aprobar", "condicionado", null]);
  const con = calcular({ sueldo: 1500, extra: { moraGraveEnElBuro: mora } });
  assertEquals([con.salida, con.margen.bajaHasta, con.margen.paraNegarCita], ["aprobar", "negar", mora]);
  // Un bloqueo sigue sin margen, y una institución lo puede apagar.
  const bloqueo = calcular({ sueldo: 1500, hallazgos: [{ code: "fallecido", message: "", bloqueante: true }], extra: { moraGraveEnElBuro: mora } });
  assertEquals([bloqueo.margen.bajaHasta, bloqueo.margen.paraNegarCita], [null, null]);
  const apagado = configurarEstandar({ plantilla: "base", cambios: { margenDeLaIA: { conMoraGraveEnElBuroPuedeBajarANegar: false } } });
  assert(apagado.ok);
  assertEquals(calcular({ sueldo: 1500, estandar: apagado.estandar, extra: { moraGraveEnElBuro: mora } }).margen.bajaHasta, "condicionado");
});

// ---------------------------------------------------------------- lo que leería la IA (marco-v37, 4a)

const condiciones = { monto: 5000, plazoMeses: 36, tasaNominalAnualPorcentaje: 15.6 };
const leeria = (s: SalidaBase, cuotasEstimadas = 0) => veredictosParaElModelo({ salidaBase: s, condiciones, esCreditoDeReferencia: true, cuotasEstimadas });
Deno.test("la IA lee la salida base, el margen y la mora que tiene que citar, sin las claves de las operaciones", () => {
  const mora = { motivo: "por_la_historia" as const, sector: "comercial" as const, vencidoUsd: 608.39, diasDeMoraMaxima: 152, mes: "2026-02", fechaDelReporte: "2026-10-01" };
  // deno-lint-ignore no-explicit-any
  const v = leeria(calcular({ sueldo: 1500, extra: { moraGraveEnElBuro: mora } })) as any;
  assertEquals([v.salidaBase.salida, v.salidaBase.margen.puedeResponder], ["aprobar", ["aprobar", "condicionado", "revisar", "negar"]]);
  assertEquals(v.salidaBase.margen.paraNegarCita, { motivo: "por_la_historia", sector: "comercial", vencidoUsd: 608, diasDeMoraMaxima: 152, mes: "2026-02" });
  assertEquals([v.capacidad.veredicto, v.capacidad.loPrueba, v.capacidad.credito.esDeReferencia], ["alcanza", "verificado_por_un_tercero", true]);
  const conMal = leeria(calcular({ sueldo: 1500, operaciones: OPERACION.mal_comportamiento() }));
  assert(!/op-\d/.test(JSON.stringify(conMal)));
});

Deno.test("sin ingreso no hay carga ni ingreso en cero, y una consulta incompleta no lleva veredictos", () => {
  // deno-lint-ignore no-explicit-any
  const v = leeria(calcular({})) as any;
  assertEquals([v.capacidad.veredicto, v.capacidad.ingresoConQueSeMidio, v.capacidad.cargaConElCreditoPorcentaje, v.capacidad.loPrueba], ["sin_medir", null, null, null]);
  assertEquals(leeria(calcular({ sueldo: 1500, estado: { ...TODAS, [de("obligatoria")]: "error" } })), null);
});
