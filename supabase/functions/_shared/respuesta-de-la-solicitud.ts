// En qué está una solicitud, qué contestó la institución y qué decidió quien pidió el crédito
// (docs/definiciones-estados-y-respuestas.md, sección 1; 134 y 169).
//
// Tres datos que se guardan por separado para que uno no tape al otro: hasta la 169, desistir era una decisión más y borraba la aprobación.
//   - el ESTADO se calcula y no se guarda: `solicitudes.estado` es el de su evaluación;
//   - la RESPUESTA la da una persona de la institución, y se cambia reabriendo;
//   - el SEGUIMIENTO es lo que decide quien pidió el crédito.
//
// Función pura: la usan la pantalla, `evaluar-solicitud` y la API. Las transiciones las vuelve a mirar la base (169).

import { estadoDeLaApi, type FilaDeLaCola } from "./cola-de-evaluaciones.ts";
import { MONTO_MAXIMO, PRODUCTO_CONSUMO } from "./simulador-credito.ts";
import { finDeLaVigencia } from "./vigencia-mensual.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;

export type Respuesta = "aprobado" | "aprobado_con_condiciones" | "rechazado";
export type Seguimiento = "en_decision" | "acepta" | "desiste" | "no_acepta_condiciones" | "nueva_solicitud";
export type EstadoDeLaSolicitud = "ingresada" | "en_analisis" | "por_decidir" | "respondida" | "anulada";

// En femenino: la respuesta es de la solicitud, no de la persona. Las claves guardadas no cambian.
export const NOMBRE_DE_LA_RESPUESTA: Record<Respuesta, string> = {
  aprobado: "Aprobada",
  aprobado_con_condiciones: "Aprobada con condiciones",
  rechazado: "Negada",
};

export const NOMBRE_DEL_SEGUIMIENTO: Record<Seguimiento, string> = {
  en_decision: "En decisión",
  acepta: "Acepta",
  desiste: "Desiste",
  no_acepta_condiciones: "No acepta condiciones",
  nueva_solicitud: "Nueva solicitud",
};

export const NOMBRE_DEL_ESTADO_DE_LA_SOLICITUD: Record<EstadoDeLaSolicitud, string> = {
  ingresada: "Ingresada",
  en_analisis: "En análisis",
  por_decidir: "Por decidir",
  respondida: "Respondida",
  anulada: "Anulada",
};

export const esRespuesta = (v: unknown): v is Respuesta => typeof v === "string" && Object.hasOwn(NOMBRE_DE_LA_RESPUESTA, v);

/**
 * ¿Entró y todavía no empezó a analizarse? Es la «recibida» de la API, con su misma regla: ningún paso corrió ni se intentó. Le pasa a la que
 * espera en la cola y a la que se guardó sin analizar; decir «En análisis» de ésas era decir que alguien las estaba mirando (negocio, 2026-12-29).
 */
export function sinEmpezar(s: Partial<FilaDeLaCola> | null | undefined): boolean {
  return Boolean(s?.pasos?.length) && estadoDeLaApi(s as FilaDeLaCola) === "recibida";
}

/** Quien pidió el crédito no sigue. Mira también el `desistido` que se guardaba como decisión (134) hasta retirarlo. */
export const yaNoSigue = (s: Fila | null | undefined): boolean => s?.seguimiento === "desiste" || s?.decision === "desistido";

export interface RespuestaDada {
  respuesta: Respuesta;
  motivo: string | null;
  el: string | null;
  condiciones: CondicionesAprobadas | null;
}

/** La Respuesta vigente: la última, salvo que después se haya reabierto. Un `desistido` viejo no es una respuesta ni borra la que ya había. */
export function respuestaVigente(s: Fila | null | undefined): RespuestaDada | null {
  const historial: Fila[] = s?.decisiones?.length ? s.decisiones : s?.decision ? [{ decision: s.decision, motivo: s.decision_motivo, decididaEl: s.decidida_el, condiciones: s.decision_condiciones }] : [];
  let vigente: RespuestaDada | null = null;
  for (const d of historial) {
    if (d.decision === "reabierta") vigente = null;
    else if (esRespuesta(d.decision)) vigente = { respuesta: d.decision, motivo: d.motivo ?? null, el: d.decididaEl ?? null, condiciones: d.condiciones ?? null };
  }
  return vigente;
}

/** Se reabrió y todavía no se volvió a responder. */
export const reabierta = (s: Fila | null | undefined): boolean => s?.decisiones?.at(-1)?.decision === "reabierta";

/** Con una aprobación y nada anotado, todavía no contesta. De una negada no hay nada que esperar. */
export function seguimientoDe(s: Fila | null | undefined): Seguimiento | null {
  if (yaNoSigue(s)) return "desiste";
  if (s?.seguimiento) return s.seguimiento as Seguimiento;
  const r = respuestaVigente(s)?.respuesta;
  return r && r !== "rechazado" ? "en_decision" : null;
}

export function estadoDeLaSolicitud(s: Fila): EstadoDeLaSolicitud {
  if (respuestaVigente(s)) return "respondida";
  if (yaNoSigue(s) || s.estado === "cancelada") return "anulada";
  if (s.estado === "evaluada") return "por_decidir";
  return sinEmpezar(s) ? "ingresada" : "en_analisis";
}

/** Lo que se lee de una solicitud en una lista: la Respuesta con su Seguimiento y, sin Respuesta, en qué parte del proceso está. */
export function textoDeLaSolicitud(s: Fila): string {
  const respuesta = respuestaVigente(s);
  if (respuesta) {
    const seguimiento = seguimientoDe(s);
    return [NOMBRE_DE_LA_RESPUESTA[respuesta.respuesta], seguimiento ? NOMBRE_DEL_SEGUIMIENTO[seguimiento] : null].filter(Boolean).join(" · ");
  }
  const estado = estadoDeLaSolicitud(s);
  if (estado === "anulada") return yaNoSigue(s) ? "Anulada · Desistió" : "Anulada · Evaluación cancelada";
  if (estado === "por_decidir" && reabierta(s)) return "Por decidir · Reabierta";
  if (s.estado === "fallida") return "No se completó";
  return NOMBRE_DEL_ESTADO_DE_LA_SOLICITUD[estado];
}

// ---------------------------------------------------------------------------
// Qué se puede anotar. Es la misma regla que aplica la base (169): si cambia una, cambia la otra.
// ---------------------------------------------------------------------------

export const MOTIVO_MINIMO = 5;
export const MOTIVO_MAXIMO = 1000;

export const sePuedeResponder = (s: Fila): boolean => estadoDeLaSolicitud(s) === "por_decidir";
export const sePuedeReabrir = (s: Fila): boolean => s.estado !== "cancelada" && Boolean(s.decision || s.seguimiento);

/** Lo que se puede anotar a mano. `nueva_solicitud` no está: la marca la base al crearse la otra. */
export function seguimientosPosibles(s: Fila): Seguimiento[] {
  if (s.estado === "cancelada" || s.decision === "desistido" || s.decision === "rechazado") return [];
  if (s.decision === "aprobado") return ["en_decision", "acepta", "desiste"];
  if (s.decision === "aprobado_con_condiciones") return ["en_decision", "acepta", "no_acepta_condiciones", "desiste"];
  return ["desiste"];
}

function erroresDelMotivo(motivo: unknown, falta: string | null): string[] {
  const texto = typeof motivo === "string" ? motivo.trim() : "";
  if (texto.length > MOTIVO_MAXIMO) return ["El motivo puede tener hasta 1.000 caracteres."];
  return falta && texto.length < MOTIVO_MINIMO ? [falta] : [];
}

// ---------------------------------------------------------------------------
// Las condiciones con que se aprueba (negocio, 2026-12-29): «Cambio de Condiciones» engloba monto, plazo, tasa y seguros. CrediScope propone
// monto y plazo; lo demás lo pone el analista.
// ---------------------------------------------------------------------------

export interface CondicionesAprobadas {
  monto?: number;
  plazoMeses?: number;
  tasaNominalAnualPorcentaje?: number;
  tasaDesgravamenPorcentaje?: number;
  tasaSeguroVehicularPorcentaje?: number;
  otra?: string;
}

export const OTRA_CONDICION_MAXIMO = 300;
const conDosDecimales = (v: number) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-4;
const porcentajeHasta = (maximo: number) => (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= maximo;
const TASA_MAXIMA = PRODUCTO_CONSUMO.tasaNominalMaximaPorcentaje;

const FORMA_DE_LAS_CONDICIONES: Record<keyof CondicionesAprobadas, { vale: (v: unknown) => boolean; motivo: string }> = {
  monto: { vale: (v) => typeof v === "number" && v > 0 && v <= MONTO_MAXIMO && conDosDecimales(v), motivo: "El monto aprobado va en dólares, mayor que cero y con hasta dos decimales." },
  plazoMeses: { vale: (v) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 480, motivo: "El plazo aprobado va en meses enteros, de 1 a 480." },
  tasaNominalAnualPorcentaje: { vale: porcentajeHasta(TASA_MAXIMA), motivo: `La tasa aprobada va de 0% a ${String(TASA_MAXIMA).replace(".", ",")}%, la Tasa máxima.` },
  tasaDesgravamenPorcentaje: { vale: porcentajeHasta(100), motivo: "La tasa del seguro de desgravamen va de 0% a 100%." },
  tasaSeguroVehicularPorcentaje: { vale: porcentajeHasta(100), motivo: "La tasa del seguro vehicular va de 0% a 100%." },
  otra: { vale: (v) => typeof v === "string" && v.trim().length > 0 && v.length <= OTRA_CONDICION_MAXIMO, motivo: `La otra condición es un texto de hasta ${OTRA_CONDICION_MAXIMO} caracteres.` },
};

/** Las condiciones tal como llegan, con el motivo de cada una que no vale. Una que no se reconoce es un error, no se ignora. */
export function leerLasCondiciones(v: unknown): { condiciones: CondicionesAprobadas; errores: { campo: string; motivo: string }[] } {
  if (!v || typeof v !== "object" || Array.isArray(v)) return { condiciones: {}, errores: [{ campo: "", motivo: "Las condiciones aprobadas van en un objeto." }] };
  const condiciones: Fila = {};
  const errores: { campo: string; motivo: string }[] = [];
  for (const [campo, valor] of Object.entries(v)) {
    if (valor === undefined) continue;
    const forma = Object.hasOwn(FORMA_DE_LAS_CONDICIONES, campo) ? FORMA_DE_LAS_CONDICIONES[campo as keyof CondicionesAprobadas] : null;
    if (!forma) errores.push({ campo, motivo: "Hay una condición que no se reconoce." });
    else if (!forma.vale(valor)) errores.push({ campo, motivo: forma.motivo });
    else condiciones[campo] = typeof valor === "string" ? valor.trim() : valor;
  }
  if (!errores.length && !Object.keys(condiciones).length) errores.push({ campo: "", motivo: "Falta decir con qué condiciones se aprueba." });
  return { condiciones, errores };
}

/** Lo aprobado que es distinto de lo pedido. Repetir el monto pedido no es una condición. */
export function condicionesQueCambian(c: CondicionesAprobadas | null | undefined, s: Fila): (keyof CondicionesAprobadas)[] {
  const pedido: Fila = { monto: s.monto, plazoMeses: s.plazo_meses, tasaNominalAnualPorcentaje: s.tasa_nominal_anual, tasaDesgravamenPorcentaje: s.desgravamen?.tasaPorcentaje };
  return (Object.keys(FORMA_DE_LAS_CONDICIONES) as (keyof CondicionesAprobadas)[]).filter((k) => {
    const v = c?.[k];
    if (v === undefined || v === null) return false;
    return pedido[k] === undefined || pedido[k] === null || Number(pedido[k]) !== Number(v);
  });
}

export function validarRespuesta(
  { respuesta, condiciones, motivo }: { respuesta: unknown; condiciones?: unknown; motivo: unknown },
  s: Fila,
): { ok: true; respuesta: Respuesta; condiciones: CondicionesAprobadas | null; motivo: string } | { ok: false; errores: string[] } {
  if (!sePuedeResponder(s)) {
    return { ok: false, errores: [respuestaVigente(s) ? "Esta solicitud ya tiene una respuesta: para cambiarla hay que reabrirla." : yaNoSigue(s) ? "Quien pidió el crédito desistió: para responder hay que reabrirla." : "Se responde con la evaluación terminada."] };
  }
  if (!esRespuesta(respuesta)) return { ok: false, errores: ["La respuesta es «aprobado», «aprobado_con_condiciones» o «rechazado»."] };
  const errores = erroresDelMotivo(motivo, "Escribí el motivo de la respuesta.");
  let aprobadas: CondicionesAprobadas | null = null;
  if (respuesta === "aprobado_con_condiciones") {
    const leidas = leerLasCondiciones(condiciones ?? {});
    // Se guarda sólo lo que cambia: la pantalla manda el formulario entero, con lo pedido ya escrito.
    const cambian = condicionesQueCambian(leidas.condiciones, s);
    aprobadas = Object.fromEntries(cambian.map((k) => [k, leidas.condiciones[k]]));
    errores.push(...leidas.errores.map((e) => e.motivo));
    if (!leidas.errores.length && !cambian.length) errores.push("Escribí qué condición cambia. Si se aprueba como se pidió, la respuesta es Aprobada.");
  } else if (condiciones) {
    errores.push("Las condiciones van sólo con «aprobado_con_condiciones».");
  }
  if (errores.length) return { ok: false, errores };
  return { ok: true, respuesta, condiciones: aprobadas, motivo: (motivo as string).trim() };
}

export function validarSeguimiento(seguimiento: unknown, motivo: unknown, s: Fila): string[] {
  const posibles = seguimientosPosibles(s) as unknown[];
  const errores = erroresDelMotivo(motivo, null);
  if (!posibles.includes(seguimiento)) errores.push("Ese seguimiento no se puede anotar en esta solicitud como está ahora.");
  return errores;
}

export function validarReapertura(motivo: unknown, s: Fila): string[] {
  if (!sePuedeReabrir(s)) return [s.estado === "cancelada" ? "Una evaluación cancelada no se reabre." : "Esta solicitud no tiene una respuesta que reabrir."];
  return erroresDelMotivo(motivo, "Escribí el motivo para reabrirla.");
}

// ---------------------------------------------------------------------------
// Otras solicitudes de la misma persona (negocio, 2026-12-29): se avisa con la fecha, la Recomendación y la Respuesta. No se suman las
// cuotas: si son dos créditos o se elige uno lo decide la institución.
// ---------------------------------------------------------------------------

export interface OtraSolicitud {
  id: string;
  origen: string | null;
  creadaEl: string;
  modalidad: string | null;
  monto: number | null;
  plazoMeses: number | null;
  estado: EstadoDeLaSolicitud;
  recomendacion: string | null;
  salida: string | null;
  respuesta: RespuestaDada | null;
  seguimiento: Seguimiento | null;
}

// La lista de la pantalla pide sólo ese dato del resultado; la función lee la fila entera.
const delAnalisis = (f: Fila, campo: "recomendacion" | "salida") => f[campo] ?? f.resultado?.analisis?.[campo] ?? null;

// Hasta la etapa 5, volver a evaluar un pedido crea otra fila (`reemplaza_a`): es la misma solicitud, no otra.
function mismoPedido(filas: Fila[], propia: string): Set<string> {
  const conjunto = new Set([propia]);
  for (let crecio = true; crecio;) {
    crecio = false;
    for (const f of filas) {
      if (!f.reemplaza_a || conjunto.has(f.id) === conjunto.has(f.reemplaza_a)) continue;
      conjunto.add(f.id).add(f.reemplaza_a);
      crecio = true;
    }
  }
  return conjunto;
}

/** De la más nueva a la más vieja. Sin las anuladas: no siguieron y nadie las contestó. `propia`: la que se está mirando, si hay. */
export function otrasSolicitudes(filas: Fila[] | null | undefined, propia: string | null = null): OtraSolicitud[] {
  const lista = filas ?? [];
  const fuera = propia ? mismoPedido(lista, propia) : new Set<string>();
  const reemplazadas = new Set(lista.map((f) => f.reemplaza_a).filter(Boolean));
  return lista
    .filter((f) => !fuera.has(f.id) && !reemplazadas.has(f.id) && estadoDeLaSolicitud(f) !== "anulada")
    .sort((a, b) => Date.parse(b.creada_el) - Date.parse(a.creada_el))
    .map((f) => ({
      id: f.id,
      origen: f.origen ?? null,
      creadaEl: f.creada_el,
      modalidad: f.modalidad ?? null,
      monto: f.monto === null || f.monto === undefined ? null : Number(f.monto),
      plazoMeses: f.plazo_meses ?? null,
      estado: estadoDeLaSolicitud(f),
      recomendacion: delAnalisis(f, "recomendacion"),
      salida: delAnalisis(f, "salida"),
      respuesta: respuestaVigente(f),
      seguimiento: seguimientoDe(f),
    }));
}

// ---------------------------------------------------------------------------
// Hasta cuándo vale una calificación
// ---------------------------------------------------------------------------

export const DIAS_DE_VALIDEZ_POR_DEFECTO = 7;

/**
 * Hasta cuándo valen los datos con que se calificó: los días que fija la institución (`config_operativa.dias_validez_perfil`) desde que se
 * consultó a la persona y, si se usó Equifax, nunca más allá de su corte del mes: una consulta de otro mes no se da por vigente.
 *
 * Los días se guardan en la evaluación (`resultado.perfil.diasDeValidez`): cambiar el parámetro no cambia lo ya entregado. Vencida, la
 * calificación no se borra: se dice con su fecha. `perfilDel`: la fecha del perfil cuando la evaluación no la guardó.
 */
export function vigenteHasta(resultado: Fila | null | undefined, perfilDel?: string | null): string | null {
  const consultado = Date.parse(resultado?.perfil?.perfilDel ?? perfilDel ?? "");
  if (Number.isNaN(consultado)) return null;
  const dias = Number(resultado?.perfil?.diasDeValidez);
  const delPerfil = consultado + (Number.isFinite(dias) && dias > 0 ? dias : DIAS_DE_VALIDEZ_POR_DEFECTO) * 86_400_000;
  const buro = Date.parse(resultado?.buro?.consultadoEl ?? "");
  return new Date(Number.isNaN(buro) ? delPerfil : Math.min(delPerfil, finDeLaVigencia(new Date(buro)).getTime())).toISOString();
}

export const estaVencida = (hasta: string | null, ahora: Date = new Date()): boolean => hasta !== null && Date.parse(hasta) < ahora.getTime();
