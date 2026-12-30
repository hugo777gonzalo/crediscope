import { Link } from "react-router-dom";
import { presentacionDeLaRecomendacion } from "../RecomendacionCard.jsx";
import Aviso from "../ui/Aviso.jsx";
import { formatearFecha } from "../../lib/fechas.js";
import { entero } from "../../lib/formatos.js";

const A_LA_VISTA = 3;

/**
 * El aviso de que la persona ya tiene otra solicitud, con la fecha, la recomendación y la respuesta (negocio, 2026-12-29): sólo informa, qué
 * se hace lo decide la institución. `otras`: `otrasDeLaPersona()`. `irATodas`: dónde se ven, si son más de las que entran.
 */
export default function OtrasSolicitudes({ otras, irATodas = null }) {
  if (!otras.length) return null;
  return (
    <Aviso tipo="informacion" titulo={otras.length === 1 ? "Esta persona ya tiene otra solicitud" : `Esta persona ya tiene otras ${entero(otras.length)} solicitudes`}>
      <ul className="crediscope-otras-solicitudes">
        {otras.slice(0, A_LA_VISTA).map((o) => {
          const recomendacion = presentacionDeLaRecomendacion(o.recomendacion, o.salida)?.nombre;
          return (
            <li key={o.id}>
              <Link to={`/solicitud/${o.id}`}>
                {formatearFecha(o.creadaEl)} · {o.credito ?? o.modalidad}
              </Link>
              <span>
                {recomendacion ? `Recomendación: ${recomendacion} · ` : ""}
                {o.estado}
                {o.respondidaEl ? ` · respondida el ${formatearFecha(o.respondidaEl)}` : ""}
              </span>
            </li>
          );
        })}
      </ul>
      {otras.length > A_LA_VISTA && irATodas ? <Link to={irATodas}>Ver las {entero(otras.length)}</Link> : null}
    </Aviso>
  );
}
