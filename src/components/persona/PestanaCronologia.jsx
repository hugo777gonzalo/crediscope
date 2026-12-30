import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { etiquetaDeLaSalida } from "../RecomendacionBadge.jsx";
import { colorRecomendacion, textoRecomendacion } from "../../lib/bandeja.js";
import { ETIQUETA_FALLO } from "../../lib/consumoLlm.js";
import { formatearFechaHora } from "../../lib/fechas.js";
import { entero, plural } from "../../lib/formatos.js";
import { ETIQUETA_SEGMENTO, textoIngresoReportado } from "../../lib/fuentesIngresoConsolidado.js";
import { comparacionDeAnalisis, cronologia } from "../../lib/solicitudDeLaPersona.js";

// Cada acción que queda en el registro, dicha como la entiende quien lo lee. Una acción nueva que se registra con la persona lleva su nombre
// acá: la descarga del PDF de Equifax salía como «exportacion.reporte_equifax» (2026-10-18). Una que igual falte se rotula «Otra acción»
// con el código en la ayuda, nunca el código a la vista.
const ETIQUETA_ACCION = {
  "client.structure": "Consulta a la fuente de datos",
  "client.analyze": "Análisis con IA",
  "client.view": "Consulta del perfil",
  "lote.consulta": "Consulta dentro de una corrida por lote",
  "lote.reutiliza": "Perfil reutilizado por una corrida por lote",
  "expediente.vista": "Abrió el expediente",
  "exportacion.solicitudes": "Exportó análisis a un archivo",
  "exportacion.lote": "Exportó un lote a un archivo",
  "exportacion.conciliacion": "Exportó una conciliación a un archivo",
  "exportacion.informe_laboratorio": "Exportó un informe del Laboratorio",
  "exportacion.reporte_equifax": "Descargó el reporte de Equifax (PDF)",
  "equifax.consulta": "Consulta a Equifax",
  "equifax.consulta.fallo": "Consulta a Equifax que falló",
  "equifax.tablas.fallo": "No se pudo ordenar la respuesta de Equifax",
  "aval.consulta": "Consulta a Aval",
  "aval.consulta.fallo": "Consulta a Aval que falló",
  "capacidad.evaluar": "Evaluó la capacidad de pago",
  "solicitud.crear": "Creó una solicitud de crédito",
  "solicitud.evaluada": "Evaluó una solicitud de crédito",
  // Hasta la 169 una sola acción anotaba la respuesta y el desistimiento.
  "solicitud.decidir": "Anotó la respuesta de una solicitud",
  "solicitud.responder": "Anotó la respuesta de una solicitud",
  "solicitud.seguimiento": "Anotó el seguimiento de una solicitud",
  "solicitud.reabrir": "Reabrió una solicitud",
  "solicitud.requisito": "Marcó un requisito de una solicitud",
  "perfil.borrado": "Borró un perfil",
};

const FILTROS = [
  ["todo", "Todo"],
  ["solicitud", "Solicitudes"],
  ["analisis", "Análisis"],
  ["consulta", "Consultas"],
];
const A_LA_VISTA = 12;

// Sin actor no se dice «proceso automático»: lo que falta no es el responsable, es el registro (2.637 consultas de un guion, 2026-09-16).
function quienEs(actor, miId, miNombre) {
  if (!actor) return "Sin registrar";
  if (actor === miId) return miNombre ?? "Vos";
  return "Otro usuario";
}

function detalleAuditoria(meta) {
  if (!meta || typeof meta !== "object") return "—";
  const partes = [];
  if (meta.lote_id) partes.push("corrida por lote");
  if (meta.score) partes.push(`Score ${meta.score}`);
  if (meta.fallo_tipo) partes.push(ETIQUETA_FALLO[meta.fallo_tipo] ?? meta.fallo_tipo);
  if (meta.origen) partes.push(String(meta.origen));
  return partes.length ? partes.join(" · ") : "—";
}

function detalleDelHito(h) {
  if (h.tipo === "analisis") {
    if (h.fallo) return ETIQUETA_FALLO[h.fallo] ?? "Falla sin clasificar";
    return [h.salida ?? textoRecomendacion(h.recomendacion), `Score ${entero(h.score)}`, h.incompleta ? "consulta incompleta" : null, h.porUnControl ? "la dio un control fijo" : null]
      .filter(Boolean)
      .join(" · ");
  }
  if (h.segmento || h.ingreso) {
    return [h.segmento ? (ETIQUETA_SEGMENTO[h.segmento] ?? h.segmento) : null, h.ingreso ? `${textoIngresoReportado(h.ingreso, h.corte)} reportado al IESS` : null]
      .filter(Boolean)
      .join(" · ");
  }
  return h.detalle ?? null;
}

function Comparacion({ columnas }) {
  const filas = [
    ["Crédito", (c) => c.credito ?? "—"],
    [
      "Recomendación",
      (c) => {
        const salida = etiquetaDeLaSalida(c.salida);
        return <strong style={{ color: salida?.color ?? colorRecomendacion(c.recomendacion) }}>{salida?.texto ?? textoRecomendacion(c.recomendacion) ?? "—"}</strong>;
      },
    ],
    ["Score", (c) => entero(c.score)],
    ["Riesgo", (c) => c.riesgo ?? "—"],
    ["Ingreso reportado al IESS", (c) => textoIngresoReportado(c.ingreso, c.corte)],
    ["Solicitud", (c) => c.solicitud ?? "Sin solicitud"],
  ];
  return (
    <section className="crediscope-card">
      <h3 className="crediscope-persona-subtitulo">Qué cambió entre un análisis y otro</h3>
      <div className="crediscope-persona-tabla">
        <table className="crediscope-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="crediscope-solo-lectores">Dato</span>
              </th>
              {columnas.map((c) => (
                <th key={c.id} scope="col">
                  {c.cuando}
                  {c.modalidad ? <span className="crediscope-persona-hito-detalle">{c.modalidad}</span> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map(([nombre, valor]) => (
              <tr key={nombre}>
                <th scope="row">{nombre}</th>
                {columnas.map((c) => (
                  <td key={c.id}>{valor(c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function PestanaCronologia({ datos, solicitudes, irASolicitud, miId, miNombre }) {
  const [filtro, setFiltro] = useState("todo");
  const [todos, setTodos] = useState(false);
  const hitos = useMemo(() => cronologia({ ...datos, solicitudes }), [datos, solicitudes]);
  const columnas = useMemo(() => comparacionDeAnalisis({ ...datos, solicitudes }), [datos, solicitudes]);
  const filtrados = hitos.filter((h) => filtro === "todo" || h.tipo === filtro);
  const visibles = todos ? filtrados : filtrados.slice(0, A_LA_VISTA);
  const { auditoria } = datos;

  return (
    <>
      {columnas.length ? <Comparacion columnas={columnas} /> : null}

      <section className="crediscope-card">
        <div className="crediscope-persona-titulo-con-enlace">
          <h3 className="crediscope-persona-subtitulo">Cronología</h3>
          <div className="crediscope-persona-filtros" role="group" aria-label="Qué se muestra">
            {FILTROS.map(([id, texto]) => (
              <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
                {texto}
              </button>
            ))}
          </div>
        </div>
        {visibles.length ? (
          <ol className="crediscope-persona-hitos">
            {visibles.map((h) => {
              const detalle = detalleDelHito(h);
              return (
                <li key={h.clave}>
                  <span className="crediscope-muted crediscope-num">{formatearFechaHora(h.cuando)}</span>
                  <span>
                    <strong style={h.fallo ? { color: "var(--bad)" } : undefined}>{h.que}</strong>
                    {detalle ? <span className="crediscope-persona-hito-detalle">{detalle}</span> : null}
                  </span>
                  {h.enlace ? <Link to={h.enlace}>Ver cómo quedó ese día</Link> : h.solicitudId ? <Link to={irASolicitud(h.solicitudId)}>Ver la solicitud</Link> : <span />}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="crediscope-muted" style={{ margin: 0 }}>
            Sin registros de este tipo.
          </p>
        )}
        {visibles.length < filtrados.length ? (
          <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={() => setTodos(true)}>
            Ver los {entero(filtrados.length)}
          </button>
        ) : null}
      </section>

      <details className="crediscope-card crediscope-plegable">
        <summary>Quién vio esta información · {plural(auditoria.length, "registro")}</summary>
        {auditoria.length ? (
          <div className="crediscope-persona-tabla" style={{ marginTop: 12 }}>
            <table className="crediscope-table">
              <thead>
                <tr>
                  <th scope="col">Cuándo</th>
                  <th scope="col">Qué</th>
                  <th scope="col">Quién</th>
                  <th scope="col">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {auditoria.map((a) => (
                  <tr key={a.id}>
                    <td className="crediscope-num">{formatearFechaHora(a.created_at)}</td>
                    <td title={ETIQUETA_ACCION[a.action] ? undefined : a.action}>{ETIQUETA_ACCION[a.action] ?? "Otra acción"}</td>
                    <td>{quienEs(a.actor, miId, miNombre)}</td>
                    <td className="crediscope-muted">{detalleAuditoria(a.meta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {/* Cada usuario sólo puede leer su propia ficha: a los demás no se los puede nombrar. */}
        <p className="crediscope-muted" style={{ margin: "12px 0 0" }}>
          Los demás usuarios salen como «Otro usuario».
        </p>
      </details>
    </>
  );
}
