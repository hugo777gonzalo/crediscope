// El riesgo con el reporte de Equifax (negocio, 2026-12-23): qué fuente manda en cada cosa. Cada caso salió de contrastar las dos fuentes
// en las 419 personas de la cartera que tienen un reporte.

import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import type { OperacionParaElRiesgo } from "../equifax-estructura.ts";
import { plantillaCompleta } from "../estandar/configurar-estandar.ts";
import { conElBuro } from "./con-el-buro.ts";
import type { EntradaDeRiesgo, OperacionDeRiesgo } from "./entrada.ts";
import { calcularVeredictoDeRiesgo } from "./veredicto-de-riesgo.ts";

const BASE = plantillaCompleta("base");
const CONSULTA = "2026-11-22T15:00:00Z";
const op = (p: Partial<OperacionDeRiesgo> & Pick<OperacionDeRiesgo, "sistema">): OperacionDeRiesgo => ({
  clave: "op-1", sector: p.sistema === "cooperativas" ? "seps" : p.sistema === "comercial" ? "comercial" : "sbs", rol: "titular", calificacion: null, diasDeMora: null,
  saldoVencido: null, saldoNoDevenga: null, saldoEnDemanda: null, saldoCastigado: null, saldoVigente: null, cuotaMensual: null, saldoTotal: null, fechaDelDato: "2026-08-31", ...p,
});
const entrada = (operaciones: OperacionDeRiesgo[], extra: Partial<EntradaDeRiesgo> = {}): EntradaDeRiesgo => ({
  fechaDeLaConsulta: CONSULTA, conBuro: false, operaciones, fuentesSinRespuesta: [], demandasDeCobro: [], listaDeMalPagador: false,
  pensionAlimenticia: { enMora: false, deudaUsd: null }, impedimentoParaCargosPublicos: false, multasDeTransitoEnSalariosBasicos: 0,
  saldoTotalCooperativas: null, estabilidadMeses: 24, ingresoReportado: { promedioUltimos6: null, promedioUltimos12: null, ingresoMensual: null }, anioDelCorteDelIess: 2026,
  historialMensual: null, bajaDelEndeudamiento12Meses: null, deudaDeLaConsultaAnterior: null, ...extra,
});
const eq = (p: Partial<OperacionParaElRiesgo> = {}): OperacionParaElRiesgo => ({
  sistema: "bancos", esDelBiess: false, rol: "titular", fechaDeCorte: "2026-09-30", diasDeMora: 0, porVencerUsd: 3000, vencidoUsd: 0, noDevengaInteresesUsd: 0,
  demandaJudicialUsd: 0, carteraCastigadaUsd: 0, saldoDeudaUsd: 3000, cuotaMensualUsd: 90, ...p,
});
const buro = (operaciones: OperacionParaElRiesgo[], extra: Record<string, unknown> = {}, consultadoEl = "2026-10-20T15:00:00Z") => ({
  consultadoEl, estructura: { operacionesParaElRiesgo: operaciones, mesesConMoraPorSistema: [], evolucion: null, creditosOtorgados: null, ...extra },
});
const nivel = (e: EntradaDeRiesgo) => calcularVeredictoDeRiesgo(e, BASE).nivel;

Deno.test("la mora que sólo ve Equifax mueve el nivel: en bancos y en el sector comercial, en dólares", () => {
  const alDia = entrada([op({ sistema: "bancos", calificacion: "A1", saldoVigente: 3000 })]);
  assertEquals(nivel(alDia), "bajo");
  assertEquals(nivel(conElBuro(alDia, buro([eq({ diasDeMora: 95, vencidoUsd: 900 })]), BASE)), "mal_comportamiento");
  const comercial = (vencidoUsd: number) => nivel(conElBuro(alDia, buro([eq(), eq({ sistema: "comercial", diasDeMora: 60, vencidoUsd })]), BASE));
  assertEquals([comercial(80), comercial(200), comercial(400)], ["con_observaciones", "deteriorado", "mal_comportamiento"]);
});

Deno.test("una castigada trae USD 1 de vencido y el resto en su columna: igual es mal comportamiento", () => {
  const v = calcularVeredictoDeRiesgo(conElBuro(entrada([]), buro([eq({ diasDeMora: 525, vencidoUsd: 1, carteraCastigadaUsd: 6293.24, porVencerUsd: 0 })]), BASE), BASE);
  assertEquals([v.nivel, v.motivos.some((m) => m.codigo === "castigo_o_cobro_judicial")], ["mal_comportamiento", true]);
});

Deno.test("con un corte igual o más reciente manda Equifax sobre la letra; nunca se suman las dos", () => {
  const conLetra = entrada([op({ sistema: "bancos", calificacion: "C1", saldoVigente: 75000 }), op({ sistema: "tarjeta_diners", calificacion: "A3" })]);
  const r = conElBuro(conLetra, buro([eq()]), BASE);
  assertEquals([nivel(conLetra), nivel(r), r.operaciones.length], ["deteriorado", "bajo", 1]);
  assertEquals(nivel(conElBuro(conLetra, buro([eq({ fechaDeCorte: "2026-08-31" })]), BASE)), "bajo");
});

Deno.test("si el proveedor es más reciente manda para hoy, y lo de Equifax pasa a la historia una sola vez", () => {
  const curada = entrada([op({ sistema: "bancos", calificacion: "A1", saldoVigente: 3000 })]);
  const vieja = [eq({ fechaDeCorte: "2026-07-31", diasDeMora: 60, vencidoUsd: 300 })];
  const r = conElBuro(curada, buro(vieja), BASE);
  assertEquals(r.operaciones.map((o) => o.calificacion), ["A1"]);
  assertEquals(r.historialMensual, [{ mes: "2026-07", sector: "sbs", diasDeMoraMaxima: 60, vencido: 300, castigado: 0, enDemanda: 0 }]);
  const conElMes = conElBuro(curada, buro(vieja, { mesesConMoraPorSistema: [{ mes: "2026-07", sistema: "bancos", maximoDiasDeMora: 60, vencidoUsd: 310 }] }), BASE);
  assertEquals(conElMes.historialMensual?.map((m) => m.vencido), [310]);
  // Lo castigado llega a las reglas, del mes y del corte pasado.
  const conCastigo = conElBuro(curada, buro(vieja, { mesesConMoraPorSistema: [{ mes: "2026-06", sistema: "bancos", maximoDiasDeMora: 60, vencidoUsd: 0, castigadoUsd: 2500 }] }), BASE);
  assertEquals(conCastigo.historialMensual?.map((m) => [m.mes, m.castigado]), [["2026-06", 2500], ["2026-07", 0]]);
});

Deno.test("la deuda de un banco en la que es garante la trae sólo el proveedor: no se pierde", () => {
  const garante = op({ sistema: "bancos", rol: "garante", calificacion: "E", saldoVencido: 5415.74 });
  const sin = entrada([garante, op({ sistema: "bancos", calificacion: "A1", saldoVigente: 3000 })]);
  const r = conElBuro(sin, buro([eq()]), BASE);
  assertEquals([r.operaciones.length, nivel(r)], [2, nivel(sin)]);
  // Si Equifax trae las suyas, no se repiten.
  assertEquals(conElBuro(sin, buro([eq(), eq({ rol: "garante" })]), BASE).operaciones.length, 2);
});

Deno.test("el BIESS del proveedor es viejo y sus días no son los de hoy: manda Equifax, en dólares", () => {
  const conBiess = entrada([op({ sistema: "iess_biess", diasDeMora: 549, fechaDelDato: "2025-02-28" })]);
  assertEquals(nivel(conBiess), "mal_comportamiento");
  assertEquals(nivel(conElBuro(conBiess, buro([eq({ esDelBiess: true })]), BASE)), "bajo");
  assertEquals(nivel(conElBuro(conBiess, buro([eq({ esDelBiess: true, diasDeMora: 45, vencidoUsd: 500 })]), BASE)), "mal_comportamiento");
});

Deno.test("la fuente que no contestó queda medida por Equifax, y el retail del proveedor sigue siendo historial", () => {
  const retail = op({ sistema: "comercial", diasDeMora: 60, saldoVencido: 400, fechaDelDato: "2025-07-31" });
  const r = conElBuro(entrada([retail], { fuentesSinRespuesta: ["bancos", "cooperativas", "biess"] }), buro([eq(), eq({ sistema: "cooperativas", saldoDeudaUsd: 800 })]), BASE);
  assertEquals([r.fuentesSinRespuesta, r.saldoTotalCooperativas], [[], 800]);
  const v = calcularVeredictoDeRiesgo(r, BASE);
  assertEquals([v.mora.sectores.comercial.tramo, v.historial.eventos.map((x) => x.tipo), v.mora.hoyAlDia], ["no_cuenta", ["retail_al_corte"], true]);
});

Deno.test("el endeudamiento a la baja no cuenta si en el año tomó otro crédito", () => {
  const baja = (fechaDeLaUltimaConcesion: string) =>
    conElBuro(entrada([]), buro([eq()], { evolucion: { variacionDeLaDeuda12MesesPorcentaje: -25 }, creditosOtorgados: { fechaDeLaUltimaConcesion } }), BASE).bajaDelEndeudamiento12Meses;
  assertEquals([baja("2024-05-10"), baja("2026-03-10")], [0.25, 0]);
});

Deno.test("la deuda de hoy y la de hace 12 meses, y el sobreendeudamiento, pasan como los da Equifax; lo que no trae queda en null", () => {
  const con = (extra: Record<string, unknown>) => conElBuro(entrada([]), buro([eq()], extra), BASE);
  const r = con({ evolucion: { deudaActualUsd: 9000, deudaHace12MesesUsd: 0 }, scores: { nivelDeSobreendeudamiento: "alto" } });
  assertEquals([r.deudaDelBuro, r.sobreendeudamientoAlto], [{ hoyUsd: 9000, hace12MesesUsd: 0 }, true]);
  assertEquals(con({ scores: { nivelDeSobreendeudamiento: "medio" } }).sobreendeudamientoAlto, false);
  const nada = con({ evolucion: { deudaActualUsd: 9000, deudaHace12MesesUsd: null }, scores: {} });
  assertEquals([nada.deudaDelBuro, nada.sobreendeudamientoAlto], [null, null]);
});

Deno.test("sin reporte, o con uno de seis meses o más, la entrada no cambia; una estructura vieja corta", () => {
  const e = entrada([op({ sistema: "bancos", calificacion: "A1" })]);
  assertEquals(conElBuro(e, null, BASE), e);
  assertEquals(conElBuro(e, buro([eq({ diasDeMora: 95, vencidoUsd: 900 })], {}, "2026-05-01T15:00:00Z"), BASE), e);
  assertEquals(conElBuro(e, buro([], { operacionesParaElRiesgo: null }), BASE), e);
  assertThrows(() => conElBuro(e, buro([], { operacionesParaElRiesgo: undefined }), BASE), Error, "equifax-estructura-v4");
  // Un reporte posterior a la consulta corre el reloj: la mora de ese mes no queda en el futuro.
  assertEquals(conElBuro(e, buro([eq()], {}, "2026-12-01T15:00:00Z"), BASE).fechaDeLaConsulta, "2026-12-01T15:00:00Z");
});
