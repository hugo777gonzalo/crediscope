import { NOMBRE_DEL_ESTADO_DE_CALIFICACION } from "../../../supabase/functions/_shared/estado-de-la-persona.ts";
import { NOMBRE_DE_LA_RESPUESTA } from "../../../supabase/functions/_shared/respuesta-de-la-solicitud.ts";
import { CLASE_DE_LA_RESPUESTA } from "../../lib/solicitudDeLaPersona.js";

// El color es de la respuesta, no del estado: Calificado sólo dice que una persona de la institución ya la revisó.

/**
 * El estado de calificación de la persona, con su nombre delante: en las mismas pantallas conviven el estado del análisis y el de la solicitud,
 * y el negocio pidió no llamar «Estado» a dos cosas distintas. `calificacion`: lo que devuelve `estadoDeCalificacion()`.
 */
export default function EstadoDeCalificacion({ calificacion }) {
  if (!calificacion) return null;
  const { estado, respuesta } = calificacion;
  return (
    <span className={`crediscope-tag ${CLASE_DE_LA_RESPUESTA[respuesta] ?? "crediscope-tag-neutral"}`}>
      Estado de calificación: {NOMBRE_DEL_ESTADO_DE_CALIFICACION[estado]}
      {respuesta ? ` · ${NOMBRE_DE_LA_RESPUESTA[respuesta]}` : ""}
    </span>
  );
}
