// El levantamiento está completo y dice la verdad: una regla nueva sin ficha, una ficha de algo que ya no existe o un tope que no se cumple
// no pasa los controles (negocio, 2026-12-24: «cada vez que agreguemos una nueva regla se actualice este levantamiento»).

import { assert, assertEquals } from "jsr:@std/assert@1";
import { FUENTES } from "../calidad-de-la-consulta.ts";
import { configurarEstandar } from "../estandar/configurar-estandar.ts";
import { PLANTILLA_BASE } from "../estandar/plantillas.ts";
import type { FichaDeRegla } from "./ficha.ts";
import { FICHAS, IMPACTO, PASOS, SIN_FICHA } from "./indice.ts";

const COMPARTIDO = new URL("../", import.meta.url);
const leer = (ruta: string) => Deno.readTextFileSync(new URL(ruta, COMPARTIDO));
const COMO = "Agregá su ficha en supabase/functions/_shared/reglas/ y corré scripts/escribir-levantamiento-de-reglas.mjs (docs/levantamiento-de-reglas.md).";

function hojas(valor: unknown, ruta: string[] = []): string[] {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) return [ruta.join(".")];
  const claves = Object.entries(valor);
  return claves.length ? claves.flatMap(([k, v]) => hojas(v, [...ruta, k])) : [ruta.join(".")];
}
const cubre = (clave: string, hoja: string) => hoja === clave || hoja.startsWith(`${clave}.`);
const sinRepetir = (lista: string[]) => lista.filter((x, i) => lista.indexOf(x) !== i);

/** Cada elemento en una ficha, y sólo en una. */
function enUnaSolaFicha(que: string, existen: string[], deLaFicha: (f: FichaDeRegla) => readonly string[]) {
  const enFichas = FICHAS.flatMap(deLaFicha);
  assertEquals(existen.filter((x) => !enFichas.includes(x)), [], `${que} sin ficha. ${COMO}`);
  assertEquals(enFichas.filter((x) => !existen.includes(x)), [], `una ficha nombra ${que} que ya no existe`);
  assertEquals(sinRepetir(enFichas), [], `${que} en más de una ficha`);
}

Deno.test("cada parámetro del estándar tiene su ficha, y sólo una", () => {
  const todas = hojas(PLANTILLA_BASE).filter((h) => !SIN_FICHA.includes(h));
  const claves = FICHAS.flatMap((f) => f.claves);
  assertEquals(todas.filter((h) => !claves.some((c) => cubre(c, h))), [], `parámetros sin ficha. ${COMO}`);
  assertEquals(todas.filter((h) => claves.filter((c) => cubre(c, h)).length > 1), [], "parámetros en más de una ficha");
  assertEquals(claves.filter((c) => !todas.some((h) => cubre(c, h))), [], "una ficha nombra un parámetro que ya no existe");
});

Deno.test("cada control, cada lectura de la IA y cada nivel de fuente tiene su ficha", () => {
  const hallazgos = [...new Set([...leer("hechos/controles.ts").matchAll(/code: "([a-z_]+)"/g)].map((m) => m[1]))];
  assert(hallazgos.length >= 10, "no se encontraron los controles: cambió cómo se escriben");
  enUnaSolaFicha("controles", hallazgos, (f) => f.hallazgos ?? []);

  const lecturas = [...new Set([...leer("hechos/senales/lecturas.ts").matchAll(/lectura\("lec\.([a-z_]+\.[a-z0-9_]+)/g)].map((m) => m[1]))];
  assert(lecturas.length >= 25, "no se encontraron las lecturas: cambió cómo se escriben");
  enUnaSolaFicha("lecturas", lecturas, (f) => f.lecturas ?? []);

  enUnaSolaFicha("niveles de fuente", [...new Set(Object.values(FUENTES).map((f) => f.nivel as string))], (f) => (f.nivelDeFuente ? [f.nivelDeFuente] : []));
  for (const f of FICHAS.filter((x) => x.nivelDeFuente && x.fuentes.length)) {
    assertEquals([...f.fuentes].sort(), Object.keys(FUENTES).filter((k) => FUENTES[k].nivel === f.nivelDeFuente).sort(), `${f.id}: cambió la lista de fuentes de ese nivel`);
  }
});

Deno.test("las fichas están completas y apuntan a código que existe", () => {
  assertEquals(sinRepetir(FICHAS.map((f) => f.id)), []);
  assertEquals(PASOS.filter((p) => !FICHAS.some((f) => f.paso === p.clave)), []);
  const otros = ["equifax", "solicitud", "declarado", "documento", "predictor", "parametro"];
  const errores: string[] = [];
  for (const f of FICHAS) {
    for (const campo of ["seccion", "nombre", "queDice", "queMide", "paraQue"] as const) if (!f[campo].trim()) errores.push(`${f.id}: falta ${campo}`);
    if (!f.aTenerEnCuenta.length) errores.push(`${f.id}: falta qué tener en cuenta`);
    if (!f.riesgo.porque) errores.push(`${f.id}: falta el porqué del riesgo`);
    if (!f.prueba && !f.sinMedida) errores.push(`${f.id}: sin prueba de impacto hay que decir por qué`);
    if ((f.ajusta === "con_topes" || f.ajusta === "libre") && !(f.siSeEndurece && f.siSeAfloja)) errores.push(`${f.id}: la mueve la institución y no dice qué pasa hacia cada lado`);
    if (f.ajusta === "con_topes" && !f.topes) errores.push(`${f.id}: faltan los topes`);
    if (!f.fuentes.length && f.nivelDeFuente !== "secundaria") errores.push(`${f.id}: no dice de dónde sale el dato`);
    for (const x of f.fuentes) if (!Object.hasOwn(FUENTES, x) && !otros.includes(x)) errores.push(`${f.id}: ${x} no es una fuente`);
    if (!f.codigo.length) errores.push(`${f.id}: no dice dónde está en el código`);
    for (const c of f.codigo) {
      const [archivo, texto] = [c.slice(0, c.indexOf("#")), c.slice(c.indexOf("#") + 1)];
      if (!leer(archivo).includes(texto)) errores.push(`${f.id}: «${texto}» ya no está en ${archivo}`);
    }
  }
  assertEquals(errores, []);
});

Deno.test("lo fijo no se puede mover, los topes se cumplen y las pruebas de impacto son válidas", () => {
  const errores: string[] = [];
  for (const f of FICHAS) {
    if (f.claves.length && (f.ajusta === "fija" || f.ajusta === "con_topes") && !f.rechaza) errores.push(`${f.id}: falta un cambio que el validador tenga que rechazar`);
    if (f.rechaza && configurarEstandar({ plantilla: "base", cambios: f.rechaza }).ok) errores.push(`${f.id}: el validador acepta un cambio que la ficha da por prohibido`);
    for (const v of [f.prueba?.masEstricto, f.prueba?.masFlexible]) {
      const r = v?.cambios && configurarEstandar({ plantilla: "base", cambios: v.cambios });
      if (r && !r.ok) errores.push(`${f.id}: la prueba no pasa el validador: ${r.errores.join(" ")}`);
    }
  }
  assertEquals(errores, []);
});

Deno.test("el impacto está medido, y una perilla sin conectar no mueve a nadie", () => {
  const conPrueba = FICHAS.filter((f) => f.prueba);
  const COMO_MEDIR = "corré scripts/medir-impacto-de-las-reglas.mjs --escribir";
  assertEquals(conPrueba.filter((f) => !IMPACTO.reglas[f.id]).map((f) => f.id), [], `fichas sin medir: ${COMO_MEDIR}`);
  assertEquals(Object.keys(IMPACTO.reglas).filter((id) => !conPrueba.some((f) => f.id === id)), [], `medidas de fichas que ya no están: ${COMO_MEDIR}`);
  for (const [nombre, s] of Object.entries(IMPACTO.plantillas)) assertEquals(Object.values(s).reduce((a, n) => a + n, 0), IMPACTO.analizables, `${nombre}: las salidas no suman a todas las personas: ${COMO_MEDIR}`);
  assertEquals(Object.keys(IMPACTO.plantillas).length, 3);
  for (const f of conPrueba.filter((x) => x.sinConectar)) {
    const { masEstricto, masFlexible } = IMPACTO.reglas[f.id];
    for (const s of [masEstricto, masFlexible]) if (s) assertEquals(s.cambianDeSalida + s.cambianSoloElDetalle, 0, `${f.id}: dice que no está conectada y mueve a alguien`);
  }
});
