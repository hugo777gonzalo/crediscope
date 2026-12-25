import { ArrowRight } from "lucide-react";
import { entero, moneda, plural } from "../lib/formatos.js";
import { NOMBRE_DE_LA_SALIDA, textoDelMotivo, textoDelRequisito } from "../../supabase/functions/_shared/textos-de-la-salida.ts";

// Lo que acompaña a la salida desde marco-v37: qué regla la dio, con qué crédito se midió, la oferta, los requisitos y por qué el análisis se apartó de
// lo que daban las reglas. Lo comparten el análisis y la solicitud. Un análisis anterior no trae `salida` y no dibuja nada.

const credito = (c) => `${moneda(c.monto)} a ${plural(c.plazoMeses, "mes", "meses")}`;

export default function DetalleDeLaSalida({ salida, motivo = null, requisitos, oferta, condiciones, movimiento }) {
  if (!salida) return null;
  const pedidos = requisitos ?? [];
  // Sólo un movimiento que valió: el que se descartó queda guardado para medir, y al analista no le dice nada.
  const seMovio = movimiento && !movimiento.noVale && movimiento.desde !== movimiento.hasta;
  // Si la IA la movió, el porqué es el de ella: el de las reglas explica otra salida.
  const porQue = seMovio ? null : textoDelMotivo(motivo);

  return (
    <div className="crediscope-salida-detalle">
      {porQue ? (
        <p>
          <span className="crediscope-muted">Por qué:</span> {porQue}
        </p>
      ) : null}
      {condiciones ? (
        <p>
          <span className="crediscope-muted">{condiciones.esDeReferencia ? "Medido con el crédito de referencia:" : "Crédito pedido:"}</span> {credito(condiciones)}
        </p>
      ) : null}
      {oferta ? (
        <p>
          <span className="crediscope-muted">Entra con:</span> <strong>{credito(oferta)}</strong>
        </p>
      ) : null}
      {pedidos.length ? (
        <>
          <p className="crediscope-salida-subtitulo">Requisitos</p>
          <ul>
            {pedidos.map((r) => (
              <li key={r.codigo}>
                {textoDelRequisito(r.codigo)}
                {r.ingresoNecesario ? `: al menos ${moneda(r.ingresoNecesario)}` : ""}
                {r.momento === "antes_de_desembolsar" ? <span className="crediscope-muted"> (antes de desembolsar)</span> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {seMovio ? (
        <p>
          <span className="crediscope-muted">
            Las reglas daban {NOMBRE_DE_LA_SALIDA[movimiento.desde]}
            <ArrowRight size={13} aria-hidden="true" style={{ margin: "0 4px", verticalAlign: "-2px" }} />
            el análisis lo cambió:
          </span>{" "}
          {movimiento.motivo}
        </p>
      ) : null}
    </div>
  );
}

export function RangoDelScore({ banda }) {
  if (!Array.isArray(banda) || banda.length !== 2 || banda[0] === banda[1]) return null;
  return (
    <p className="crediscope-muted crediscope-rango-del-score">
      Rango por su nivel de riesgo: {entero(banda[0])} a {entero(banda[1])}
    </p>
  );
}
