// El marco, el pedido y la respuesta de marco-v37 (paso 4b): el texto se arma con y sin buró, y la IA no pasa del margen ni se mueve sin
// citar un dato que exista. Personas inventadas: el repositorio es público.
//
// deno test --allow-env --allow-read=supabase/functions supabase/functions/

import { assert, assertEquals, assertMatch } from "jsr:@std/assert@1";
import { armarPedidoV37, ESQUEMA_RESPUESTA_V37, existeEnElMensaje, interpretarV37, puntuarV37, RECOMENDACION_DE_LA_SALIDA, type ResultadoV37 } from "./analisis-v37.ts";
import { plantillaCompleta } from "./estandar/configurar-estandar.ts";
import type { Salida } from "./estandar/estandar.ts";
import type { SalidaBase } from "./estandar/salida-base.ts";
import { armarPedidoScoring, ESQUEMA_RESPUESTA, huellaDelPedido } from "./llm-scoring.ts";
import { MARCO_INTERPRETATIVO } from "./marco-interpretativo.ts";
import { marcoV37 } from "./marco-interpretativo-v37.ts";
import { perfilDePrueba } from "./perfil-de-prueba.ts";
import { salidasPosibles } from "./veredictos-del-modelo-v37.ts";

const TEXTOS = [["sin buró", marcoV37(false)], ["con buró", marcoV37(true)]] as const;
const AHORA = new Date("2026-12-23T15:00:00Z");

Deno.test("lo que la v37 saca no está, con y sin buró", () => {
  for (const [nombre, texto] of TEXTOS) {
    for (const fuera of ["acercá el", "valorAvaluoVehiculos", "perfiles anteriores", "un perfil viejo", "RECOMENDACIÓN\n", "score, recomendacion", "simulación de la cuota"]) {
      assert(!texto.replace(/\s+/g, " ").includes(fuera.trim()) , `${nombre}: ${fuera}`);
    }
    for (const queda of ["DE DÓNDE PARTÍS", "bandaDelScore", "margen.puedeResponder", "totalEstimadoDesde", "confirmacion_del_ingreso", "sinRespuesta", "loQueSeVio", "referencia cualitativa", "nivelEducacion: un tercer"]) {
      assert(texto.includes(queda), `${nombre}: falta ${queda}`);
    }
    // Un corte a mitad de frase deja un renglón que no es ni un título, ni un punto, ni la continuación de uno.
    assert(!/\n\n\n/.test(texto), nombre);
    assertMatch(texto, /   - Una demanda de más\n/);
  }
  assert(marcoV37(false).length < MARCO_INTERPRETATIVO.length);
});

Deno.test("los días del reporte se explican sólo con la sección de Equifax, y «sin historial» sólo donde no hay lectura", () => {
  assertEquals([marcoV37(false).includes("diasDesdeElReporte"), marcoV37(true).includes("diasDesdeElReporte")], [false, true]);
  assertEquals([/"sin\s+historial" es para quien/.test(marcoV37(false)), /"sin\s+historial" es para quien/.test(marcoV37(true))], [false, true]);
});

Deno.test("marco-v38: las cuotas estimadas no empujan para un lado, y el número se llama score", () => {
  for (const [nombre, texto] of TEXTOS) {
    const plano = texto.replace(/\s+/g, " ");
    assert(!plano.includes("puede pagar más que eso"), nombre);
    for (const queda of ["la cuota real puede ser mayor o menor", "dependeDeCuotasEstimadas=true", "no es motivo para subir ni para bajar", 'escribí "score", nunca "puntaje". - No escribas el nombre técnico de un campo ("numeroDenuncias']) {
      assertEquals(plano.split(queda).length, 2, `${nombre}: ${queda}`);
    }
  }
});

// ---------------------------------------------------------------- el pedido

const control = { bloqueado: false, hallazgos: [] };
const pedido = () => armarPedidoV37({ perfil: perfilDePrueba(), lecturas: [], controlBloqueo: control, ahora: AHORA, veredictos: { salidaBase: { salida: "aprobar" } } });

Deno.test("el pedido de la v37 cambia el marco, el mensaje y la forma, y nada más; el de la v36 sigue igual", async () => {
  const v36 = armarPedidoScoring(perfilDePrueba(), control, new Set(), undefined, null, AHORA);
  const antes = await huellaDelPedido(v36);
  const v37 = pedido();
  assertEquals([v37.model, v37.max_tokens], [v36.model, v36.max_tokens]);
  // deno-lint-ignore no-explicit-any
  const p = v37 as any;
  assertEquals(p.system[0].text, marcoV37(false));
  assertEquals(p.output_config.format.schema, ESQUEMA_RESPUESTA_V37);
  assertEquals(JSON.parse(p.messages[0].content).perfilDelModelo.salidaBase, { salida: "aprobar" });
  assertEquals(await huellaDelPedido(armarPedidoScoring(perfilDePrueba(), control, new Set(), undefined, null, AHORA)), antes);
  assertEquals("recomendacion" in ESQUEMA_RESPUESTA.properties, true);
});

Deno.test("la forma de la respuesta: la salida primero, sin recomendación, y todo campo es obligatorio", () => {
  const claves = Object.keys(ESQUEMA_RESPUESTA_V37.properties);
  assertEquals(claves.slice(0, 3), ["salida", "movimiento", "score"]);
  assertEquals(claves, ESQUEMA_RESPUESTA_V37.required);
  assert(!claves.includes("recomendacion"));
});

// ---------------------------------------------------------------- la respuesta

const estandar = plantillaCompleta("base");
function base(p: Partial<SalidaBase> & { salida: Salida | null }): SalidaBase {
  return {
    requisitos: [], oferta: null, ofertaSiSube: null, bandaDelScore: [750, 999],
    margen: { subeHasta: null, bajaHasta: null, citaUnAtenuanteDe: [] },
    capacidad: { ingreso: { ingresoNecesario: 900 } },
    ...p,
  } as unknown as SalidaBase;
}
const MENSAJE = { perfilDelModelo: { laboral: { numero: 0, vacio: null }, demandas: [{ anio: 2020 }], lecturas: [{ codigo: "lec.jud.cobro.mas_reciente" }] }, hallazgosControlBloqueo: [] };
const BIEN = { motivo: "La mora es de hoy.", dato: "laboral.numero", atenuante: "ninguno", requisito: "ninguno" };
function contesta(s: SalidaBase, salida: string, movimiento: Record<string, unknown> = {}, score = 800) {
  const text = JSON.stringify({ salida, movimiento: { ...BIEN, ...movimiento }, score, reasoning: "x", positives: [], negatives: [], missingInfo: [], accionesSugeridas: [] });
  return interpretarV37({ content: [{ type: "thinking" }, { type: "text", text }], stop_reason: "end_turn" }, "m", s, estandar, MENSAJE);
}

const aprobar = base({ salida: "aprobar", margen: { subeHasta: null, bajaHasta: "condicionado", citaUnAtenuanteDe: [] } });

Deno.test("si se queda en la salida base no hay movimiento, y la recomendación sale de la equivalencia", () => {
  const r = contesta(aprobar, "aprobar");
  assertEquals([r.salida, r.recomendacion, r.movimiento, r.score, r.scoreFueraDeBanda], ["aprobar", "aprobar", null, 800, null]);
  assertEquals(RECOMENDACION_DE_LA_SALIDA, { aprobacion_directa: "aprobar", aprobar: "aprobar", cambio_de_condiciones: "aprobar", condicionado: "revisar", revisar: "revisar", negar: "negar" });
});

Deno.test("un movimiento vale con motivo, dato y requisito; si le falta algo queda la base y se guarda por qué", () => {
  const bien = contesta(aprobar, "condicionado", { requisito: "sustento_de_ingreso" });
  assertEquals([bien.salida, bien.recomendacion, bien.requisitos], ["condicionado", "revisar", [{ codigo: "sustento_de_ingreso", momento: "antes_de_aprobar", ingresoNecesario: 900 }]]);
  assertEquals([bien.movimiento?.desde, bien.movimiento?.hasta, bien.movimiento?.noVale], ["aprobar", "condicionado", null]);
  const porque = (salida: string, m: Record<string, unknown>) => {
    const r = contesta(aprobar, salida, m);
    assertEquals([r.salida, r.movimiento?.hasta], ["aprobar", "aprobar"]);
    return r.movimiento?.noVale;
  };
  const requisito = "sustento_de_ingreso";
  assertEquals(porque("condicionado", {}), "sin_un_requisito");
  assertEquals(porque("condicionado", { requisito, motivo: " " }), "sin_motivo");
  assertEquals(porque("condicionado", { requisito, dato: "laboral.inventado" }), "sin_un_dato_del_perfil");
  assertEquals(porque("condicionado", { requisito, dato: "laboral.vacio" }), "sin_un_dato_del_perfil");
  assertEquals(porque("negar", {}), "fuera_del_margen");
  // Varios datos juntos (c-9f697868): valen los que existen, y se guardan sólo ésos.
  const varios = contesta(aprobar, "condicionado", { requisito, dato: "laboral.inventado; perfilDelModelo.demandas[0].anio; laboral.numero" });
  assertEquals([varios.salida, varios.movimiento?.dato], ["condicionado", "perfilDelModelo.demandas[0].anio; laboral.numero"]);
  assertEquals(porque("condicionado", { requisito, dato: "laboral.inventado; laboral.vacio" }), "sin_un_dato_del_perfil");
  assertEquals(porque("aprobacion_directa", {}), "fuera_del_margen");
  assertEquals(porque("observar", {}), "salida_fuera_de_la_lista");
});

Deno.test("un movimiento que no vale se vuelve a preguntar con la salida base como única respuesta, y uno que vale no", async () => {
  const falso = (respuestas: Array<Partial<ResultadoV37>>) => {
    const pedidos: Array<Record<string, unknown>> = [];
    // deno-lint-ignore no-explicit-any
    const puntuar = ((p: Record<string, unknown>) => { pedidos.push(p); return Promise.resolve({ huellaPedido: `h${pedidos.length}`, llamadas: [{}], ...respuestas[pedidos.length - 1] }); }) as any;
    return { pedidos, puntuar };
  };
  const movimiento = { desde: "aprobar" as const, propuso: "negar" as const, hasta: "aprobar" as const, motivo: "m", dato: null, atenuante: null, noVale: "fuera_del_margen" as const };
  const leer = () => { throw new Error("no se usa"); };
  const f = falso([{ movimiento, reasoning: "Negar: ..." }, { movimiento: null, salida: "aprobar", reasoning: "Aprobar: ..." }]);
  const original = pedido();
  const r = await puntuarV37(original, leer, f.puntuar);
  assertEquals([r.reasoning, r.movimiento, r.huellaPedido, r.llamadas?.length], ["Aprobar: ...", movimiento, "h1", 2]);
  // deno-lint-ignore no-explicit-any
  const esquema = (p: any) => p.output_config.format.schema.properties.salida.enum;
  assertEquals([esquema(f.pedidos[0]).length, esquema(f.pedidos[1])], [6, ["aprobar"]]);
  assertEquals(f.pedidos[1].messages, original.messages);
  const vale = falso([{ movimiento: { ...movimiento, noVale: null } }]);
  await puntuarV37(original, leer, vale.puntuar);
  assertEquals(vale.pedidos.length, 1);
});

Deno.test("subir desde un mal comportamiento pide un atenuante de los que lo sostienen, y la oferta es la de las reglas", () => {
  const oferta = { monto: 2000, plazoMeses: 36 };
  const mal = base({ salida: "negar", bandaDelScore: [1, 399], ofertaSiSube: oferta, margen: { subeHasta: "cambio_de_condiciones", bajaHasta: null, citaUnAtenuanteDe: ["estabilidad"] } });
  assertEquals(salidasPosibles(mal), ["cambio_de_condiciones", "revisar", "negar"]);
  assertEquals(contesta(mal, "revisar", { atenuante: "ingreso_al_alza" }).movimiento?.noVale, "sin_el_atenuante");
  const r = contesta(mal, "cambio_de_condiciones", { atenuante: "estabilidad" }, 700);
  assertEquals([r.salida, r.oferta, r.score, r.scoreFueraDeBanda], ["cambio_de_condiciones", oferta, 399, 700]);
  assertEquals(contesta(mal, "condicionado", { atenuante: "estabilidad", requisito: "sustento_de_ingreso" }).movimiento?.noVale, "fuera_del_margen");
});

Deno.test("al subir de Aprobado con Requisitos se van los requisitos, menos la debida diligencia; al bajar se van todos", () => {
  const requisitos = [{ codigo: "sustento_de_ingreso" as const, momento: "antes_de_aprobar" }, { codigo: "debida_diligencia_reforzada" as const, momento: "antes_de_aprobar" }];
  const s = base({ salida: "condicionado", requisitos, margen: { subeHasta: "aprobar", bajaHasta: "revisar", citaUnAtenuanteDe: [] } });
  assertEquals(contesta(s, "aprobar").requisitos.map((r) => r.codigo), ["debida_diligencia_reforzada"]);
  assertEquals(contesta(s, "revisar").requisitos, []);
  assertEquals(contesta(s, "condicionado").requisitos.length, 2);
});

Deno.test("con un bloqueo no se mueve, y sin respuesta del modelo no hay salida ni «aprobar»", () => {
  const bloqueado = base({ salida: "negar", bandaDelScore: [1, 1] });
  assertEquals([contesta(bloqueado, "aprobar").salida, contesta(bloqueado, "aprobar").score], ["negar", 1]);
  const roto = interpretarV37({ content: [{ type: "text", text: "{" }], stop_reason: "max_tokens" }, "m", aprobar, estandar, MENSAJE);
  assertEquals([roto.salida, roto.recomendacion, Boolean(roto.fallo)], [null, "revisar", true]);
  assertEquals(interpretarV37({ stop_reason: "refusal" }, "m", aprobar, estandar, MENSAJE).salida, null);
});

Deno.test("el dato citado tiene que existir: la ruta con índices, el código de una lectura, y nada heredado", () => {
  const existe = (d: string) => existeEnElMensaje(d, MENSAJE);
  assertEquals(["laboral.numero", "perfilDelModelo.laboral.numero", "demandas[0].anio", "demandas.0.anio", "lec.jud.cobro.mas_reciente", "lecturas.lec.jud.cobro.mas_reciente"].map(existe), Array(6).fill(true));
  assertEquals(["", "laboral.vacio", "demandas[1].anio", "lec.otra", "laboral.constructor", "laboral.numero.toFixed"].map(existe), Array(6).fill(false));
});
