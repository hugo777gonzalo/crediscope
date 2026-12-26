import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import FranjaDePagos from "../equifax/FranjaDePagos.jsx";
import IndicadoresEquifax from "../equifax/IndicadoresEquifax.jsx";
import Aviso from "../ui/Aviso.jsx";
import AvisoDeError from "../ui/AvisoDeError.jsx";
import Cargando from "../ui/Cargando.jsx";
import { getCortesDelReporteEquifax, getHistoriaDePagosEquifax } from "../../lib/api.js";
import { franjaDePagos } from "../../lib/equifaxPantalla.js";
import { formatearFecha } from "../../lib/fechas.js";
import { moneda } from "../../lib/formatos.js";
import { equifaxDeLaSolicitud } from "../../lib/solicitudDeLaPersona.js";
import { NOMBRE_DEL_BURO } from "../../lib/useBuro.js";

/**
 * Sólo el resumen del buró: las cifras principales, cómo pagó y el enlace al reporte, que sigue en su pantalla (negocio, 2026-12-25). El
 * Score de Equifax va con su nombre y nunca junto al de CrediScope. `equifax`: undefined mientras se lee, null si no hay consulta.
 */
export default function PestanaDeudas({ cedula, buro, equifax, errorDelBuro, solicitud }) {
  const [pagos, setPagos] = useState({ id: null, historia: [], cortes: [], error: null });
  const id = equifax?.estructura ? equifax.id : null;

  useEffect(() => {
    if (!id) return undefined;
    let vigente = true;
    Promise.all([getHistoriaDePagosEquifax(id), getCortesDelReporteEquifax(id)])
      .then(([historia, cortes]) => vigente && setPagos({ id, historia, cortes, error: null }))
      .catch((error) => vigente && setPagos({ id, historia: [], cortes: [], error }));
    return () => {
      vigente = false;
    };
  }, [id]);
  const franja = useMemo(() => franjaDePagos(pagos.historia, pagos.cortes), [pagos]);

  if (errorDelBuro) return <AvisoDeError error={errorDelBuro} />;
  if (buro === undefined || (buro === "equifax" && equifax === undefined)) return <Cargando />;

  const nombre = NOMBRE_DEL_BURO[buro] ?? null;
  const alReporte = (
    <Link className="crediscope-btn crediscope-btn-ghost crediscope-persona-enlace-boton" to={`/buro/${encodeURIComponent(cedula)}`}>
      {nombre ? `Abrir el reporte de ${nombre}` : "Abrir el buró"}
    </Link>
  );

  if (!equifax?.estructura)
    return (
      <Aviso
        tipo="informacion"
        titulo={buro !== "equifax" ? "Las deudas se leen en el reporte del buró" : equifax ? "La consulta de Equifax todavía no se ordenó" : "Esta persona no tiene consulta a Equifax"}
      >
        <p style={{ margin: "0 0 12px" }}>
          {buro !== "equifax"
            ? "Acá se resume la información de Equifax, y esta institución usa otro buró."
            : equifax
              ? "Está guardada entera; se ordena desde el reporte, sin volver a pagar."
              : "Cada consulta se cobra, así que no se hace sola: se pide desde el reporte o con una solicitud Plus."}
        </p>
        {alReporte}
      </Aviso>
    );

  const anterior = equifaxDeLaSolicitud(solicitud, equifax);
  return (
    <>
      {anterior ? (
        <Aviso tipo="informacion" titulo={`Es la última consulta, del ${formatearFecha(anterior.ultima)}`}>
          <p style={{ margin: 0 }}>
            La solicitud elegida se evaluó con la del {formatearFecha(anterior.fecha)}
            {anterior.cuota === null ? "" : `, con ${moneda(anterior.cuota, 2)} de cuota mensual`}.
          </p>
        </Aviso>
      ) : null}
      <IndicadoresEquifax estructura={equifax.estructura} />
      {pagos.error ? <AvisoDeError error={pagos.error} /> : pagos.id === id ? <FranjaDePagos conducta={equifax.estructura.conductaDePago} franja={franja} /> : <Cargando />}
      <p className="crediscope-persona-pie-del-buro">
        {alReporte}
        <span className="crediscope-muted">Consulta del {formatearFecha(equifax.created_at)}</span>
      </p>
    </>
  );
}
