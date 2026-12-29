import { Link } from "react-router-dom";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { ETIQUETA_SEGMENTO, ETIQUETA_ESTADO, DOCUMENTOS_DE_CONFIRMACION, textoIngresoReportado } from "../lib/fuentesIngresoConsolidado.js";
import { duracionLegible } from "../lib/ingresosCampos.js";
import { plural, humanizarTexto } from "../lib/formatos.js";
import { conLosValoresDeAntes } from "../../supabase/functions/_shared/campos-sin-dato.ts";

// Lo que sigue estando disponible cuando el modelo no responde.
//
// CrediScope tiene dos motores y solo uno depende de un proveedor
// externo. El Perfil del Cliente, la segmentación por fuente de ingreso
// y los controles de bloqueo son código nuestro corriendo sobre datos
// que ya se consultaron y ya se pagaron: no se caen porque se caiga un
// tercero.
//
// Hasta ahora se caían igual, porque todo colgaba del mismo análisis.
// El resultado era que una caída de seis minutos del proveedor dejaba
// al analista sin NADA, teniendo el 70% de la información en la base.
//
// Esto no reemplaza la recomendación: lo dice explícitamente. Da lo
// verificable para que alguien pueda decidir a mano mientras tanto.

function Dato({ etiqueta, valor, detalle }) {
  return (
    <div style={{ minWidth: 180 }}>
      <p className="crediscope-kpi-label" style={{ margin: "0 0 2px" }}>{etiqueta}</p>
      <p style={{ margin: 0, fontWeight: 600 }}>{valor}</p>
      {detalle ? <p className="crediscope-muted" style={{ margin: "2px 0 0", fontSize: 13 }}>{detalle}</p> : null}
    </div>
  );
}

export default function LoQueSiHay({ perfil, cedula, hallazgos = [] }) {
  const sp = perfil?.standard_profile ?? null;
  if (!sp) return null;

  // Se lee con los valores de antes: un campo sin dato (v30 y v31) vuelve a su valor.
  const leido = conLosValoresDeAntes(sp);
  const f = leido.fuentesIngreso ?? null;
  const laboral = leido.laboral ?? {};
  const cumplimiento = sp.cumplimiento ?? {};

  return (
    <div className="crediscope-card" style={{ borderColor: "var(--good)" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <CheckCircle2 size={22} color="var(--good)" style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3 style={{ margin: "0 0 6px" }}>Lo que sí está disponible</h3>
          <p className="crediscope-muted" style={{ marginTop: 0 }}>
            Esta parte del análisis no depende del proveedor de inteligencia artificial: se calcula acá, con datos que ya se
            consultaron. <strong>No es una recomendación</strong> — es lo verificable, para decidir a mano mientras tanto.
          </p>

          <div style={{ display: "flex", gap: 24, flexWrap: "wrap", margin: "14px 0" }}>
            {f?.segmento ? (
              <Dato
                etiqueta="Segmento"
                valor={ETIQUETA_SEGMENTO[f.segmento] ?? f.segmento}
                detalle={ETIQUETA_ESTADO[f.estadoSegmento] ?? null}
              />
            ) : null}
            {f?.pisoIngresoMensualReportado ? (
              <Dato
                etiqueta="Ingreso reportado al IESS"
                valor={textoIngresoReportado(f.pisoIngresoMensualReportado, f.corteIessUsado)}
              />
            ) : null}
            {/* Leía `antiguedadLaboralMeses`, un campo que el perfil nunca
                tuvo: la antigüedad no aparecía nunca. El campo es
                antiguedadEmpleoActualMeses. */}
            {laboral.antiguedadEmpleoActualMeses ? (
              <Dato etiqueta="Antigüedad en el empleo actual" valor={duracionLegible(laboral.antiguedadEmpleoActualMeses)} />
            ) : null}
            <Dato
              etiqueta="Listas de control"
              valor={hallazgos.length ? plural(hallazgos.length, "hallazgo") : "Sin hallazgos"}
              detalle={cumplimiento.enListaControl === true ? "Requiere verificación de identidad" : null}
            />
          </div>

          {(f?.paraConfirmar ?? []).length > 0 ? (
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>
              <p style={{ fontWeight: 600, fontSize: 13, margin: "0 0 6px" }}>{DOCUMENTOS_DE_CONFIRMACION}</p>
              <ul className="crediscope-list" style={{ fontSize: 14, margin: 0 }}>
                {f.paraConfirmar.map((p, i) => (
                  <li key={i}>{humanizarTexto(p)}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {cedula ? (
            <p style={{ margin: "14px 0 0" }}>
              <Link className="crediscope-btn crediscope-btn-ghost" to={`/perfil/${cedula}`}>
                Ver el Perfil de la Persona completo
                <ArrowRight size={15} style={{ marginLeft: 6, verticalAlign: "-2px" }} />
              </Link>
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
