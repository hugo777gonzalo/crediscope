// Los aportes del IESS armados con el historial mecanizado cuando la base interna no contesta
// (aportes-del-mecanizado.ts): la forma de cada fila, cuándo reemplaza y cuándo no, y que el
// historial con la institución queda «sin dato» en vez de «no es cliente».
//
// deno test --allow-env --allow-read=supabase/functions supabase/functions/

import { assertEquals } from "jsr:@std/assert@1";
import { aportesDelMecanizado, conLosAportesDelMecanizado, esUnaBaseInternaReconstruida, ORIGEN_MECANIZADO } from "./aportes-del-mecanizado.ts";
import { analizarFuentesIngreso } from "./fuentes-ingreso.ts";
import { derivarHechos } from "./hechos/indice.ts";
import { perfilDesdeHechos } from "./hechos/perfil-desde-hechos.ts";
import type { Contexto } from "./hechos/tipos.ts";
import type { RespuestaProveedorInfo1 } from "./types.ts";

const CEDULA = "0000000000";
const NOMBRE = "PRUEBA FICTICIO MARTA";

// Una fila del mecanizado como la manda la fuente: el mes sin cero a la izquierda y las fechas en milisegundos.
const fila = (baseDate: string, extra: Record<string, unknown> = {}) => ({
  baseDate,
  rucEmpresa: "1790000000001",
  nombreEmpresa: "EMPRESA FICTICIA S.A.",
  tipoEmpresa: "2-EMPRESA PRIVADA",
  cargo: { idCargo: 1, nombre: "ANALISTA" },
  personaIngreso: { valor: 700, tipoIngreso: { nombre: "SALARIO" }, frecuenciaIngreso: { descripcion: "MENSUAL" }, valorRango: null },
  fechaIngreso: Date.UTC(2020, 2, 9, 5),
  fechaAfiliacionHasta: null,
  ...extra,
});

const crudo = (base: unknown, mecanizado: unknown): RespuestaProveedorInfo1 =>
  ({
    general: { status: "ok", data: { personaNatural: { nombre: NOMBRE } } },
    basesInternas: base,
    trabajoHistoricosMecanizado: mecanizado,
  }) as unknown as RespuestaProveedorInfo1;

const caida = { status: "error", data: null, errorMessage: "Proveedor_Info_1 respondió HTTP 500" };
const mecanizadoOk = (...filas: unknown[]) => ({ status: "ok", data: { estado: { codigo: "OK" }, mecanizadoEmpleados: filas } });

Deno.test("cada fila del mecanizado es un aporte de tiess, con los nombres y los formatos de tiess", () => {
  const [a, b] = aportesDelMecanizado(
    [fila("2026-8"), fila("2026-09", { fechaAfiliacionHasta: Date.UTC(2026, 9, 1, 5), personaIngreso: { valor: 812.5 } })],
    CEDULA,
    NOMBRE,
  );
  assertEquals(a, {
    ci: CEDULA, rucEmp: "1790000000001", tipEmp: "2-EMPRESA PRIVADA", nomEmp: "EMPRESA FICTICIA S.A.", nomAfi: NOMBRE,
    salario: "700", fecIng: "09/03/2020", fecSal: "", ocupacion: "ANALISTA", anio: 2026, mes: 8,
  });
  assertEquals([b.salario, b.fecSal, b.anio, b.mes], ["812.5", "01/10/2026", 2026, 9]);
});

Deno.test("una fila sin mes legible no es un aporte que se pueda ubicar", () => {
  assertEquals(aportesDelMecanizado([fila("sin fecha"), fila("2026-13"), fila(""), fila("2026-1")], CEDULA, NOMBRE).length, 1);
});

Deno.test("la base interna caída se reconstruye con el mecanizado y lo dice", () => {
  const raw = conLosAportesDelMecanizado(crudo(caida, mecanizadoOk(fila("2026-8"), fila("2026-9"))), CEDULA);
  assertEquals(raw.basesInternas.status, "ok");
  assertEquals(esUnaBaseInternaReconstruida(raw.basesInternas), true);
  assertEquals(raw.basesInternas.origen, ORIGEN_MECANIZADO);
  assertEquals(((raw.basesInternas.data as Record<string, unknown[]>).tiess).length, 2);
  // El motivo de la falla se conserva.
  assertEquals(raw.basesInternas.errorMessage, "Proveedor_Info_1 respondió HTTP 500");
});

Deno.test("una persona sin empleos en el mecanizado queda con aportes vacíos, no con la base caída", () => {
  const raw = conLosAportesDelMecanizado(crudo(caida, mecanizadoOk()), CEDULA);
  assertEquals(raw.basesInternas.status, "ok");
  assertEquals((raw.basesInternas.data as Record<string, unknown[]>).tiess, []);
});

Deno.test("no reemplaza lo que contestó la fuente, lo que apagó la configuración ni lo que no tiene de dónde salir", () => {
  const real = { status: "ok", data: { tiess: [{ anio: 2026, mes: 8 }], personasIncumplimientos: [] } };
  const conReal = crudo(real, mecanizadoOk(fila("2026-8")));
  assertEquals(conLosAportesDelMecanizado(conReal, CEDULA), conReal);
  const apagada = crudo({ status: "deshabilitado", data: null }, mecanizadoOk(fila("2026-8")));
  assertEquals(conLosAportesDelMecanizado(apagada, CEDULA).basesInternas.status, "deshabilitado");
  for (const mecanizado of [{ status: "error", data: null }, { status: "faltante", data: null }, { status: "deshabilitado", data: null }]) {
    const sinOrigen = crudo(caida, mecanizado);
    assertEquals(conLosAportesDelMecanizado(sinOrigen, CEDULA).basesInternas.status, "error");
  }
});

Deno.test("la clasificación de ingresos lee los aportes reconstruidos como los de tiess", () => {
  const meses = ["2026-5", "2026-6", "2026-7", "2026-8"];
  const raw = conLosAportesDelMecanizado(crudo(caida, mecanizadoOk(...meses.map((m) => fila(m)))), CEDULA);
  const analisis = analizarFuentesIngreso(raw, NOMBRE, "2026-08", CEDULA);
  assertEquals(analisis.apareceEnUltimoCorte, true);
  assertEquals(analisis.segmento, "dependiente_privado");
  assertEquals(analisis.pisoIngresoMensualReportado, 700);
});

const contexto: Contexto = {
  cedula: CEDULA,
  consulta: "perfil-de-prueba",
  fechaDeLaConsulta: "2026-10-01T12:00:00-05:00",
  corteIess: "2026-08",
  persona: { nombre: NOMBRE, fechaDeNacimiento: null },
};

Deno.test("con la base reconstruida el historial con la institución queda sin dato, no «no es cliente»", () => {
  const raw = conLosAportesDelMecanizado(crudo(caida, mecanizadoOk(fila("2026-8"))), CEDULA);
  const doc = derivarHechos(raw, contexto);
  const esCliente = doc.hechos.find((h) => h.codigo === "inst.es_cliente")!;
  assertEquals([esCliente.valor, esCliente.motivo], [null, "fuente_sin_respuesta"]);
  const perfil = perfilDesdeHechos(doc, "comportamientoInterno");
  assertEquals(perfil.esClienteInterno, null);
  assertEquals((perfil.camposSinDato as Record<string, unknown>).esClienteInterno, false);
  // Y la base interna real, sin operaciones, sigue diciendo «no es cliente».
  const real = derivarHechos(crudo({ status: "ok", data: { personasIncumplimientos: [], tiess: [] } }, mecanizadoOk()), contexto);
  assertEquals(real.hechos.find((h) => h.codigo === "inst.es_cliente")!.valor, false);
});

Deno.test("el perfil marca la base reconstruida y el modelo no lee «historial de pago» como consultado", async () => {
  const { buildStandardProfile } = await import("./process.ts");
  const { disponibilidadPorTema } = await import("./perfil-del-modelo.ts");
  const meses = ["2026-6", "2026-7", "2026-8"];
  const reconstruida = conLosAportesDelMecanizado(crudo(caida, mecanizadoOk(...meses.map((m) => fila(m)))), CEDULA);
  const { profile } = buildStandardProfile(reconstruida, CEDULA, "2026-08");
  assertEquals(profile.metaConsulta.baseInternaReconstruida, true);
  const d = disponibilidadPorTema(profile as unknown as Record<string, unknown>)!;
  assertEquals((d.temasConsultados as string[]).includes("aportes al IESS"), true);
  assertEquals((d.temasNoConsultados as string[]).includes("historial de pago con Proveedor_Info_1"), true);
  // Con la base interna real, sin la marca, sigue como antes.
  const real = crudo({ status: "ok", data: { tiess: [], personasIncumplimientos: [] } }, mecanizadoOk());
  const { profile: perfilReal } = buildStandardProfile(real, CEDULA, "2026-08");
  assertEquals("baseInternaReconstruida" in perfilReal.metaConsulta, false);
});
