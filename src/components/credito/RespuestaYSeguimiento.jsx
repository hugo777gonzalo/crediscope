import RespuestaDeLaSolicitud from "./RespuestaDeLaSolicitud.jsx";
import SeguimientoDeLaSolicitud from "./SeguimientoDeLaSolicitud.jsx";

/**
 * Lo que contesta la institución y lo que decide quien pidió el crédito: dos tarjetas, siempre juntas y en este orden. `alAnotar(fila)`
 * recibe la solicitud como quedó.
 */
export default function RespuestaYSeguimiento({ solicitud, alAnotar, plegada = false }) {
  return (
    <>
      <RespuestaDeLaSolicitud key={`respuesta-${solicitud.id}`} solicitud={solicitud} alAnotar={alAnotar} plegada={plegada} />
      <SeguimientoDeLaSolicitud key={`seguimiento-${solicitud.id}`} solicitud={solicitud} alAnotar={alAnotar} />
    </>
  );
}
