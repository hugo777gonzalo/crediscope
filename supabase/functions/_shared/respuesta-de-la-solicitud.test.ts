// Los tres datos de una solicitud —en qué está, qué contestó la institución y qué decidió quien pidió el crédito—, qué se puede anotar en
// cada momento, el aviso de otra solicitud y hasta cuándo vale una calificación. Las filas son inventadas.
//
// deno test --allow-env supabase/functions/

import { assertEquals } from "jsr:@std/assert@1";
import {
  condicionesQueCambian,
  estaVencida,
  estadoDeLaSolicitud,
  otrasSolicitudes,
  respuestaVigente,
  seguimientoDe,
  seguimientosPosibles,
  sePuedeReabrir,
  textoDeLaSolicitud,
  validarReapertura,
  validarRespuesta,
  validarSeguimiento,
  vigenteHasta,
} from "./respuesta-de-la-solicitud.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;

const pasos = (perfil: string) => [{ paso: "perfil", estado: perfil }, { paso: "analisis", estado: "pendiente" }];
const ingresada: Fila = { id: "a", creada_el: "2026-10-18T10:00:00Z", estado: "en_evaluacion", intentos: 0, pasos: pasos("pendiente"), monto: 5000, plazo_meses: 24, tasa_nominal_anual: 15 };
const enAnalisis: Fila = { ...ingresada, pasos: pasos("en_curso") };
const evaluada: Fila = { ...ingresada, estado: "evaluada", pasos: pasos("hecho") };
const dada = (decision: string, mas: Fila = {}) => ({ decision, motivo: "Cumple la política.", decididaEl: "2026-10-18T11:00:00Z", ...mas });
const respondida = (decision: string, mas: Fila = {}): Fila => ({ ...evaluada, decision, decisiones: [dada(decision)], ...mas });

Deno.test("cada solicitud dice en qué parte del proceso está y, respondida, su respuesta y su seguimiento", () => {
  const casos: [Fila, string, string][] = [
    [ingresada, "ingresada", "Ingresada"],
    [enAnalisis, "en_analisis", "En análisis"],
    [{ ...enAnalisis, estado: "fallida" }, "en_analisis", "No se completó"],
    [evaluada, "por_decidir", "Por decidir"],
    [respondida("aprobado"), "respondida", "Aprobada · En decisión"],
    [respondida("aprobado", { seguimiento: "acepta" }), "respondida", "Aprobada · Acepta"],
    [respondida("aprobado_con_condiciones", { seguimiento: "no_acepta_condiciones" }), "respondida", "Aprobada con condiciones · No acepta condiciones"],
    [respondida("rechazado"), "respondida", "Negada"],
    [respondida("rechazado", { seguimiento: "nueva_solicitud" }), "respondida", "Negada · Nueva solicitud"],
    [{ ...evaluada, seguimiento: "desiste" }, "anulada", "Anulada · Desistió"],
    [{ ...ingresada, estado: "cancelada" }, "anulada", "Anulada · Evaluación cancelada"],
    [{ ...evaluada, decisiones: [dada("rechazado"), dada("reabierta")] }, "por_decidir", "Por decidir · Reabierta"],
  ];
  for (const [s, estado, texto] of casos) assertEquals([estadoDeLaSolicitud(s), textoDeLaSolicitud(s)], [estado, texto]);
});

Deno.test("desistir después de una aprobación no la borra, tampoco como se guardaba antes de la 169", () => {
  const ahora = respondida("aprobado", { seguimiento: "desiste" });
  const antes = { ...evaluada, decision: "desistido", decisiones: [dada("aprobado"), dada("desistido")] };
  for (const s of [ahora, antes]) assertEquals([textoDeLaSolicitud(s), respuestaVigente(s)?.respuesta], ["Aprobada · Desiste", "aprobado"]);
  assertEquals(textoDeLaSolicitud({ ...evaluada, decision: "desistido", decisiones: [dada("desistido")] }), "Anulada · Desistió");
});

Deno.test("reabrir deja la respuesta en el historial y la solicitud vuelve a Por decidir", () => {
  const s = { ...evaluada, decisiones: [dada("rechazado"), dada("reabierta")] };
  assertEquals([respuestaVigente(s), seguimientoDe(s)], [null, null]);
  assertEquals(respuestaVigente({ ...s, decisiones: [...s.decisiones, dada("aprobado")] })?.respuesta, "aprobado");
  // Sin historial, de antes de la 165, vale lo que dicen las columnas.
  assertEquals(respuestaVigente({ ...evaluada, decision: "aprobado", decision_motivo: "Cumple.", decidida_el: "2026-10-18T11:00:00Z" })?.motivo, "Cumple.");
});

Deno.test("se responde sólo con la evaluación terminada, con motivo y diciendo qué condición cambia", () => {
  const errores = (cuerpo: Fila, s = evaluada) => {
    const v = validarRespuesta({ motivo: "Cumple la política.", respuesta: "aprobado", ...cuerpo }, s);
    return v.ok ? [] : v.errores;
  };
  assertEquals(errores({}), []);
  assertEquals(errores({}, enAnalisis), ["Se responde con la evaluación terminada."]);
  assertEquals(errores({}, respondida("rechazado")), ["Esta solicitud ya tiene una respuesta: para cambiarla hay que reabrirla."]);
  assertEquals(errores({}, { ...evaluada, seguimiento: "desiste" }), ["Quien pidió el crédito desistió: para responder hay que reabrirla."]);
  assertEquals(errores({ motivo: "  " }), ["Escribí el motivo de la respuesta."]);
  assertEquals(errores({ motivo: "x".repeat(1001) }), ["El motivo puede tener hasta 1.000 caracteres."]);
  assertEquals(errores({ respuesta: "desistido" }).length, 1);
  assertEquals(errores({ condiciones: { monto: 1 } }).length, 1);

  const con = (condiciones: unknown) => errores({ respuesta: "aprobado_con_condiciones", condiciones });
  assertEquals(con({ monto: 3000 }), []);
  assertEquals(con({ monto: 5000, plazoMeses: 24, tasaNominalAnualPorcentaje: 15 }), ["Escribí qué condición cambia. Si se aprueba como se pidió, la respuesta es Aprobada."]);
  assertEquals(con({ monto: 5000, tasaDesgravamenPorcentaje: 0.6 }), []);
  const entero = validarRespuesta({ respuesta: "aprobado_con_condiciones", condiciones: { monto: 3000, plazoMeses: 24, tasaDesgravamenPorcentaje: 0.6 }, motivo: "Por la carga." }, { ...evaluada, desgravamen: { tasaPorcentaje: 0.6 } });
  assertEquals(entero.ok && entero.condiciones, { monto: 3000 });
  assertEquals(con(undefined), ["Falta decir con qué condiciones se aprueba."]);
  assertEquals(con({ tasaNominalAnualPorcentaje: 16 }), ["La tasa aprobada va de 0% a 15,6%, la Tasa máxima."]);
});

Deno.test("en Básico no se pidió ni monto ni plazo: decirlos ya es una condición", () => {
  assertEquals(condicionesQueCambian({ monto: 3000, plazoMeses: 12 }, { ...evaluada, monto: null, plazo_meses: null }), ["monto", "plazoMeses"]);
  assertEquals(condicionesQueCambian({ monto: 5000, plazoMeses: 12 }, evaluada), ["plazoMeses"]);
});

Deno.test("qué seguimiento se puede anotar depende de la respuesta", () => {
  assertEquals(seguimientosPosibles(ingresada), ["desiste"]);
  assertEquals(seguimientosPosibles(respondida("aprobado")), ["en_decision", "acepta", "desiste"]);
  assertEquals(seguimientosPosibles(respondida("aprobado_con_condiciones")), ["en_decision", "acepta", "no_acepta_condiciones", "desiste"]);
  assertEquals(seguimientosPosibles(respondida("rechazado")), []);
  assertEquals(seguimientosPosibles({ ...ingresada, estado: "cancelada" }), []);
  assertEquals(validarSeguimiento("acepta", undefined, respondida("aprobado")), []);
  assertEquals(validarSeguimiento("nueva_solicitud", "", respondida("aprobado")).length, 1);
  assertEquals(validarSeguimiento("acepta", "x".repeat(1001), respondida("aprobado")).length, 1);
});

Deno.test("se reabre lo respondido o desistido, con motivo; lo cancelado no", () => {
  assertEquals([respondida("rechazado"), { ...evaluada, seguimiento: "desiste" }, { ...evaluada, decision: "desistido" }].map(sePuedeReabrir), [true, true, true]);
  assertEquals([evaluada, ingresada, { ...ingresada, estado: "cancelada", seguimiento: "desiste" }].map(sePuedeReabrir), [false, false, false]);
  assertEquals(validarReapertura("Trajo otro documento.", respondida("rechazado")), []);
  assertEquals(validarReapertura("", respondida("rechazado")), ["Escribí el motivo para reabrirla."]);
  assertEquals(validarReapertura("Trajo otro documento.", evaluada).length, 1);
});

Deno.test("el aviso de otra solicitud: de la más nueva a la más vieja, sin las anuladas ni las vueltas a evaluar del mismo pedido", () => {
  const filas: Fila[] = [
    { ...respondida("rechazado"), id: "vieja", creada_el: "2026-09-01T10:00:00Z", recomendacion: "revisar", origen: "pantalla", modalidad: "pro" },
    { ...evaluada, id: "primera", creada_el: "2026-10-01T10:00:00Z" },
    { ...evaluada, id: "propia", creada_el: "2026-10-02T10:00:00Z", reemplaza_a: "primera" },
    { ...ingresada, id: "nueva", creada_el: "2026-10-03T10:00:00Z", origen: "api" },
    { ...evaluada, id: "anulada", seguimiento: "desiste" },
  ];
  const otras = otrasSolicitudes(filas, "propia");
  assertEquals(otras.map((o) => [o.id, o.estado, o.recomendacion, o.respuesta?.respuesta ?? null]), [["nueva", "ingresada", null, null], ["vieja", "respondida", "revisar", "rechazado"]]);
  // Al cargar una nueva todavía no hay propia; de un pedido vuelto a evaluar se avisa una sola vez, por la última.
  assertEquals(otrasSolicitudes(filas).map((o) => o.id), ["nueva", "propia", "vieja"]);
  assertEquals(otrasSolicitudes(filas, "primera").map((o) => o.id), ["nueva", "vieja"]);
  assertEquals(otrasSolicitudes(null), []);
});

Deno.test("la calificación vale los días de la institución y no más allá del corte de Equifax", () => {
  const perfil = (diasDeValidez?: number) => ({ perfilDel: "2026-10-10T15:00:00.000Z", ...(diasDeValidez ? { diasDeValidez } : {}) });
  assertEquals(vigenteHasta({ perfil: perfil(3) }), "2026-10-13T15:00:00.000Z");
  assertEquals(vigenteHasta({ perfil: perfil() }), "2026-10-17T15:00:00.000Z");
  assertEquals(vigenteHasta({ perfil: {} }, "2026-10-10T15:00:00.000Z"), "2026-10-17T15:00:00.000Z");
  assertEquals(vigenteHasta({}), null);
  const conBuro = vigenteHasta({ perfil: perfil(30), buro: { consultadoEl: "2026-10-10T15:00:00.000Z" } })!;
  assertEquals(Date.parse(conBuro) < Date.parse("2026-10-20T00:00:00Z"), true);
  assertEquals([estaVencida(conBuro, new Date("2026-10-25T00:00:00Z")), estaVencida(conBuro, new Date("2026-10-11T00:00:00Z")), estaVencida(null)], [true, false, false]);
});
