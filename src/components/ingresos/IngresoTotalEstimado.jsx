import { Calculator } from "lucide-react";
import { TituloTarjeta, Cifra } from "../reporte/Piezas.jsx";
import { moneda } from "../../lib/formatos.js";

// Los tres niveles los aprobó el negocio (2026-12-25): toda persona lleva una estimación, y lo que no se sabe se dice acá.
const CONFIANZA = {
  alta: { nombre: "alta", clase: "crediscope-tag-ok", porque: "Tiene un sueldo vigente que reporta su empleador y no tiene RUC activo." },
  media: { nombre: "media", clase: "crediscope-tag-warn", porque: "Sin un sueldo que lo explique todo, se estima por su RUC, su pensión, sus deudas, sus bienes o sus aportes anteriores." },
  baja: { nombre: "baja", clase: "crediscope-tag-bad", porque: "Casi no deja rastro económico: no tiene sueldo, RUC activo, pensión, bienes ni deudas de $500 o más. Hay que confirmar el ingreso." },
};

// Cuánto gana en total según CrediScope. Va aparte del ingreso reportado y dice que no entra en la capacidad: son dos números distintos
// y sumarlos cuenta el sueldo dos veces.
//
// En el Resumen de la persona va con `reportado` (el texto del ingreso reportado al IESS) y `fuentes` (fuentesIdentificadas()): la
// estimación se lee al lado de lo que consta y de qué vive la persona (negocio, 2026-12-25). `fallo`: no se pudo leer, que no es lo mismo
// que no tener una.
export default function IngresoTotalEstimado({ estimacion, fallo = false, reportado = null, fuentes = null, pie = null }) {
  const c = CONFIANZA[estimacion?.confianza];
  return (
    <div className="crediscope-card">
      <TituloTarjeta Icono={Calculator}>{fuentes ? "Ingreso" : "Ingreso total estimado"}</TituloTarjeta>
      {c || reportado ? (
        <div className={`crediscope-aval-cifras${fuentes ? "" : " crediscope-aval-cifras-chicas"}`}>
          {reportado ? <Cifra etiqueta="Reportado al IESS">{reportado}</Cifra> : null}
          {c ? <Cifra etiqueta={fuentes ? "Total estimado por mes" : "Estimado por mes"}>{moneda(estimacion.total)}</Cifra> : null}
          {c ? (
            <Cifra etiqueta={fuentes ? "Rango de la estimación" : "Rango"}>
              {moneda(estimacion.desde)} a {moneda(estimacion.hasta)}
            </Cifra>
          ) : null}
        </div>
      ) : null}
      {c ? (
        <>
          <p>
            <span className={`crediscope-tag ${c.clase}`}>Confianza {c.nombre}</span> {c.porque}
          </p>
          <p className="crediscope-muted" style={{ marginBottom: 0 }}>
            Es una estimación de CrediScope, no un ingreso verificado; si tiene sueldo, ya lo incluye. En 8 de cada 10 personas el ingreso real
            queda dentro del rango. No entra en la capacidad de pago.
            {estimacion.consulta_equifax ? " Usa también la información de Equifax." : ""}
          </p>
        </>
      ) : (
        <p className="crediscope-muted" style={{ marginBottom: 0 }}>
          {fallo
            ? "No se pudo leer el ingreso total estimado. Volvé a cargar la página para intentarlo de nuevo."
            : "Esta consulta todavía no tiene una estimación. Reconsultá a la persona para calcularla."}
        </p>
      )}
      {fuentes ? (
        <div className="crediscope-persona-fuentes">
          <h4>Fuentes de Ingreso identificadas</h4>
          {fuentes.length ? (
            <ul>
              {fuentes.map((x, i) => (
                <li key={i}>
                  <span>
                    <strong>{x.nombre}</strong>
                    {x.detalle ? <span className="crediscope-muted"> · {x.detalle}</span> : null}
                  </span>
                  <span className={x.monto ? "crediscope-num" : "crediscope-muted"}>{x.monto ? moneda(x.monto) : "sin monto"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="crediscope-muted" style={{ margin: 0 }}>
              No se identificó una fuente de ingreso vigente.
            </p>
          )}
          {pie}
        </div>
      ) : null}
    </div>
  );
}
