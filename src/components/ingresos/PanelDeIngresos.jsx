import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import ClasificacionIngresos from "./ClasificacionIngresos.jsx";
import DetalleIngresos from "./DetalleIngresos.jsx";
import Estabilidad from "./Estabilidad.jsx";
import FuentesVigentes from "./FuentesVigentes.jsx";
import IndiciosIngreso from "./IndiciosIngreso.jsx";
import IngresoTotalEstimado from "./IngresoTotalEstimado.jsx";

// Lo que se sabe del ingreso de una persona, debajo del encabezado. Lo comparten /ingresos/:cedula y la pestaña Fuentes de Ingreso de la
// persona: una sola copia, para que las dos digan lo mismo.
//
// Orden pedido por el negocio (2026-09-26): de qué vive y cuánto se reporta; qué tan sostenido es; y recién después el porqué y el desglose
// de las fuentes. Los indicios de ingreso mayor van pegados al monto que matizan (2026-09-28).
//
// `estimacion`: undefined mientras se lee, null si esa consulta no tiene.
export default function PanelDeIngresos({ perfil, corteVigente, estimacion, falloLaEstimacion = false }) {
  const [detalleAbierto, setDetalleAbierto] = useState(false);
  const f = perfil?.fuentesIngreso ?? null;
  if (!f)
    return (
      <div className="crediscope-card" style={{ borderColor: "var(--warn)" }}>
        <p style={{ margin: 0 }}>
          Este perfil es anterior al módulo de fuentes de ingreso y no trae la clasificación. Reconsultá para generarla.
        </p>
      </div>
    );

  return (
    <>
      {estimacion !== undefined || falloLaEstimacion ? <IngresoTotalEstimado estimacion={estimacion} fallo={falloLaEstimacion} /> : null}
      <IndiciosIngreso f={f} />
      <Estabilidad f={f} laboral={perfil.laboral} />

      <div className="crediscope-ing-fila">
        <ClasificacionIngresos f={f} perfil={perfil} corteVigente={corteVigente} />
        <FuentesVigentes f={f} perfil={perfil} />
      </div>

      <button type="button" className="crediscope-aval-boton-reporte" onClick={() => setDetalleAbierto((v) => !v)} aria-expanded={detalleAbierto}>
        {detalleAbierto ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        {detalleAbierto ? "Ocultar detalle completo" : "Ver detalle completo"}
        {!detalleAbierto ? <small>· empleos, actividad económica, renta, seguridad social</small> : null}
      </button>

      {detalleAbierto ? <DetalleIngresos perfil={perfil} /> : null}
    </>
  );
}
