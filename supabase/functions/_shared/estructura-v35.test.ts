// estructura-v35 (2026-12-22): la renta con su fuente en error es «sin dato», no «no hay», y no
// borra el segmento. Datos inventados.
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { conLosValoresDeAntes } from "./campos-sin-dato.ts";
import { buildStandardProfile } from "./process.ts";
import type { RespuestaProveedorInfo1 } from "./types.ts";

const ok = (data: unknown) => ({ status: "ok", data });
const RUC = { ruc: "0000000000001", fecha_inscripcion_ruc: "2020/01/10", fecha_inicio_actividades: "2020/01/10", obligado: "NO" };
const EN_ERROR = { status: "error", data: null, errorMessage: "E005: ERROR EN EL SERVIDOR DE LA FUENTE" };

function perfil(renta: unknown, contribuyentes: unknown[] = []) {
  const crudo = {
    general: ok({ personaNatural: { identificacion: "0000000000", nombre: "PRUEBA FICTICIO UNO", fechaNacimiento: "1985-05-05" } }),
    basesInternas: ok({ tiess: [] }),
    trabajoHistoricosMecanizado: ok({ mecanizadoEmpleados: [] }),
    trabajoHistoricos: ok({ trabajosHistoricos: [] }),
    empleados: ok({ empleados: [] }),
    administraciones: ok({ administraciones: [] }),
    cumplimientoPatronal: ok({ afiliaciones: [] }),
    contribuyente: ok({ datosContribuyente: contribuyentes }),
    establecimientoActEconomica: ok({ datosEstablecimientoActEco: contribuyentes.length ? [{ num_establecimiento: "001", estado_establecimiento: "ABIERTO", act_economica: "VENTA INVENTADA" }] : [] }),
    jubilados: ok({ trabajos: [] }),
    afiliacionIssfacCertMedico: ok({ afiliaciones: [] }),
    afiliacionSiisspol: ok({ afiliacionSiisspol: [] }),
    pensionAlimenticiaProveedorInfo1: ok({ supas: [] }),
    sriImpuestoRenta: renta,
  } as unknown as RespuestaProveedorInfo1;
  return buildStandardProfile(crudo, "0000000000", "2026-10").profile;
}

Deno.test("la renta en error deja la renta y el ISD sin dato, y lo demás del grupo igual", () => {
  const { tributario } = perfil(EN_ERROR);
  assertEquals([tributario.generaImpuestoRenta, tributario.pagaISD, tributario.montoMaximoImpuestoRenta], [null, null, null]);
  assertEquals(tributario.esAfiliadoUnipersonal, false);
  assertEquals(Object.keys(tributario.camposSinDato!).length, 6);
  assertEquals(conLosValoresDeAntes({ tributario }).tributario.generaImpuestoRenta, false);
});

Deno.test("un faltante sigue siendo «no hay»", () => {
  const { tributario } = perfil({ status: "faltante", data: null });
  assertEquals(tributario.generaImpuestoRenta, false);
  assertEquals(tributario.camposSinDato, undefined);
});

Deno.test("con la renta en error el segmento se calcula igual", () => {
  const f = perfil(EN_ERROR, [RUC]).fuentesIngreso;
  assertEquals(f.segmento, "independiente");
  assert(!("segmento" in (f.camposSinDato ?? {})));
  assertEquals(f.detalle?.impuestoRentaPorAnio, null);
});

Deno.test("quien queda informal con la renta en error lleva el aviso en el motivo, y con faltante no", () => {
  const conError = perfil(EN_ERROR).fuentesIngreso;
  assertEquals(conError.segmento, "informal_o_sin_actividad");
  assertStringIncludes(conError.motivoSegmento, "El impuesto a la renta no se pudo consultar");
  assert(!perfil({ status: "faltante", data: null }).fuentesIngreso.motivoSegmento.includes("no se pudo consultar"));
});
