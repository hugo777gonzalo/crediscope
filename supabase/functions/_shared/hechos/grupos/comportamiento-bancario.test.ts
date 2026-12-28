// La prueba del grupo 1 (docs/capa-de-hechos.md, 5.2, puntos 1 y 5): cada campo
// de los dos grupos del perfil tiene su código, y las reglas que el crudo real
// no ejercita (el reloj, una fuente caída, D4) se prueban con crudos inventados.
// La paridad sobre los crudos inventados de scripts/crudos-sinteticos/ la corre
// probar-crudos-sinteticos.mjs; la del crudo real, comparar-hechos.mjs.
//
// deno test --allow-env --allow-read=supabase/functions supabase/functions/

import { assertEquals } from "jsr:@std/assert@1";
import { derivarHechos } from "../indice.ts";
import { perfilDesdeHechos } from "../perfil-desde-hechos.ts";
import type { Contexto, OperacionDeCredito } from "../tipos.ts";
import { CAMPOS_PENDIENTES, CATALOGO as BANCARIO } from "./comportamiento-bancario.ts";
import { CATALOGO as COOPERATIVAS } from "./cooperativas.ts";

const contexto = (fechaDeLaConsulta: string): Contexto => ({
  cedula: "0000000000",
  consulta: "perfil-de-prueba",
  fechaDeLaConsulta,
  corteIess: fechaDeLaConsulta.slice(0, 7),
  persona: { nombre: null, fechaDeNacimiento: null },
});

// Los campos del grupo en types.ts, leídos del archivo: un campo nuevo en el
// perfil sin su código en el catálogo corta acá, sin datos.
function camposDeTypes(grupo: string): string[] {
  const texto = Deno.readTextFileSync(new URL("../../types.ts", import.meta.url));
  const desde = texto.indexOf(`  ${grupo}: {`);
  const hasta = texto.indexOf("\n  };", desde);
  // camposSinDato es la marca del «sin dato» (estructura-v25), no un campo.
  return [...texto.slice(desde, hasta).matchAll(/^ {4}(\w+)\??:/gm)].map((m) => m[1]).filter((c) => c !== "camposSinDato");
}

Deno.test("cero campos sin procedencia: todo campo de los dos grupos tiene su código", () => {
  for (const [grupo, catalogo] of [["comportamientoBancario", BANCARIO], ["comportamientoCooperativas", COOPERATIVAS]] as const) {
    const campos = camposDeTypes(grupo);
    assertEquals(campos.length > 5, true, `no se leyeron los campos de ${grupo}`);
    const conCodigo = new Set(catalogo.flatMap((c) => (c.campoDelPerfil ? [c.campoDelPerfil] : [])));
    const pendientes = new Set(CAMPOS_PENDIENTES.map((p) => p.campo));
    assertEquals(campos.filter((c) => !conCodigo.has(`${grupo}.${c}`) && !pendientes.has(`${grupo}.${c}`)), [], grupo);
  }
});

const vacio = (fuente: string, lista: string) => ({ [fuente]: { status: "ok", data: { [lista]: [] } } });
const conBiessTerminadoEn = (fin: string) => ({
  basesInternas: {
    status: "ok",
    data: {
      tcredQuirografarios: [
        { numeroOperacion: "0000500", fechaConsesion: "10/03/2021", fechaFinCredito: fin, montoTransferido: 3000, saldoTotalCredito: 900, diasMoraAfi: 0, estadoOperacion: "VIGENTE" },
      ],
      tcredHipotecarios: [],
    },
  },
  ...vacio("creditoQuirografario", "prestamos"),
  ...vacio("creditoHipotecario", "prestamos"),
});
const valor = (doc: ReturnType<typeof derivarHechos>, codigo: string) => doc.hechos.find((h) => h.codigo === codigo)?.valor;

Deno.test("el reloj es la fecha de la consulta: un préstamo terminado lo es según cuándo se preguntó", () => {
  const crudo = conBiessTerminadoEn("15/09/2026");
  // Antes del fin, se debe; después, está terminado y se descarta.
  assertEquals(valor(derivarHechos(crudo, contexto("2026-09-01T12:00:00-05:00")), "biess.tiene"), true);
  const despues = derivarHechos(crudo, contexto("2026-10-01T12:00:00-05:00"));
  assertEquals(valor(despues, "biess.tiene"), false);
  assertEquals(despues.hechos.find((h) => h.codigo === "biess.tiene")?.descartados?.[0].motivo, "terminado_en_la_base_interna");
});

// estructura-v33: cada préstamo lleva lo que la capacidad de pago necesita para estimar un hipotecario como lo informa Equifax.
// Crudo inventado: un hipotecario que está en las dos fuentes (sale con la operación de la fuente de préstamos, con su saldo y
// su corte, y con la tasa y la cuota estimada de la base interna) y otro que sólo está en la base interna (su saldo es una foto
// vieja y no tiene corte).
Deno.test("estructura-v33: operacionesIessBiess lleva monto, concesión, tasa, cuota estimada y la fuente y el corte del saldo", () => {
  const crudo = {
    basesInternas: {
      status: "ok",
      data: {
        tcredQuirografarios: [],
        tcredHipotecarios: [
          { srNrooperaciongaf: "0000700", srFecprimerdesembolso: "03/05/2019", srMontofinanciado: 80000, srSaldototalcredito: 70000, srDiasmoraafi: 0, srFecfincredito: "03/05/2044", srTasaactual: "8.69", cuotaEstimada: 700.55, srEstadocredito: "VIGENTE" },
          { srNrooperaciongaf: "0000800", srFecprimerdesembolso: "15/06/2015", srMontofinanciado: 40000, srSaldototalcredito: 30000, srDiasmoraafi: 0, srFecfincredito: "31/05/2035", srTasaactual: "10.27", cuotaEstimada: 410.55, srEstadocredito: "VIGENTE" },
        ],
      },
    },
    ...vacio("creditoQuirografario", "prestamos"),
    creditoHipotecario: {
      status: "ok",
      data: {
        prestamos: [
          { nroOperacion: "0000700", fechaConcesion: "03/05/2019", valorPrestamo: 80000, valorPorVencer: 61000, valorVencido: 500, plazoOriginal: 300, diasMora: 0, estado: "PV", fechaCorte: "01/02/2026" },
        ],
      },
    },
  };
  const doc = derivarHechos(crudo, contexto("2026-10-03T12:00:00-05:00"));
  const ops = perfilDesdeHechos(doc, "comportamientoBancario").operacionesIessBiess as Array<Record<string, unknown>>;
  assertEquals(ops.length, 2);
  assertEquals(ops[0], {
    tipo: "hipotecario", saldo: 61500, fechaFin: "2044-05-03", monto: 80000, fechaConcesion: "2019-05-03", tasaAnual: 0.0869, cuotaEstimada: 700.55,
    fuenteDelSaldo: "prestamos", fechaCorte: "2026-02-01",
  });
  assertEquals(ops[1], {
    tipo: "hipotecario", saldo: 30000, fechaFin: "2035-05-31", monto: 40000, fechaConcesion: "2015-06-15", tasaAnual: 0.1027, cuotaEstimada: 410.55,
    fuenteDelSaldo: "base_interna", fechaCorte: null,
  });
});

Deno.test("estructura-v33: sin tasa ni cuota estimada (sólo la fuente de préstamos) los campos quedan en null, no en cero", () => {
  const crudo = {
    basesInternas: { status: "ok", data: { tcredQuirografarios: [], tcredHipotecarios: [] } },
    ...vacio("creditoQuirografario", "prestamos"),
    creditoHipotecario: {
      status: "ok",
      data: { prestamos: [{ nroOperacion: "0000900", fechaConcesion: "24/07/2023", valorPrestamo: 90000, valorPorVencer: 84000, valorVencido: 0, plazoOriginal: 300, diasMora: 0, estado: "PV", fechaCorte: "01/02/2026" }] },
    },
  };
  const ops = perfilDesdeHechos(derivarHechos(crudo, contexto("2026-10-03T12:00:00-05:00")), "comportamientoBancario").operacionesIessBiess as Array<Record<string, unknown>>;
  assertEquals(ops, [{
    tipo: "hipotecario", saldo: 84000, fechaFin: "2048-07-24", monto: 90000, fechaConcesion: "2023-07-24", tasaAnual: null, cuotaEstimada: null,
    fuenteDelSaldo: "prestamos", fechaCorte: "2026-02-01",
  }]);
});

Deno.test("el mismo crudo da el mismo documento", () => {
  const crudo = conBiessTerminadoEn("15/09/2030");
  const a = JSON.stringify(derivarHechos(crudo, contexto("2026-10-01T12:00:00-05:00")));
  assertEquals(JSON.stringify(derivarHechos(structuredClone(crudo), contexto("2026-10-01T12:00:00-05:00"))), a);
});

const fila = (calificacion: string, extra: Record<string, string> = {}) => ({
  fecha: "2026/08/31", entnombre: "BANCO FICTICIO", riesgo: "T", calificacion, saldoVigente: "0", noDevengaInteres: "0",
  judicial: "0", castigo: "0", mora: "0", saldomora: "0", ...extra,
});

Deno.test("D4: una operación de bancos en atraso no tiene días; la calificación no se traduce", () => {
  const crudo = {
    buroCreditoSuper: { status: "ok", data: { datosSuper: [fila("D", { mora: "120.00" })] } },
    ...vacio("buroCreditoDiners", "datosSuper"),
  };
  const doc = derivarHechos(crudo, contexto("2026-10-01T12:00:00-05:00"));
  const op = doc.entidades.find((e) => (e.atributos as OperacionDeCredito).sistema === "bancos")!.atributos as OperacionDeCredito;
  assertEquals([op.calificacion, op.diasDeMora, op.saldoVencido], ["D", null, 120]);
  assertEquals(doc.hechos.some((h) => h.codigo.startsWith("ban.") && h.unidad === "dias"), false);
  // El corte de bancos es el `fecha` de la fila.
  assertEquals(doc.hechos.find((h) => h.codigo === "ban.saldo.vencido")?.fechaDelDato, "2026-08-31");
});

// estructura-v25: con Diners caída, los 900 de Super no son el total. Hasta la
// v24 el perfil los escribía como si lo fueran, y 0 en cooperativas.
Deno.test("una fuente que no contestó: el hecho no tiene valor, el campo queda sin dato y el parcial es lo de antes", () => {
  const crudo = {
    buroCreditoSuper: { status: "ok", data: { datosSuper: [fila("A1", { saldoVigente: "900.00" })] } },
    buroCreditoDiners: { status: "error", data: null },
    buroCreditoCoop: { status: "faltante" },
  };
  const doc = derivarHechos(crudo, contexto("2026-10-01T12:00:00-05:00"));
  const h = doc.hechos.find((x) => x.codigo === "ban.saldo.por_vencer")!;
  assertEquals([h.valor, h.calidad, h.motivo, h.parcial, h.registros], [null, "no_disponible", "fuente_sin_respuesta", 900, []]);
  const coop = perfilDesdeHechos(doc, "comportamientoCooperativas");
  assertEquals([coop.numeroOperaciones, coop.diasMoraMaxima], [null, null]);
  assertEquals((coop.camposSinDato as Record<string, unknown>).numeroOperaciones, 0);
  const banco = perfilDesdeHechos(doc, "comportamientoBancario");
  assertEquals([banco.saldoTotalVigente, banco.peorCalificacionRiesgo, banco.tieneCreditoIessBiess], [null, null, null]);
  const antes = banco.camposSinDato as Record<string, unknown>;
  assertEquals([antes.saldoTotalVigente, antes.peorCalificacionRiesgo, antes.numeroOperacionesBuroCredito, antes.tieneCreditoIessBiess], [900, "A1", 1, false]);
});

Deno.test("sin fuentes caídas el grupo no lleva camposSinDato", () => {
  const crudo = {
    ...vacio("buroCreditoSuper", "datosSuper"), ...vacio("buroCreditoDiners", "datosSuper"), ...vacio("deudores", "deudores"),
    ...vacio("retails", "retails"), ...vacio("buroCreditoCoop", "datosSuper"), ...vacio("creditoQuirografario", "prestamos"),
    ...vacio("creditoHipotecario", "prestamos"), basesInternas: { status: "ok", data: {} },
  };
  const doc = derivarHechos(crudo, contexto("2026-10-01T12:00:00-05:00"));
  for (const g of ["comportamientoBancario", "comportamientoCooperativas"]) assertEquals("camposSinDato" in perfilDesdeHechos(doc, g), false, g);
});

Deno.test("una prima de seguro no es figurar en el registro de deudores; otro motivo, o ninguno, sí", () => {
  const con = (...motivos: unknown[]) => derivarHechos({ deudores: { status: "ok", data: { deudores: [{ nombreAseguradora: "ASEGURADORA FICTICIA", encabezados: motivos.map((motivoDeudor, i) => ({ nroPoliza: `P${i}`, motivoDeudor })) }] } } }, contexto("2026-12-22T12:00:00-05:00"));
  const figura = (doc: ReturnType<typeof derivarHechos>) => doc.hechos.find((x) => x.codigo === "ban.registro_deudores.figura")!;
  const primas = figura(con("POR PRIMAS", "por primas "));
  assertEquals([primas.valor, primas.descartados?.map((d) => d.motivo)], [false, ["prima_de_seguro"]]);
  assertEquals(perfilDesdeHechos(con("POR PRIMAS"), "comportamientoBancario").figuraEnRegistroDeudores, false);
  assertEquals(figura(con("POR PRIMAS", "POR DOCUMENTOS")).valor, true);
  assertEquals(figura(con(null)).valor, true);
  assertEquals(figura(con()).valor, true); // una fila sin pólizas no se sabe qué es: cuenta
});

Deno.test("«la fuente dice que no hay» es un valor con la respuesta como registro", () => {
  const crudo = { ...vacio("buroCreditoCoop", "datosSuper"), ...vacio("retails", "retails"), ...vacio("deudores", "deudores") };
  const doc = derivarHechos(crudo, contexto("2026-10-01T12:00:00-05:00"));
  for (const [codigo, esperado] of [["coop.saldo.total", 0], ["ret.deudas.cantidad", 0], ["ban.registro_deudores.figura", false]] as const) {
    const h = doc.hechos.find((x) => x.codigo === codigo)!;
    assertEquals([h.valor, h.calidad], [esperado, "confirmado_por_tercero"], codigo);
    assertEquals(h.registros.every((r) => r.indice === undefined && r.lista !== undefined), true, codigo);
  }
  // Sin filas no hay máximo: no aplica, y el perfil sigue en null.
  assertEquals(doc.hechos.find((x) => x.codigo === "coop.mora.dias_max")?.motivo, "no_aplica");
  assertEquals(perfilDesdeHechos(doc, "comportamientoCooperativas").diasMoraMaxima, null);
});

// estructura-v26 (D6 del negocio): la operación que viene en Super y en Diners
// se cuenta una vez. Medido el 2026-11-20, hoy no le pasa a nadie: esto prueba
// que, si la fuente empieza a mandarla repetida, la deuda no se duplica en el
// perfil ni en la capacidad de pago.
Deno.test("ban.union@1: la misma operación en Super y en Diners cuenta una vez, en el perfil y en la capacidad", async () => {
  const { datosDeCapacidad } = await import("../../capacidad-de-pago.ts");
  const tarjeta = (saldoVigente: string, extra: Record<string, string> = {}) => fila("A1", { codEntidad: "2001", entnombre: "TARJETA FICTICIA", saldoVigente, ...extra });
  const crudoCon = (diners: Record<string, string>[]) => ({
    buroCreditoSuper: { status: "ok", data: { datosSuper: [tarjeta("1200.00")] } },
    buroCreditoDiners: { status: "ok", data: { datosSuper: diners } },
  });
  const unida = derivarHechos(crudoCon([tarjeta("1200.40")]), contexto("2026-10-01T12:00:00-05:00"));
  const banco = perfilDesdeHechos(unida, "comportamientoBancario");
  assertEquals([banco.numeroOperacionesBuroCredito, banco.saldoTotalVigente], [1, 1200]);
  const entidad = unida.entidades.find((e) => e.union?.regla === "ban.union@1")!;
  assertEquals([entidad.vistas.map((v) => v.registro.fuente), entidad.union?.criterio], [["buroCreditoSuper", "buroCreditoDiners"], "monto_y_fecha"]);
  const dif = unida.diferencias.find((d) => d.codigo === "dif.ban.posible_repetida")!;
  assertEquals([dif.manda.valor, dif.cede[0].valor, dif.magnitud.absoluta], [1200, 1200.4, 0.4]);
  const saldoBancos = (perfil: Record<string, unknown>) =>
    datosDeCapacidad({ comportamientoBancario: perfil }, null).deudasSinCuota.find((d) => d.concepto === "Bancos")?.saldo;
  assertEquals(saldoBancos(banco), 1200);

  // Otro corte, otra calificación o la deuda a más de un dólar: otra operación.
  for (const diners of [tarjeta("1200.00", { fecha: "2026/07/31" }), tarjeta("1200.00", { calificacion: "A2" }), tarjeta("1201.50")]) {
    const doc = derivarHechos(crudoCon([diners]), contexto("2026-10-01T12:00:00-05:00"));
    assertEquals(perfilDesdeHechos(doc, "comportamientoBancario").numeroOperacionesBuroCredito, 2, JSON.stringify(diners));
    assertEquals(doc.entidades.some((e) => e.union !== null && e.union.regla === "ban.union@1"), false);
  }
  // Una deuda en cero no prueba que sea la misma: no se une.
  const enCero = derivarHechos(
    { buroCreditoSuper: { status: "ok", data: { datosSuper: [tarjeta("0")] } }, buroCreditoDiners: { status: "ok", data: { datosSuper: [tarjeta("0")] } } },
    contexto("2026-10-01T12:00:00-05:00"),
  );
  assertEquals(perfilDesdeHechos(enCero, "comportamientoBancario").numeroOperacionesBuroCredito, 2);
});

// estructura-v37 (negocio, 2026-12-08): la parte de Diners de los totales de bancos, para que la capacidad de pago la cuente
// como una tarjeta cuando no hay buró.
Deno.test("ban.saldo.diners: la deuda propia de Diners, sin la unida a Super ni la de garante, y dentro de los totales", () => {
  const tarjeta = (saldoVigente: string, extra: Record<string, string> = {}) => fila("A1", { entnombre: "TARJETA FICTICIA", saldoVigente, ...extra });
  const crudo = {
    buroCreditoSuper: { status: "ok", data: { datosSuper: [fila("A1", { saldoVigente: "5000.00" })] } },
    buroCreditoDiners: {
      status: "ok",
      data: { datosSuper: [tarjeta("800.00"), tarjeta("200.00", { mora: "50.00" }), tarjeta("300.00", { riesgo: "G" }), fila("A1", { saldoVigente: "5000.00" })] },
    },
  };
  const doc = derivarHechos(crudo, contexto("2026-10-01T12:00:00-05:00"));
  const banco = perfilDesdeHechos(doc, "comportamientoBancario");
  // La fila de 5.000 de Diners es la misma operación que la de Super (monto y corte): se cuenta una vez y no es de Diners. La de garante no es propia.
  assertEquals(banco.deudaEnDiners, 1050);
  assertEquals([banco.saldoTotalVigente, banco.deudaEnAtraso, banco.numeroOperacionesBuroCredito], [6000, 50, 3]);
  // Es la parte de los totales: no los cambia, y bancos + Diners cierran.
  assertEquals((banco.saldoTotalVigente as number) + (banco.deudaEnAtraso as number) - (banco.deudaEnDiners as number), 5000);
  const hecho = doc.hechos.find((h) => h.codigo === "ban.saldo.diners")!;
  assertEquals([hecho.valor, hecho.calidad, hecho.registros.every((r) => r.fuente === "buroCreditoDiners")], [1050, "confirmado_por_tercero", true]);
  // Sin Diners no hay deuda de Diners: la fuente dice que no hay.
  const sinDiners = derivarHechos({ buroCreditoSuper: { status: "ok", data: { datosSuper: [fila("A1", { saldoVigente: "900.00" })] } }, ...vacio("buroCreditoDiners", "datosSuper") }, contexto("2026-10-01T12:00:00-05:00"));
  const b0 = perfilDesdeHechos(sinDiners, "comportamientoBancario");
  assertEquals(b0.deudaEnDiners, 0);
  // Con Diners caída, el campo no tiene valor y su parcial es lo de las fuentes que contestaron (estructura-v25).
  const caida = derivarHechos({ buroCreditoSuper: { status: "ok", data: { datosSuper: [fila("A1", { saldoVigente: "900.00" })] } }, buroCreditoDiners: { status: "error", data: null } }, contexto("2026-10-01T12:00:00-05:00"));
  const bc = perfilDesdeHechos(caida, "comportamientoBancario");
  assertEquals([bc.deudaEnDiners, (bc.camposSinDato as Record<string, unknown>).deudaEnDiners], [null, 0]);
});

// estructura-v41 (negocio, 2026-12-28)
Deno.test("coop.operaciones.sin_cuota: cada operación al día con la cuota en cero, sin las castigadas ni las que están en mora", () => {
  const coop = (saldo: string, cuota: string, extra: Record<string, string> = {}) => ({ razon_social: "COOPERATIVA FICTICIA", num_operacion: `${saldo}-${cuota}`, codRuc: "1", num_dias_morosidad: "0", val_saldo_total: saldo, val_cuota_credito: cuota, ...extra });
  const derivar = (filas: unknown[], status = "ok") => derivarHechos({ buroCreditoCoop: { status, data: status === "ok" ? { datosSuper: filas } : null } }, contexto("2026-10-01T12:00:00-05:00"));
  const perfil = (doc: ReturnType<typeof derivar>) => perfilDesdeHechos(doc, "comportamientoCooperativas");
  const doc = derivar([
    coop("120000.0", "0.0"),
    coop("6100.5", "0.4"), // centavos: no es una cuota
    coop("90000.0", "603.0"), // un hipotecario: 0,67% del saldo es su cuota de verdad
    coop("3000.0", "150.0"),
    coop("1.0", "0.0", { num_dias_morosidad: "900", val_cart_castigada: "4000.0" }),
    coop("800.0", "0.0", { num_dias_morosidad: "12" }),
    coop("0.0", "0.0"),
  ]);
  assertEquals(perfil(doc).operacionesSinCuota, [{ saldo: 120000 }, { saldo: 6100.5 }]);
  assertEquals(perfil(doc).cuotaMensualTotal, 753.4);
  assertEquals(doc.hechos.find((h) => h.codigo === "coop.operaciones.sin_cuota")?.registros.length, 2);
  assertEquals(perfil(derivar([coop("3000.0", "150.0")])).operacionesSinCuota, []);
  // Sin respuesta de la fuente no es «ninguna»: queda sin dato.
  const caida = perfil(derivar([], "error"));
  assertEquals([caida.operacionesSinCuota, (caida.camposSinDato as Record<string, unknown>).operacionesSinCuota], [null, []]);
});

Deno.test("dif.biess.cantidad (E9): cuántos préstamos ve cada camino, por tipo, sin cambiar la cuenta unida", () => {
  const doc = derivarHechos(conBiessTerminadoEn("15/09/2026"), contexto("2026-10-01T12:00:00-05:00"));
  const difs = doc.diferencias.filter((d) => d.codigo === "dif.biess.cantidad");
  assertEquals(difs.map((d) => [d.sobre, d.manda.valor, d.cede[0].valor, d.cede[0].registro.lista, d.lectura]), [["biess.operaciones.cantidad.quirografario", 0, 1, "tcredQuirografarios", "esperada"]]);
  // La cuenta unida no cambia: el terminado se descarta igual.
  assertEquals(valor(doc, "biess.operaciones.cantidad"), 0);
  // Con una de las tres fuentes caída no se compara.
  const caida = { ...conBiessTerminadoEn("15/09/2026"), creditoHipotecario: { status: "error", data: null } };
  assertEquals(derivarHechos(caida, contexto("2026-10-01T12:00:00-05:00")).diferencias.filter((d) => d.codigo === "dif.biess.cantidad"), []);
});
