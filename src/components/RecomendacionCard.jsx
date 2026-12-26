import { CheckCircle2, AlertTriangle, ClipboardCheck, Eye, SlidersHorizontal, XCircle, ArrowRight } from "lucide-react";
import { ETIQUETAS_RECOMENDACION, etiquetaDeLaSalida } from "./RecomendacionBadge.jsx";

// La recomendación en grande, como sección propia: es lo que el
// analista busca primero. El score dice cuánto riesgo hay; esto dice
// qué hacer con el caso, y son cosas distintas (un score medio con
// información incompleta no es lo mismo que uno bien sustentado).
//
// El sustantivo ("Aprobación") y no el verbo ("Aprobar") a propósito:
// es el dictamen del análisis, no una orden al analista. La decisión
// sigue siendo suya.
//
// Debajo van las acciones concretas del caso (marco-v16). Antes acá
// había una frase fija por etiqueta, la misma para todos los clientes:
// tenía forma de análisis sin serlo. Los análisis anteriores a v16 no
// tienen acciones y se dice, en vez de rellenar el espacio.

const PRESENTACION = {
  aprobar: { titulo: "Aprobación", Icono: CheckCircle2, fondo: "#f0fdf4" },
  revisar: { titulo: "Revisión", Icono: AlertTriangle, fondo: "#fffbeb" },
  // Sólo análisis de marco-v14 a v26: desde v27 no se produce.
  observar: { titulo: "Observación", Icono: Eye, fondo: "#f5f4fb" },
  negar: { titulo: "Negación", Icono: XCircle, fondo: "#fef2f2" },
};

// Las seis salidas (marco-v37) van con el nombre que eligió el negocio, no con el sustantivo.
const PRESENTACION_DE_LA_SALIDA = {
  aprobacion_directa: { Icono: CheckCircle2, fondo: "#f0fdf4" },
  aprobar: { Icono: CheckCircle2, fondo: "#f0fdf4" },
  cambio_de_condiciones: { Icono: SlidersHorizontal, fondo: "var(--brand-suave)" },
  condicionado: { Icono: ClipboardCheck, fondo: "var(--brand-suave)" },
  revisar: { Icono: AlertTriangle, fondo: "#fffbeb" },
  negar: { Icono: XCircle, fondo: "#fef2f2" },
};

/**
 * Cómo se presenta una recomendación: { titulo, nombre, color, Icono, fondo }, o null si no hay. `nombre` es el de la pantalla de la
 * persona, que muestra la misma recomendación en la Cronología: «Revisión» arriba y «Revisar» abajo parecían dos (negocio, 2026-12-26).
 */
export function presentacionDeLaRecomendacion(recomendacion, salida = null) {
  const deLaSalida = etiquetaDeLaSalida(salida);
  if (deLaSalida) return { titulo: deLaSalida.texto, nombre: deLaSalida.texto, color: deLaSalida.color, ...PRESENTACION_DE_LA_SALIDA[salida] };
  const base = ETIQUETAS_RECOMENDACION[recomendacion];
  return base && PRESENTACION[recomendacion] ? { nombre: base.texto, color: base.color, ...PRESENTACION[recomendacion] } : null;
}

// `origen` se usa cuando el dictamen no lo puso el modelo. Decirlo no
// es un detalle técnico: un "Negación" que salió de una regla de
// control se sostiene sin el modelo, y quien lo lee tiene derecho a
// saber que nadie leyó el caso completo.
// `children`: lo que acompaña a la salida (DetalleDeLaSalida), entre el dictamen y las acciones.
// `tituloDeLasAcciones`: con requisitos arriba, la lista sin título se leía como parte de lo obligatorio (QA, 2026-12-24).
export default function RecomendacionCard({ recomendacion, salida = null, acciones = [], origen = null, tituloDeLasAcciones = null, children = null }) {
  const p = presentacionDeLaRecomendacion(recomendacion, salida);
  if (!p) return null;
  const { Icono } = p;

  return (
    <div className="crediscope-recomendacion-card" style={{ borderColor: p.color, background: p.fondo }}>
      <div className="crediscope-recomendacion-card-cabecera">
        <span style={{ color: p.color, flexShrink: 0 }}>
          <Icono size={34} strokeWidth={2.2} />
        </span>
        <div>
          <p className="crediscope-recomendacion-card-label">Recomendación</p>
          <p className="crediscope-recomendacion-card-titulo" style={{ color: p.color }}>
            {p.titulo}
          </p>
          {origen ? (
            <p className="crediscope-muted" style={{ margin: "2px 0 0", fontSize: 13 }}>{origen}</p>
          ) : null}
        </div>
      </div>

      {children}

      {acciones.length > 0 && tituloDeLasAcciones ? <p className="crediscope-salida-subtitulo crediscope-acciones-titulo">{tituloDeLasAcciones}</p> : null}
      {acciones.length > 0 ? (
        <ul className="crediscope-acciones">
          {acciones.map((accion, i) => (
            <li key={i}>
              <span style={{ color: p.color }}>
                <ArrowRight size={15} />
              </span>
              <span>{accion}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="crediscope-recomendacion-card-detalle">
          Este análisis es anterior a la versión que sugiere los pasos a seguir. Volvé a analizarlo para obtenerlos.
        </p>
      )}
    </div>
  );
}
