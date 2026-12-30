import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { Footprints } from "lucide-react";
import { evaluarSolicitud } from "../../lib/api.js";
import { formatearFechaHora } from "../../lib/fechas.js";
import { entero, plural } from "../../lib/formatos.js";
import AvisoDeError from "../ui/AvisoDeError.jsx";
import {
  MOTIVO_MAXIMO,
  NOMBRE_DEL_SEGUIMIENTO,
  respuestaVigente,
  seguimientoDe,
  seguimientosPosibles,
  yaNoSigue,
} from "../../../supabase/functions/_shared/respuesta-de-la-solicitud.ts";

const CLASE = { acepta: "crediscope-tag-ok", desiste: "crediscope-tag-bad", no_acepta_condiciones: "crediscope-tag-warn" };

/** La solicitud que continúa a ésta: misma persona y mismas condiciones para empezar, que se pueden cambiar. */
function direccionDeLaNueva(s) {
  const p = new URLSearchParams({ cedula: s.identificacion, modalidad: s.modalidad, vieneDe: s.id });
  // Con condiciones aprobadas se parte de ésas: es lo último que se habló.
  const monto = s.decision_condiciones?.monto ?? s.monto;
  const plazo = s.decision_condiciones?.plazoMeses ?? s.plazo_meses;
  if (monto) p.set("monto", entero(monto));
  if (plazo) p.set("plazo", String(plazo));
  return `/solicitud/nueva?${p}`;
}

/**
 * Qué decide quien pidió el crédito, aparte de la respuesta: desistir no borra una aprobación (negocio, 2026-12-29). Antes de responder sólo
 * se puede anotar que desistió.
 */
export default function SeguimientoDeLaSolicitud({ solicitud, alAnotar }) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [elegido, setElegido] = useState(null);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);

  const respuesta = respuestaVigente(solicitud);
  const actual = seguimientoDe(solicitud);
  const posibles = seguimientosPosibles(solicitud).filter((x) => x !== actual);
  const soloDesistir = !respuesta && posibles.length === 1;
  const historial = solicitud.seguimientos ?? [];
  const ultimo = historial.at(-1) ?? null;
  const anteriores = (solicitud.seguimiento ? historial.slice(0, -1) : historial).slice().reverse();
  const nueva = actual === "nueva_solicitud" ? ultimo?.solicitudId : null;
  const puedeSeguirEnOtra = Boolean(respuesta) && !nueva && !yaNoSigue(solicitud) && actual !== "acepta";
  if (!actual && !posibles.length && !anteriores.length && !puedeSeguirEnOtra) return null;

  async function anotar(e) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const fila = await evaluarSolicitud({ accion: "seguir", id: solicitud.id, seguimiento: soloDesistir ? "desiste" : elegido, motivo: motivo.trim() || null });
      setAbierto(false);
      setElegido(null);
      setMotivo("");
      alAnotar(fila);
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="crediscope-card crediscope-decision">
      <h3 className="crediscope-capacidad-subtitulo">
        <Footprints size={17} aria-hidden="true" />
        Seguimiento
      </h3>
      {actual ? (
        <>
          <p style={{ margin: "0 0 8px" }}>
            <span className={`crediscope-tag ${CLASE[actual] ?? "crediscope-tag-neutral"}`}>{NOMBRE_DEL_SEGUIMIENTO[actual]}</span>
            {/* Sin nada anotado, «En decisión» sale de la respuesta. Un `desistido` de antes de la 169 lleva la fecha de la decisión. */}
            {solicitud.seguimiento_el || yaNoSigue(solicitud) ? <span className="crediscope-muted"> · el {formatearFechaHora(solicitud.seguimiento_el ?? solicitud.decidida_el)}</span> : null}
          </p>
          {solicitud.seguimiento_motivo ?? (solicitud.decision === "desistido" ? solicitud.decision_motivo : null) ? (
            <p style={{ margin: "0 0 12px" }}>{solicitud.seguimiento_motivo ?? solicitud.decision_motivo}</p>
          ) : null}
        </>
      ) : null}

      {posibles.length && abierto ? (
        <form onSubmit={anotar} className="crediscope-decision-formulario">
          {soloDesistir ? (
            <p style={{ margin: 0 }}>
              {solicitud.estado === "evaluada"
                ? "La solicitud queda anulada, sin respuesta. Se puede reabrir."
                : solicitud.origen === "api"
                  ? "La evaluación se cancela y no se puede reabrir."
                  : "La evaluación se detiene. Se puede reabrir."}
            </p>
          ) : (
            <fieldset className="crediscope-decision-opciones">
              <legend className="crediscope-decision-etiqueta">Qué contestó</legend>
              {posibles.map((x) => (
                <label key={x} className={`crediscope-decision-opcion${elegido === x ? " crediscope-decision-opcion-elegida" : ""}`}>
                  <input type="radio" name="seguimiento" value={x} checked={elegido === x} onChange={() => setElegido(x)} />
                  <span>
                    <strong>{NOMBRE_DEL_SEGUIMIENTO[x]}</strong>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <label htmlFor={`${id}-motivo`} className="crediscope-decision-etiqueta">
            Motivo (opcional)
          </label>
          <textarea id={`${id}-motivo`} className="crediscope-input" rows={2} maxLength={MOTIVO_MAXIMO} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          {error ? <AvisoDeError error={error} /> : null}
          <div className="crediscope-equifax-confirmar-botones">
            <button type="submit" className="crediscope-btn" disabled={enviando || (!soloDesistir && !elegido)}>
              {enviando ? "Anotando..." : soloDesistir ? "Sí, desistió" : "Anotar el seguimiento"}
            </button>
            <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={() => setAbierto(false)} disabled={enviando}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div className="crediscope-persona-acciones">
          {posibles.length ? (
            <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={() => setAbierto(true)}>
              {soloDesistir ? "Anotar que desistió" : "Anotar el seguimiento"}
            </button>
          ) : null}
          {nueva ? (
            <Link className="crediscope-btn crediscope-btn-ghost crediscope-persona-enlace-boton" to={`/solicitud/${nueva}`}>
              Ver la nueva solicitud
            </Link>
          ) : puedeSeguirEnOtra ? (
            <Link className="crediscope-btn crediscope-btn-ghost crediscope-persona-enlace-boton" to={direccionDeLaNueva(solicitud)}>
              Nueva solicitud con otras condiciones
            </Link>
          ) : null}
        </div>
      )}

      {anteriores.length ? (
        <details className="crediscope-plegable crediscope-decision-anteriores">
          <summary>Historial · {plural(anteriores.length, "anotación", "anotaciones")}</summary>
          <ul className="crediscope-decision-historial">
            {anteriores.map((x, i) => (
              <li key={`${x.anotadoEl}-${i}`}>
                <strong>{NOMBRE_DEL_SEGUIMIENTO[x.seguimiento] ?? x.seguimiento}</strong> · {formatearFechaHora(x.anotadoEl)}
                {x.motivo ? <span>{x.motivo}</span> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
