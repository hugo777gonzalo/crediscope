// Todo código que puede guardar marco-v37 tiene su nombre de pantalla, y los nombres de las salidas son los del negocio.
//
// deno test --allow-env --allow-read=supabase/functions supabase/functions/_shared/textos-de-la-salida.test.ts

import { assert, assertEquals } from "jsr:@std/assert@1";
import { EVIDENCIAS_DE_LA_CELDA, HISTORIALES_DE_LA_CELDA, NIVELES_DE_RIESGO, REQUISITOS_FIJOS, SALIDAS, VEREDICTOS_DE_CAPACIDAD } from "./estandar/estandar.ts";
import * as t from "./textos-de-la-salida.ts";

Deno.test("cada salida, nivel, capacidad, evidencia, historial y requisito tiene su nombre", () => {
  const pares: Array<[readonly string[], Record<string, string>]> = [
    [SALIDAS, t.NOMBRE_DE_LA_SALIDA], [NIVELES_DE_RIESGO, t.NOMBRE_DEL_NIVEL_DE_RIESGO], [VEREDICTOS_DE_CAPACIDAD, t.NOMBRE_DE_LA_CAPACIDAD],
    [EVIDENCIAS_DE_LA_CELDA, t.NOMBRE_DE_LA_EVIDENCIA], [HISTORIALES_DE_LA_CELDA, t.NOMBRE_DEL_HISTORIAL], [REQUISITOS_FIJOS, t.NOMBRE_DEL_REQUISITO],
  ];
  for (const [codigos, nombres] of pares) for (const c of codigos) assert(nombres[c], c);
  assertEquals(SALIDAS.map((s) => t.NOMBRE_DE_LA_SALIDA[s]), ["Aprobación Directa", "Aprobar", "Cambio de Condiciones", "Aprobado con Requisitos", "Revisar", "Negar"]);
});

Deno.test("el motivo se lee como una oración corta, y uno que no se conoce no se muestra", () => {
  for (const [codigo, texto] of Object.entries(t.TEXTO_DEL_MOTIVO)) {
    assert(/^[A-ZÁÉÍÓÚ].*\.$/.test(texto) && texto.length <= 80, codigo);
    assertEquals(t.textoDelMotivo(codigo), texto);
  }
  for (const c of [null, undefined, "", "constructor", "uno_que_no_existe"]) assertEquals(t.textoDelMotivo(c), null);
});

Deno.test("un requisito propio de una institución se lee sin guiones bajos, y una celda rara no se muestra", () => {
  assertEquals(t.textoDelRequisito("carta_del_empleador"), "Carta del empleador");
  assertEquals(t.textoDelRequisito("constructor"), "Constructor");
  assertEquals(t.partesDeLaCelda("verificado/corto"), { evidencia: "Verificado", historial: "Corto" });
  for (const c of [null, undefined, "", "constructor/x"]) assertEquals(t.partesDeLaCelda(c), { evidencia: null, historial: null });
});
