import { Link } from "react-router-dom";
import { Check, CircleCheck, FileText, Sparkles, TriangleAlert } from "lucide-react";
import AnalisisResultado from "../AnalisisResultado.jsx";
import { COLOR_DE_LA_CAPACIDAD, COLOR_DE_LA_EVIDENCIA, COLOR_DEL_HISTORIAL_DE_LAS_REGLAS, COLOR_DEL_NIVEL, COLOR_HISTORIAL, COLOR_RIESGO } from "../IndicadoresAnalisis.jsx";
import ListaControlPanel from "../ListaControlPanel.jsx";
import DecisionDeLaSolicitud from "../credito/DecisionDeLaSolicitud.jsx";
import MedidorDeCarga from "../credito/MedidorDeCarga.jsx";
import PasosDeLaEvaluacion from "../credito/PasosDeLaEvaluacion.jsx";
import IngresoTotalEstimado from "../ingresos/IngresoTotalEstimado.jsx";
import { ETIQUETA_ESTADO, textoIngresoReportado } from "../../lib/fuentesIngresoConsolidado.js";
import { entero, moneda, plural, porcentaje } from "../../lib/formatos.js";
import { controlesSinRespuesta, fuentesIdentificadas, mayuscula } from "../../lib/solicitudDeLaPersona.js";
import { requisitosConSuMarca } from "../../../supabase/functions/_shared/requisitos-de-la-solicitud.ts";
import { NOMBRE_DE_LA_CAPACIDAD, NOMBRE_DEL_NIVEL_DE_RIESGO, partesDeLaCelda, textoDelRequisito } from "../../../supabase/functions/_shared/textos-de-la-salida.ts";

/**
 * Los cuatro veredictos de las reglas, con el hecho que los acompaña. Un análisis anterior a las reglas muestra los del modelo.
 *
 * El hecho es el que había cuando se analizó: `consulta` es la del perfil de ese análisis y `conducta` llega vacía si Equifax se consultó
 * después. Con los de hoy, una solicitud vieja decía «Bajo» al lado de unos atrasos que ese análisis no vio.
 */
function veredictos({ analisis, capacidad, consulta, conducta }) {
  const { evidencia, historial } = partesDeLaCelda(analisis?.veredicto_celda);
  const deLasReglas = Boolean(analisis?.veredicto_riesgo);
  const medida = capacidad && capacidad.veredicto !== "sin_ingreso" ? capacidad : null;
  const meses = conducta?.mesesConMoraEnLosUltimos24;
  const reportado = textoIngresoReportado(consulta?.fuente_piso_ingreso, consulta?.fuente_corte);
  const deLaCapacidad = analisis?.veredicto_capacidad ?? medida?.veredicto;
  return [
    {
      nombre: "Riesgo",
      valor: deLasReglas ? NOMBRE_DEL_NIVEL_DE_RIESGO[analisis.veredicto_riesgo] : mayuscula(analisis?.indicador_riesgo),
      color: deLasReglas ? COLOR_DEL_NIVEL[analisis.veredicto_riesgo] : COLOR_RIESGO[analisis?.indicador_riesgo],
      hecho: meses === null || meses === undefined ? null : meses === 0 ? "Sin atrasos en 24 meses en Equifax" : `${plural(meses, "mes", "meses")} con atraso de los últimos 24 en Equifax`,
    },
    {
      nombre: "Capacidad",
      valor: NOMBRE_DE_LA_CAPACIDAD[deLaCapacidad],
      color: COLOR_DE_LA_CAPACIDAD[deLaCapacidad],
      hecho: medida ? `${porcentaje(medida.cargaConElCredito, 1)} del ingreso en cuotas; tope ${porcentaje(medida.cargaMaxima)}` : null,
    },
    {
      nombre: "Ingreso",
      valor: evidencia ?? ETIQUETA_ESTADO[consulta?.fuente_estado],
      color: evidencia ? COLOR_DE_LA_EVIDENCIA[evidencia] : null,
      hecho: !consulta ? null : reportado === "—" ? "Sin ingreso reportado al IESS" : `${reportado} reportado al IESS`,
    },
    {
      nombre: "Historial",
      valor: historial ?? mayuscula(analisis?.indicador_historial),
      color: historial ? COLOR_DEL_HISTORIAL_DE_LAS_REGLAS[historial] : COLOR_HISTORIAL[analisis?.indicador_historial],
      hecho: "Según bancos, cooperativas y BIESS",
    },
  ];
}

function ListaDelAnalisis({ titulo, items, Icono, color, vacio }) {
  return (
    <section className="crediscope-card">
      <h3 className="crediscope-persona-subtitulo" style={{ color }}>
        <Icono size={17} aria-hidden="true" />
        {titulo}
      </h3>
      {items.length ? (
        <ul className="crediscope-persona-lista">
          {items.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      ) : (
        <p className="crediscope-muted" style={{ margin: 0 }}>
          {vacio}
        </p>
      )}
    </section>
  );
}

/** «Sin hallazgos» sólo si se pudo mirar en todo; si no, qué faltó. Con hallazgos, la lista va aparte y acá queda sólo lo que faltó. */
function Controles({ hallazgos, estadoPorFuente }) {
  const { faltan, sinDato } = controlesSinRespuesta(estadoPorFuente);
  if (hallazgos.length && !faltan.length) return null;
  return (
    <section className="crediscope-card crediscope-persona-controles">
      <h3 className="crediscope-persona-subtitulo">Listas de control</h3>
      {faltan.length ? <strong style={{ color: "var(--warn)" }}>Consulta incompleta</strong> : <strong style={{ color: "var(--good)" }}>Sin hallazgos</strong>}
      {faltan.length ? <small>No se pudo obtener: {faltan.join(", ")}.</small> : null}
      {sinDato.length ? <small>Sin dato: {sinDato.join(", ")}.</small> : null}
    </section>
  );
}

/** Lo que hay que pedir y lo que ya se recibió. Se marca en su pestaña. */
function Requisitos({ caso, solicitud, acciones, enlace }) {
  const pedidos = requisitosConSuMarca(caso.requisitos, solicitud?.requisitos_recibidos);
  if (!pedidos.length && !acciones.length) return null;
  return (
    <section className="crediscope-card">
      {pedidos.length ? (
        <>
          <div className="crediscope-persona-titulo-con-enlace">
            <h3 className="crediscope-persona-subtitulo">Requisitos</h3>
            <Link to={enlace}>Ver los requisitos</Link>
          </div>
          <ul className="crediscope-persona-lista">
            {pedidos.map((r) => (
              <li key={r.codigo}>
                {textoDelRequisito(r.codigo)}
                {r.ingresoNecesario ? `: al menos ${moneda(r.ingresoNecesario)}` : ""}
                {r.recibido ? (
                  <small className="crediscope-requisito-listo">
                    <Check size={13} aria-hidden="true" /> Recibido
                  </small>
                ) : r.momento === "antes_de_desembolsar" ? (
                  <small>Antes de desembolsar</small>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {acciones.length ? (
        <>
          <h3 className="crediscope-persona-subtitulo" style={pedidos.length ? { marginTop: 18 } : undefined}>
            {pedidos.length ? "Se recomienda Revisión Manual" : "Acciones sugeridas"}
          </h3>
          <ul className="crediscope-persona-lista">
            {acciones.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

export default function PestanaResumen({ caso, solicitud, analisis, perfil, perfilLeido, cedula, consulta, conducta, estimacion, falloLaEstimacion, irAPestana, alDecidir, bloqueo }) {
  const f = perfilLeido?.fuentesIngreso ?? null;
  const capacidad = solicitud?.resultado?.capacidad?.capacidad ?? null;
  const hallazgos = perfil?.control_bloqueo?.hallazgos ?? [];
  const conAnalisis = caso && !caso.fallo;
  // Un control fijo niega sin llamar al modelo: no hay puntos que mostrar, y decir que «no encontró» sería falso.
  const loLeyoElModelo = conAnalisis && analisis && !(caso.porUnControl && !analisis.llm_model);

  return (
    <div className="crediscope-persona-columnas">
      <div className="crediscope-persona-principal">
        {caso?.fallo ? <AnalisisResultado result={analisis} ocultarListaControl perfil={perfil} cedula={cedula} /> : null}

        {conAnalisis ? (
          <section className="crediscope-card crediscope-persona-veredictos">
            {veredictos({ analisis, capacidad, consulta, conducta }).map((v) => (
              <div key={v.nombre}>
                <span>{v.nombre}</span>
                <strong style={v.valor && v.color ? { color: v.color } : undefined}>{v.valor ?? "Sin medir"}</strong>
                {v.hecho ? <small>{v.hecho}</small> : null}
              </div>
            ))}
          </section>
        ) : null}

        {capacidad && capacidad.veredicto !== "sin_ingreso" ? (
          <section className={`crediscope-card crediscope-capacidad-${capacidad.veredicto} crediscope-persona-carga`}>
            <div className="crediscope-persona-titulo-con-enlace">
              <h3 className="crediscope-persona-subtitulo">
                De cada {moneda(100)} de su ingreso, {moneda(Math.round(capacidad.cargaConElCredito * 100))} se irían en cuotas
              </h3>
              <Link to={irAPestana("capacidad")}>Ver la capacidad de pago</Link>
            </div>
            <MedidorDeCarga c={capacidad} />
          </section>
        ) : null}

        {conAnalisis && analisis?.narrative_summary ? (
          <section className="crediscope-card">
            <div className="crediscope-resumen-cabecera">
              <h3 style={{ margin: 0 }}>Resumen</h3>
              <span className="crediscope-chip-ia" title="Redactado por el análisis con inteligencia artificial">
                <Sparkles size={13} aria-hidden="true" />
                IA
              </span>
            </div>
            <p className="crediscope-persona-resumen">{analisis.narrative_summary}</p>
          </section>
        ) : null}

        {f && (estimacion !== undefined || falloLaEstimacion) ? (
          <IngresoTotalEstimado
            estimacion={estimacion}
            fallo={falloLaEstimacion}
            reportado={textoIngresoReportado(f.pisoIngresoMensualReportado, f.corteIessUsado).replace("—", "Sin monto")}
            fuentes={fuentesIdentificadas(f)}
            pie={
              <p style={{ margin: "12px 0 0" }}>
                <Link to={irAPestana("ingresos")}>Ver Fuentes de Ingreso</Link>
              </p>
            }
          />
        ) : null}
      </div>

      <aside className="crediscope-persona-lateral">
        {hallazgos.length ? <ListaControlPanel controlBloqueo={perfil.control_bloqueo} consultadoEl={perfil.created_at} {...bloqueo} /> : null}
        {conAnalisis ? <Requisitos caso={caso} solicitud={solicitud} acciones={analisis?.acciones_sugeridas ?? []} enlace={irAPestana("requisitos")} /> : null}
        {solicitud ? (
          <DecisionDeLaSolicitud key={solicitud.id} solicitud={solicitud} alDecidir={alDecidir} plegada />
        ) : (
          <section className="crediscope-card">
            <h3 className="crediscope-persona-subtitulo">Solicitud de crédito</h3>
            <p style={{ margin: "0 0 12px" }}>La capacidad de pago y la decisión se registran sobre una solicitud, con su monto y su plazo.</p>
            <Link className="crediscope-btn crediscope-persona-enlace-boton" to={`/solicitud/nueva?cedula=${encodeURIComponent(cedula)}`}>
              Nueva solicitud
            </Link>
          </section>
        )}
        {perfil ? <Controles hallazgos={hallazgos} estadoPorFuente={perfil.estado_por_fuente} /> : null}
        {solicitud?.pasos?.length && solicitud.estado !== "en_evaluacion" ? (
          <details className="crediscope-card crediscope-plegable">
            <summary>Cómo se evaluó · {entero(solicitud.pasos.length)} pasos</summary>
            <div style={{ marginTop: 12 }}>
              <PasosDeLaEvaluacion pasos={solicitud.pasos} />
            </div>
          </details>
        ) : null}
      </aside>

      {/* A todo el ancho: en la columna principal quedaban angostas, con la derecha vacía al lado (2026-12-26). */}
      {loLeyoElModelo ? (
        <div className="crediscope-persona-tres">
          <ListaDelAnalisis titulo="Puntos positivos" items={analisis.positives ?? []} Icono={CircleCheck} color="var(--good)" vacio="El análisis no encontró ninguno." />
          <ListaDelAnalisis titulo="Puntos negativos" items={analisis.negatives ?? []} Icono={TriangleAlert} color="var(--warn)" vacio="El análisis no encontró ninguno." />
          <ListaDelAnalisis titulo="Observaciones" items={analisis.missing_info ?? []} Icono={FileText} color="var(--brand)" vacio="No quedó información pendiente de confirmar." />
        </div>
      ) : null}
    </div>
  );
}
