import { useState } from "react";
import { Link } from "react-router-dom";
import { MODALIDADES } from "../../../supabase/functions/_shared/modalidades.ts";
import { formatearFecha } from "../../lib/fechas.js";
import { estadoDeLaSolicitud, REFERENCIA, textoDelCredito } from "../../lib/solicitudDeLaPersona.js";

const A_LA_VISTA = 4;

/**
 * Las solicitudes de la persona, de la más nueva a la más vieja, y al final el análisis hecho sin solicitud. La elegida cambia la
 * recomendación, la capacidad, los requisitos y la decisión de la pantalla. `irA(id)`: la dirección de cada una, para poder compartirla.
 */
export default function SelectorDeSolicitudes({ solicitudes, referencia, elegida, irA }) {
  const [todas, setTodas] = useState(false);
  const opciones = [
    ...solicitudes.map((s) => ({
      id: s.id,
      arriba: `${formatearFecha(s.creada_el)} · ${MODALIDADES[s.modalidad]?.nombre ?? s.modalidad}`,
      titulo: s.monto ? textoDelCredito(s.monto, s.plazo_meses) : "Sin condiciones de crédito",
      estado: estadoDeLaSolicitud(s),
      abierta: !s.decision,
    })),
    ...(referencia ? [{ id: REFERENCIA, arriba: formatearFecha(referencia.created_at), titulo: "Crédito de referencia", estado: "Sin solicitud", abierta: false }] : []),
  ];
  if (!solicitudes.length || opciones.length < 2) return null;
  // La elegida se ve siempre, aunque sea vieja.
  const visibles = todas ? opciones : opciones.filter((o, i) => i < A_LA_VISTA || o.id === elegida);

  return (
    <nav className="crediscope-persona-solicitudes" aria-label="Solicitudes de la persona">
      {visibles.map((o) => (
        <Link key={o.id} to={irA(o.id)} className={`crediscope-persona-solicitud${o.id === elegida ? " crediscope-persona-solicitud-elegida" : ""}`} aria-current={o.id === elegida ? "true" : undefined}>
          <span className="crediscope-persona-solicitud-arriba">
            <span>{o.arriba}</span>
            <strong className={o.abierta ? "crediscope-persona-solicitud-abierta" : undefined}>{o.estado}</strong>
          </span>
          <span className="crediscope-persona-solicitud-titulo">{o.titulo}</span>
        </Link>
      ))}
      {visibles.length < opciones.length ? (
        <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={() => setTodas(true)}>
          Ver las {opciones.length}
        </button>
      ) : null}
    </nav>
  );
}
