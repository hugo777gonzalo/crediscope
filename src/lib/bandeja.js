// Cómo se ve cada cosa en las listas y en el Expediente.
//
// Vive acá y no adentro de las pantallas porque muestran los mismos
// estados: si el color de "negar" se define dos veces, un día van a
// dejar de coincidir y la misma persona se va a ver de un color en la
// lista y de otro al abrirla.

import { formatearFecha } from "./fechas.js";
import { ETIQUETAS_RECOMENDACION } from "../components/RecomendacionBadge.jsx";

// Los mismos cortes que ScoreGauge. No se importan de allá: es una
// función de tres líneas y exportarla desde un componente para usarla
// en una tabla haría que la tabla dependa del gráfico.
export function colorScore(score) {
  if (score === null || score === undefined) return "var(--text-muted)";
  if (score >= 700) return "var(--good)";
  if (score >= 400) return "var(--warn)";
  return "var(--bad)";
}

export function colorRecomendacion(recomendacion) {
  return ETIQUETAS_RECOMENDACION[recomendacion]?.color ?? "var(--border)";
}

export function textoRecomendacion(recomendacion) {
  return ETIQUETAS_RECOMENDACION[recomendacion]?.texto ?? null;
}

// El estado de la fila cuando no hay recomendación. No son sinónimos:
// "sin analizar" es trabajo pendiente, "no se completó" es una falla
// nuestra o del proveedor, y confundirlos hace que una falla se vea
// como una tarea.
export const ETIQUETA_ESTADO_BANDEJA = {
  analizado: "Analizado",
  sin_analisis: "Sin analizar",
  no_completado: "No se completó",
  // La fuente no contestó un solo eje. No se sabe nada de esta persona,
  // y lo que hay guardado no la describe: hay que volver a consultarla.
  // Ver _shared/calidad-de-la-consulta.ts.
  consulta_fallida: "La consulta falló",
  sin_consulta: "Sin consultar",
  // Faltó una de las 21 fuentes obligatorias: el modelo no corrió y hay que
  // reconsultar. No es "Sin analizar", que es trabajo de un analista.
  consulta_incompleta: "Consulta incompleta",
  // Reconsultar no lo resolvió (la misma fuente falló en dos consultas con un
  // día de por medio): sin score, lo ve una persona.
  revision_manual: "Revisión manual",
};

// Regla nuestra (151): si la consulta más reciente vino con más fuentes
// obligatorias sin respuesta, el resumen se queda con un perfil anterior. El
// analista tiene que saber que los datos mostrados no son los últimos.
export function etiquetaConsultaPosteriorIncompleta(fila) {
  if (!fila?.consulta_posterior_incompleta) return null;
  const fecha = fila.perfil_at ? formatearFecha(fila.perfil_at) : null;
  return fecha && fecha !== "—"
    ? `Perfil del ${fecha}; la consulta más reciente vino incompleta`
    : "La consulta más reciente vino incompleta";
}
