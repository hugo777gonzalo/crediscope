import { entero, moneda, porcentaje } from "../../lib/formatos.js";

// Cuánto de su ingreso se va en cuotas: lo que ya paga, lo que suma este crédito y el tope. Lo comparten el veredicto de la capacidad y el
// Resumen de la persona. `c`: el resultado de la capacidad de pago, con ingreso medido.
//
// Hay personas que ya pagan por mes más de lo que reciben (medido el 2026-10-17 con una consulta real de Equifax): con la escala fija en el
// ingreso, la barra quedaba llena de gris y la cuota nueva no se veía. La escala crece hasta que entre todo.
export const escalaDelMedidor = (c) => Math.max(1, c.cargaConElCredito ?? 0);

export default function MedidorDeCarga({ c, deSuIngreso = "de su ingreso" }) {
  const escala = escalaDelMedidor(c);
  const nueva = c.ingresoNeto > 0 ? c.cuotaNueva / c.ingresoNeto : 0;
  const ancho = (fraccion) => `${Math.max(0, Math.min(100, (fraccion / escala) * 100))}%`;
  return (
    <>
      <div className="crediscope-capacidad-medidor" role="img" aria-label={`Cuotas: ${porcentaje(c.cargaConElCredito)} ${deSuIngreso}; tope ${porcentaje(c.cargaMaxima)}`}>
        <span className="crediscope-capacidad-tramo-actual" style={{ width: ancho(c.cargaActual) }} />
        <span className="crediscope-capacidad-tramo-nuevo" style={{ left: ancho(c.cargaActual), width: ancho(nueva) }} />
        {escala > 1 ? <span className="crediscope-capacidad-ingreso" style={{ left: ancho(1) }} /> : null}
        <span className="crediscope-capacidad-tope" style={{ left: ancho(c.cargaMaxima) }} />
      </div>
      <div className="crediscope-capacidad-leyenda">
        <span>
          <i className="crediscope-credito-punto crediscope-capacidad-punto-actual" aria-hidden="true" />
          Ya paga {moneda(c.obligacionesActuales, 2)}
        </span>
        <span>
          <i className="crediscope-credito-punto crediscope-capacidad-punto-nuevo" aria-hidden="true" />
          Este crédito {moneda(c.cuotaNueva, 2)}
        </span>
        <span>
          <i className="crediscope-capacidad-marca" aria-hidden="true" />
          Tope {entero(Math.round(c.cargaMaxima * 100))}%
        </span>
      </div>
    </>
  );
}
