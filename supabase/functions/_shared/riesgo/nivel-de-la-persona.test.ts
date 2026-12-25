// El nivel de riesgo que define la carga máxima de la capacidad. Datos inventados: el repositorio es público.
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import { conLaClaveActualDeLaPension } from "../crudo-proveedor-info-1.ts";
import { parametrosSegunElRiesgo } from "../estandar/lectura-de-la-escalera.ts";
import { plantillaCompleta } from "../estandar/configurar-estandar.ts";
import { CORTE_IESS_CONOCIDO } from "../fuentes-ingreso.ts";
import { proveedorInfo1Simulado } from "../sandbox-simuladores.ts";
import { leerElNivelDeRiesgo, nivelDeRiesgoDeLaConsulta } from "./nivel-de-la-persona.ts";

const BASE = plantillaCompleta("base");
const CEDULA = "0000000001";
const AHORA = new Date().toISOString();
const raw = proveedorInfo1Simulado(CEDULA);
const estructura = (operacionesParaElRiesgo: unknown) => ({ operacionesParaElRiesgo, mesesConMoraPorSistema: [], deudaActualTitular: {} });
const enMora = {
  sistema: "bancos", esDelBiess: false, rol: "titular", diasDeMora: 120, vencidoUsd: 3000, noDevengaInteresesUsd: 0, demandaJudicialUsd: 0, carteraCastigadaUsd: 0,
  porVencerUsd: 1000, cuotaMensualUsd: 200, saldoDeudaUsd: 4000, fechaDeCorte: AHORA.slice(0, 10),
};

async function base(crudo: unknown) {
  const bytes = await new Response(new Blob([JSON.stringify(crudo)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  return { storage: { from: () => ({ download: () => Promise.resolve(crudo ? { data: new Blob([bytes]), error: null } : { data: null, error: { message: "no está" } }) }) } };
}

Deno.test("la carga sale del nivel; sin nivel o con mal comportamiento rige la general, y la del pedido manda", () => {
  assertEquals((["bajo", "con_observaciones", "deteriorado", "mal_comportamiento", null] as const).map((n) => parametrosSegunElRiesgo(BASE, n).cargaMaxima), [0.6, 0.5, 0.4, 0.4, 0.4]);
  assertEquals(parametrosSegunElRiesgo(BASE, "bajo", { cargaMaxima: 0.3, margenJusto: 0.1 }), { cargaMaxima: 0.3, margenJusto: 0.1 });
});

Deno.test("el nivel leído del crudo guardado es el de la consulta, y mira Equifax", async () => {
  const consulta = { raw, cedula: CEDULA, consultadaEl: AHORA, corteIess: CORTE_IESS_CONOCIDO };
  const db = await base({ capturadoEl: AHORA, raw });
  const leido = (buro: Record<string, unknown> | null) =>
    leerElNivelDeRiesgo(db, { crudo_ruta: "x" }, CEDULA, buro && { consultaId: "c", consultadoEl: AHORA, estructura: buro }, BASE);
  assertEquals(await leido(null), nivelDeRiesgoDeLaConsulta(consulta, null, BASE));
  assert((await leido(null)) !== "mal_comportamiento");
  assertEquals(await leido(estructura([enMora])), "mal_comportamiento");
});

Deno.test("sin crudo guardado no hay nivel; con uno que no se puede leer, falla y no mide con otra carga", async () => {
  assertEquals(await leerElNivelDeRiesgo(await base(null), { crudo_ruta: null }, CEDULA, null, BASE), null);
  const db = await base(null);
  await assertRejects(() => leerElNivelDeRiesgo(db, { crudo_ruta: "x" }, CEDULA, null, BASE));
});

Deno.test("la pensión alimenticia de un crudo viejo se lee con su nombre de hoy", () => {
  assertEquals(conLaClaveActualDeLaPension({ a: 1, pensionAlimenticiaAnterior: 2 }), { a: 1, pensionAlimenticiaProveedorInfo1: 2 });
  assertEquals(conLaClaveActualDeLaPension({ pensionAlimenticiaProveedorInfo1: 3, pensionAlimenticiaAnterior: 2 }), { pensionAlimenticiaProveedorInfo1: 3, pensionAlimenticiaAnterior: 2 });
});
