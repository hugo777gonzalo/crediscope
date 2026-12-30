import { UserCheck } from "lucide-react";
import ParametroDeOperacion from "./ParametroDeOperacion.jsx";

// Cuántas personas puede consultar por día una cuenta. Lo aplica la función (_shared/tope-por-usuario.ts), no esta pantalla.
export default function TopeDeConsultas({ config }) {
  return (
    <ParametroDeOperacion
      config={config}
      clave="tope_consultas_por_usuario"
      Icono={UserCheck}
      titulo="Consultas por usuario"
      ayuda="Se cuentan las consultas hechas desde la pantalla, por fuente y por día. Los lotes no tienen tope: si pasan este número, el vigía avisa."
      etiqueta="Máximo por día para cada usuario"
      pie="El vigía avisa cuando alguien llega a la mitad y cuando llega al tope."
    />
  );
}
