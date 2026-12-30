import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getPerfilesConFuentesIngreso, getResumenCarteraIngresos, CLIENTES_POR_PAGINA } from "../lib/api.js";
import {
  ETIQUETA_SEGMENTO,
  ETIQUETA_ESTADO,
  ETIQUETA_INDICIO,
  DOCUMENTOS_DE_CONFIRMACION,
  quienDeclara,
  formatMoneda,
  textoIngresoReportado,
} from "../lib/fuentesIngresoConsolidado.js";
import AvisoDeError from "../components/ui/AvisoDeError.jsx";
import { conLosValoresDeAntes } from "../../supabase/functions/_shared/campos-sin-dato.ts";
import { humanizarTexto, plural, entero } from "../lib/formatos.js";

// El listado detrás de los números del panorama. Sin esto el módulo
// informa pero no sirve para trabajar: una jefatura que ve "135
// independientes" lo primero que quiere es saber quiénes son.
//
// El filtro viaja en la URL para que un panorama pueda enlazar directo a
// su propio segmento, y para que la vista sea compartible.

const COLOR_ESTADO = { confirmada: "var(--good)", provisional: "var(--warn)", indeterminada: "var(--text-muted)" };

export default function FuentesClientes() {
  const [params, setParams] = useSearchParams();
  const [datos, setDatos] = useState(null);
  // Las opciones del filtro salen del resumen de TODA la cartera: si se
  // derivaran del resultado filtrado, al elegir un segmento el desplegable
  // se quedaría con esa única opción y no habría forma de volver.
  const [segmentosPresentes, setSegmentosPresentes] = useState([]);
  const [error, setError] = useState(null);

  const segmentoFiltro = params.get("segmento") ?? "";
  const estadoFiltro = params.get("estado") ?? "";
  // El Panorama enlaza acá con ?indicio= (089): quiénes tienen cada indicio
  // de ingreso mayor, o "cualquiera" para los que tienen al menos uno.
  const indicioFiltro = params.get("indicio") ?? "";
  const pagina = Number(params.get("pagina") ?? 0);

  useEffect(() => {
    // El filtrado, la deduplicación por cliente y el conteo los hace la
    // base. Acá llega la página que se está mirando y el total real --
    // no un recorte silencioso de 300 filas, que es lo que había.
    getPerfilesConFuentesIngreso({ segmento: segmentoFiltro || null, estado: estadoFiltro || null, indicio: indicioFiltro || null, pagina })
      .then(setDatos)
      .catch((err) => setError(err.message));
  }, [segmentoFiltro, estadoFiltro, indicioFiltro, pagina]);

  const filas = useMemo(() => {
    if (!datos) return [];
    return (datos.filas || [])
      .map((p) => ({ fila: p, f: conLosValoresDeAntes(p.standard_profile)?.fuentesIngreso })) // los valores de antes: un campo sin dato no cambia el listado
      .filter((x) => x.f?.segmento);
  }, [datos]);

  // Del resumen que cuenta la base: sacado de los perfiles bajados, el
  // tope de 1.000 filas dejaba afuera segmentos chicos enteros (el
  // diplomático y los jubilados con ingreso adicional no aparecían).
  useEffect(() => {
    getResumenCarteraIngresos()
      .then((r) => setSegmentosPresentes((r?.segmentos ?? []).map((s) => s.clave)))
      .catch(() => setSegmentosPresentes([]));
  }, []);

  function cambiar(clave, valor) {
    const siguiente = new URLSearchParams(params);
    if (valor) siguiente.set(clave, valor);
    else siguiente.delete(clave);
    // Cambiar un filtro vuelve a la primera página: quedarse en la
    // página 7 de un resultado que ahora tiene 2 es una pantalla vacía
    // sin explicación.
    if (clave !== "pagina") siguiente.delete("pagina");
    setParams(siguiente, { replace: true });
  }

  if (error)
    return (
      <AvisoDeError error={error} />
    );

  return (
    <div>
      <p>
        <Link to="/fuentes" className="crediscope-muted" style={{ textDecoration: "none" }}>
          Volver al panorama
        </Link>
      </p>

      <div style={{ marginBottom: 16 }}>
        <h2 style={{ marginBottom: 4 }}>Personas por segmento</h2>
        <p className="crediscope-muted" style={{ margin: 0 }}>
          {/* El total es el de verdad, no el de la página. Decir "292
              cliente(s)" cuando hay 814 fue el hallazgo; decir "1-50 de
              814" es la corrección. */}
          {datos ? plural(datos.total, "persona") : "Cargando..."}
          {segmentoFiltro ? ` · ${ETIQUETA_SEGMENTO[segmentoFiltro] ?? segmentoFiltro}` : ""}
          {indicioFiltro
            ? ` · ${indicioFiltro === "cualquiera" ? "con algún indicio de ingreso mayor" : (ETIQUETA_INDICIO[indicioFiltro] ?? indicioFiltro)}`
            : ""}
        </p>
      </div>

      <div className="crediscope-card">
        <div className="crediscope-descarga-row" style={{ marginTop: 0 }}>
          <div className="crediscope-descarga-campo" style={{ minWidth: 260 }}>
            <label htmlFor="f-segmento">Segmento</label>
            <select id="f-segmento" className="crediscope-input" value={segmentoFiltro} onChange={(e) => cambiar("segmento", e.target.value)}>
              <option value="">Todos</option>
              {segmentosPresentes.map((s) => (
                <option key={s} value={s}>
                  {ETIQUETA_SEGMENTO[s] ?? s}
                </option>
              ))}
            </select>
          </div>
          <div className="crediscope-descarga-campo" style={{ minWidth: 200 }}>
            <label htmlFor="f-estado">Respaldo del ingreso</label>
            <select id="f-estado" className="crediscope-input" value={estadoFiltro} onChange={(e) => cambiar("estado", e.target.value)}>
              <option value="">Todos</option>
              {Object.entries(ETIQUETA_ESTADO).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="crediscope-descarga-campo" style={{ minWidth: 260 }}>
            <label htmlFor="f-indicio">Indicio de ingreso mayor</label>
            <select id="f-indicio" className="crediscope-input" value={indicioFiltro} onChange={(e) => cambiar("indicio", e.target.value)}>
              <option value="">Todos</option>
              <option value="cualquiera">Con algún indicio</option>
              {Object.entries(ETIQUETA_INDICIO).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {datos && filas.length === 0 ? (
        <div className="crediscope-card">
          <p className="crediscope-muted" style={{ margin: 0 }}>Ninguna persona con ese filtro.</p>
        </div>
      ) : null}

      {filas.map(({ fila, f }) => (
        <div className="crediscope-card" key={fila.id}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
            <div>
              <strong style={{ fontSize: 16 }}>
                {fila.clients?.cedula ? <Link to={`/ingresos/${fila.clients.cedula}`}>{fila.clients.cedula}</Link> : "—"}
              </strong>
              <span style={{ marginLeft: 10 }}>{ETIQUETA_SEGMENTO[f.segmento] ?? f.segmento}</span>
              <span
                className="crediscope-tag"
                style={{ marginLeft: 8, background: "var(--panel-muted)", color: COLOR_ESTADO[f.estadoSegmento] }}
              >
                {ETIQUETA_ESTADO[f.estadoSegmento]}
              </span>
            </div>
            {f.pisoIngresoMensualReportado ? (
              <span className="crediscope-muted">
                Ingreso reportado al IESS:{" "}
                <strong style={{ color: "var(--text)" }}>{textoIngresoReportado(f.pisoIngresoMensualReportado, f.corteIessUsado)}</strong>
              </span>
            ) : (
              <span className="crediscope-muted">Sin monto reportado</span>
            )}
          </div>

          <p className="crediscope-muted" style={{ marginTop: 8, marginBottom: 10, fontSize: 14 }}>{humanizarTexto(f.motivoSegmento)}</p>

          {(f.fuentes ?? []).length > 0 ? (
            <ul className="crediscope-items">
              {f.fuentes.map((fu, i) => (
                <li key={i} className="crediscope-item">
                  <span>
                    <span className="crediscope-item-titulo">
                      {fu.tipo}
                      {fu.montoMensualReportado ? ` — ${formatMoneda(fu.montoMensualReportado)}` : ""}
                      <span className="crediscope-tag crediscope-tag-neutral" style={{ marginLeft: 8 }}>
                        {quienDeclara(fu, fila.standard_profile)}
                      </span>
                    </span>
                    <span className="crediscope-item-detalle">{humanizarTexto(fu.detalle)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}

          {(f.senalesDeEscala ?? []).length > 0 ? (
            <p className="crediscope-muted" style={{ fontSize: 13, marginBottom: 6 }}>
              {humanizarTexto(f.senalesDeEscala.map((s) => s.detalle).join(" "))}
            </p>
          ) : null}

          {(f.paraConfirmar ?? []).length > 0 ? (
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10, marginTop: 4 }}>
              <p style={{ fontWeight: 600, fontSize: 13, margin: "0 0 6px" }}>{DOCUMENTOS_DE_CONFIRMACION}</p>
              <ul className="crediscope-list" style={{ fontSize: 14, margin: 0 }}>
                {f.paraConfirmar.map((p, i) => (
                  <li key={i}>{humanizarTexto(p)}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ))}

      {datos && datos.total > CLIENTES_POR_PAGINA ? (
        <div className="crediscope-card">
          <div className="crediscope-paginacion" style={{ marginTop: 0, paddingTop: 0, borderTop: "none" }}>
            <span className="crediscope-muted">
              {entero(pagina * CLIENTES_POR_PAGINA + 1)}–{entero(pagina * CLIENTES_POR_PAGINA + filas.length)} de{" "}
              {entero(datos.total)}
            </span>
            <div className="crediscope-paginacion-botones">
              <button
                className="crediscope-btn crediscope-btn-ghost"
                disabled={pagina === 0}
                onClick={() => cambiar("pagina", String(pagina - 1))}
              >
                <ChevronLeft size={15} style={{ verticalAlign: "-2px" }} /> Anterior
              </button>
              <button
                className="crediscope-btn crediscope-btn-ghost"
                disabled={(pagina + 1) * CLIENTES_POR_PAGINA >= datos.total}
                onClick={() => cambiar("pagina", String(pagina + 1))}
              >
                Siguiente <ChevronRight size={15} style={{ verticalAlign: "-2px" }} />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
