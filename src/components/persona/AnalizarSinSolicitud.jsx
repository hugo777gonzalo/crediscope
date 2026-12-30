import { useEffect, useState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import InfoTooltip from "../InfoTooltip.jsx";
import { analyzeClient, getDiasDeValidez, revisionManualDeLaPersona, structureClient } from "../../lib/api.js";
import { haceCuanto } from "../../lib/fechas.js";
import { decisionDeLaConsulta, porQueNoSePuedeAnalizar } from "../../../supabase/functions/_shared/calidad-de-la-consulta.ts";

const diasDesde = (iso) => (Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24);
const decisionDe = (perfil) => decisionDeLaConsulta(perfil.estado_por_fuente, perfil.control_bloqueo);

/**
 * Analizar a la persona sin una solicitud: se mide con el crédito de referencia. `alTerminar()` vuelve a leer la pantalla; `alFallar(error)`
 * lo muestra ella, porque los botones viven en la cabecera y no hay lugar para un aviso.
 */
export default function AnalizarSinSolicitud({ cedula, perfil = null, hayAnalisis = false, alTerminar, alFallar }) {
  const [corriendo, setCorriendo] = useState(false);
  // Hasta los días que fijó la institución el perfil guardado se reutiliza; después hay que reconsultar la fuente. Mientras no se sepa cuántos
  // son, sólo se ofrece reconsultar.
  const [diasDeValidez, setDiasDeValidez] = useState(0);
  useEffect(() => {
    getDiasDeValidez().then(setDiasDeValidez).catch(() => {});
  }, []);
  const decision = perfil ? decisionDe(perfil) : null;
  const sePuedeReutilizar = Boolean(perfil) && diasDesde(perfil.created_at) <= diasDeValidez && decision !== "frenar";

  async function correr(reconsultar) {
    setCorriendo(true);
    alFallar(null);
    try {
      const base = reconsultar ? await structureClient(cedula) : perfil;
      // La función también lo frena: acá se evita pedirle algo que va a rechazar.
      if (decisionDe(base) === "frenar") {
        const manual = await revisionManualDeLaPersona(base.client_id);
        await alTerminar();
        alFallar(porQueNoSePuedeAnalizar(base.estado_por_fuente, manual));
        return;
      }
      await analyzeClient(cedula, { profileId: base.id });
      await alTerminar();
    } catch (err) {
      alFallar(err);
    } finally {
      setCorriendo(false);
    }
  }

  return (
    <>
      <button type="button" className={`crediscope-btn${perfil ? " crediscope-btn-ghost" : ""}`} onClick={() => correr(true)} disabled={corriendo}>
        <RefreshCw size={15} aria-hidden="true" />
        {corriendo ? "Analizando..." : perfil ? "Reconsultar y analizar" : "Consultar y analizar"}
      </button>
      {sePuedeReutilizar ? (
        <>
          <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={() => correr(false)} disabled={corriendo}>
            <Sparkles size={15} aria-hidden="true" />
            {corriendo ? "Analizando..." : hayAnalisis ? "Volver a analizar" : "Analizar"}
          </button>
          <InfoTooltip etiqueta="Con qué datos se analiza">
            {decision === "negar_por_control"
              ? "La consulta quedó incompleta, pero un control de bloqueo ya niega a la persona: se registra sin llamar al modelo."
              : `Usa el perfil consultado ${haceCuanto(perfil.created_at)}, sin volver a consultar la fuente de datos.`}
          </InfoTooltip>
        </>
      ) : null}
    </>
  );
}
