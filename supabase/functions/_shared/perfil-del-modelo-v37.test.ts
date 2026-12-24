// El perfil del modelo de marco-v37 (sin conectar). Datos inventados: el repositorio es público.
import { assert, assertEquals } from "jsr:@std/assert@1";
import type { Senal } from "./hechos/tipos.ts";
import { armarPerfilDelModelo } from "./perfil-del-modelo.ts";
import { armarPerfilDelModeloV37, LECTURAS_QUE_SE_DICEN_SIN_CUMPLIRSE, lecturasParaElModelo, VALORES_DE_VEHICULOS_QUE_NO_LLEGAN } from "./perfil-del-modelo-v37.ts";
import { CATALOGO_DE_LECTURAS } from "./hechos/senales/lecturas.ts";
import type { calcularEstructura } from "./equifax-estructura.ts";
import { perfilDePrueba } from "./perfil-de-prueba.ts";

type R = Record<string, unknown>;
const g = (p: R, grupo: string) => p[grupo] as R;
const lec = (codigo: string, estado: Senal["estado"], valor: Senal["valor"] = null): Senal =>
  ({ clase: "senal", codigo, regla: `${codigo}@1`, fechaDeLaConsulta: "2026-12-01T12:00:00Z", tipo: "lectura", valor, estado, derivaDe: [], texto: `Texto de ${codigo}.` });

/** Marca campos como sin respuesta: null en el perfil y lo parcial en la marca, como lo guarda la estructura. */
function sinDato(marcas: Record<string, R>): R {
  const p = structuredClone(perfilDePrueba());
  for (const [grupo, campos] of Object.entries(marcas)) {
    const x = (p[grupo] ??= {}) as R;
    x.camposSinDato = campos;
    for (const c of Object.keys(campos)) if (!c.includes(".")) x[c] = null;
  }
  return p;
}

Deno.test("sin fuentes caídas ni lecturas, es el perfil de la v36 salvo los valores de los vehículos y qué no suma la deuda total", () => {
  const perfil = perfilDePrueba();
  perfil.patrimonio = { numeroVehiculos: 1, valorColateralVehiculos: 9000, ...Object.fromEntries(VALORES_DE_VEHICULOS_QUE_NO_LLEGAN.map((c) => [c, 7000])) };
  const { lecturas, lecturasSinMedir, ...v37 } = armarPerfilDelModeloV37({ perfil, lecturas: [] });
  const v36 = armarPerfilDelModelo(perfil) as R;
  for (const c of VALORES_DE_VEHICULOS_QUE_NO_LLEGAN) delete g(v36, "patrimonio")[c];
  assertEquals([lecturas, lecturasSinMedir], [[], []]);
  g(v36, "endeudamiento").deudaPropiaTotalNoIncluye = "los préstamos del IESS/BIESS (comportamientoBancario.saldoPrestamosIessBiess): se nombran aparte";
  assertEquals(v37, v36);
  assertEquals(g(v37, "patrimonio"), { numeroVehiculos: 1, valorColateralVehiculos: 9000 });
});

Deno.test("un campo cuya fuente no contestó llega en null y nombrado; lo que vieron las demás no se pierde", () => {
  const perfil = sinDato({
    riesgoJudicialCrediticio: { numeroDemandasComoDemandado: 0 },
    comportamientoBancario: { diasMoraCreditoIessBiess: 184, numeroCreditosFormales: 0, operacionesIessBiess: [{ saldo: 1 }] },
  });
  const m = armarPerfilDelModeloV37({ perfil, lecturas: [] });
  assertEquals([g(m, "riesgoJudicialCrediticio").numeroDemandasComoDemandado, g(m, "riesgoJudicialCrediticio").sinRespuesta], [null, ["numeroDemandasComoDemandado"]]);
  assertEquals("loQueSeVio" in g(m, "riesgoJudicialCrediticio"), false);
  const b = g(m, "comportamientoBancario");
  assertEquals(b.diasMoraCreditoIessBiess, null);
  assertEquals(b.loQueSeVio, { diasMoraCreditoIessBiess: 184 });
  // Con el nombre que lee el modelo, y sin nombrar lo que nunca le llega.
  assertEquals((b.sinRespuesta as string[]).toSorted(), ["diasMoraCreditoIessBiess", "numeroPrestamosIessBiess"]);
  assertEquals(JSON.stringify(m).includes("camposSinDato"), false);
});

Deno.test("la deuda de una fuente que no contestó no es cero: ni su parte ni el total", () => {
  const m = armarPerfilDelModeloV37({ perfil: sinDato({ comportamientoBancario: { totalDeudaRetail: 0, valorVencidoRetail: 0 } }), lecturas: [] });
  const d = g(m, "endeudamiento");
  assertEquals([d.deudaPropiaRetail, d.deudaPropiaTotal, d.deudaEnAtrasoTotal], [null, null, null]);
  assert(typeof d.deudaPropiaBancos === "number");
});

Deno.test("sin los aportes del IESS, el ingreso reportado y la estabilidad son sin dato, y un «no» del perfil laboral no se afirma", () => {
  const m = armarPerfilDelModeloV37({
    perfil: sinDato({ fuentesIngreso: { pisoIngresoMensualReportado: null, segmento: "independiente", "detalle.continuidadLaboral": null } }),
    lecturas: [],
  });
  const f = g(m, "fuentesIngreso");
  assertEquals([f.ingresoReportadoIess, f.esIngresoMinimoSbu, f.estabilidad, f.segmentoConLoQueContesto], [null, null, null, true]);
  assertEquals((f.perfilLaboral as R | null)?.trabajaParaUnTercero === false, false);
});

Deno.test("el nombre de un empleador no entra por lo que se vio", () => {
  const empleos = [{ empleador: "ZZEMPRESA INVENTADA", cargo: "ASISTENTE" }];
  const m = armarPerfilDelModeloV37({ perfil: sinDato({ laboral: { empleosActuales: empleos } }), lecturas: [] });
  assertEquals(JSON.stringify(m).includes("ZZEMPRESA"), false);
});

Deno.test("las lecturas: las que se cumplen con su texto, las que no se midieron por su nombre, y las demás no viajan", () => {
  const r = lecturasParaElModelo([
    lec("lec.inst.ya_en_bancos", "se_cumple", "esperada"), lec("lec.coop.atraso_de_hoy", "no_se_cumple", 0),
    lec("lec.ing.minimo_sbu", "no_se_puede_medir"), lec("lec.jud.pension.estado", "no_se_cumple", "sin_pension"),
  ]);
  assertEquals(r.lecturas.map((l) => l.codigo), ["lec.inst.ya_en_bancos", "lec.jud.pension.estado"]);
  assertEquals(r.lecturasSinMedir, ["Lo reportado al IESS es el Ingreso Mínimo SBU"]);
});

Deno.test("una lectura no contradice al buró de la institución ni devuelve un campo apagado", () => {
  const todas = [lec("lec.coop.atraso_de_hoy", "se_cumple", 40), lec("lec.jud.pension.estado", "se_cumple", "al_dia")];
  assertEquals(lecturasParaElModelo(todas, new Set(), true).lecturas.map((l) => l.codigo), ["lec.jud.pension.estado"]);
  assertEquals(lecturasParaElModelo(todas, new Set(["comportamientoCooperativas.diasMoraMaxima"])).lecturas.map((l) => l.codigo), ["lec.jud.pension.estado"]);
  const catalogo = new Set(CATALOGO_DE_LECTURAS.map((c) => c.codigo));
  for (const c of LECTURAS_QUE_SE_DICEN_SIN_CUMPLIRSE) assert(catalogo.has(c), c);
});

Deno.test("los días desde el reporte se cuentan en días de Ecuador, y sin la fecha del análisis no se inventan", () => {
  const estructura = { consulta: { consultadoEl: "2026-12-02T02:00:00Z" } } as unknown as ReturnType<typeof calcularEstructura>;
  // deno-lint-ignore no-explicit-any
  const buro = { proveedor: "equifax", consultadoEl: "2026-12-02T02:00:00Z", estructura } as any;
  const dias = (ahora: Date | null) => g(armarPerfilDelModeloV37({ perfil: perfilDePrueba(), lecturas: [], buro, ahora }), "buroEquifax").diasDesdeElReporte;
  // Las 02:00 UTC del 2 son las 21:00 del 1 en Ecuador.
  assertEquals([dias(new Date("2026-12-11T15:00:00Z")), dias(null)], [10, null]);
});

Deno.test("los veredictos de las reglas van primero, y sin ellos el mensaje no los nombra", () => {
  const con = armarPerfilDelModeloV37({ perfil: perfilDePrueba(), lecturas: [], veredictos: { salidaBase: { salida: "aprobar" } } });
  assertEquals(Object.keys(con)[0], "salidaBase");
  assertEquals("salidaBase" in armarPerfilDelModeloV37({ perfil: perfilDePrueba(), lecturas: [] }), false);
});
