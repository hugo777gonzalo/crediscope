import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { Bot, Calculator, Play, RotateCcw } from "lucide-react";
import { avanzarHastaTerminar } from "../lib/avanceDeLaSolicitud.js";
import { evaluarSolicitud, getSolicitud, getSolicitudesDeLaPersona, tieneAnalisisCompleto } from "../lib/api.js";
import { useProfile, esAdmin } from "../lib/useProfile.js";
import { moneda, plural, porcentaje } from "../lib/formatos.js";
import { formatearFechaHora } from "../lib/fechas.js";
import { ETIQUETA_SEGMENTO } from "../lib/fuentesIngresoConsolidado.js";
import DetalleDeLaSalida from "../components/DetalleDeLaSalida.jsx";
import RecomendacionBadge from "../components/RecomendacionBadge.jsx";
import CapacidadDeLaSolicitud from "../components/credito/CapacidadDeLaSolicitud.jsx";
import PasosDeLaEvaluacion from "../components/credito/PasosDeLaEvaluacion.jsx";
import Aviso from "../components/ui/Aviso.jsx";
import AvisoDeError from "../components/ui/AvisoDeError.jsx";
import Cargando from "../components/ui/Cargando.jsx";
import ConfirmarPlus from "../components/credito/ConfirmarPlus.jsx";
import RespuestaYSeguimiento from "../components/credito/RespuestaYSeguimiento.jsx";
import EstadoDeCalificacion from "../components/persona/EstadoDeCalificacion.jsx";
import OtrasSolicitudes from "../components/persona/OtrasSolicitudes.jsx";
import { otrasDeLaPersona } from "../lib/solicitudDeLaPersona.js";
import { MODALIDADES, NOMBRE_DEL_PASO } from "../../supabase/functions/_shared/modalidades.ts";
import { estadoDeCalificacion, hechosDeLaFila } from "../../supabase/functions/_shared/estado-de-la-persona.ts";
import { sinEmpezar, textoDeLaSolicitud, yaNoSigue } from "../../supabase/functions/_shared/respuesta-de-la-solicitud.ts";

// Una solicitud y su evaluación (133). Mientras está «en evaluación», la
// pantalla le pide al servidor el paso siguiente hasta que no quede ninguno:
// cada llamada corre uno (evaluar-solicitud). Si se cierra la pestaña, la
// evaluación sigue donde quedó la próxima vez que alguien la abra.
//
// La que se guardó sin analizar (Ingresada) no arranca sola al abrirla: mirarla
// no puede consultar fuentes ni cobrar Equifax. Empieza con su botón, o de una
// vez si se llega desde «Evaluar» de Nueva solicitud (`state.analizar`).
//
// Terminada sin fallas, la solicitud se lee en la pantalla de la persona, que tiene
// todo lo demás (negocio, 2026-12-25): acá queda la que está en curso, la que no se
// completó y la que no tiene una persona registrada (las simuladas de la API).
//
// La recomendación y lo que dicen los números van en dos tarjetas, sin
// combinarse en una decisión (negocio, 2026-10-17).

export default function Solicitud() {
  const { id } = useParams();
  const analizarAlLlegar = useLocation().state?.analizar === true;
  const { profile } = useProfile();
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [noExiste, setNoExiste] = useState(false);
  const [avanzando, setAvanzando] = useState(false);
  const [reintentando, setReintentando] = useState(false);
  // Se dejó de mirar un paso que sigue en curso: se dice, en vez de dejar la ruedita girando sola.
  const [agotada, setAgotada] = useState(false);
  // Las otras solicitudes de la persona y si ya tiene un análisis: de ahí sale su estado de calificación (estado-de-la-persona.ts).
  const [deLaPersona, setDeLaPersona] = useState(null);
  const [confirmandoPlus, setConfirmandoPlus] = useState(false);
  const vigente = useRef(true);
  // La solicitud que ya se está haciendo avanzar: un segundo recorrido sólo miraría al primero.
  const enMarcha = useRef(null);

  // Avanza de a un paso mientras quede alguno pendiente y la pantalla siga abierta.
  const avanzar = useCallback(async (inicial) => {
    if (enMarcha.current === inicial.id) return;
    enMarcha.current = inicial.id;
    const sigue = () => vigente.current && enMarcha.current === inicial.id;
    setAvanzando(true);
    setAgotada(false);
    try {
      const fin = await avanzarHastaTerminar(inicial, { pedirPaso: (id) => evaluarSolicitud({ accion: "avanzar", id }), alCambiar: setS, sigue });
      if (sigue()) setAgotada(fin.agotada);
    } catch (err) {
      if (sigue()) setError(err);
    } finally {
      if (sigue()) setAvanzando(false);
      if (enMarcha.current === inicial.id) enMarcha.current = null;
    }
  }, []);

  useEffect(() => {
    vigente.current = true;
    getSolicitud(id)
      .then((fila) => {
        if (!vigente.current) return;
        // Sin fila no es un error de red: la dirección está mal o la RLS no la deja ver.
        if (!fila) return setNoExiste(true);
        setS(fila);
        // Una evaluación de la API la hace avanzar el trabajador (137): si la pantalla
        // también tomara pasos, un analista que no es admin fallaría el del buró.
        if (fila.estado === "en_evaluacion" && fila.origen !== "api" && !yaNoSigue(fila) && (analizarAlLlegar || !sinEmpezar(fila))) avanzar(fila);
        // Sin eso, el estado de calificación no se muestra: mejor nada que uno equivocado.
        Promise.all([getSolicitudesDeLaPersona(fila.identificacion), tieneAnalisisCompleto(fila.client_id)])
          .then(([solicitudes, tieneAnalisis]) => vigente.current && setDeLaPersona({ solicitudes, tieneAnalisis }))
          .catch(() => {});
      })
      .catch(setError);
    return () => {
      vigente.current = false;
    };
  }, [id, avanzar, analizarAlLlegar]);

  async function reintentar() {
    setError(null);
    setReintentando(true);
    try {
      const fila = await evaluarSolicitud({ accion: "reintentar", id });
      setS(fila);
      avanzar(fila);
    } catch (err) {
      setError(err);
    } finally {
      setReintentando(false);
    }
  }

  // Si alguien la reabre después de un desistimiento, la evaluación que había quedado a medias sigue, como al abrir la pantalla.
  function alAnotar(fila) {
    setS(fila);
    if (yaNoSigue(s) && !yaNoSigue(fila) && fila.estado === "en_evaluacion" && fila.origen !== "api" && !sinEmpezar(fila)) avanzar(fila);
  }

  // Esta solicitud con lo último que se sabe de ella (avanza y se responde en la pantalla), y las demás como se leyeron.
  const calificacion = useMemo(() => {
    if (!s || !deLaPersona) return null;
    const { solicitudes, tieneAnalisis } = deLaPersona;
    return estadoDeCalificacion([...solicitudes.filter((o) => o.id !== s.id), s].map(hechosDeLaFila), { tieneAnalisis });
  }, [s, deLaPersona]);

  if (error && !s) return <AvisoDeError error={error} />;
  if (noExiste) {
    return (
      <Aviso tipo="informacion" titulo="No encontramos esta solicitud">
        <p style={{ margin: 0 }}>
          Puede que la dirección esté mal o que no tengas permiso para verla. <Link to="/solicitud/nueva">Volvé a Nueva solicitud</Link> para ver las
          recientes.
        </p>
      </Aviso>
    );
  }
  if (!s) return <Cargando />;

  const def = MODALIDADES[s.modalidad];
  const r = s.resultado ?? {};
  const fallido = s.pasos.find((p) => p.estado === "fallido");
  const anulada = yaNoSigue(s) || s.estado === "cancelada";
  const ingresada = sinEmpezar(s) && !anulada && !avanzando;
  // Sin el perfil de acceso todavía no se sabe si puede cobrar: se confirma igual.
  const pideConfirmar = s.modalidad === "plus" && (!profile || esAdmin(profile));

  function empezar() {
    setConfirmandoPlus(false);
    setError(null);
    avanzar(s);
  }

  if (s.estado === "evaluada" && !fallido && s.client_id) return <Navigate to={`/personas/${encodeURIComponent(s.identificacion)}?solicitud=${s.id}`} replace />;

  return (
    <div>
      <p>
        <Link to="/solicitud/nueva" className="crediscope-muted" style={{ textDecoration: "none" }}>
          Nueva solicitud
        </Link>
      </p>

      <div className="crediscope-card crediscope-solicitud-cabecera">
        <div>
          <p className="crediscope-capacidad-maximo-etiqueta">Solicitud · {def.nombre}</p>
          <p className="crediscope-solicitud-titulo">
            {s.monto ? `${moneda(Number(s.monto))} a ${plural(s.plazo_meses, "mes", "meses")} al ${porcentaje(Number(s.tasa_nominal_anual) / 100, 1)}` : "Sin condiciones de crédito"}
          </p>
          <p className="crediscope-muted" style={{ margin: 0 }}>
            Cédula {s.identificacion} · creada el {formatearFechaHora(s.creada_el)}
            {s.ingreso_declarado ? ` · Ingreso declarado ${moneda(Number(s.ingreso_declarado))}` : ""}
          </p>
          {calificacion ? (
            <p style={{ margin: "10px 0 0" }}>
              <EstadoDeCalificacion calificacion={calificacion} />
            </p>
          ) : null}
        </div>
        {s.client_id ? (
          <Link className="crediscope-btn crediscope-btn-ghost" to={`/personas/${s.identificacion}?solicitud=${s.id}`}>
            Ver el Expediente
          </Link>
        ) : null}
      </div>

      <OtrasSolicitudes otras={otrasDeLaPersona(deLaPersona?.solicitudes, s.id)} irATodas={s.client_id ? `/personas/${s.identificacion}` : null} />

      {/* Terminada, lo que importa es el resultado: los pasos se pliegan. En curso o con un fallo, a la vista. */}
      {s.estado === "evaluada" && !fallido ? (
        <details className="crediscope-card crediscope-plegable">
          <summary>Cómo se evaluó · {plural(s.pasos.length, "paso")}</summary>
          <div style={{ marginTop: 12 }}>
            <PasosDeLaEvaluacion pasos={s.pasos} />
          </div>
        </details>
      ) : (
        <section className="crediscope-card">
          <h3 style={{ marginTop: 0 }}>{ingresada ? "Ingresada: el análisis todavía no empezó" : anulada ? textoDeLaSolicitud(s) : "Evaluación"}</h3>
          <PasosDeLaEvaluacion pasos={s.pasos} />
          {!ingresada ? null : s.origen === "api" ? (
            <p className="crediscope-credito-ayuda">Espera su turno en la cola y empieza sola.</p>
          ) : confirmandoPlus ? (
            <ConfirmarPlus texto="Sí, empezar el análisis" alConfirmar={empezar} alCancelar={() => setConfirmandoPlus(false)} />
          ) : (
            <div className="crediscope-solicitud-acciones">
              <button type="button" className="crediscope-btn" onClick={() => (pideConfirmar ? setConfirmandoPlus(true) : empezar())}>
                <Play size={15} aria-hidden="true" style={{ marginRight: 6, verticalAlign: "-2px" }} />
                Empezar el análisis
              </button>
            </div>
          )}
          {avanzando ? <p className="crediscope-credito-ayuda">Consultar a la persona y al modelo puede tardar uno o dos minutos por paso.</p> : null}
        </section>
      )}

      {fallido ? (
        <Aviso tipo="peligro" titulo={`No se completó: ${NOMBRE_DEL_PASO[fallido.paso]}`}>
          <p style={{ margin: "0 0 10px" }}>{fallido.detalle}</p>
          {s.origen !== "api" ? (
            <button type="button" className="crediscope-btn" onClick={reintentar} disabled={reintentando}>
              <RotateCcw size={15} aria-hidden="true" style={{ marginRight: 6, verticalAlign: "-2px" }} />
              {reintentando ? "Reintentando..." : "Reintentar"}
            </button>
          ) : null}
        </Aviso>
      ) : null}
      {agotada && s.estado === "en_evaluacion" && !anulada ? (
        <Aviso tipo="advertencia" titulo="Está tardando más de lo normal">
          <p style={{ margin: "0 0 10px" }}>El paso sigue en curso y dejamos de esperarlo. Lo que ya se hizo está guardado.</p>
          <button type="button" className="crediscope-btn" onClick={() => avanzar(s)}>
            Volver a mirar
          </button>
        </Aviso>
      ) : null}
      {error && s ? <AvisoDeError error={error} /> : null}

      <div className="crediscope-solicitud-resultados">
        {r.analisis ? (
          <section className="crediscope-card">
            <h3 className="crediscope-capacidad-subtitulo">
              <Bot size={17} aria-hidden="true" />
              Recomendación
            </h3>
            {r.analisis.score !== null && r.analisis.score !== undefined ? (
              <div className="crediscope-solicitud-modelo">
                <span className="crediscope-solicitud-score">{r.analisis.score}</span>
                <div>
                  <p className="crediscope-muted" style={{ margin: "0 0 6px" }}>
                    Score de 1 a 999
                  </p>
                  <RecomendacionBadge recomendacion={r.analisis.recomendacion} salida={r.analisis.salida} />
                </div>
              </div>
            ) : (
              <p style={{ margin: 0 }}>No hay una recomendación esta vez.</p>
            )}
            {/* El crédito pedido ya está arriba: sólo se dice con cuál se midió si fue el de referencia (Básico). */}
            <DetalleDeLaSalida
              salida={r.analisis.salida}
              motivo={r.analisis.veredictoOrigen === "control_bloqueo" || r.analisis.motivo === "consulta_parcial" ? null : r.analisis.motivo}
              requisitos={r.analisis.requisitos}
              oferta={r.analisis.oferta}
              condiciones={r.analisis.condiciones?.esDeReferencia ? r.analisis.condiciones : null}
              movimiento={r.analisis.movimiento}
            />
            {r.analisis.veredictoOrigen === "control_bloqueo" ? (
              <p className="crediscope-credito-ayuda">Lo negó un control fijo (por ejemplo, una lista de control), no el modelo.</p>
            ) : r.analisis.completitud === "parcial" ? (
              <p className="crediscope-credito-ayuda">Consulta parcial: faltó una fuente de peso y la recomendación no pasa de Revisar.</p>
            ) : null}
            <p className="crediscope-capacidad-origen">
              Es una recomendación: la respuesta la da una persona de la institución.{" "}
              {/* El de esta solicitud: la pantalla del análisis muestra el último de la persona, que puede ser otro. */}
              {s.analysis_result_id ? <Link to={`/historial/analisis/${s.analysis_result_id}`}>Ver el análisis completo</Link> : null}
            </p>
          </section>
        ) : null}

        {r.perfil ? (
          <section className="crediscope-card">
            <h3 className="crediscope-capacidad-subtitulo">Perfil y fuentes de ingreso</h3>
            <div className="crediscope-capacidad-lista">
              <div className="crediscope-capacidad-fila">
                <span>Segmento</span>
                <span>{r.perfil.segmento ? (ETIQUETA_SEGMENTO[r.perfil.segmento] ?? r.perfil.segmento) : "—"}</span>
              </div>
              <div className="crediscope-capacidad-fila">
                <span>Ingreso reportado al IESS</span>
                <span>{r.perfil.ingresoReportadoIess ? moneda(r.perfil.ingresoReportadoIess, 2) : "Sin ingreso reportado"}</span>
              </div>
            </div>
            <p className="crediscope-capacidad-origen">
              Perfil del {formatearFechaHora(r.perfil.perfilDel)}
              {r.perfil.reutilizado ? " (se reutilizó)" : ""}. <Link to={`/ingresos/${s.identificacion}`}>Ver Fuentes de Ingreso</Link>
            </p>
          </section>
        ) : null}
      </div>

      {r.capacidad ? (
        <>
          <h3 className="crediscope-capacidad-subtitulo" style={{ margin: "8px 0 12px" }}>
            <Calculator size={17} aria-hidden="true" />
            Lo que dicen los números
          </h3>
          <CapacidadDeLaSolicitud s={s} />
        </>
      ) : null}

      <RespuestaYSeguimiento solicitud={s} alAnotar={alAnotar} />
    </div>
  );
}
