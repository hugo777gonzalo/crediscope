import { UserRound } from "lucide-react";
import EntradaDeMonto from "./EntradaDeMonto.jsx";
import { aNumero } from "../../lib/credito.js";

// «Ingreso declarado» (nombre del negocio, 2026-10-17): lo que la persona que
// pide el crédito dice que recibe por mes. Es opcional. Desde capacidad-v9 es un
// peldaño más de la escalera: no reemplaza a nada y sólo sostiene el cálculo sin
// un ingreso verificado. No es una estimación: es una declaración, sin verificar.
export default function IngresoDeclarado({ valor, alCambiar }) {
  // Las dos pantallas que lo usan descartan lo que no es un monto mayor que cero.
  const invalido = String(valor ?? "").trim() !== "" && !(aNumero(valor) > 0);
  return (
    <div className="crediscope-card crediscope-credito-formulario">
      <div className="crediscope-credito-campo" style={{ marginBottom: 0 }}>
        <div className="crediscope-credito-campo-cabecera">
          <label htmlFor="ingreso-declarado">
            <UserRound size={15} aria-hidden="true" style={{ marginRight: 6, verticalAlign: "-2px" }} />
            Ingreso declarado
          </label>
          <span className="crediscope-muted">opcional</span>
        </div>
        <EntradaDeMonto
          id="ingreso-declarado"
          prefijo="$"
          sufijo="por mes"
          valor={valor}
          alCambiar={alCambiar}
          marcador="Lo que dice recibir"
          etiquetaAccesible="Ingreso declarado por la persona, en dólares por mes"
          invalido={invalido}
        />
        {invalido ? (
          <p className="crediscope-credito-ayuda" role="alert" style={{ color: "var(--bad)" }}>
            Tiene que ser un monto mayor que cero. Así no se toma en cuenta.
          </p>
        ) : null}
        <p className="crediscope-credito-ayuda">
          Sin verificar. No reemplaza al sueldo reportado: sólo sostiene el cálculo si no hay un ingreso verificado y es coherente con las demás
          evidencias.
        </p>
      </div>
    </div>
  );
}
