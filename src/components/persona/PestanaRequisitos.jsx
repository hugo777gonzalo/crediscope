import { useState } from "react";
import { ClipboardList, ListChecks } from "lucide-react";
import { evaluarSolicitud } from "../../lib/api.js";
import { formatearFechaHora } from "../../lib/fechas.js";
import { entero, moneda } from "../../lib/formatos.js";
import { politicasDeLaSolicitud } from "../../lib/solicitudDeLaPersona.js";
import DecisionDeLaSolicitud from "../credito/DecisionDeLaSolicitud.jsx";
import Aviso from "../ui/Aviso.jsx";
import AvisoDeError from "../ui/AvisoDeError.jsx";
import { requisitosConSuMarca } from "../../../supabase/functions/_shared/requisitos-de-la-solicitud.ts";
import { textoDelRequisito } from "../../../supabase/functions/_shared/textos-de-la-salida.ts";

const MOMENTOS = [
  ["antes_de_aprobar", "Antes de aprobar"],
  ["antes_de_desembolsar", "Antes de desembolsar"],
];

const ESTADO_DE_LA_POLITICA = {
  cumple: ["Cumple", "crediscope-tag-ok"],
  revisar: ["Para revisar", "crediscope-tag-warn"],
  no_cumple: ["No cumple", "crediscope-tag-bad"],
  sin_medir: ["Sin medir", "crediscope-tag-neutral"],
};

/**
 * Los requisitos que pidió el análisis, uno por fila, para marcar los que se recibieron (negocio, 2026-12-26: los marca el analista, sin
 * adjuntar el documento). Sin una solicitud evaluada, o con la base todavía sin la 162, la lista se lee y no se marca.
 */
function Requisitos({ caso, solicitud, miId, alCambiar }) {
  const [guardando, setGuardando] = useState(null);
  const [error, setError] = useState(null);
  const requisitos = requisitosConSuMarca(caso.requisitos, solicitud?.requisitos_recibidos);
  const sePuedeMarcar = solicitud?.estado === "evaluada" && Array.isArray(solicitud.requisitos_recibidos);
  const recibidos = requisitos.filter((r) => r.recibido).length;

  async function marcar(r) {
    setGuardando(r.codigo);
    setError(null);
    try {
      alCambiar(await evaluarSolicitud({ accion: "marcar_requisito", id: solicitud.id, codigo: r.codigo, recibido: !r.recibido }));
    } catch (err) {
      setError(err);
    } finally {
      setGuardando(null);
    }
  }

  return (
    <section className="crediscope-card">
      <div className="crediscope-persona-titulo-con-enlace">
        <h3 className="crediscope-persona-subtitulo">
          <ClipboardList size={17} aria-hidden="true" />
          Requisitos
        </h3>
        {requisitos.length && sePuedeMarcar ? (
          <span className="crediscope-muted" role="status">
            {entero(recibidos)} de {entero(requisitos.length)} recibidos
          </span>
        ) : null}
      </div>
      {!requisitos.length ? (
        <p className="crediscope-muted" style={{ margin: 0 }}>
          El análisis no pidió ninguno.
        </p>
      ) : null}
      {MOMENTOS.map(([momento, titulo]) => {
        const deEste = requisitos.filter((r) => (r.momento === "antes_de_desembolsar" ? "antes_de_desembolsar" : "antes_de_aprobar") === momento);
        if (!deEste.length) return null;
        return (
          <fieldset key={momento} className="crediscope-requisitos">
            <legend>{titulo}</legend>
            {deEste.map((r) => (
              <label key={r.codigo} className={`crediscope-requisito${r.recibido ? " crediscope-requisito-recibido" : ""}`}>
                {sePuedeMarcar ? <input type="checkbox" checked={r.recibido} disabled={guardando !== null} onChange={() => marcar(r)} /> : null}
                <span>
                  {textoDelRequisito(r.codigo)}
                  {r.ingresoNecesario ? `: al menos ${moneda(r.ingresoNecesario)}` : ""}
                  {sePuedeMarcar ? (
                    <small>
                      {guardando === r.codigo
                        ? "Guardando..."
                        : r.recibido
                          ? `Recibido el ${formatearFechaHora(r.marcadoEl)} · ${r.marcadoPor === miId ? "Vos" : "Otro usuario"}`
                          : "Sin recibir"}
                    </small>
                  ) : null}
                </span>
              </label>
            ))}
          </fieldset>
        );
      })}
      {error ? <AvisoDeError error={error} /> : null}
    </section>
  );
}

/** Con qué se midió la solicitud y cómo quedó en cada una. Sale de lo que guardó el análisis: acá no se vuelve a calcular nada. */
function Politicas({ politicas }) {
  return (
    <section className="crediscope-card">
      <h3 className="crediscope-persona-subtitulo">
        <ListChecks size={17} aria-hidden="true" />
        Políticas de crédito
      </h3>
      {politicas.length ? (
        <div className="crediscope-persona-tabla">
          <table className="crediscope-table">
            <thead>
              <tr>
                <th scope="col">Política</th>
                {/* Segunda: en un teléfono la tabla se desplaza y al final no se veía. */}
                <th scope="col">Cómo quedó</th>
                <th scope="col">Esta solicitud</th>
                <th scope="col">Lo que pide</th>
              </tr>
            </thead>
            <tbody>
              {politicas.map((p) => (
                <tr key={p.nombre}>
                  <td><strong>{p.nombre}</strong></td>
                  <td>
                    <span className={`crediscope-tag ${ESTADO_DE_LA_POLITICA[p.estado][1]}`}>{ESTADO_DE_LA_POLITICA[p.estado][0]}</span>
                  </td>
                  <td>{p.valor}</td>
                  <td>{p.pide}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="crediscope-muted" style={{ margin: 0 }}>
          Este análisis es anterior a las políticas por reglas. Con una solicitud nueva se miden todas.
        </p>
      )}
    </section>
  );
}

export default function PestanaRequisitos({ caso, solicitud, analisis, miId, alCambiar }) {
  if (!caso || caso.fallo)
    return (
      <Aviso tipo="informacion" titulo="Todavía no hay requisitos">
        <p style={{ margin: 0 }}>Salen del análisis: aparecen cuando la evaluación termina.</p>
      </Aviso>
    );
  return (
    <div className="crediscope-persona-columnas">
      <div className="crediscope-persona-principal">
        <Requisitos key={solicitud?.id ?? "referencia"} caso={caso} solicitud={solicitud} miId={miId} alCambiar={alCambiar} />
        <Politicas politicas={politicasDeLaSolicitud({ solicitud, analisis })} />
      </div>
      <aside className="crediscope-persona-lateral">{solicitud ? <DecisionDeLaSolicitud key={solicitud.id} solicitud={solicitud} alDecidir={alCambiar} plegada /> : null}</aside>
    </div>
  );
}
