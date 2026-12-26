import { assertEquals } from "jsr:@std/assert@1.0.16";
import { faltanAntesDeAprobar, type MarcaDeRequisito, requisitosConSuMarca, validarMarcaDeRequisito } from "./requisitos-de-la-solicitud.ts";

const PEDIDOS = [
  { codigo: "sustento_de_ingreso", momento: "antes_de_aprobar", ingresoNecesario: 455 },
  { codigo: "certificado_del_juicio", momento: "antes_de_aprobar" },
  { codigo: "actualizacion_de_datos", momento: "antes_de_desembolsar" },
];
const marca = (codigo: string, recibido: boolean, dia: string): MarcaDeRequisito => ({ codigo, recibido, marcadoPor: "u1", marcadoEl: `2026-12-${dia}T15:00:00Z` });

Deno.test("sin marcas, nada se recibió y los de antes de desembolsar no faltan para aprobar", () => {
  const r = requisitosConSuMarca(PEDIDOS, []);
  assertEquals(r.map((x) => x.recibido), [false, false, false]);
  assertEquals(faltanAntesDeAprobar(r).map((x) => x.codigo), ["sustento_de_ingreso", "certificado_del_juicio"]);
});

Deno.test("vale la última marca de cada requisito: desmarcar lo vuelve a dejar pendiente, sin fecha", () => {
  const r = requisitosConSuMarca(PEDIDOS, [marca("sustento_de_ingreso", true, "20"), marca("certificado_del_juicio", true, "21"), marca("sustento_de_ingreso", false, "22")]);
  assertEquals(r.map((x) => [x.recibido, x.marcadoEl]), [[false, null], [true, "2026-12-21T15:00:00Z"], [false, null]]);
  assertEquals(r[0].ingresoNecesario, 455);
});

Deno.test("una solicitud vieja, sin requisitos ni marcas, no rompe", () => {
  assertEquals(requisitosConSuMarca(null, undefined), []);
  assertEquals(faltanAntesDeAprobar([]), []);
});

Deno.test("sólo se marca lo que pidió el análisis, con la evaluación terminada", () => {
  assertEquals(validarMarcaDeRequisito("sustento_de_ingreso", true, PEDIDOS, "evaluada"), []);
  assertEquals(validarMarcaDeRequisito("sustento_de_ingreso", true, PEDIDOS, "en_evaluacion").length, 1);
  assertEquals(validarMarcaDeRequisito("constitucion_de_colateral", true, PEDIDOS, "evaluada"), ["Esta solicitud no pide ese requisito."]);
  assertEquals(validarMarcaDeRequisito(3, "sí", PEDIDOS, "evaluada").length, 2);
  assertEquals(validarMarcaDeRequisito("sustento_de_ingreso", true, null, "evaluada").length, 1);
});
