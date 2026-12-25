import { useEffect, useState, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { getIngresoTotalEstimado, getLatestProfile, structureClient } from "../lib/api.js";
import { supabase } from "../lib/supabaseClient.js";
import { loadCorteIess } from "../../supabase/functions/_shared/runtime-config.ts";
import { CORTE_IESS_CONOCIDO } from "../../supabase/functions/_shared/fuentes-ingreso.ts";
import { formatearFecha } from "../lib/fechas.js";
import { setUltimaCedula } from "../lib/ultimaCedula.js";
import PestanasCliente from "../components/PestanasCliente.jsx";
import EncabezadoIngresos from "../components/ingresos/EncabezadoIngresos.jsx";
import PanelDeIngresos from "../components/ingresos/PanelDeIngresos.jsx";
import AvisoDeError from "../components/ui/AvisoDeError.jsx";
import Cargando from "../components/ui/Cargando.jsx";
import { conLosValoresDeAntes } from "../../supabase/functions/_shared/campos-sin-dato.ts";

// "Fuentes de ingreso" — cuarta pestaña del cliente, con la misma gramática
// que el reporte de Aval: arriba lo que decide (de qué vive, qué tan firme
// es, cuánto se reporta, qué tan sostenido y qué pedir), y el resto detrás
// de "Ver detalle completo". Lo largo se pliega en cada tarjeta.
//
// Lee el perfil guardado: el crudo de Proveedor_Info_1 no se guarda, así que no hay
// nada que recalcular acá. Un perfil anterior a fuentes-v4 no tiene el
// detalle (historial mes a mes, actividad, renta por año) y la pantalla lo
// dice en vez de mostrar esas secciones vacías. Reconsultar es gratis y lo
// trae.
export default function IngresosCliente() {
  const { cedula } = useParams();
  const [fila, setFila] = useState(null);
  const [corteVigente, setCorteVigente] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [consultando, setConsultando] = useState(false);
  const [error, setError] = useState(null);
  const [estimacion, setEstimacion] = useState({ perfilId: null, datos: null });

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      // El corte vigente sale de la misma función que usan las Edge
      // Functions para clasificar (runtime-config.ts), no de una copia.
      const [perfil, corte] = await Promise.all([getLatestProfile(cedula), loadCorteIess(supabase, CORTE_IESS_CONOCIDO)]);
      setFila(perfil);
      setCorteVigente(corte);
    } catch (err) {
      setError(err);
    } finally {
      setCargando(false);
    }
  }, [cedula]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    setUltimaCedula(cedula);
  }, [cedula]);

  // Atada al perfil que la pidió: al reconsultar, la estimación anterior no se muestra como si fuera de la consulta nueva.
  const perfilId = fila?.id ?? null;
  useEffect(() => {
    if (!perfilId) return undefined;
    let vigente = true;
    getIngresoTotalEstimado(perfilId)
      .then((datos) => vigente && setEstimacion({ perfilId, datos }))
      .catch((err) => vigente && setError(err));
    return () => {
      vigente = false;
    };
  }, [perfilId]);

  async function reconsultar() {
    setConsultando(true);
    setError(null);
    try {
      setFila(await structureClient(cedula));
    } catch (err) {
      setError(err);
    } finally {
      setConsultando(false);
    }
  }

  // Esta pantalla lee los valores de antes: un campo sin dato de la fuente que no contestó (v30) no cambia lo que muestra.
  const perfil = conLosValoresDeAntes(fila?.standard_profile ?? null);

  const acciones = !cargando ? (
    <button className="crediscope-btn" onClick={reconsultar} disabled={consultando}>
      <RefreshCw size={16} style={{ marginRight: 8, verticalAlign: "-3px" }} />
      {consultando ? "Consultando..." : fila ? "Reconsultar" : "Consultar"}
    </button>
  ) : null;

  return (
    <div>
      <p>
        <Link to="/" className="crediscope-muted" style={{ textDecoration: "none" }}>
          Buscar otra persona
        </Link>
      </p>

      <PestanasCliente cedula={cedula} activa="ingresos" />

      {cargando ? (
        <Cargando />
      ) : (
        <EncabezadoIngresos
          cedula={cedula}
          perfil={perfil}
          corteVigente={corteVigente}
          consultadoEl={fila ? formatearFecha(fila.created_at) : null}
          acciones={acciones}
        />
      )}

      {error ? (
        <AvisoDeError error={error} />
      ) : null}

      {!cargando && fila ? <PanelDeIngresos perfil={perfil} corteVigente={corteVigente} estimacion={estimacion.perfilId === fila.id ? estimacion.datos : undefined} /> : null}
    </div>
  );
}
