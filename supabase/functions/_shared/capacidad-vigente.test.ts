// La capacidad vigente (capacidad-v10) de punta a punta: la escalera armada desde el perfil y medida con
// un estándar. Perfiles inventados: el repositorio es público.
//
// deno test --allow-env --allow-read=supabase/functions supabase/functions/_shared/

import { assert, assertEquals } from "jsr:@std/assert@1";
import { CAPACIDAD_VERSION, datosDeCapacidad } from "./capacidad-de-pago.ts";
import { capacidadVigente } from "./capacidad-vigente.ts";
import { estaAlDia } from "./escalera-del-ingreso.ts";
import { plantillaCompleta } from "./estandar/configurar-estandar.ts";
import type { NombreDePlantilla } from "./estandar/estandar.ts";
import { AVISO_CUOTA_DE_BANCOS_ESTIMADA, AVISO_DECLARADO_SIN_RESPALDO, AVISO_SIN_APORTES, AVISO_SIN_INGRESO, peldanoDelMontoMaximo } from "./textos-de-la-capacidad.ts";

type Perfil = Record<string, any>; // deno-lint-ignore-line no-explicit-any

const CONDICIONES = { monto: 1000, plazoMeses: 36, tasaNominalAnualPorcentaje: 15 };
const HOY = new Date("2026-12-02T12:00:00Z");

function perfilLimpio(segmento: string, fuentes: Array<Record<string, unknown>> = [], bancario: Record<string, unknown> = {}): Perfil {
  return {
    laboral: { tieneRucActivo: false, obligadoALlevarContabilidadRuc: false },
    comportamientoBancario: {
      saldoTotalVigente: 0, saldoEnMoraBuroCredito: 0, saldoNoDevengaIntereses: 0, deudaEnAtraso: 0, operacionesEnAtrasoSinMonto: 0, tieneOperacionCastigada: false,
      tieneOperacionConDemanda: false, totalDeudaRetail: 0, diasMoraMaximaRetail: 0, valorVencidoRetail: 0, tieneCreditoIessBiess: false, diasMoraCreditoIessBiess: 0, ...bancario,
    },
    comportamientoCooperativas: { numeroOperaciones: 0, diasMoraMaxima: 0, saldoEnMora: 0, tieneOperacionConDemanda: false, tieneOperacionCastigada: false, cuotaMensualTotal: 0 },
    riesgoJudicialCivil: {},
    fuentesIngreso: { segmento, corteIessUsado: "2026-08", fuentes },
    metaConsulta: { fuentesNoMedidas: [] },
  };
}
const sueldo = (monto: number) => ({ evidencia: "reportada_por_tercero", naturaleza: "privado", montoMensualReportado: monto, vigenteAlCorte: true });
// Un independiente que debe 10.000 a los bancos, sin buró: la cuota estimada es 620.
const conDeudaDeBancos = (peor = "A1") => perfilLimpio("independiente", [], { saldoTotalVigente: 10000, peorCalificacionRiesgo: peor });

function calcular(perfil: Perfil | null, extra: { plantilla?: NombreDePlantilla; declarado?: number; estado?: Record<string, string>; cargaMaxima?: number } = {}) {
  const datos = datosDeCapacidad(perfil, null, HOY, extra.estado ?? null);
  return capacidadVigente({
    perfil, datos, condiciones: CONDICIONES, ingresoDeclarado: extra.declarado, estandar: plantillaCompleta(extra.plantilla ?? "base"),
    ...(extra.cargaMaxima === undefined ? {} : { parametros: { cargaMaxima: extra.cargaMaxima } }),
  });
}

Deno.test("las cifras de la cuenta salen del peldaño que sostiene, con la forma de siempre", () => {
  const r = calcular(perfilLimpio("dependiente_privado", [sueldo(1000)]));
  assertEquals([r.version, r.capacidad.version, CAPACIDAD_VERSION], ["capacidad-v10", "capacidad-v10", "capacidad-v10"]);
  assertEquals([r.veredicto, r.capacidad.veredicto, r.cumple], ["alcanza", "alcanza", true]);
  assertEquals([r.capacidad.ingresoReportado, r.capacidad.aportePersonal, r.capacidad.ingresoNeto], [1000, 94.5, 905.5]);
  assertEquals(r.capacidad.cuotaMaximaAdmisible, 362.2);
  assert((r.montoMaximo ?? 0) > CONDICIONES.monto);
  assertEquals(r.ingreso.explicacion, "Alcanza con el sueldo reportado al IESS (USD 906 netos).");
  // El Ingreso Estimado Máximo se ve siempre que haya con qué.
  assertEquals(r.ingreso.capacidadMaxima?.ingreso, 905.5);
});

Deno.test("sin buró, la cuota de bancos estimada cuenta como pagada en la Base y la Optimista, y se avisa (V16)", () => {
  const base = calcular(conDeudaDeBancos());
  // 620 × 1,2 / 0,40 = 1.860: el 40% son 744, y sobran 124 para la cuota nueva.
  // Con el margen la carga arranca en 33% (0,40 / 1,2) y «justo» empieza en 35%: casi todo crédito que entra por acá sale «justo».
  assertEquals([base.veredicto, base.ingreso.sostieneElCalculo?.numero, base.capacidad.ingresoNeto], ["justo", 3, 1860]);
  assertEquals(base.capacidad.cuotaMaximaAdmisible, 124);
  assert(base.capacidad.avisos.includes(AVISO_CUOTA_DE_BANCOS_ESTIMADA), base.capacidad.avisos.join(" | "));
  assertEquals(base.ingreso.explicacion, "Alcanza con lo que paga al día (USD 620 al mes, con un margen de 20%).");
  // Optimista: 620 × 1,3 / 0,45.
  assertEquals(calcular(conDeudaDeBancos(), { plantilla: "optimista" }).capacidad.ingresoNeto, 1791.12);
  // En la Conservadora no cuenta: sin otra cosa que lo pruebe, queda sin medir.
  const c = calcular(conDeudaDeBancos(), { plantilla: "conservadora" });
  assertEquals([c.veredicto, c.cumple, c.capacidad.veredicto], ["sin_medir", null, "sin_ingreso"]);
});

Deno.test("sin buró, una calificación peor que A1 no está al día y no hay margen (V17)", () => {
  assertEquals(estaAlDia(conDeudaDeBancos("A1"), false).alDia, true);
  assertEquals(estaAlDia(conDeudaDeBancos("A2"), false), { alDia: false, motivo: "calificacion_peor_que_a1" });
  assertEquals(calcular(conDeudaDeBancos("A2")).veredicto, "sin_medir");
});

Deno.test("el margen divide por la carga con que se mide la cuota, también si el pedido la cambia", () => {
  assertEquals(calcular(conDeudaDeBancos(), { cargaMaxima: 0.5 }).capacidad.ingresoNeto, 1488);
});

Deno.test("un declarado sin respaldo no sostiene, y no se dice que no hay un ingreso declarado", () => {
  const r = calcular(perfilLimpio("independiente"), { declarado: 2000 });
  assertEquals(r.veredicto, "sin_medir");
  assert(r.capacidad.avisos.includes(AVISO_DECLARADO_SIN_RESPALDO));
  assert(!r.capacidad.avisos.includes(AVISO_SIN_INGRESO));
  // Menos de medio centavo no es una declaración.
  assert(!calcular(perfilLimpio("independiente"), { declarado: 0.004 }).capacidad.avisos.includes(AVISO_DECLARADO_SIN_RESPALDO));
});

Deno.test("sin la fuente de los aportes se dice que no se pudo consultar, no que no hay ingreso (V7)", () => {
  const r = calcular(perfilLimpio("sin_datos"), { estado: { basesInternas: "faltante" } });
  assertEquals(r.veredicto, "sin_medir");
  assertEquals(r.ingreso.escalera, []);
  assert(r.capacidad.avisos.includes(AVISO_SIN_APORTES), r.capacidad.avisos.join(" | "));
  assert(!r.capacidad.avisos.includes(AVISO_SIN_INGRESO));
});

Deno.test("sin una persona consultada, la escalera mide con los ingresos del pedido", () => {
  const datos = { ingresos: [{ concepto: "Sueldo", montoMensual: 1000, tipo: "sueldo" as const, origen: "La institución" }], obligaciones: [], deudasSinCuota: [], fuenteDeLasCuotas: "proveedor_info_1" as const, corteIess: null };
  const r = capacidadVigente({ perfil: null, datos, condiciones: CONDICIONES, estandar: plantillaCompleta("base") });
  assertEquals([r.veredicto, r.capacidad.ingresoNeto], ["alcanza", 905.5]);
});

Deno.test("el monto máximo es el más alto que alcanza con algún peldaño, aunque las cifras sean las del más fuerte", () => {
  // Sueldo de 1.200 y 420 de cuota en Equifax: con el sueldo quedan 14,64; con lo que paga al día (1.260), 84.
  const perfil = perfilLimpio("dependiente_privado", [sueldo(1200)]);
  const estructura = {
    deudaActualTitular: { bancos: { cuotaMensualUsd: 420, saldoDeudaUsd: 8400 }, cooperativas: null, comercial: null },
    moraActual: { saldoVencidoUsd: 0, maximoDiasDeMora: 0 },
    conductaDePago: { fechaDeLaUltimaMora: null },
    calidad: { cortesDelDetalleActual: { bancos: "2026-08-31" } },
  };
  const datos = datosDeCapacidad(perfil, estructura, HOY);
  const pedir = (monto: number) => capacidadVigente({ perfil, datos, estructuraEquifax: estructura, condiciones: { ...CONDICIONES, monto }, estandar: plantillaCompleta("base") });
  const grande = pedir(5000);
  assertEquals([grande.veredicto, grande.capacidad.cuotaMaximaAdmisible], ["no_alcanza", 14.64]);
  assertEquals(grande.montoMaximo, 2388.98);
  const dentro = pedir(grande.montoMaximo!);
  assertEquals(dentro.ingreso.sostieneElCalculo?.numero, 3);
});

Deno.test("Diners se debe al 9% del saldo y prueba ingreso con el factor por tramo (negocio, 2026-12-23)", () => {
  // Los 10.000 de deuda de bancos, repartidos de tres maneras: lo que prueba es siempre 6,2% = 620, y 620 × 1,2 / 0,40 = 1.860.
  const con = (deudaEnDiners: number) => calcular(perfilLimpio("independiente", [], { saldoTotalVigente: 10000, deudaEnDiners, peorCalificacionRiesgo: "A1" }));
  const [nada, parte, toda] = [con(0), con(2000), con(10000)];
  assertEquals([nada, parte, toda].map((r) => r.obligacionesActuales), [620, 676, 900]);
  assertEquals([nada, parte, toda].map((r) => r.ingreso.escalera.find((c) => c.numero === 3)?.ingresoAceptado), [1860, 1860, 1860]);
  // Deber más con la tarjeta nunca mejora el veredicto.
  assertEquals([nada.veredicto, parte.veredicto, toda.veredicto], ["justo", "justo", "no_alcanza"]);
  assert(parte.capacidad.avisos.includes(AVISO_CUOTA_DE_BANCOS_ESTIMADA));
});

Deno.test("quien ya paga más que su sueldo no tiene espacio por pagar al día, y la frase no le pide un documento (negocio, 2026-12-23)", () => {
  // Paga 620 por mes. Con un sueldo de 700 (633,85 netos) el margen vale; con uno de 500 (452,75), no.
  const con = (monto: number) => calcular(perfilLimpio("dependiente_privado", [sueldo(monto)], { saldoTotalVigente: 10000, peorCalificacionRiesgo: "A1" }));
  const [demasiado, normal] = [con(500), con(700)];
  assertEquals([demasiado, normal].map((r) => r.yaPagaMasQueLoVerificado), [true, false]);
  assertEquals([demasiado.veredicto, demasiado.montoMaximo, demasiado.ingreso.oferta?.cuotaTope], ["no_alcanza", 0, 0]);
  assert(normal.montoMaximo! > 0);
  assert(demasiado.ingreso.explicacion.includes("si la institución confirma un ingreso neto de USD"), demasiado.ingreso.explicacion);
  // Un independiente no tiene un ingreso verificado con qué comparar.
  assertEquals(calcular(perfilLimpio("independiente", [], { saldoTotalVigente: 10000, peorCalificacionRiesgo: "A1" })).yaPagaMasQueLoVerificado, false);
});

Deno.test("cuando no alcanza, la oferta sale del peldaño que da más monto y dice cuál; la cuenta sigue con el más fuerte (negocio, 2026-12-22)", () => {
  const perfil = perfilLimpio("dependiente_privado", [sueldo(700)], { saldoTotalVigente: 10000, peorCalificacionRiesgo: "A1" });
  const datos = datosDeCapacidad(perfil, null, HOY, null);
  const r = capacidadVigente({ perfil, datos, condiciones: { ...CONDICIONES, monto: 20000 }, estandar: plantillaCompleta("base") });
  assertEquals([r.veredicto, r.ingreso.sostieneElCalculo, r.capacidad.ingresoNeto], ["no_alcanza", null, 633.85]);
  assertEquals([r.ingreso.oferta?.peldano, r.ingreso.oferta?.cuotaTope], ["cota_por_credito_otorgado", 124]);
  assertEquals(r.ingreso.oferta?.montoMaximoAlPlazo, r.montoMaximo);
  assertEquals(peldanoDelMontoMaximo(r.ingreso), "cota_por_credito_otorgado");
});
