import { ShieldAlert } from "lucide-react";
import { TARIFA_EQUIFAX_USD } from "../../lib/costoEquifax.js";
import { moneda } from "../../lib/formatos.js";

/** Plus puede consultar Equifax, que se cobra: nunca sale de un solo clic (negocio, 2026-10-17), se cree la solicitud o se analice una guardada. */
export default function ConfirmarPlus({ texto, enviando = false, alConfirmar, alCancelar }) {
  return (
    <div className="crediscope-equifax-confirmar" role="group" aria-labelledby="solicitud-confirmar-titulo" style={{ marginTop: 18 }}>
      <p id="solicitud-confirmar-titulo" className="crediscope-equifax-confirmar-titulo">
        <ShieldAlert size={18} aria-hidden="true" />
        Plus puede cobrar una consulta a Equifax
      </p>
      <p className="crediscope-muted">
        Si la persona ya tiene una consulta vigente, se usa sin volver a pagar. Si no, se consulta ahora y se cobra ({moneda(TARIFA_EQUIFAX_USD, 2)} por consulta).
        Queda registrado quién la pidió.
      </p>
      <div className="crediscope-equifax-confirmar-botones">
        <button type="button" className="crediscope-btn" onClick={alConfirmar} disabled={enviando}>
          {texto}
        </button>
        <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={alCancelar} disabled={enviando}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
