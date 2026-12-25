// Qué puede ver el jefe de crédito antes de dictaminar, y qué no.
//
// Hasta marco-v36 el mensaje al modelo eran sólo datos de la persona, y se le daba entero al revisor. Desde marco-v37 trae además
// lo que concluyeron las reglas (la salida, el nivel de riesgo, el veredicto de capacidad y la banda del score): dárselo es darle
// la respuesta. El PR 284 pasó las carpetas a marco-v37 y la guarda no lo vio, porque buscaba claves de la v36 (2026-12-25).
//
// Por eso la guarda mira las dos cosas: que no haya una clave de las fases 2 o 3, y que todo bloque del mensaje sea uno conocido. Un
// marco nuevo que sume un bloque corta acá, y alguien decide en qué fase va. Lo prueba scripts/probar-a-ciegas.mjs, en cada PR.
//
// AVISO: este archivo no pasa por lint ni build.

/** Los bloques de `perfilDelModelo` que son datos de la persona. Una estimación (`ingreso`) es un dato; un veredicto, no. */
export const BLOQUES_DE_DATOS = new Set([
  "consultadoEn", "disponibilidad", "lecturas", "lecturasSinMedir", "ingreso", "capacidad", "identidad", "contacto", "familia", "laboral",
  "seguridadSocial", "fuentesIngreso", "tributario", "patrimonio", "endeudamiento", "buroEquifax", "comportamientoBancario",
  "comportamientoCooperativas", "comportamientoInterno", "riesgoJudicialCrediticio", "riesgoJudicialCivil", "riesgoPenal",
  "riesgoSeguridadCiudadana", "transitoVehicular", "cumplimiento",
]);

/** De la capacidad, lo que es un hecho: con esto el revisor hace su propia cuenta. Lo demás es cómo la leyó la regla. */
const HECHOS_DE_LA_CAPACIDAD = ["credito", "cuotaNueva", "cuotasQueYaPaga", "deEllasEstimadas", "faltanCuotasPorConocer"];

const CLAVES_DE_LAS_FASES_2_Y_3 = new Set([
  // La respuesta del modelo.
  "crediscope_score", "recomendacion", "veredicto_origen", "salida", "movimiento", "movimiento_de_la_ia",
  // Lo que concluyeron las reglas.
  "salidaBase", "salida_base", "bandaDelScore", "puedeResponder", "veredicto", "veredictoEnLaMatriz", "veredicto_pro", "veredicto_plus",
  // La institución y cómo se pagó.
  "decision_aws", "decision_final", "perfil_final", "perfilFinal", "resultado_de_pago", "figura_en_la_cartera", "personasIncumplimientos",
]);

/** Parte un mensaje al modelo en lo que se ve a ciegas y lo que concluyeron las reglas (null hasta marco-v36). */
export function separarLasReglas(mensaje) {
  const { salidaBase, riesgo, capacidad, ...datos } = mensaje?.perfilDelModelo ?? {};
  if (!salidaBase && !riesgo && !capacidad) return { aCiegas: mensaje, reglas: null };
  const hechos = Object.fromEntries(HECHOS_DE_LA_CAPACIDAD.filter((k) => capacidad && k in capacidad).map((k) => [k, capacidad[k]]));
  return { aCiegas: { ...mensaje, perfilDelModelo: { capacidad: hechos, ...datos } }, reglas: { salidaBase, riesgo, capacidad } };
}

/**
 * El crudo sin la cartera de la institución, que dice cómo se paga el crédito que la persona pidió. En la corrida del 2026-12-24 eso
 * contaminó 4 de 15 casos. Se saca siempre, haya o no operaciones: sacarla sólo a algunos ya diría algo.
 */
export function crudoSinLaCartera(crudo) {
  const base = crudo?.raw?.basesInternas;
  if (!base) return { crudo, cartera: null };
  const cartera = [];
  const sacar = (pagina) => {
    if (!pagina?.data || typeof pagina.data !== "object") return pagina;
    const { personasIncumplimientos, tclientesNovacredit, ...resto } = pagina.data;
    if (Array.isArray(personasIncumplimientos)) cartera.push(...personasIncumplimientos);
    return { ...pagina, data: resto };
  };
  return { crudo: { ...crudo, raw: { ...crudo.raw, basesInternas: Array.isArray(base) ? base.map(sacar) : sacar(base) } }, cartera };
}

/** Lo que un JSON de la fase 1 no debería traer; vacío si está bien. El crudo y Equifax traen sus propios `score` y no pasan por acá. */
export function loQueRompeElCiego(json) {
  const hallazgos = new Set();
  const andar = (valor, ruta) => {
    if (Array.isArray(valor)) return valor.forEach((x) => andar(x, `${ruta}[]`));
    if (!valor || typeof valor !== "object") return;
    for (const [k, x] of Object.entries(valor)) {
      const aca = ruta ? `${ruta}.${k}` : k;
      if (CLAVES_DE_LAS_FASES_2_Y_3.has(k)) hallazgos.add(aca);
      andar(x, aca);
    }
  };
  andar(json, "");
  for (const bloque of Object.keys(json?.perfilDelModelo ?? {})) {
    if (!BLOQUES_DE_DATOS.has(bloque)) hallazgos.add(`perfilDelModelo.${bloque} (bloque nuevo: decidir en qué fase va, a-ciegas.mjs)`);
  }
  return [...hallazgos];
}
