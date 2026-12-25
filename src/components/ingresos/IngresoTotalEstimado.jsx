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
export default function IngresoTotalEstimado({ estimacion }) {
  const c = CONFIANZA[estimacion?.confianza];
  return (
    <div className="crediscope-card">
      <TituloTarjeta Icono={Calculator}>Ingreso total estimado</TituloTarjeta>
      {c ? (
        <>
          <div className="crediscope-aval-cifras crediscope-aval-cifras-chicas">
            <Cifra etiqueta="Estimado por mes">{moneda(estimacion.total)}</Cifra>
            <Cifra etiqueta="Rango">
              {moneda(estimacion.desde)} a {moneda(estimacion.hasta)}
            </Cifra>
          </div>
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
          Esta consulta todavía no tiene una estimación. Reconsultá a la persona para calcularla.
        </p>
      )}
    </div>
  );
}
