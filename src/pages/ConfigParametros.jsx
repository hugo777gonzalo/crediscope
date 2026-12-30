import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { CLAVE_DE_LA_VALIDEZ, getConfigOperativa } from "../lib/api.js";
import ParametroDeOperacion from "../components/ParametroDeOperacion.jsx";
import AvisoDeError from "../components/ui/AvisoDeError.jsx";
import Cargando from "../components/ui/Cargando.jsx";
import { DIA_DE_CORTE } from "../../supabase/functions/_shared/vigencia-mensual.ts";

// Los límites los pone también la base (169): se escribe directo desde acá.
const DIAS_MAXIMOS = 30;

// Lo que decide cada institución sobre su propio proceso (negocio, 2026-12-29). El presupuesto y el tope de consultas siguen en
// Costos › Avisos: son de la operación del servicio.
export default function ConfigParametros() {
  const [config, setConfig] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getConfigOperativa().then(setConfig).catch(setError);
  }, []);

  if (error) return <AvisoDeError error={error} />;
  if (!config) return <Cargando />;

  return (
    <div>
      <div className="crediscope-pagina-cabecera" style={{ marginBottom: 20 }}>
        <h2 style={{ marginBottom: 4 }}>Parámetros de la institución</h2>
      </div>
      <ParametroDeOperacion
        config={config}
        clave={CLAVE_DE_LA_VALIDEZ}
        Icono={CalendarClock}
        titulo="Vigencia de una calificación"
        ayuda="Se cuenta desde que se consultó a la persona. Mientras vale, una solicitud nueva usa esos datos sin volver a consultarla. Un cambio se aplica a las evaluaciones que se hagan desde ahora."
        etiqueta={`Días que vale, de 1 a ${DIAS_MAXIMOS}`}
        maximo={DIAS_MAXIMOS}
        pie={`Si la evaluación usó Equifax, vence antes cuando llega su corte: el ${DIA_DE_CORTE} de cada mes.`}
      />
    </div>
  );
}
