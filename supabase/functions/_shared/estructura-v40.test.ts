// estructura-v40 (2026-12-28): la licencia, las multas y los seguros sin respuesta son «sin dato», no «no tiene». Datos inventados.
import { assertEquals } from "jsr:@std/assert@1";
import { conLosValoresDeAntes } from "./campos-sin-dato.ts";
import { buildStandardProfile } from "./process.ts";
import type { RespuestaProveedorInfo1 } from "./types.ts";

const ok = (data: unknown) => ({ status: "ok", data });
const SANAS = {
  licenciaConducir: ok({ licencia: [{ puntos: "30" }] }),
  deudasAnt: ok({ deudaAnts: [] }),
  deudasAmt: ok({ deudaAmt: [] }),
  deudasEmov: ok({ deudaEmov: [{ infraccion: [{}], valorAdeudado: "20" }] }),
  siniestros: ok({ siniestros: [] }),
  polizas: ok({ polizas: [] }),
};
const transito = (cambios: Record<string, unknown> = {}) =>
  buildStandardProfile({ ...SANAS, ...cambios } as unknown as RespuestaProveedorInfo1, "0000000000", "2026-10").profile.transitoVehicular;

Deno.test("con todas las fuentes, los valores de siempre y sin marca", () => {
  const t = transito();
  assertEquals([t.tieneLicenciaVigente, t.puntosLicencia, t.numeroMultas, t.valorAdeudadoTransito, t.numeroSiniestros, t.numeroPolizas], [true, 30, 1, 20, 0, 0]);
  assertEquals(t.camposSinDato, undefined);
  // Contestó vacío: no tiene licencia.
  assertEquals(transito({ licenciaConducir: ok({ licencia: [] }) }).tieneLicenciaVigente, false);
});

Deno.test("la licencia que no contestó es sin dato, y lo demás queda igual", () => {
  const t = transito({ licenciaConducir: { status: "faltante", data: null, errorMessage: "WARN" } });
  assertEquals([t.tieneLicenciaVigente, t.puntosLicencia, t.numeroMultas], [null, null, 1]);
  assertEquals(t.camposSinDato, { tieneLicenciaVigente: false, puntosLicencia: null });
});

Deno.test("con una de las tres de multas caída, el total es sin dato y se guarda lo que dijeron las otras", () => {
  const t = transito({ deudasAnt: { status: "faltante", data: null, errorMessage: "500" } });
  assertEquals([t.numeroMultas, t.valorAdeudadoTransito, t.tieneLicenciaVigente], [null, null, true]);
  assertEquals(t.camposSinDato, { numeroMultas: 1, valorAdeudadoTransito: 20 });
  assertEquals(conLosValoresDeAntes({ t: 1, transitoVehicular: t }).transitoVehicular.numeroMultas, 1);
});
