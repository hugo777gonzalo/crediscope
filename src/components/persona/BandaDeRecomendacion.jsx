import { ArrowRight } from "lucide-react";
import { presentacionDeLaRecomendacion } from "../RecomendacionCard.jsx";
import { NOMBRE_DE_LA_SALIDA, textoDelMotivo } from "../../../supabase/functions/_shared/textos-de-la-salida.ts";
import { entero, moneda, plural } from "../../lib/formatos.js";

function Dato({ etiqueta, valor, pie }) {
  return (
    <div className="crediscope-persona-dato">
      <span>{etiqueta}</span>
      <strong>{valor}</strong>
      {pie ? <small>{pie}</small> : null}
    </div>
  );
}

const enPlazo = (c) => `a ${plural(Number(c.plazoMeses), "mes", "meses")}`;

/**
 * Qué hacer con este crédito y por qué: lo primero que se lee, en todas las pestañas. El Score acompaña y no encabeza (negocio,
 * 2026-12-25). `caso`: casoDeLaPersona().
 */
export default function BandaDeRecomendacion({ caso }) {
  const p = presentacionDeLaRecomendacion(caso.recomendacion, caso.salida);
  const mov = caso.movimiento;
  // Sólo un movimiento que valió; si la IA la movió, el porqué es el de ella (DetalleDeLaSalida.jsx tiene la misma regla).
  const seMovio = mov && !mov.noVale && mov.desde !== mov.hasta;
  const porQue = seMovio ? mov.motivo : (textoDelMotivo(caso.motivo) ?? (caso.porUnControl ? "La dio un control fijo, no el modelo." : null));
  const Icono = p?.Icono;
  const rango = Array.isArray(caso.rango) && caso.rango.length === 2 && caso.rango[0] !== caso.rango[1] ? caso.rango : null;

  return (
    <section className="crediscope-persona-banda" style={p ? { background: p.fondo, borderColor: p.color } : undefined} aria-label="Recomendación">
      <div className="crediscope-persona-banda-texto">
        <p className="crediscope-persona-banda-rotulo">{caso.pedido?.esDeReferencia ? "Recomendación con el crédito de referencia" : "Recomendación"}</p>
        <p className="crediscope-persona-banda-salida" style={p ? { color: p.color } : undefined}>
          {Icono ? <Icono size={28} strokeWidth={2.2} aria-hidden="true" /> : null}
          {p?.titulo ?? "Sin recomendación"}
        </p>
        {porQue ? <p className="crediscope-persona-banda-porque">{porQue}</p> : null}
        {seMovio ? (
          <p className="crediscope-persona-banda-movimiento">
            Las reglas daban {NOMBRE_DE_LA_SALIDA[mov.desde]}
            <ArrowRight size={13} aria-hidden="true" />
            el análisis lo cambió
          </p>
        ) : null}
      </div>
      <div className="crediscope-persona-banda-datos">
        {caso.oferta ? <Dato etiqueta="Entra con" valor={moneda(caso.oferta.monto)} pie={enPlazo(caso.oferta)} /> : null}
        {caso.pedido ? (
          <Dato etiqueta={caso.pedido.esDeReferencia ? "Crédito de referencia" : "Crédito pedido"} valor={moneda(caso.pedido.monto)} pie={enPlazo(caso.pedido)} />
        ) : null}
        {caso.cuota ? <Dato etiqueta="Cuota" valor={moneda(caso.cuota, 2)} pie="por mes" /> : null}
        {caso.score !== null ? <Dato etiqueta="Score" valor={entero(caso.score)} pie={rango ? `rango de su riesgo: ${entero(rango[0])} a ${entero(rango[1])}` : "de 1 a 999"} /> : null}
      </div>
    </section>
  );
}
