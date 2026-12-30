// La salida base del estándar (paso 3 del plan de marco-v37): la matriz casilla por casilla, los límites, la celda, la dependencia
// de una cuota estimada, la Aprobación Directa y el margen de la IA. Personas inventadas: el repositorio es público.
//
// deno test --allow-env --allow-read=supabase/functions supabase/functions/_shared/estandar/

import { assert, assertEquals, assertThrows } from "jsr:@std/assert@1";
import { FUENTES } from "../calidad-de-la-consulta.ts";
import type { DatosDeCapacidad, ObligacionMensual } from "../capacidad-de-pago.ts";
import type { EntradaDeRiesgo, OperacionDeRiesgo } from "../riesgo/entrada.ts";
import type { HallazgoControlBloqueo } from "../types.ts";
import { configurarEstandar, plantillaCompleta } from "./configurar-estandar.ts";
import { bloqueDelIngreso, veredictosParaElModelo } from "../veredictos-del-modelo-v37.ts";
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
// Con un monto vencido: la letra es de hoy. Con USD 0 vencidos es un atraso ya regularizado (`regularizado`).
const banco = (calificacion: string) => op({ sistema: "bancos", calificacion, saldoVigente: 3000, saldoVencido: 200 });
const regularizado = (calificacion: string, extra: Partial<OperacionDeRiesgo> = {}) => op({ sistema: "bancos", calificacion, saldoVigente: 3000, saldoVencido: 0, ...extra });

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
      pensionAlimenticia: { enMora: false, deudaUsd: null }, impedimentoParaCargosPublicos: false, multasDeTransitoEnSalariosBasicos: 0,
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

// La cuota de USD 5.000 a 36 meses al 15,6% es cerca de 177. Sin otras cuotas, el sueldo decide el veredicto, y con más riesgo hace falta
// uno mayor: la carga máxima de la Base es 60, 50 y 40%.
const SUELDOS: Record<NivelDeRiesgo, Record<"alcanza" | "justo" | "alcanza_con_cambio" | "sin_medir", number>> = {
  bajo: { alcanza: 1500, justo: 340, alcanza_con_cambio: 250, sin_medir: 0 },
  con_observaciones: { alcanza: 1500, justo: 412, alcanza_con_cambio: 300, sin_medir: 0 },
  deteriorado: { alcanza: 1500, justo: 520, alcanza_con_cambio: 400, sin_medir: 0 },
  mal_comportamiento: { alcanza: 1500, justo: 520, alcanza_con_cambio: 400, sin_medir: 0 },
};
const OPERACION: Record<NivelDeRiesgo, () => OperacionDeRiesgo[]> = {
  bajo: () => [alDia()],
  con_observaciones: () => [alDia(), banco("A2")],
  deteriorado: () => [alDia(), banco("B1")],
  mal_comportamiento: () => [alDia(), banco("E")],
};
// Un ingreso que sube compensa la mora de hoy: así se ve lo que da la matriz, sin la regla que niega.
const COMPENSADA: Partial<EntradaDeRiesgo> = { ingresoReportado: { promedioUltimos6: 900, promedioUltimos12: 700, ingresoMensual: 900 } };
const ESPERADO: Record<NivelDeRiesgo, Record<keyof typeof SUELDOS.bajo, Salida>> = {
  bajo: { alcanza: "aprobar", justo: "aprobar", alcanza_con_cambio: "cambio_de_condiciones", sin_medir: "condicionado" },
  con_observaciones: { alcanza: "aprobar", justo: "revisar", alcanza_con_cambio: "cambio_de_condiciones", sin_medir: "condicionado" },
  deteriorado: { alcanza: "condicionado", justo: "revisar", alcanza_con_cambio: "revisar", sin_medir: "revisar" },
  mal_comportamiento: { alcanza: "negar", justo: "negar", alcanza_con_cambio: "negar", sin_medir: "negar" },
};
for (const [nivel, fila] of Object.entries(ESPERADO) as Array<[NivelDeRiesgo, typeof ESPERADO.bajo]>) {
  for (const [capacidad, salida] of Object.entries(fila) as Array<[keyof typeof SUELDOS.bajo, Salida]>) {
    Deno.test(`matriz Base: ${nivel} y ${capacidad} da ${salida}`, () => {
      const r = calcular({ sueldo: SUELDOS[nivel][capacidad], operaciones: OPERACION[nivel](), riesgo: COMPENSADA });
      assertEquals([r.riesgo.nivel, r.capacidadParaLaMatriz, r.salida], [nivel, capacidad, salida]);
      if (salida === "condicionado") assert(r.requisitos.length > 0);
      if (salida === "cambio_de_condiciones") assert(r.oferta && r.oferta.monto >= 1000 && r.oferta.monto < 5000);
      if (salida === "negar" || salida === "revisar") assertEquals([r.requisitos, r.oferta], [[], null]);
      // Sin nada que compense la mora de hoy, lo que era Revisar es Negar; lo demás no cambia.
      if (nivel === "deteriorado") assertEquals(calcular({ sueldo: SUELDOS[nivel][capacidad], operaciones: OPERACION[nivel]() }).salida, salida === "revisar" ? "negar" : salida);
    });
  }
}

// Con mora en el perfil, lo que paga no prueba ingreso (no hay 3a) y el sueldo es lo único que se midió.
const CON_MORA = { comportamientoCooperativas: { diasMoraMaxima: 5 } };
Deno.test("no alcanza: con el ingreso verificado, negar y la IA sube a Revisar; con uno inferido, el sustento de ingreso", () => {
  const r = calcular({ sueldo: 500, obligaciones: [cuota(270)], perfil: CON_MORA });
  assertEquals([r.celda, r.capacidadParaLaMatriz, r.salida, r.motivo], ["verificado/probado", "no_alcanza", "negar", "no_alcanza"]);
  assertEquals([r.margen.subeHasta, r.margen.bajaHasta], ["revisar", null]);
  // Paga 10 al día: prueba 30 de ingreso y no entra ni el mínimo del producto. No se niega por eso.
  const inferido = calcular({ obligaciones: [cuota(10)] });
  assertEquals([inferido.celda, inferido.capacidadParaLaMatriz, inferido.salida, inferido.motivo], ["inferido/probado", "no_alcanza", "condicionado", "no_alcanza_con_un_ingreso_sin_verificar"]);
  assertEquals(pide(inferido), ["sustento_de_ingreso"]);
  assert((inferido.requisitos[0].ingresoNecesario ?? 0) > 300);
});

Deno.test("no alcanza con riesgo deteriorado no queda mejor que sin medir", () => {
  const r = calcular({ obligaciones: [cuota(10)], operaciones: [alDia(), banco("B1")], riesgo: COMPENSADA });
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
  // OFAC sin confirmar (negocio, 2026-12-24): lo mismo que el posible homónimo, por su propio control del estándar.
  const ofac = calcular({ sueldo: 1500, hallazgos: [{ code: "posible_coincidencia_ofac", message: "", bloqueante: false }] });
  assertEquals([ofac.salida, ofac.requisitos.map((r) => r.codigo)], ["condicionado", ["verificacion_de_identidad"]]);
  const enLista = calcular({ sueldo: 1500, hallazgos: [{ code: "homonimo_en_lista_control", message: "", bloqueante: false }] });
  assertEquals([enLista.salida, enLista.limites], ["aprobar", []]);
});

// ---------------------------------------------------------------- la mora, la demanda y la pensión

Deno.test("deteriorado pide el documento de lo que lo causa", () => {
  assertEquals(pide(calcular({ sueldo: 1500, operaciones: [alDia(), banco("B1")] })), ["certificado_de_estar_al_dia"]);
  const demanda = calcular({ sueldo: 1500, operaciones: [], riesgo: { demandasDeCobro: [{ anio: 2023, quienDemanda: "institucion_financiera" }] } });
  assertEquals([demanda.riesgo.nivel, pide(demanda).includes("certificado_del_juicio")], ["deteriorado", true]);
  // R6: por encima de la tolerancia, Revisar aunque alcance.
  const pension = calcular({ sueldo: 1500, riesgo: { ...COMPENSADA, pensionAlimenticia: { enMora: true, deudaUsd: 900 } } });
  assertEquals([pension.salida, pension.motivo], ["revisar", "pension_alimenticia_en_mora"]);
});

// ---------------------------------------------------------------- la cuota estimada

Deno.test("si el resultado depende de una cuota estimada, pide el estado de cuenta de esa deuda y no manda a revisar", () => {
  // Con observaciones: con la cuota estimada queda justo (Revisar) y sin ella alcanza (Aprobar).
  const r = calcular({ sueldo: 700, obligaciones: [estimada(120)], operaciones: [alDia(), banco("A2")] });
  assertEquals([r.capacidadParaLaMatriz, r.dependeDeCuotasEstimadas, r.salida, r.motivo], ["justo", true, "condicionado", "depende_de_una_cuota_estimada"]);
  assert(pide(r).includes("detalle_de_la_deuda_sin_cuota"));
  // No alcanza con la cuota estimada y sin ella entra un monto menor: falta el documento, no se ofrece un monto calculado sin esa deuda.
  const menor = calcular({ sueldo: 300, obligaciones: [estimada(160)], perfil: CON_MORA });
  assertEquals([menor.capacidadParaLaMatriz, menor.salida, menor.motivo, menor.oferta], ["no_alcanza", "condicionado", "depende_de_una_cuota_estimada", null]);
  // Sin ella alcanza justo, que con observaciones es Revisar: pide el documento igual, como si alcanzara.
  const justo = calcular({ sueldo: 412, obligaciones: [estimada(185)], perfil: CON_MORA, operaciones: [alDia(), banco("A2")] });
  assertEquals([justo.capacidadParaLaMatriz, justo.salida, justo.motivo], ["no_alcanza", "condicionado", "depende_de_una_cuota_estimada"]);
  // Si no cambia nada, se menciona y no mueve la salida.
  const igual = calcular({ sueldo: 3000, obligaciones: [estimada(65)] });
  assertEquals([igual.dependeDeCuotasEstimadas, igual.salida, igual.requisitos], [false, "aprobar", []]);
  // Una cuota que se reproduce (la anualidad del BIESS) no cuenta como estimada para esto.
  const biess = calcular({ sueldo: 700, obligaciones: [{ ...estimada(120), metodoDeEstimacion: "anualidad" }], operaciones: [alDia(), banco("A2")] });
  assertEquals([biess.dependeDeCuotasEstimadas, biess.salida], [false, "revisar"]);
});

Deno.test("para salir mejor tiene que alcanzarle contando todavía la cuarta parte de lo estimado (negocio, 2026-12-26)", () => {
  const parte = (parteQueSeCuentaAlProbar: number) => {
    const r = configurarEstandar({ plantilla: "base", cambios: { capacidad: { cuotaEstimadaDeDeudaSinCuota: { parteQueSeCuentaAlProbar } } } });
    assert(r.ok);
    return r.estandar;
  };
  // Con USD 900 estimados, la cuarta parte (225) ya pasa de la carga de un sueldo de 400: niega. Sin esa deuda le alcanzaba.
  const mucha: Caso = { sueldo: 400, obligaciones: [estimada(900)], perfil: CON_MORA };
  const niega = calcular(mucha);
  assertEquals([niega.salida, niega.motivo, niega.dependeDeCuotasEstimadas, niega.requisitos], ["negar", "no_alcanza", false, []]);
  // Con 0 es la regla anterior: se prueba como si la deuda no existiera.
  assertEquals([calcular({ ...mucha, estandar: parte(0) }).salida, calcular({ ...mucha, estandar: parte(0) }).motivo], ["condicionado", "depende_de_una_cuota_estimada"]);
  // Con 600 estimados, la cuarta parte (150) deja lugar para una cuota nueva: falta el documento. La mitad (300) no.
  const poca: Caso = { sueldo: 400, obligaciones: [estimada(600)], perfil: CON_MORA };
  assertEquals([calcular(poca).salida, calcular(poca).motivo], ["condicionado", "depende_de_una_cuota_estimada"]);
  assertEquals(calcular({ ...poca, estandar: parte(0.5) }).salida, "negar");
  // Quien ya entra con un monto menor no sube de escalón: se le sigue pidiendo el documento, aunque con la cuarta parte tampoco entre lo pedido.
  const menor = calcular({ sueldo: 400, obligaciones: [estimada(180)], perfil: CON_MORA });
  assertEquals([menor.capacidadParaLaMatriz, menor.salida, menor.motivo], ["alcanza_con_cambio", "condicionado", "depende_de_una_cuota_estimada"]);
  // Una cuota de otra deuda, que sí consta, no se achica.
  assertEquals(calcular({ ...poca, obligaciones: [estimada(600), cuota(200)] }).salida, "negar");
});

Deno.test("a quien la estimación le prueba el ingreso se lo sigue midiendo sin ella (negocio, 2026-12-26)", () => {
  // Paga al día 1.000, todo estimado: eso prueba el ingreso con que alcanza. Sin la estimación no hay ingreso: falta el documento.
  const caso: Caso = { obligaciones: [estimada(1000)], operaciones: [alDia(20000, 1000)], monto: 2000 };
  const r = calcular(caso);
  assertEquals([r.salida, r.dependeDeCuotasEstimadas, pide(r).includes("detalle_de_la_deuda_sin_cuota")], ["condicionado", true, true]);
  // La parte que se cuenta no mueve este lado.
  for (const parteQueSeCuentaAlProbar of [0, 0.5]) {
    const e = configurarEstandar({ plantilla: "base", cambios: { capacidad: { cuotaEstimadaDeDeudaSinCuota: { parteQueSeCuentaAlProbar } } } });
    assert(e.ok);
    assertEquals([calcular({ ...caso, estandar: e.estandar }).salida, calcular({ ...caso, estandar: e.estandar }).motivo], [r.salida, r.motivo]);
  }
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

Deno.test("aprobar con un ingreso inferido pide confirmarlo si la deuda subió mucho o hay sobreendeudamiento alto (negocio, 2026-12-24)", () => {
  // Sin sueldo: el ingreso lo prueba lo que paga al día.
  const con = (riesgo: Partial<EntradaDeRiesgo>, extra: Partial<Caso> = {}) => calcular({ obligaciones: [cuota(600)], operaciones: [alDia(20000, 600)], monto: 2000, riesgo, ...extra });
  const estable = con({ deudaDelBuro: { hoyUsd: 20000, hace12MesesUsd: 19000 }, sobreendeudamientoAlto: false });
  assertEquals([estable.salida, estable.celda], ["aprobar", "inferido/probado"]);
  // Sin reporte no se sabe, y no es un punto en contra.
  assertEquals(con({}).salida, "aprobar");
  for (const riesgo of [{ deudaDelBuro: { hoyUsd: 20000, hace12MesesUsd: 10000 } }, { deudaDelBuro: { hoyUsd: 20000, hace12MesesUsd: 0 } }, { sobreendeudamientoAlto: true }]) {
    const r = con(riesgo);
    assertEquals([r.salida, r.motivo, pide(r)], ["condicionado", "la_deuda_crece_sin_un_ingreso_verificado", ["confirmacion_del_ingreso"]]);
  }
  // Se duplicó, pero de 300 a 600.
  assertEquals(con({ deudaDelBuro: { hoyUsd: 600, hace12MesesUsd: 300 } }).salida, "aprobar");
  // Con un sueldo que alcanza solo, no.
  assertEquals(con({ sobreendeudamientoAlto: true }, { sueldo: 4000 }).salida, "aprobar");
});

Deno.test("un problema de pago de hoy que nada compensa niega, y uno viejo o compensado queda en revisar (negocio, 2026-12-24)", () => {
  const con = (riesgo: Partial<EntradaDeRiesgo>, extra: Partial<Caso> = {}) => calcular({ sueldo: 1500, riesgo, ...extra });
  const pension = { pensionAlimenticia: { enMora: true, deudaUsd: 9000 } };
  const niega = con(pension);
  assertEquals([niega.salida, niega.motivo, niega.margen.subeHasta, niega.riesgo.problemaDePagoDeHoy?.causas], ["negar", "problema_de_pago_de_hoy_sin_atenuante", "revisar", ["pension_alimenticia_sobre_la_tolerancia"]]);
  assertEquals(niega.recorrido.at(-2)?.salida, "revisar");
  // La estabilidad de 24 meses que trae el caso no alcanza; la deuda a la baja, sí.
  const baja = con({ ...pension, conBuro: true, bajaDelEndeudamiento12Meses: 0.5 });
  assertEquals([baja.salida, baja.riesgo.problemaDePagoDeHoy?.loCompensan], ["revisar", ["endeudamiento_a_la_baja"]]);
  // Es un dato del estándar.
  const estandar = configurarEstandar({ plantilla: "base", cambios: { riesgo: { problemaDePagoDeHoy: { sinAtenuante: "revisar" } } } });
  assert(estandar.ok);
  assertEquals(con(pension, { estandar: estandar.estandar }).salida, "revisar");
  // Con riesgo bajo no hay nada que compensar, ni con mora en la institución.
  const interna = con({ diasDeMoraConLaInstitucion: 90 });
  assertEquals([interna.salida, interna.riesgo.problemaDePagoDeHoy], ["aprobar", null]);
});

Deno.test("subir por una cuota estimada no esquiva un problema de pago de hoy (negocio, 2026-12-26)", () => {
  const pension = { pensionAlimenticia: { enMora: true, deudaUsd: 9000 } };
  // No le alcanza con lo estimado y sí con la cuarta parte.
  const deuda: Caso = { sueldo: 1500, obligaciones: [estimada(600)], operaciones: [alDia(), banco("B1")], perfil: CON_MORA };
  const sube = calcular({ ...deuda, riesgo: COMPENSADA });
  assertEquals([sube.riesgo.nivel, sube.salida, sube.motivo], ["deteriorado", "condicionado", "depende_de_una_cuota_estimada"]);
  const niega = calcular(deuda);
  assertEquals([niega.riesgo.problemaDePagoDeHoy?.causas, niega.riesgo.problemaDePagoDeHoy?.loCompensan], [["mora_vigente"], []]);
  assertEquals([niega.salida, niega.motivo, niega.dependeDeCuotasEstimadas, niega.requisitos, niega.oferta], ["negar", "problema_de_pago_de_hoy_sin_atenuante", false, [], null]);
  // La IA puede volver a Revisar, y el recorrido dice que había subido.
  assertEquals([niega.margen.subeHasta, niega.recorrido.at(-2)?.motivo], ["revisar", "depende_de_una_cuota_estimada"]);
  // Con el freno en Revisar no se toca a nadie.
  const suave = configurarEstandar({ plantilla: "base", cambios: { riesgo: { problemaDePagoDeHoy: { sinAtenuante: "revisar" } } } });
  assert(suave.ok);
  assertEquals(calcular({ ...deuda, estandar: suave.estandar }).salida, "condicionado");
  // A quien le alcanza sin que nada dependa de lo estimado, la matriz le da Aprobado con Requisitos y el freno no lo mira.
  const alcanza = calcular({ sueldo: 3000, operaciones: [alDia(), banco("B1")] });
  assertEquals([alcanza.salida, alcanza.motivo, alcanza.riesgo.problemaDePagoDeHoy?.causas], ["condicionado", "riesgo_deteriorado", ["mora_vigente"]]);
  assertEquals(calcular({ sueldo: 3000, riesgo: pension }).salida, "negar");
});

Deno.test("una pensión de poco monto con los créditos al día, o la mora de una deuda ajena, no alcanzan para negar (negocio, 2026-12-24)", () => {
  const pension = (deudaUsd: number) => ({ pensionAlimenticia: { enMora: true, deudaUsd } });
  const causas = (r: SalidaBase) => r.riesgo.problemaDePagoDeHoy?.causas;
  const chica = calcular({ sueldo: 1500, riesgo: pension(5000) });
  assertEquals([chica.salida, causas(chica)], ["revisar", []]);
  assertEquals(calcular({ sueldo: 1500, riesgo: pension(5001) }).salida, "negar");
  // Con un crédito en atraso, o sin saber si lo hay, el monto no alcanza para salvarla.
  assertEquals(calcular({ sueldo: 412, riesgo: pension(900), operaciones: [alDia(), banco("B1")] }).salida, "negar");
  assertEquals(calcular({ sueldo: 1500, riesgo: { ...pension(900), fuentesSinRespuesta: ["cooperativas"] } }).salida, "negar");

  const garante = op({ sistema: "bancos", calificacion: "E", rol: "garante", saldoVigente: 3000 });
  const ajena = calcular({ sueldo: 520, operaciones: [alDia(), garante] });
  assertEquals([ajena.riesgo.nivel, ajena.salida, causas(ajena)], ["deteriorado", "revisar", []]);
  // Si además tiene una propia del mismo peso, sí es suya.
  const conPropia = calcular({ sueldo: 520, operaciones: [alDia(), garante, banco("B1")] });
  assertEquals([conPropia.salida, causas(conPropia)], ["negar", ["mora_vigente"]]);
  const estandar = configurarEstandar({ plantilla: "base", cambios: { riesgo: { problemaDePagoDeHoy: { cuentaLaMoraComoGarante: true, pensionSolaHastaUsd: 0 } } } });
  assert(estandar.ok);
  assertEquals([calcular({ sueldo: 520, operaciones: [alDia(), garante], estandar: estandar.estandar }).salida, calcular({ sueldo: 1500, riesgo: pension(900), estandar: estandar.estandar }).salida], ["negar", "negar"]);
});

Deno.test("un atraso de hoy por un monto chico va como mucho a Revisar, y no baja a quien le alcanza (negocio, 2026-12-29)", () => {
  const chico = op({ sistema: "bancos", calificacion: "B2", saldoVigente: 3000, saldoVencido: 57, saldoNoDevenga: 24 });
  const sinAlcanzar: Caso = { sueldo: 412, operaciones: [alDia(), chico] };
  const r = calcular(sinAlcanzar);
  assertEquals([r.riesgo.nivel, r.salida, r.riesgo.problemaDePagoDeHoy?.causas], ["deteriorado", "revisar", []]);
  // Tampoco con la IA.
  assertEquals(r.margen.subeHasta, null);
  // El mismo caso con más de USD 150.
  assertEquals(calcular({ ...sinAlcanzar, operaciones: [alDia(), banco("B2")] }).salida, "negar");
  // Lo que había subido por una cuota estimada vuelve a Revisar.
  const estimado = calcular({ sueldo: 1500, obligaciones: [estimada(600)], operaciones: [alDia(), chico], perfil: CON_MORA });
  assertEquals([estimado.salida, estimado.motivo, estimado.recorrido.at(-2)?.salida, estimado.dependeDeCuotasEstimadas], ["revisar", "atraso_de_un_monto_chico", "condicionado", false]);
  // A quien le alcanza no lo toca: Aprobado con Requisitos, con el certificado.
  const alcanza = calcular({ sueldo: 3000, operaciones: [alDia(), chico] });
  assertEquals([alcanza.salida, alcanza.requisitos.map((x) => x.codigo).includes("certificado_de_estar_al_dia")], ["condicionado", true]);
  const estandar = configurarEstandar({ plantilla: "base", cambios: { riesgo: { problemaDePagoDeHoy: { cuentaLaMoraDeMontoChico: true } } } });
  assert(estandar.ok);
  assertEquals(calcular({ ...sinAlcanzar, estandar: estandar.estandar }).salida, "negar");
});

Deno.test("la carga máxima es la del nivel de riesgo: 60, 50 y 40% en la Base (negocio, 2026-12-24)", () => {
  const carga = (operaciones: OperacionDeRiesgo[], estandar = plantillaCompleta("base")) => calcular({ sueldo: 1500, operaciones, estandar }).capacidad.capacidad.cargaMaxima;
  assertEquals([carga(OPERACION.bajo()), carga(OPERACION.con_observaciones()), carga(OPERACION.deteriorado()), carga(OPERACION.mal_comportamiento())], [0.6, 0.5, 0.4, 0.4]);
  assertEquals(carga(OPERACION.bajo(), plantillaCompleta("conservadora")), 0.5);
  // El mismo sueldo y el mismo pedido.
  assertEquals([calcular({ sueldo: 400 }).salida, calcular({ sueldo: 400, operaciones: OPERACION.deteriorado(), riesgo: COMPENSADA }).salida], ["aprobar", "revisar"]);
});

Deno.test("alcanzar justo con un ingreso sin verificar no sale peor que no alcanzar (negocio, 2026-12-24)", () => {
  // Paga 1.000 al día y con el margen prueba 2.400: la cuota nueva entra justo.
  const r = calcular({ obligaciones: [cuota(1000)], operaciones: [alDia(20000, 1000), banco("A2")] });
  assertEquals([r.capacidadParaLaMatriz, r.salida, r.motivo, pide(r)], ["justo", "condicionado", "alcanza_justo_con_un_ingreso_sin_verificar", ["sustento_de_ingreso"]]);
  // Con el ingreso verificado no hay nada que sustentar.
  assertEquals(calcular({ sueldo: 412, operaciones: OPERACION.con_observaciones() }).salida, "revisar");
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
  assertEquals([on.salida, on.margen], ["aprobacion_directa", { subeHasta: null, bajaHasta: "aprobar", citaUnAtenuanteDe: [] }]);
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
  // Una deuda de 12.000 estimada al 2,5% (300) pasa a 780: con un sueldo de 1.700 deja de alcanzar.
  const r = calcular({ ...DIRECTA, sueldo: 1700, obligaciones: [estimada(300)], datos: { deudasSinCuota: [{ concepto: "Bancos", saldo: 12000, origen: "x", cuotaEstimada: 300 }] } });
  assertEquals([r.capacidadParaLaMatriz, r.aprobacionDirecta.criterios.find((c) => c.codigo === "capacidad_con_estres")?.cumple], ["alcanza", false]);
});

// ---------------------------------------------------------------- el margen de la IA

Deno.test("el margen es de un escalón, no sube desde Cambio de Condiciones y nunca otorga la Aprobación Directa", () => {
  const margen = (c: Caso) => { const { subeHasta, bajaHasta } = calcular(c).margen; return [subeHasta, bajaHasta]; };
  assertEquals(margen({ sueldo: 1500 }), [null, "condicionado"]);
  assertEquals(margen({ sueldo: 250 }), [null, "revisar"]); // cambio de condiciones
  assertEquals(margen({ sueldo: 1500, operaciones: OPERACION.deteriorado() }), ["aprobar", "revisar"]); // condicionado
  assertEquals(margen({ sueldo: 412, operaciones: OPERACION.con_observaciones() }), ["condicionado", "negar"]); // revisar
  assertEquals(margen({}), [null, "revisar"]); // sin evidencia, la celda topa en Aprobado con Requisitos
  assertEquals(margen({ sueldo: 1500, operaciones: OPERACION.deteriorado(), riesgo: COMPENSADA, estandar: plantillaCompleta("conservadora") }), [null, "negar"]);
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

Deno.test("quien paga al día más que todo su sueldo no toma deuda nueva sin que se confirme su ingreso, y tampoco se le niega", () => {
  const r = calcular({ sueldo: 500, obligaciones: [cuota(600)] });
  assertEquals([r.yaPagaMasQueLoVerificado, r.salida, r.motivo, r.oferta], [true, "condicionado", "ya_paga_mas_que_lo_verificado", null]);
  // Sin exigir un documento: la institución decide cómo lo confirma (negocio, 2026-12-23).
  assertEquals(pide(r), ["confirmacion_del_ingreso"]);
  assert((r.requisitos[0].ingresoNecesario ?? 0) > 500);
  // Con el riesgo deteriorado sigue siendo Revisar.
  assertEquals(calcular({ sueldo: 500, obligaciones: [cuota(600)], operaciones: [alDia(), banco("B1")], riesgo: COMPENSADA }).salida, "revisar");
  // Con observaciones y lo justo quedaba en Revisar, peor que no alcanzar (negocio, 2026-12-24).
  assertEquals(calcular({ sueldo: 500, obligaciones: [cuota(900)], operaciones: [alDia(), banco("A2")] }).salida, "condicionado");
  // Paga menos que el sueldo, o no hay sueldo con qué comparar: el margen vale como siempre.
  for (const c of [{ sueldo: 700, obligaciones: [cuota(600)] }, { obligaciones: [cuota(600)] }]) {
    const igual = calcular(c);
    assertEquals([igual.yaPagaMasQueLoVerificado, igual.salida], [false, "cambio_de_condiciones"]);
    assert(igual.oferta);
  }
});

// ---------------------------------------------------------------- lo que leería la IA (marco-v37, 4a)

const condiciones = { monto: 5000, plazoMeses: 36, tasaNominalAnualPorcentaje: 15.6 };
const leeria = (s: SalidaBase, cuotasEstimadas = 0) => veredictosParaElModelo({ salidaBase: s, condiciones, esCreditoDeReferencia: true, cuotasEstimadas });
Deno.test("la IA lee la salida base, el margen y el hecho detrás del riesgo, sin las claves de las operaciones", () => {
  // deno-lint-ignore no-explicit-any
  const v = leeria(calcular({ sueldo: 1500 })) as any;
  assertEquals([v.salidaBase.salida, v.salidaBase.margen.puedeResponder, v.riesgo.miraElBuroDeLaInstitucion], ["aprobar", ["aprobar", "condicionado"], false]);
  assertEquals([v.capacidad.veredicto, v.capacidad.loPrueba, v.capacidad.credito.esDeReferencia], ["alcanza", "verificado_por_un_tercero", true]);
  const mora = op({ sistema: "bancos", diasDeMora: 95, saldoVencido: 900.4, delBuro: true });
  // deno-lint-ignore no-explicit-any
  const conMal = leeria(calcular({ sueldo: 1500, operaciones: [mora], riesgo: { conBuro: true, historialMensual: [{ mes: "2026-09", sector: "comercial", diasDeMoraMaxima: 152, vencido: 608.39 }] } })) as any;
  assertEquals([conMal.salidaBase.salida, conMal.riesgo.miraElBuroDeLaInstitucion], ["negar", true]);
  assertEquals(conMal.riesgo.motivos.map((m: Record<string, unknown>) => [m.codigo, m.sector, m.vencidoUsd, m.diasDeMoraMaxima, m.mes]), [
    ["mora_vigente", "sbs", 900, 95, undefined], ["historial", "comercial", 608, 152, "2026-09"],
  ]);
  assert(!/op-\d/.test(JSON.stringify(conMal)));
});

Deno.test("el ingreso lleva lo verificado y lo estimado con su rango, nunca sumados, y la estimación no mueve la capacidad", () => {
  const s = calcular({ sueldo: 500, obligaciones: [cuota(600)] });
  const con = (ingresoEstimado?: Parameters<typeof veredictosParaElModelo>[0]["ingresoEstimado"]) =>
    // deno-lint-ignore no-explicit-any
    veredictosParaElModelo({ salidaBase: s, condiciones, esCreditoDeReferencia: true, cuotasEstimadas: 0, ingresoEstimado }) as any;
  const estimado = con({ total: 1800.4, desde: 950, hasta: 3700 });
  const neto = estimado.ingreso.verificado;
  assert(neto > 0 && neto <= 500);
  assertEquals(estimado.ingreso, { verificado: neto, totalEstimado: 1800, totalEstimadoDesde: 950, totalEstimadoHasta: 3700, otrosIngresosEstimados: Math.round(1800.4 - s.capacidad.ingreso.escalera[0].ingresoAceptado!), sinEstimacion: null });
  const sin = con();
  assertEquals([sin.ingreso.verificado, sin.ingreso.totalEstimado, sin.ingreso.sinEstimacion], [neto, null, "no_calculado"]);
  assertEquals([sin.salidaBase, sin.capacidad], [estimado.salidaBase, estimado.capacidad]);
  assertEquals(con("sin_informacion_suficiente").ingreso.sinEstimacion, "sin_informacion_suficiente");
  // Sin sueldo no hay diferencia que decir, y un total menor que el sueldo no da un ingreso negativo.
  const total = { total: 400, desde: 200, hasta: 800 };
  assertEquals([bloqueDelIngreso(0, total).verificado, bloqueDelIngreso(0, total).otrosIngresosEstimados], [null, null]);
  assertEquals(bloqueDelIngreso(450, total).otrosIngresosEstimados, 0);
  assertThrows(() => bloqueDelIngreso(450, { total: 400, desde: 500, hasta: 800 }), Error, "no es coherente");
});

Deno.test("una pensión en mora le llega a la IA como de hoy, con los atenuantes del deteriorado", () => {
  const v = leeria(calcular({ sueldo: 1500, riesgo: { pensionAlimenticia: { enMora: true, deudaUsd: 900 } } }))! as { riesgo: { motivos: Array<{ codigo: string; vigente: boolean }>; atenuantesDelDeteriorado?: unknown[] } };
  assertEquals(v.riesgo.motivos.map((m) => [m.codigo, m.vigente]), [["pension_alimenticia_sobre_la_tolerancia", true]]);
  assertEquals(v.riesgo.atenuantesDelDeteriorado?.length, 4);
  assertEquals("atenuantesDelDeteriorado" in (leeria(calcular({ sueldo: 1500 }))! as { riesgo: object }).riesgo, false);
});

Deno.test("la mora de una deuda que garantiza le llega a la IA como ajena (c-298aebb8, 2026-12-24)", () => {
  const mora = (rol: "titular" | "garante") => {
    const v = leeria(calcular({ sueldo: 1500, operaciones: [alDia(), op({ sistema: "bancos", calificacion: "E", rol })] }))! as { riesgo: { motivos: Array<{ codigo: string; comoGarante?: boolean }> } };
    return v.riesgo.motivos.find((m) => m.codigo === "mora_vigente")?.comoGarante;
  };
  assertEquals([mora("garante"), mora("titular")], [true, undefined]);
});

Deno.test("sin ingreso no hay carga ni ingreso en cero, y una consulta incompleta no lleva veredictos", () => {
  // deno-lint-ignore no-explicit-any
  const v = leeria(calcular({})) as any;
  assertEquals([v.capacidad.veredicto, v.capacidad.ingresoConQueSeMidio, v.capacidad.cargaConElCreditoPorcentaje, v.capacidad.loPrueba], ["sin_medir", null, null, null]);
  assertEquals(leeria(calcular({ sueldo: 1500, estado: { ...TODAS, [de("obligatoria")]: "error" } })), null);
});

Deno.test("un atraso ya regularizado va a Revisar: ni niega ni se aprueba, y la IA no lo pasa de ahí (negocio, 2026-12-29)", () => {
  // Al que le alcanza justo, la letra B1 lo mandaba a Negar por un problema de pago de hoy.
  const b1 = calcular({ sueldo: 520, operaciones: [alDia(), regularizado("B1")] });
  assertEquals([b1.salida, b1.motivo], ["revisar", "atraso_regularizado"]);
  assertEquals(calcular({ sueldo: 520, operaciones: [alDia(), banco("B1")] }).salida, "negar");
  // A quien le alcanza no se le quita lo que ya tenía: Aprobado con Requisitos, con el certificado.
  const alcanza = calcular({ sueldo: 3000, operaciones: [alDia(), regularizado("B1")] });
  assertEquals([alcanza.salida, pide(alcanza)], ["condicionado", ["certificado_de_estar_al_dia"]]);
  // D y E negaban siempre: Revisar aunque le alcance, y nada más arriba.
  const e = calcular({ sueldo: 3000, operaciones: [alDia(), regularizado("E")] });
  assertEquals([e.salida, e.motivo, e.margen.subeHasta], ["revisar", "atraso_regularizado", null]);
  // Otro problema de pago de hoy sigue negando.
  assertEquals(calcular({ sueldo: 3000, operaciones: [alDia(), regularizado("E")], riesgo: { pensionAlimenticia: { enMora: true, deudaUsd: 9000 } } }).salida, "negar");
  const negar = configurarEstandar({ plantilla: "base", cambios: { riesgo: { atrasoRegularizado: "negar" } } });
  assert(negar.ok);
  // Apagada, la letra es de hoy; con USD 0 vencidos la B1 queda por debajo del monto chico, que tampoco niega.
  const deHoy = calcular({ sueldo: 520, operaciones: [alDia(), regularizado("B1")], estandar: negar.estandar });
  assertEquals([calcular({ sueldo: 3000, operaciones: [alDia(), regularizado("E")], estandar: negar.estandar }).salida, deHoy.salida, deHoy.riesgo.problemaDePagoDeHoy?.porMontoChico], ["negar", "revisar", true]);
});

Deno.test("lo que negaba por un atraso ya regularizado no sube de Revisar por una cuota estimada ni por la IA (negocio, 2026-12-29)", () => {
  const deuda: Caso = { sueldo: 1500, obligaciones: [estimada(600)], operaciones: [alDia(), regularizado("B1")], perfil: CON_MORA };
  const r = calcular(deuda);
  assertEquals([r.salida, r.motivo, r.margen.subeHasta], ["revisar", "atraso_regularizado", null]);
  // Con un atenuante no negaba: sigue en Aprobado con Requisitos.
  assertEquals(calcular({ ...deuda, riesgo: COMPENSADA }).salida, "condicionado");
});
