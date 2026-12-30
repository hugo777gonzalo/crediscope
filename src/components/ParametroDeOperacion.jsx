import { useId, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { guardarConfigOperativa } from "../lib/api.js";
import AvisoDeError from "./ui/AvisoDeError.jsx";
import InfoTooltip from "./InfoTooltip.jsx";

/**
 * Un parámetro de operación que se cambia desde la pantalla: un número entero y su botón. `config`: las filas de `config_operativa`. Sin la fila
 * en la base no se dibuja: guardar no tendría dónde escribir.
 */
export default function ParametroDeOperacion({ config, clave, Icono, titulo, ayuda = null, etiqueta, minimo = 1, maximo = null, pie = null }) {
  const id = useId();
  const fila = config?.find((c) => c.clave === clave);
  const [borrador, setBorrador] = useState(null);
  const [estado, setEstado] = useState("");
  const [error, setError] = useState(null);
  if (!fila) return null;

  const valor = borrador ?? String(fila.valor);
  const n = Number(valor);
  const valido = valor !== "" && Number.isInteger(n) && n >= minimo && (maximo === null || n <= maximo);

  async function guardar(e) {
    e.preventDefault();
    if (!valido) return;
    setEstado("guardando");
    setError(null);
    try {
      await guardarConfigOperativa(clave, n);
      setEstado("guardado");
    } catch (err) {
      setEstado("");
      setError(err);
    }
  }

  return (
    <div className="crediscope-card">
      <h3 style={{ marginTop: 0 }}>
        <Icono size={17} style={{ marginRight: 7, verticalAlign: "-3px" }} aria-hidden="true" />
        {titulo}
        {ayuda ? <InfoTooltip etiqueta={`Sobre ${titulo}`}>{ayuda}</InfoTooltip> : null}
      </h3>
      <form onSubmit={guardar} className="crediscope-descarga-row" style={{ marginTop: 0, alignItems: "flex-end" }}>
        <div className="crediscope-descarga-campo" style={{ maxWidth: 260 }}>
          <label htmlFor={id}>{etiqueta}</label>
          <input
            id={id}
            type="number"
            min={minimo}
            max={maximo ?? undefined}
            step="1"
            className="crediscope-input"
            value={valor}
            aria-invalid={!valido}
            aria-describedby={valido ? undefined : `${id}-error`}
            onChange={(e) => {
              setBorrador(e.target.value);
              setEstado("");
            }}
          />
        </div>
        <div className="crediscope-descarga-campo" style={{ justifyContent: "flex-end" }}>
          <button className="crediscope-btn" type="submit" disabled={!valido || estado === "guardando"}>
            {estado === "guardando" ? "Guardando..." : "Guardar"}
          </button>
        </div>
        {estado === "guardado" ? (
          <div className="crediscope-descarga-campo" style={{ justifyContent: "flex-end" }}>
            <span role="status" style={{ color: "var(--good)", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <CheckCircle2 size={16} aria-hidden="true" /> Guardado
            </span>
          </div>
        ) : null}
      </form>
      {error ? <AvisoDeError error={error} /> : null}
      {!valido ? (
        <p id={`${id}-error`} role="alert" style={{ color: "var(--bad)", margin: "10px 0 0" }}>
          {maximo === null ? `Escribí un número entero, de ${minimo} en adelante.` : `Escribí un número entero, de ${minimo} a ${maximo}.`}
        </p>
      ) : pie ? (
        <p className="crediscope-muted" style={{ margin: "10px 0 0" }}>{pie}</p>
      ) : null}
    </div>
  );
}
