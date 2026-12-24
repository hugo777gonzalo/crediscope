import { NOMBRE_DE_LA_SALIDA } from "../../supabase/functions/_shared/textos-de-la-salida.ts";

// Acción sugerida al analista, junto al score (ver marco-v14). El score
// dice cuánto riesgo hay; esto dice qué hacer con el caso -- y no
// siempre se deducen uno del otro.
//
// "observar" ya no se produce desde marco-v27: el negocio decidió que
// toda la zona gris es "revisar", y si falta información lo dice la
// sección Observaciones del análisis. Queda acá porque hay análisis
// guardados con ella (uno al retirarla) y tienen que seguir viéndose.
const ETIQUETAS = {
  aprobar: { texto: "Aprobar", color: "var(--good)", detalle: "Sin señales negativas relevantes; capacidad y comportamiento evidenciados." },
  revisar: { texto: "Revisar", color: "var(--warn)", detalle: "Caso limítrofe o con información faltante: amerita criterio del analista." },
  observar: { texto: "Observar", color: "var(--brand)", detalle: "Falta información clave para decidir — ver qué recabar en \"Observaciones\"." },
  negar: { texto: "Negar", color: "var(--bad)", detalle: "Señales graves y confirmadas de riesgo de incumplimiento." },
};

// Las seis salidas de marco-v37 (análisis y solicitud). La bandeja y Monitoreo siguen con la recomendación de tres valores, que sale de la
// salida (V14). El color no alcanza para distinguirlas: el nombre va siempre.
const COLOR_DE_LA_SALIDA = {
  aprobacion_directa: "var(--good)",
  aprobar: "var(--good)",
  cambio_de_condiciones: "var(--brand)",
  condicionado: "var(--brand)",
  revisar: "var(--warn)",
  negar: "var(--bad)",
};

/** null si el análisis es anterior a marco-v37. */
export function etiquetaDeLaSalida(salida) {
  return salida && Object.hasOwn(COLOR_DE_LA_SALIDA, salida) ? { texto: NOMBRE_DE_LA_SALIDA[salida], color: COLOR_DE_LA_SALIDA[salida] } : null;
}

export default function RecomendacionBadge({ recomendacion, salida = null, size = "normal" }) {
  const config = etiquetaDeLaSalida(salida) ?? ETIQUETAS[recomendacion];
  if (!config) return null;
  return (
    <span
      className={`crediscope-recomendacion ${size === "small" ? "crediscope-recomendacion-small" : ""}`}
      style={{ color: config.color, borderColor: config.color }}
      title={config.detalle}
    >
      {config.texto}
    </span>
  );
}

export { ETIQUETAS as ETIQUETAS_RECOMENDACION };
