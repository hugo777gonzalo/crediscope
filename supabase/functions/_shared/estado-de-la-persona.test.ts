// El estado de calificación de la persona desde sus solicitudes, y lo que se
// puede responder sobre cada una.
//
// deno test --allow-env supabase/functions/

import { assertEquals } from "jsr:@std/assert@1";
import { decisionesPosibles, estadoDeCalificacion, hechosDeLaFila, sinEmpezar, validarDecision } from "./estado-de-la-persona.ts";

type Fila = Record<string, unknown>;

const pasos = (perfil: string, analisis = "pendiente") => [{ paso: "perfil", estado: perfil }, { paso: "analisis", estado: analisis }];
const ingresada = { id: "a", creada_el: "2026-10-18T10:00:00Z", estado: "en_evaluacion", intentos: 0, pasos: pasos("pendiente") };
const enAnalisis = { ...ingresada, pasos: pasos("en_curso") };
const evaluada = { ...ingresada, estado: "evaluada", pasos: pasos("hecho", "hecho"), analysis_result_id: "r1" };
const responder = (fila: Fila, decision: string, decidida_el = "2026-10-18T11:00:00Z") => ({ ...fila, decision, decidida_el });

const estado = (filas: Fila[], extra?: { tieneAnalisis?: boolean }) => {
  const c = estadoDeCalificacion(filas.map(hechosDeLaFila), extra);
  return c.respuesta ? `${c.estado} · ${c.respuesta}` : c.estado;
};

Deno.test("sin nada, Sin analizar; con un análisis hecho sin solicitud, Analizado", () => {
  assertEquals(estado([]), "sin_analizar");
  assertEquals(estado([], { tieneAnalisis: true }), "analizado");
});

Deno.test("una Ingresada no mueve a la persona: sigue como estaba", () => {
  assertEquals(sinEmpezar(ingresada as never), true);
  assertEquals(sinEmpezar(enAnalisis as never), false);
  assertEquals(estado([ingresada]), "sin_analizar");
  assertEquals(estado([ingresada], { tieneAnalisis: true }), "analizado");
  assertEquals(estado([{ ...ingresada, id: "n", creada_el: "2026-11-01T00:00:00Z" }, responder(evaluada, "aprobado")]), "calificado · aprobado");
});

Deno.test("En análisis mientras corre; Analizado al terminar, recomiende lo que recomiende", () => {
  assertEquals(estado([enAnalisis]), "en_analisis");
  for (const recomendacion of ["aprobar", "revisar", "negar"]) {
    assertEquals(estado([{ ...evaluada, resultado: { analisis: { recomendacion } } }]), "analizado");
  }
});

Deno.test("Calificado cuando la institución responde, y dice qué respondió", () => {
  assertEquals(estado([responder(evaluada, "aprobado")]), "calificado · aprobado");
  assertEquals(estado([responder(evaluada, "rechazado")]), "calificado · rechazado");
});

Deno.test("desistir no es una respuesta: no califica a nadie ni borra la que ya había", () => {
  assertEquals(estado([responder(enAnalisis, "desistido")]), "sin_analizar");
  assertEquals(estado([responder(evaluada, "desistido")]), "analizado");
  const respondidaYDesistida = {
    ...responder(evaluada, "desistido"),
    decisiones: [{ decision: "aprobado", decididaEl: "2026-10-18T11:00:00Z" }, { decision: "desistido", decididaEl: "2026-10-19T11:00:00Z" }],
  };
  assertEquals(estado([respondidaYDesistida]), "calificado · aprobado");
});

Deno.test("una evaluación que no se completó o se canceló no cuenta, salvo por el análisis que alcanzó a hacer", () => {
  assertEquals(estado([{ ...enAnalisis, estado: "fallida" }]), "sin_analizar");
  assertEquals(estado([{ ...ingresada, estado: "cancelada" }]), "sin_analizar");
  assertEquals(estado([{ ...evaluada, estado: "fallida" }]), "analizado");
});

Deno.test("con varias manda la última abierta y, si no hay, la última respondida", () => {
  const negadaDespues = responder({ ...evaluada, id: "n", creada_el: "2026-12-01T00:00:00Z" }, "rechazado", "2026-12-02T00:00:00Z");
  // La abierta es la más vieja de las dos: antes tapaba la más nueva, ya negada.
  assertEquals(estado([enAnalisis, negadaDespues]), "en_analisis");
  assertEquals(estado([negadaDespues, enAnalisis]), "en_analisis");
  assertEquals(estado([enAnalisis, { ...evaluada, id: "z", creada_el: "2026-11-01T00:00:00Z" }]), "analizado");
  // La última respondida, no la última creada: la vieja se contestó después.
  assertEquals(estado([negadaDespues, responder(evaluada, "aprobado", "2026-12-20T00:00:00Z")]), "calificado · aprobado");
});

Deno.test("aprobar o rechazar sólo con la evaluación terminada; desistir siempre; el motivo es obligatorio", () => {
  assertEquals(decisionesPosibles("evaluada"), ["aprobado", "rechazado", "desistido"]);
  assertEquals(decisionesPosibles("en_evaluacion"), ["desistido"]);
  assertEquals(validarDecision("aprobado", "Cumple la política de la institución.", "evaluada"), []);
  assertEquals(validarDecision("desistido", "La persona llamó y no sigue.", "fallida"), []);
  assertEquals(validarDecision("aprobado", "Cumple la política.", "en_evaluacion").length, 1);
  assertEquals(validarDecision("rechazado", "   ", "evaluada"), ["Escribí el motivo de la decisión."]);
  assertEquals(validarDecision("negado", "Por el buró.", "evaluada").length, 1);
  assertEquals(validarDecision("rechazado", "x".repeat(1001), "evaluada").length, 1);
});
