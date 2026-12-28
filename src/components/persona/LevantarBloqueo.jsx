import { useState } from "react";
import { levantarBloqueoDeListaNegra } from "../../lib/api.js";
import { formatearFechaHora } from "../../lib/fechas.js";
import Aviso from "../ui/Aviso.jsx";
import AvisoDeError from "../ui/AvisoDeError.jsx";

// Quita el bloqueo que quedó de una consulta anterior, cuando la lista negra ahora viene vacía (negocio, 2026-12-28).
//
// Vacía contesta igual que caída: por eso no se levanta solo y pide decir cómo se verificó. La base exige las mismas dos cosas (169), y esta
// pantalla sólo las anticipa. El perfil guardado no cambia, así que el aviso queda a la vista hasta el próximo análisis.
const MINIMO = 10;
const MAXIMO = 500;

export default function LevantarBloqueo({ clientId, consultadoEl, auditoria, esAdmin, alLevantar }) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);

  const levantado = (auditoria ?? []).find((a) => a.action === "bloqueo.lista_negra_levantado" && new Date(a.created_at) >= new Date(consultadoEl));
  if (levantado)
    return (
      <Aviso tipo="informacion" titulo={`Bloqueo levantado el ${formatearFechaHora(levantado.created_at)}`}>
        <p style={{ margin: "0 0 6px" }}>Rige desde el próximo análisis de esta persona.</p>
        <p style={{ margin: 0 }}>Motivo: {levantado.meta?.motivo}</p>
      </Aviso>
    );
  if (!esAdmin)
    return (
      <p className="crediscope-muted" style={{ fontSize: 13 }}>
        Un administrador puede levantar este bloqueo cuando Proveedor_Info_1 confirme que la persona salió de la lista.
      </p>
    );

  async function levantar(e) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await levantarBloqueoDeListaNegra(clientId, motivo.trim());
      await alLevantar();
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  if (!abierto)
    return (
      <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={() => setAbierto(true)}>
        Levantar el bloqueo
      </button>
    );
  return (
    <form onSubmit={levantar}>
      <label htmlFor="levantar-motivo" className="crediscope-decision-etiqueta">
        Cómo se verificó que salió de la lista
      </label>
      <textarea
        id="levantar-motivo"
        className="crediscope-input"
        rows={3}
        maxLength={MAXIMO}
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        placeholder="Quién lo confirmó y cuándo"
        aria-describedby="levantar-ayuda"
      />
      <p id="levantar-ayuda" className="crediscope-muted" style={{ fontSize: 13 }}>
        Queda registrado con tu nombre y no se puede borrar. Si la persona vuelve a aparecer en la lista, se bloquea de nuevo.
      </p>
      {error ? <AvisoDeError error={error} /> : null}
      <div className="crediscope-equifax-confirmar-botones">
        <button type="submit" className="crediscope-btn" disabled={enviando || motivo.trim().length < MINIMO}>
          {enviando ? "Levantando..." : "Levantar el bloqueo"}
        </button>
        <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={() => setAbierto(false)} disabled={enviando}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
