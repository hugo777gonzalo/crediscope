import { useState } from "react";
import { CheckCircle2, UserCheck } from "lucide-react";
import { guardarConfigOperativa } from "../lib/api.js";
import InfoTooltip from "./InfoTooltip.jsx";

const CLAVE = "tope_consultas_por_usuario";

// Cuántas personas puede consultar por día una cuenta. Lo aplica la función (_shared/tope-por-usuario.ts), no esta pantalla.
// Sin la fila en la base (la 163 sin aplicar) no se dibuja: guardar no tendría dónde escribir.
export default function TopeDeConsultas({ config }) {
  const fila = config?.find((c) => c.clave === CLAVE);
  const [borrador, setBorrador] = useState(null);
  const [estado, setEstado] = useState("");
  const [error, setError] = useState("");
  if (!fila) return null;

  const valor = borrador ?? String(fila.valor);
  const n = Number(valor);
  const valido = valor !== "" && Number.isInteger(n) && n >= 1;

  async function guardar(e) {
    e.preventDefault();
    if (!valido) return;
    setEstado("guardando");
    setError("");
    try {
      await guardarConfigOperativa(CLAVE, n);
      setEstado("guardado");
    } catch (err) {
      setEstado("");
      setError(err.message);
    }
  }

  return (
    <div className="crediscope-card">
      <h3 style={{ marginTop: 0 }}>
        <UserCheck size={17} style={{ marginRight: 7, verticalAlign: "-3px" }} />
        Consultas por usuario
        <InfoTooltip etiqueta="Qué cuenta para el tope">
          Se cuentan las consultas hechas desde la pantalla, por fuente y por día. Los lotes no tienen tope: si pasan este número, el vigía avisa.
        </InfoTooltip>
      </h3>
      <form onSubmit={guardar} className="crediscope-descarga-row" style={{ marginTop: 0, alignItems: "flex-end" }}>
        <div className="crediscope-descarga-campo" style={{ maxWidth: 220 }}>
          <label htmlFor="tope-consultas">Máximo por día para cada usuario</label>
          <input
            id="tope-consultas"
            type="number"
            min="1"
            step="1"
            className="crediscope-input"
            value={valor}
            aria-invalid={!valido}
            aria-describedby={error || !valido ? "tope-consultas-error" : undefined}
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
              <CheckCircle2 size={16} /> Guardado
            </span>
          </div>
        ) : null}
      </form>
      {error || !valido ? (
        <p id="tope-consultas-error" role="alert" style={{ color: "var(--bad)", margin: "10px 0 0" }}>
          {error || "Escribí un número entero, de 1 en adelante."}
        </p>
      ) : (
        <p className="crediscope-muted" style={{ margin: "10px 0 0" }}>El vigía avisa cuando alguien llega a la mitad y cuando llega al tope.</p>
      )}
    </div>
  );
}
