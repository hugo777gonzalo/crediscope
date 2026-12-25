import { useEffect, useState, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { RefreshCw, ChevronDown, ChevronUp } from "lucide-react";
import { getIngresoTotalEstimado, getLatestProfile, structureClient } from "../lib/api.js";
import { supabase } from "../lib/supabaseClient.js";
import { loadCorteIess } from "../../supabase/functions/_shared/runtime-config.ts";
import { CORTE_IESS_CONOCIDO } from "../../supabase/functions/_shared/fuentes-ingreso.ts";
import { formatearFecha } from "../lib/fechas.js";
import { setUltimaCedula } from "../lib/ultimaCedula.js";
import PestanasCliente from "../components/PestanasCliente.jsx";
import EncabezadoIngresos from "../components/ingresos/EncabezadoIngresos.jsx";
import ClasificacionIngresos from "../components/ingresos/ClasificacionIngresos.jsx";
import FuentesVigentes from "../components/ingresos/FuentesVigentes.jsx";
import Estabilidad from "../components/ingresos/Estabilidad.jsx";
import DetalleIngresos from "../components/ingresos/DetalleIngresos.jsx";
import IngresoTotalEstimado from "../components/ingresos/IngresoTotalEstimado.jsx";
import IndiciosIngreso from "../components/ingresos/IndiciosIngreso.jsx";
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
  const [detalleAbierto, setDetalleAbierto] = useState(false);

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
  const f = perfil?.fuentesIngreso ?? null;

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

      {!cargando && fila && !f ? (
        <div className="crediscope-card" style={{ borderColor: "var(--warn)" }}>
          <p style={{ margin: 0 }}>
            Este perfil es anterior al módulo de fuentes de ingreso y no trae la clasificación. Reconsultá para generarla.
          </p>
        </div>
      ) : null}

      {f ? (
        <>
          {/* Orden pedido por el negocio (2026-09-26): de qué vive y cuánto
              se reporta; qué tan sostenido es; y recién después el porqué y
              el desglose de las fuentes. Los indicios de ingreso mayor van
              pegados al monto que matizan (2026-09-28). */}
          {estimacion.perfilId === fila.id ? <IngresoTotalEstimado estimacion={estimacion.datos} /> : null}
          <IndiciosIngreso f={f} />
          <Estabilidad f={f} laboral={perfil.laboral} />

          <div className="crediscope-ing-fila">
            <ClasificacionIngresos f={f} perfil={perfil} corteVigente={corteVigente} />
            <FuentesVigentes f={f} perfil={perfil} />
          </div>

          <button
            type="button"
            className="crediscope-aval-boton-reporte"
            onClick={() => setDetalleAbierto((v) => !v)}
            aria-expanded={detalleAbierto}
          >
            {detalleAbierto ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
            {detalleAbierto ? "Ocultar detalle completo" : "Ver detalle completo"}
            {!detalleAbierto ? <small>· empleos, actividad económica, renta, seguridad social</small> : null}
          </button>

          {detalleAbierto ? <DetalleIngresos perfil={perfil} /> : null}
        </>
      ) : null}
    </div>
  );
}
