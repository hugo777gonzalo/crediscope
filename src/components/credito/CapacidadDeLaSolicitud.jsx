import { useMemo } from "react";
import { Link } from "react-router-dom";
import CuotaDestacada from "./CuotaDestacada.jsx";
import VeredictoDeCapacidad from "./VeredictoDeCapacidad.jsx";
import EscaleraDelIngreso, { AvisosDeLaCapacidad, DiferenciasDelIngreso } from "./EscaleraDelIngreso.jsx";
import { moneda } from "../../lib/formatos.js";
import { formatearFecha, formatearFechaHora } from "../../lib/fechas.js";
import { equifaxDeLaSolicitud } from "../../lib/solicitudDeLaPersona.js";
import { simularCredito } from "../../../supabase/functions/_shared/simulador-credito.ts";
import { NOMBRE_DEL_PELDANO, peldanoDelMontoMaximo } from "../../../supabase/functions/_shared/textos-de-la-capacidad.ts";

// La capacidad de pago que quedó guardada en una solicitud: la cuota, el veredicto, el monto máximo y de dónde sale el ingreso. La
// comparten la solicitud en evaluación y la pestaña Capacidad de pago de la persona. `s`: la fila de `solicitudes`.
// `ultimaConsulta`: la última de Equifax, para avisar que hay una más nueva; la solicitud en evaluación no la pasa.
export default function CapacidadDeLaSolicitud({ s, ultimaConsulta = null }) {
  const c = s.resultado?.capacidad ?? null;
  const buro = s.resultado?.buro ?? null;
  const anterior = equifaxDeLaSolicitud(s, ultimaConsulta);
  const peldanoDelMonto = peldanoDelMontoMaximo(c?.ingreso);
  // La tabla mes a mes no se guarda: se rehace con las mismas condiciones y el mismo simulador.
  const simulacion = useMemo(() => {
    if (!s.monto) return null;
    const r = simularCredito({ monto: Number(s.monto), plazoMeses: s.plazo_meses, tasaNominalAnualPorcentaje: Number(s.tasa_nominal_anual), sistema: s.sistema, desgravamen: s.desgravamen });
    return r.ok ? r.simulacion : null;
  }, [s.monto, s.plazo_meses, s.tasa_nominal_anual, s.sistema, s.desgravamen]);
  if (!c) return null;

  return (
    <>
      <div className="crediscope-credito-grid">
        {simulacion ? <CuotaDestacada simulacion={simulacion} titulo="Cuota del crédito pedido" /> : <div />}
        <VeredictoDeCapacidad capacidad={c.capacidad} ingreso={c.ingreso} soloIess={c.capacidadSoloIess} nivelDeRiesgo={c.nivelDeRiesgo} />
      </div>
      {c.capacidad.veredicto !== "sin_ingreso" && c.montoMaximo ? (
        <p className="crediscope-credito-ayuda" style={{ marginBottom: 14 }}>
          Con el mismo plazo y la misma tasa, le alcanzaría hasta {moneda(Math.floor(c.montoMaximo))}
          {peldanoDelMonto ? ` (sale de: ${NOMBRE_DEL_PELDANO[peldanoDelMonto] ?? peldanoDelMonto})` : ""}.{" "}
          <Link to={`/capacidad/${s.identificacion}`}>Probar otro monto o plazo</Link>
        </p>
      ) : null}
      {/* La escalera va desde capacidad-v9; lo calculado antes se lee como se guardó. */}
      {c.ingreso ? (
        <>
          <DiferenciasDelIngreso ingreso={c.ingreso} />
          <AvisosDeLaCapacidad capacidad={c.capacidad} />
          <EscaleraDelIngreso ingreso={c.ingreso} datos={c.datos} estandar={c.estandar} aportePersonalIess={c.capacidad.parametros?.aportePersonalIess} />
        </>
      ) : null}
      {buro ? (
        <p className="crediscope-capacidad-origen">
          Cuotas del buró Equifax, consulta del {formatearFechaHora(buro.consultadoEl)}
          {buro.reutilizada ? " (se reutilizó)" : ""}.{anterior ? ` Hay una más nueva, del ${formatearFecha(anterior.ultima)}, que esta evaluación no usó.` : ""}
        </p>
      ) : null}
    </>
  );
}
