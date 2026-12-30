import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams, useSearchParams, Link } from "react-router-dom";
import { ArrowLeft, Plus } from "lucide-react";
import { getAnalisisPorId, getExpediente, getIngresoTotalEstimado, getSegmentConfig, getSolicitud, getSolicitudesDeLaPersona, getUltimaConsultaEquifax } from "../lib/api.js";
import { supabase } from "../lib/supabaseClient.js";
import { useSession } from "../lib/useSession.js";
import { useProfile, esAdmin } from "../lib/useProfile.js";
import { useBuro } from "../lib/useBuro.js";
import { setUltimaCedula } from "../lib/ultimaCedula.js";
import { nombreCorto } from "../lib/perfilClienteCampos.js";
import { ETIQUETA_SEGMENTO } from "../lib/fuentesIngresoConsolidado.js";
import { formatearFecha, haceCuanto } from "../lib/fechas.js";
import { entero, moneda, plural } from "../lib/formatos.js";
import { ETIQUETA_ESTADO_BANDEJA, etiquetaConsultaPosteriorIncompleta } from "../lib/bandeja.js";
import { listaDeRegreso } from "../lib/regresoALaLista.js";
import { analisisDeReferencia, casoDeLaPersona, elegida, PESTANAS, pestanaDeLaDireccion, REFERENCIA } from "../lib/solicitudDeLaPersona.js";
import SegmentosPerfil from "../components/SegmentosPerfil.jsx";
import { presentacionDeLaRecomendacion } from "../components/RecomendacionCard.jsx";
import CapacidadDeLaSolicitud from "../components/credito/CapacidadDeLaSolicitud.jsx";
import EncabezadoIngresos from "../components/ingresos/EncabezadoIngresos.jsx";
import PanelDeIngresos from "../components/ingresos/PanelDeIngresos.jsx";
import AnalizarSinSolicitud from "../components/persona/AnalizarSinSolicitud.jsx";
import BandaDeRecomendacion from "../components/persona/BandaDeRecomendacion.jsx";
import EstadoDeCalificacion from "../components/persona/EstadoDeCalificacion.jsx";
import PestanaCronologia from "../components/persona/PestanaCronologia.jsx";
import PestanaDeudas from "../components/persona/PestanaDeudas.jsx";
import PestanaRequisitos from "../components/persona/PestanaRequisitos.jsx";
import PestanaResumen from "../components/persona/PestanaResumen.jsx";
import SelectorDeSolicitudes from "../components/persona/SelectorDeSolicitudes.jsx";
import Aviso from "../components/ui/Aviso.jsx";
import AvisoDeError from "../components/ui/AvisoDeError.jsx";
import Cargando from "../components/ui/Cargando.jsx";
import { conLosValoresDeAntes } from "../../supabase/functions/_shared/campos-sin-dato.ts";
import { completitudDeLaConsulta, FUENTES, metaDeLaConsulta, porQueElAnalisisSeMarca, porQueEsParcial, porQueNoSePuedeAnalizar } from "../../supabase/functions/_shared/calidad-de-la-consulta.ts";
import { estadoDeCalificacion, hechosDeLaFila } from "../../supabase/functions/_shared/estado-de-la-persona.ts";
import { CORTE_IESS_CONOCIDO } from "../../supabase/functions/_shared/fuentes-ingreso.ts";
import { clasificarIdentificacion } from "../../supabase/functions/_shared/identificacion.ts";
import { estaVencida, sePuedeResponder, sinEmpezar, vigenteHasta, yaNoSigue } from "../../supabase/functions/_shared/respuesta-de-la-solicitud.ts";
import { loadCorteIess } from "../../supabase/functions/_shared/runtime-config.ts";

// La pantalla principal del analista: la persona y sus solicitudes de crédito (negocio, 2026-12-25). Une lo que eran el Expediente y el
// Análisis con IA, que mostraban lo mismo con otro orden.
//
// Arriba, siempre a la vista: quién es, qué solicitud se mira y qué se recomienda. Debajo, pestañas: las dos primeras son de la solicitud
// elegida y las otras, de la persona. Un módulo nuevo entra como una pestaña más (PESTANAS, en solicitudDeLaPersona.js).
//
// La solicitud y la pestaña van en la dirección (?solicitud=...&tab=...): se puede compartir, abrir en otra ventana y recargar.

/**
 * Las fuentes sin medir, por tema: el nombre interno no le dice nada al analista. Los perfiles viejos contaban bloques, que ya son temas.
 */
function fuentesParaElAnalista(fuentes, porBloques) {
  if (porBloques) return fuentes.join(", ");
  const temas = [...new Set(fuentes.map((f) => FUENTES[f]?.tema).filter(Boolean))];
  const secundarias = fuentes.filter((f) => !FUENTES[f]?.tema).length;
  const partes = secundarias ? [...temas, plural(secundarias, "fuente secundaria", "fuentes secundarias")] : temas;
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}` : partes[0];
}

/** Lo que se pide aparte y no frena la pantalla: undefined mientras se lee. `clave` cambia cuando hay que volver a pedirlo. */
function useLectura(clave, leer) {
  const [estado, setEstado] = useState({ clave: null, datos: undefined, error: null });
  const lector = useRef(leer);
  useEffect(() => {
    lector.current = leer;
  });
  useEffect(() => {
    if (!clave) return undefined;
    let vigente = true;
    lector
      .current()
      .then((datos) => vigente && setEstado({ clave, datos, error: null }))
      .catch((error) => vigente && setEstado({ clave, datos: undefined, error }));
    return () => {
      vigente = false;
    };
  }, [clave]);
  const deEsta = clave && estado.clave === clave;
  const cambiar = useCallback((datos) => setEstado((e) => ({ ...e, datos })), []);
  return { datos: deEsta ? estado.datos : undefined, error: deEsta ? estado.error : null, cambiar };
}

export default function Expediente() {
  const { cedula } = useParams();
  const { hash } = useLocation();
  const [params] = useSearchParams();
  const desdeRuc = params.get("desdeRuc");
  const { session } = useSession();
  const { profile: miPerfil } = useProfile();
  const { buro } = useBuro();

  const [leido, setLeido] = useState({ cedula: null, datos: null, solicitudes: [], segmentConfig: null });
  const [error, setError] = useState(null);
  const [errorDelAnalisis, setErrorDelAnalisis] = useState(null);

  const cargar = useCallback(async () => {
    const [datos, solicitudes, segmentConfig] = await Promise.all([getExpediente(cedula), getSolicitudesDeLaPersona(cedula), getSegmentConfig()]);
    return { cedula, datos, solicitudes: [...solicitudes].reverse(), segmentConfig };
  }, [cedula]);

  useEffect(() => {
    let vigente = true;
    setError(null);
    setErrorDelAnalisis(null);
    setUltimaCedula(cedula);
    cargar()
      .then((x) => vigente && setLeido(x))
      .catch((err) => vigente && setError(err));
    return () => {
      vigente = false;
    };
  }, [cargar, cedula]);

  const cargando = leido.cedula !== cedula;
  const { datos, solicitudes, segmentConfig } = leido;
  const perfil = cargando ? null : (datos?.perfil ?? null);

  // ---------- la solicitud elegida ----------
  const referencia = useMemo(() => analisisDeReferencia(datos?.analisisPrevios, solicitudes), [datos, solicitudes]);
  const idElegida = elegida(solicitudes, params.get("solicitud"));
  const analisisId = idElegida === REFERENCIA ? (referencia?.id ?? null) : (solicitudes.find((s) => s.id === idElegida)?.analysis_result_id ?? null);
  const detalle = useLectura(cargando || !datos ? null : `${cedula}|${idElegida}|${analisisId}`, async () => {
    const [solicitud, analisis] = await Promise.all([idElegida === REFERENCIA ? null : getSolicitud(idElegida), analisisId ? getAnalisisPorId(analisisId) : null]);
    return { solicitud, analisis };
  });

  // ---------- lo que llega después: cada tarjeta dice lo que le falta ----------
  const estimacion = useLectura(perfil?.id ?? null, () => getIngresoTotalEstimado(perfil.id));
  const equifax = useLectura(!cargando && datos && buro === "equifax" ? cedula : null, () => getUltimaConsultaEquifax(cedula));
  const corte = useLectura("corte", () => loadCorteIess(supabase, CORTE_IESS_CONOCIDO));

  // ---------- la cabecera que queda a la vista ----------
  const [bandaPasada, setBandaPasada] = useState(false);
  const observador = useRef(null);
  const observarBanda = useCallback((nodo) => {
    observador.current?.disconnect();
    if (!nodo) return setBandaPasada(false);
    observador.current = new IntersectionObserver(([e]) => setBandaPasada(!e.isIntersecting && e.boundingClientRect.top < 0));
    observador.current.observe(nodo);
  }, []);

  const pestana = pestanaDeLaDireccion(params.get("tab"), hash);
  const ruta = (cambios) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(cambios)) p.set(k, v);
    return `/personas/${encodeURIComponent(cedula)}?${p}`;
  };
  const irAPestana = (tab) => ruta({ tab });
  const irASolicitud = (id) => ruta({ solicitud: id, tab: PESTANAS.find((p) => p.id === pestana)?.grupo === "solicitud" ? pestana : "resumen" });

  // En un teléfono la tira de pestañas se desliza: la elegida tiene que verse.
  const tira = useRef(null);
  useEffect(() => {
    const t = tira.current;
    const a = t?.querySelector('[aria-current="page"]');
    if (!t || !a || t.scrollWidth <= t.clientWidth) return;
    t.scrollLeft = a.offsetLeft - t.offsetLeft - (t.clientWidth - a.offsetWidth) / 2;
  }, [pestana, cargando]);

  // Se llegó escribiendo un RUC: quien buscó por RUC podría creer que está viendo la actividad del establecimiento.
  const avisoRuc = desdeRuc ? (
    <Aviso tipo="informacion">
      <p className="crediscope-aviso-texto">
        Buscaste el RUC <strong>{desdeRuc}</strong>. Lo que ves es la <strong>persona natural</strong> detrás de ese RUC, cédula {cedula}, no la
        actividad del establecimiento.
      </p>
    </Aviso>
  ) : null;

  if (error) return <AvisoDeError error={error} />;
  if (cargando) return <Cargando />;

  // Una dirección con una identificación imposible (provincia 99, letras) no invita a consultarla: la función la rechazaría.
  const identificacion = clasificarIdentificacion(cedula ?? "");
  if (!datos && !identificacion.consultable)
    return (
      <div className="crediscope-card">
        <h2 style={{ marginTop: 0 }}>Esta identificación no se puede consultar</h2>
        {/* revisar-textos: permitir subtitulo-de-pagina -- estado de error: dice qué pasa y qué hacer */}
        <p style={{ margin: 0 }}>{identificacion.mensaje}</p>
        <p style={{ margin: "14px 0 0" }}>
          <Link className="crediscope-btn crediscope-btn-ghost crediscope-persona-enlace-boton" to="/">
            Buscar otra persona
          </Link>
        </p>
      </div>
    );

  const recargar = async () => setLeido(await cargar());

  // La búsqueda del Inicio abre siempre esta pantalla, también la de alguien que todavía no se consultó: se la consulta acá.
  if (!datos)
    return (
      <div>
        {avisoRuc}
        {errorDelAnalisis ? <AvisoDeError error={errorDelAnalisis} /> : null}
        <div className="crediscope-card">
          <h2 style={{ marginTop: 0 }}>Todavía no hay registro de esta persona</h2>
          {/* revisar-textos: permitir subtitulo-de-pagina -- estado vacío: dice qué hacer */}
          <p style={{ margin: 0 }}>
            La cédula <strong>{cedula}</strong> nunca se consultó, o se la escribió distinto. Si es la correcta, creá una solicitud o consultala para
            analizarla con el crédito de referencia.
          </p>
          <div className="crediscope-persona-acciones" style={{ marginTop: 14 }}>
            {solicitudes.length ? (
              <Link className="crediscope-btn crediscope-persona-enlace-boton" to={`/solicitud/${solicitudes[0].id}`}>
                Ver su solicitud
              </Link>
            ) : (
              <Link className="crediscope-btn crediscope-persona-enlace-boton" to={`/solicitud/nueva?cedula=${encodeURIComponent(cedula)}`}>
                Nueva solicitud
              </Link>
            )}
            <AnalizarSinSolicitud cedula={cedula} alTerminar={recargar} alFallar={setErrorDelAnalisis} />
            <Link className="crediscope-btn crediscope-btn-ghost crediscope-persona-enlace-boton" to="/">
              Buscar otra persona
            </Link>
          </div>
        </div>
      </div>
    );

  const { cabecera } = datos;
  const sp = perfil?.standard_profile ?? null;
  // Lo laboral se lee con los valores de antes; el Perfil recibe el original, para marcar el «sin dato» (v30).
  const perfilLeido = conLosValoresDeAntes(sp);
  const f = perfilLeido?.fuentesIngreso ?? null;
  const nombre = nombreCorto(sp?.identidad?.nombreCompleto) ?? "Sin nombre en la fuente";
  const meta = sp?.metaConsulta ? metaDeLaConsulta(sp.metaConsulta) : null;

  const { solicitud = null, analisis = null } = detalle.datos ?? {};
  const estadoDelAnalisis = analisis?.client_profiles?.estado_por_fuente ?? null;
  const caso = casoDeLaPersona({ solicitud, analisis, estadoDeLaConsulta: estadoDelAnalisis });
  const presentacion = caso && !caso.fallo ? presentacionDeLaRecomendacion(caso.recomendacion, caso.salida) : null;
  // La consulta quedó incompleta y no hay análisis (145): se ve como un estado, no como algo pendiente de un analista.
  const estadoSinScore = ["consulta_incompleta", "revision_manual"].includes(cabecera?.estado) ? cabecera.estado : null;
  const avisoDelAnalisis =
    !analisis || analisis.fallo
      ? null
      : porQueElAnalisisSeMarca(estadoDelAnalisis) || (analisis.veredicto_origen === "modelo" && completitudDeLaConsulta(estadoDelAnalisis) === "parcial" ? porQueEsParcial(estadoDelAnalisis) : null);
  const pasoFallido = solicitud?.pasos?.find((p) => p.estado === "fallido") ?? null;
  const ingresada = sinEmpezar(solicitud);
  // Sólo mientras falta responder: de una ya respondida importa lo que se contestó, no si los datos siguen al día.
  const valioHasta = solicitud && sePuedeResponder(solicitud) ? vigenteHasta(solicitud.resultado) : null;

  const condiciones = new URLSearchParams({ cedula });
  if (solicitud?.monto) {
    condiciones.set("modalidad", solicitud.modalidad);
    condiciones.set("monto", entero(solicitud.monto));
    condiciones.set("plazo", String(solicitud.plazo_meses));
  }

  function alAnotar(fila) {
    detalle.cambiar({ solicitud: fila, analisis });
    setLeido((l) => ({ ...l, solicitudes: l.solicitudes.map((s) => (s.id === fila.id ? { ...s, ...fila } : s)) }));
  }

  const capacidadDeLaSolicitud = solicitud?.resultado?.capacidad ?? null;
  const contenido = {
    resumen: () => (
      <PestanaResumen
        caso={caso}
        solicitud={solicitud}
        analisis={analisis}
        perfil={perfil}
        perfilLeido={perfilLeido}
        cedula={cedula}
        consulta={datos.consultas.find((c) => c.id === analisis?.client_profile_id) ?? null}
        conducta={analisis && equifax.datos && equifax.datos.created_at <= analisis.created_at ? equifax.datos.estructura?.conductaDePago : null}
        estimacion={estimacion.datos}
        falloLaEstimacion={Boolean(estimacion.error)}
        irAPestana={irAPestana}
        alAnotar={alAnotar}
        bloqueo={{ clientId: datos.client.id, auditoria: datos.auditoria, esAdmin: esAdmin(miPerfil), alLevantar: recargar }}
      />
    ),
    capacidad: () =>
      capacidadDeLaSolicitud ? (
        <CapacidadDeLaSolicitud s={solicitud} ultimaConsulta={equifax.datos} />
      ) : (
        <Aviso tipo="informacion" titulo={solicitud ? "Esta solicitud no tiene capacidad de pago" : "La capacidad de pago se mide con un crédito pedido"}>
          <p style={{ margin: "0 0 12px" }}>
            {solicitud?.monto ? "La evaluación no llegó a calcularla." : "Hacen falta un monto y un plazo."} Se puede calcular aparte o con una solicitud Pro o Plus.
          </p>
          <div className="crediscope-persona-acciones">
            <Link className="crediscope-btn crediscope-btn-ghost crediscope-persona-enlace-boton" to={`/capacidad/${encodeURIComponent(cedula)}`}>
              Calcular la capacidad de pago
            </Link>
          </div>
        </Aviso>
      ),
    requisitos: () => <PestanaRequisitos caso={caso} solicitud={solicitud} analisis={analisis} miId={session?.user?.id} alCambiar={alAnotar} />,
    ingresos: () =>
      perfil ? (
        <>
          <EncabezadoIngresos cedula={cedula} perfil={perfilLeido} corteVigente={corte.datos} consultadoEl={formatearFecha(perfil.created_at)} sinIdentidad />
          <PanelDeIngresos perfil={perfilLeido} corteVigente={corte.datos} estimacion={estimacion.datos} falloLaEstimacion={Boolean(estimacion.error)} />
        </>
      ) : (
        <p className="crediscope-muted">Todavía no se consultó la fuente de datos para esta persona.</p>
      ),
    deudas: () => <PestanaDeudas cedula={cedula} buro={buro} equifax={equifax.datos} errorDelBuro={equifax.error} solicitud={solicitud} />,
    perfil: () =>
      sp ? (
        <>
          <SegmentosPerfil standardProfile={sp} segmentConfig={segmentConfig} controlBloqueo={perfil.control_bloqueo} />
          {/* Sólo se nombran las NO MEDIDAS: las que contestaron «no hay nada» no son un hueco. */}
          {meta ? (
            <p className="crediscope-muted">
              {meta.porBloques ? "Consulta antigua, medida por bloques: " : "De las fuentes consultadas: "}
              <strong>{entero(meta.conDatos.length)}</strong> trajeron datos
              {meta.sinDatos.length ? `, ${entero(meta.sinDatos.length)} dijeron que no hay registros de esta persona` : ""}
              {meta.noMedidas.length ? ` y ${entero(meta.noMedidas.length)} no se pudieron medir` : ""}.
              {meta.noMedidas.length ? ` Sin medir: ${fuentesParaElAnalista(meta.noMedidas, meta.porBloques)}.` : ""}
            </p>
          ) : null}
        </>
      ) : (
        <p className="crediscope-muted">Todavía no se consultó la fuente de datos para esta persona.</p>
      ),
    cronologia: () => <PestanaCronologia datos={datos} solicitudes={solicitudes} irASolicitud={irASolicitud} miId={session?.user?.id} miNombre={miPerfil?.full_name} />,
  };
  const deLaSolicitud = PESTANAS.find((p) => p.id === pestana)?.grupo === "solicitud";
  const regreso = listaDeRegreso();

  return (
    <div className="crediscope-persona">
      {avisoRuc}
      <header className="crediscope-persona-cabecera">
        <div className="crediscope-persona-identidad">
          <Link className="crediscope-exp-volver" to={regreso.a}>
            <ArrowLeft size={15} aria-hidden="true" /> {regreso.texto}
          </Link>
          <h2>{nombre}</h2>
          <p>
            <span className="crediscope-num">{cedula}</span>
            {f?.segmento ? <span>{ETIQUETA_SEGMENTO[f.segmento] ?? f.segmento}</span> : null}
            <span>{perfil ? `Consultada ${haceCuanto(perfil.created_at)}` : "Sin consulta"}</span>
            {cabecera?.perfil_origen === "lote" ? <span className="crediscope-sello-lote">De lote</span> : null}
            <EstadoDeCalificacion
              calificacion={estadoDeCalificacion(solicitudes.map(hechosDeLaFila), { tieneAnalisis: datos.analisisPrevios.some((a) => !a.fallo && !a.fallo_tipo) })}
            />
          </p>
          {etiquetaConsultaPosteriorIncompleta(cabecera) ? <p className="crediscope-persona-incompleta">{etiquetaConsultaPosteriorIncompleta(cabecera)}</p> : null}
        </div>
        <div className="crediscope-persona-acciones">
          {idElegida === REFERENCIA ? (
            <AnalizarSinSolicitud cedula={cedula} perfil={perfil} hayAnalisis={Boolean(referencia)} alTerminar={recargar} alFallar={setErrorDelAnalisis} />
          ) : (
            <Link className="crediscope-btn crediscope-btn-ghost crediscope-persona-enlace-boton" to={`/perfil/${encodeURIComponent(cedula)}`}>
              Actualizar el perfil
            </Link>
          )}
          <Link className="crediscope-btn crediscope-persona-enlace-boton" to={`/solicitud/nueva?${condiciones}`}>
            <Plus size={15} aria-hidden="true" />
            Nueva solicitud
          </Link>
        </div>
      </header>

      {errorDelAnalisis ? <AvisoDeError error={errorDelAnalisis} /> : null}
      <SelectorDeSolicitudes solicitudes={solicitudes} referencia={referencia} elegida={idElegida} irA={irASolicitud} />

      <div ref={observarBanda}>
        {caso && !caso.fallo ? <BandaDeRecomendacion caso={caso} /> : null}
        {detalle.error ? <AvisoDeError error={detalle.error} /> : null}
        {estadoSinScore ? <Aviso titulo={ETIQUETA_ESTADO_BANDEJA[estadoSinScore]}>{porQueNoSePuedeAnalizar(perfil?.estado_por_fuente, estadoSinScore === "revision_manual")}</Aviso> : null}
        {avisoDelAnalisis ? <Aviso>{avisoDelAnalisis}</Aviso> : null}
        {/* Quien desistió no sigue: los pasos que faltaban no corren más, aunque la solicitud quede sin terminar. */}
        {(solicitud?.estado === "en_evaluacion" && !yaNoSigue(solicitud)) || pasoFallido ? (
          <Aviso
            tipo={pasoFallido ? "peligro" : "informacion"}
            titulo={pasoFallido ? "La evaluación no se completó" : ingresada ? "La solicitud está ingresada" : "La solicitud está en análisis"}
          >
            <p style={{ margin: 0 }}>
              {pasoFallido?.detalle ? `${pasoFallido.detalle} ` : ""}
              {ingresada ? `El análisis todavía no empezó${solicitud.origen === "api" ? ": espera su turno en la cola" : ""}. ` : ""}
              <Link to={`/solicitud/${solicitud.id}`}>{pasoFallido ? "Ver la evaluación y reintentar" : ingresada ? "Abrir la solicitud" : "Ver cómo va"}</Link>
            </p>
          </Aviso>
        ) : null}
        {estaVencida(valioHasta) ? (
          <Aviso titulo={`La calificación venció el ${formatearFecha(valioHasta)}`}>
            <p style={{ margin: 0 }}>
              Se hizo con los datos consultados el {formatearFecha(solicitud.resultado.perfil.perfilDel)}. <Link to={`/solicitud/nueva?${condiciones}`}>Creá una solicitud nueva</Link> para usar los de hoy.
            </p>
          </Aviso>
        ) : null}
        {detalle.datos && !caso && !solicitud && !estadoSinScore ? (
          <Aviso tipo="informacion" titulo="Esta persona todavía no tiene un análisis">
            <p style={{ margin: 0 }}>Creá una solicitud con el monto y el plazo, o analizala con el crédito de referencia.</p>
          </Aviso>
        ) : null}
      </div>

      {/* La recomendación no se pierde al bajar: queda en una línea sobre las pestañas. */}
      <div className="crediscope-persona-fija">
        {bandaPasada ? (
          <p className="crediscope-persona-linea">
            <strong>{nombre}</strong>
            {presentacion ? <strong style={{ color: presentacion.color }}>{presentacion.nombre}</strong> : null}
            {caso?.pedido ? <span>{`${moneda(caso.pedido.monto)} a ${plural(Number(caso.pedido.plazoMeses), "mes", "meses")}`}</span> : null}
            {caso && !caso.fallo && caso.score !== null ? <span>Score {entero(caso.score)}</span> : null}
          </p>
        ) : null}
        <nav className="crediscope-persona-pestanas" ref={tira} aria-label="Secciones">
          {[
            ["solicitud", solicitud ? "De esta solicitud" : "Del análisis"],
            ["persona", "De la persona"],
          ].map(([grupo, titulo]) => (
            <div key={grupo} role="group" aria-label={titulo}>
              <small>{titulo}</small>
              <div>
                {PESTANAS.filter((p) => p.grupo === grupo).map((p) => (
                  <Link key={p.id} to={irAPestana(p.id)} className={`crediscope-tab${p.id === pestana ? " crediscope-tab-active" : ""}`} aria-current={p.id === pestana ? "page" : undefined}>
                    {p.texto}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {deLaSolicitud && !detalle.datos ? detalle.error ? null : <Cargando /> : contenido[pestana]()}
    </div>
  );
}
