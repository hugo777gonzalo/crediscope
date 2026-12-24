import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import {
  completitudDeLaConsulta,
  metaDeLaConsulta,
  porQueElAnalisisSeMarca,
  porQueEsParcial,
  porQueNoSePuedeAnalizar,
  recomendacionDeLaEntrega,
  FUENTES,
} from "../../supabase/functions/_shared/calidad-de-la-consulta.ts";
import { clasificarIdentificacion } from "../../supabase/functions/_shared/identificacion.ts";
import {
  ArrowLeft,
  IdCard,
  Wallet,
  Sparkles,
  ClipboardList,
  History,
  Eye,
  FileSearch,
} from "lucide-react";
import { getExpediente, getSegmentConfig } from "../lib/api.js";
import { useSession } from "../lib/useSession.js";
import { useProfile } from "../lib/useProfile.js";
import { setUltimaCedula } from "../lib/ultimaCedula.js";
import { nombreCorto } from "../lib/perfilClienteCampos.js";
import {
  ETIQUETA_SEGMENTO,
  ETIQUETA_ESTADO,
  ETIQUETA_SENAL,
  DOCUMENTOS_DE_CONFIRMACION,
  quienDeclara,
  formatMoneda,
  textoIngresoReportado,
} from "../lib/fuentesIngresoConsolidado.js";
import { mesLegible } from "../lib/ingresosCampos.js";
import { formatearFechaHora, haceCuanto } from "../lib/fechas.js";
import { ETIQUETA_FALLO } from "../lib/consumoLlm.js";
import { COLOR_DEL_HISTORIAL_DE_LAS_REGLAS, COLOR_DEL_NIVEL } from "../components/IndicadoresAnalisis.jsx";
import { etiquetaDeLaSalida } from "../components/RecomendacionBadge.jsx";
import { NOMBRE_DEL_NIVEL_DE_RIESGO, partesDeLaCelda } from "../../supabase/functions/_shared/textos-de-la-salida.ts";
import { colorScore, colorRecomendacion, textoRecomendacion, ETIQUETA_ESTADO_BANDEJA, COLOR_ESTADO_BANDEJA, etiquetaConsultaPosteriorIncompleta } from "../lib/bandeja.js";
import { rutaDeRegreso } from "../lib/regresoBandeja.js";
import SegmentosPerfil from "../components/SegmentosPerfil.jsx";
import AnalisisResultado from "../components/AnalisisResultado.jsx";
import ListaControlPanel from "../components/ListaControlPanel.jsx";
import Aviso from "../components/ui/Aviso.jsx";
import AvisoDeError from "../components/ui/AvisoDeError.jsx";
import { entero, plural, segundos, humanizarTexto } from "../lib/formatos.js";
import { conLosValoresDeAntes } from "../../supabase/functions/_shared/campos-sin-dato.ts";

// El expediente: todo lo que se sabe de una persona, en una pantalla.
//
// Tiene URL propia (/solicitudes/:cedula) y no es una ventana emergente:
// se puede pegar en un chat, abrir tres en pestañas y recargar sin
// perderlo. Recargar importa -- era justo el 404 que aparecía al volver
// al día siguiente.
//
// El orden de las secciones no es arbitrario: va de lo que decide a lo
// que respalda. Resumen (¿hay que preocuparse?), ingreso (¿con qué
// paga?), perfil (¿qué más se sabe?), dictamen (¿qué dijo el modelo?),
// línea de tiempo (¿qué pasó con este caso?) y auditoría (¿quién vio
// esto?). Un analista apurado lee las dos primeras y cierra; uno que
// tiene que sustentar una negación baja hasta el final.
//
// Crece por secciones: cuando exista la solicitud, capacidad de pago y
// decisión entran como dos secciones más y ninguna de las de acá cambia.

const SECCIONES = [
  { id: "resumen", texto: "Resumen", Icono: ClipboardList },
  { id: "ingresos", texto: "Fuentes de Ingreso", Icono: Wallet },
  { id: "perfil", texto: "Perfil de la Persona", Icono: IdCard },
  { id: "analisis", texto: "Análisis con IA", Icono: Sparkles },
  { id: "tiempo", texto: "Línea de tiempo", Icono: History },
  { id: "auditoria", texto: "Auditoría", Icono: Eye },
];

// Cada acción que queda en el registro, dicha como la entiende quien lo lee.
// Faltaba "expediente.vista" y la tabla mostraba el código tal cual. Volvió a
// pasar con las de Equifax, Aval y la solicitud (2026-10-18: la descarga del
// PDF salía como «exportacion.reporte_equifax»): una acción nueva que se
// registra con la persona lleva su nombre acá. Una que igual falte se rotula
// «Otra acción» con el código en la ayuda, nunca el código a la vista.
const ETIQUETA_ACCION = {
  "client.structure": "Consulta a la fuente de datos",
  "client.analyze": "Análisis con IA",
  "client.view": "Consulta del perfil",
  "lote.consulta": "Consulta dentro de una corrida por lote",
  "lote.reutiliza": "Perfil reutilizado por una corrida por lote",
  "expediente.vista": "Abrió el expediente",
  "exportacion.solicitudes": "Exportó solicitudes a un archivo",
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
  "perfil.borrado": "Borró un perfil",
};

export default function Expediente() {
  const { cedula } = useParams();
  const [params] = useSearchParams();
  const desdeRuc = params.get("desdeRuc");
  const { session } = useSession();
  const { profile: miPerfil } = useProfile();

  const [datos, setDatos] = useState(null);
  const [segmentConfig, setSegmentConfig] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [seccionActiva, setSeccionActiva] = useState("resumen");

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError(null);
    Promise.all([getExpediente(cedula), getSegmentConfig()])
      .then(([exp, segmentos]) => {
        if (!vigente) return;
        setDatos(exp);
        setSegmentConfig(segmentos);
      })
      .catch((err) => vigente && setError(err.message))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [cedula]);

  useEffect(() => {
    setUltimaCedula(cedula);
  }, [cedula]);

  // Cuál sección se está mirando, para marcarla en la navegación. Con
  // seis secciones y el perfil ocupando pantallas enteras, sin esto uno
  // pierde de vista dónde está parado.
  const observarSeccion = useCallback((nodo) => {
    if (!nodo) return undefined;
    const obs = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (e.isIntersecting) setSeccionActiva(e.target.id);
        }
      },
      // El margen inferior negativo hace que una sección cuente como
      // "activa" recién cuando llega al tercio superior: si no, la de
      // abajo se marca apenas asoma.
      { rootMargin: "0px 0px -66% 0px", threshold: 0 },
    );
    obs.observe(nodo);
    return () => obs.disconnect();
  }, []);

  const hitos = useMemo(() => construirLineaDeTiempo(datos), [datos]);

  // Se llegó escribiendo un RUC. Decirlo no es un detalle: quien buscó por RUC
  // podría creer que está viendo la actividad del establecimiento, y está viendo
  // a la persona.
  const avisoRuc = desdeRuc ? (
    <Aviso tipo="informacion">
      <p className="crediscope-aviso-texto">
        Buscaste el RUC <strong>{desdeRuc}</strong>. Lo que ves es la <strong>persona natural</strong> detrás de ese RUC,
        cédula {cedula} — no la actividad del establecimiento.
      </p>
    </Aviso>
  ) : null;

  if (cargando) return <p className="crediscope-muted">Cargando el expediente...</p>;

  if (error)
    return (
      <AvisoDeError error={error} />
    );

  // La búsqueda del Inicio abre siempre el expediente, también el de una persona
  // que todavía no se consultó: acá se la consulta, en vez de quedar sin salida.
  // Una dirección con una identificación imposible (provincia 99, letras) no
  // invita a consultarla: la función la rechazaría. Se dice lo mismo que en el
  // Inicio (QA del 2026-11-05).
  const identificacion = clasificarIdentificacion(cedula ?? "");
  if (!datos && !identificacion.consultable)
    return (
      <div className="crediscope-card">
        <h2 style={{ marginTop: 0 }}>Esta identificación no se puede consultar</h2>
        {/* revisar-textos: permitir subtitulo-de-pagina -- estado de error: dice qué pasa y qué hacer */}
        <p style={{ margin: 0 }}>{identificacion.mensaje}</p>
        <p style={{ margin: "14px 0 0" }}>
          <Link className="crediscope-btn crediscope-btn-ghost" to="/">
            Buscar otra persona
          </Link>
        </p>
      </div>
    );

  if (!datos)
    return (
      <div>
        {avisoRuc}
        <div className="crediscope-card">
          <h2 style={{ marginTop: 0 }}>Todavía no hay registro de esta persona</h2>
          {/* revisar-textos: permitir subtitulo-de-pagina -- estado vacío: dice qué hacer */}
          <p style={{ margin: 0 }}>
            La cédula <strong>{cedula}</strong> nunca se consultó, o se la escribió distinto. Si es la correcta, consultá su perfil y
            el expediente se arma con lo que conteste la fuente.
          </p>
          <p style={{ margin: "14px 0 0", display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link className="crediscope-btn" to={`/perfil/${encodeURIComponent(cedula)}`}>
              Consultar el perfil
            </Link>
            <Link className="crediscope-btn crediscope-btn-ghost" to="/">
              Buscar otra persona
            </Link>
          </p>
        </div>
      </div>
    );

  const { cabecera, perfil, analisis, consultas, analisisPrevios, auditoria } = datos;
  const sp = perfil?.standard_profile ?? null;
  // Lo laboral se lee con los valores de antes: un campo sin dato (v30) no cambia el resumen del expediente.
  // La tarjeta del perfil (SegmentosPerfil) sí recibe el perfil tal cual, para marcar el «sin dato».
  const spLeido = conLosValoresDeAntes(sp);
  const f = spLeido?.fuentesIngreso ?? null;
  const hallazgos = perfil?.control_bloqueo?.hallazgos ?? [];
  const nombre = nombreCorto(sp?.identidad?.nombreCompleto) ?? "Sin nombre en la fuente";
  // Entiende las dos épocas: los perfiles anteriores a estructura-v3
  // cuentan bloques (nueve) y los nuevos, fuentes (52). Leer sólo la
  // forma nueva mostraría "respondió 0" en los 3.059 perfiles viejos.
  const meta = sp?.metaConsulta ? metaDeLaConsulta(sp.metaConsulta) : null;

  // La consulta quedó incompleta y no hay análisis (145): se ve como un estado,
  // no como un "Sin dictamen" que parece pendiente de un analista.
  const estadoSinScore = ["consulta_incompleta", "revision_manual"].includes(cabecera?.estado) ? cabecera.estado : null;
  // La recomendación que se entrega, con la regla de la consulta parcial: lo guardado no se toca.
  const estadoDelAnalisis = consultas?.find((c) => c.id === analisis?.client_profile_id)?.estado_por_fuente ?? null;
  const recomendacionEntregada = analisis
    ? recomendacionDeLaEntrega(analisis.recomendacion, completitudDeLaConsulta(estadoDelAnalisis))
    : null;
  // Las seis salidas (marco-v37); un análisis anterior sigue con su recomendación.
  const salida = analisis?.fallo ? null : etiquetaDeLaSalida(analisis?.salida);
  const nivelDeRiesgo = NOMBRE_DEL_NIVEL_DE_RIESGO[analisis?.veredicto_riesgo] ?? null;
  const historialDeLasReglas = partesDeLaCelda(analisis?.veredicto_celda).historial;
  const avisoDelAnalisis = !analisis || analisis.fallo
    ? null
    : porQueElAnalisisSeMarca(estadoDelAnalisis) || (completitudDeLaConsulta(estadoDelAnalisis) === "parcial" ? porQueEsParcial(estadoDelAnalisis) : null);

  return (
    <div>
      {avisoRuc}
      <div className="crediscope-exp-cabecera">
        <div className="crediscope-exp-migas">
          <Link className="crediscope-exp-volver" to={rutaDeRegreso()}>
            <ArrowLeft size={16} /> Volver a la bandeja
          </Link>
          {/* Son acciones y se llaman con un verbo: con el nombre de las
              secciones ("Perfil del Cliente", "Análisis con IA") decían lo
              mismo que dos opciones del menú de al lado y parecían un
              atajo a ellas. Acá se actualiza el perfil o se corre el
              análisis; leerlos está abajo. */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link className="crediscope-btn crediscope-btn-ghost" to={`/perfil/${cedula}`}>
              {perfil ? "Actualizar el perfil" : "Consultar el perfil"}
            </Link>
            <Link className="crediscope-btn" to={`/analisis/${cedula}`}>
              <Sparkles size={15} style={{ marginRight: 7, verticalAlign: "-3px" }} aria-hidden="true" />
              {analisis ? "Volver a analizar" : "Correr el análisis"}
            </Link>
          </div>
        </div>

        <div className="crediscope-exp-identidad">
          <h2>{nombre}</h2>
          <span className="crediscope-exp-cedula">{cedula}</span>
          {cabecera?.perfil_origen === "lote" ? <span className="crediscope-sello-lote">De lote</span> : null}
          {etiquetaConsultaPosteriorIncompleta(cabecera) ? (
            <span className="crediscope-celda-sub" style={{ color: "var(--warn)" }}>{etiquetaConsultaPosteriorIncompleta(cabecera)}</span>
          ) : null}
        </div>

        {/* Los sellos contestan en dos segundos si hay que preocuparse.
            El color aparece solo cuando el valor lo amerita: si todo se
            pinta, nada resalta. */}
        <div className="crediscope-sellos">
          <Sello etiqueta="Score" valor={analisis && !analisis.fallo ? analisis.crediscope_score : "—"} color={analisis && !analisis.fallo ? colorScore(analisis.crediscope_score) : null} />
          <Sello
            etiqueta="Recomendación"
            valor={estadoSinScore ? ETIQUETA_ESTADO_BANDEJA[estadoSinScore] : (salida?.texto ?? textoRecomendacion(recomendacionEntregada) ?? "Sin dictamen")}
            color={estadoSinScore ? COLOR_ESTADO_BANDEJA[estadoSinScore] : salida ? salida.color : recomendacionEntregada ? colorRecomendacion(recomendacionEntregada) : null}
          />
          <Sello etiqueta="Segmento" valor={f?.segmento ? (ETIQUETA_SEGMENTO[f.segmento] ?? f.segmento) : "Sin clasificar"} />
          <Sello etiqueta="Ingreso reportado al IESS" valor={textoIngresoReportado(f?.pisoIngresoMensualReportado, f?.corteIessUsado)} />
          <Sello
            etiqueta="Listas de control"
            valor={hallazgos.length ? `${hallazgos.length} hallazgo${hallazgos.length > 1 ? "s" : ""}` : "Sin hallazgos"}
            color={hallazgos.some((h) => h.bloqueante) ? "var(--bad)" : hallazgos.length ? "var(--warn)" : "var(--good)"}
          />
          <Sello etiqueta="Última consulta" valor={haceCuanto(perfil?.created_at)} />
        </div>
        {estadoSinScore ? (
          <Aviso titulo={ETIQUETA_ESTADO_BANDEJA[estadoSinScore]}>
            {porQueNoSePuedeAnalizar(perfil?.estado_por_fuente, estadoSinScore === "revision_manual")}
          </Aviso>
        ) : null}
        {avisoDelAnalisis ? <Aviso>{avisoDelAnalisis}</Aviso> : null}
      </div>

      <div className="crediscope-exp-grid">
        <nav className="crediscope-exp-nav">
          {SECCIONES.map(({ id, texto, Icono }) => (
            <a key={id} href={`#${id}`} className={seccionActiva === id ? "crediscope-exp-nav-activo" : ""}>
              <Icono size={15} />
              <span>{texto}</span>
              {id === "tiempo" ? <span className="crediscope-exp-nav-cuenta">{hitos.length}</span> : null}
              {id === "auditoria" ? <span className="crediscope-exp-nav-cuenta">{auditoria.length}</span> : null}
            </a>
          ))}
        </nav>

        <div>
          {/* ---------- RESUMEN ---------- */}
          <section id="resumen" className="crediscope-exp-seccion" ref={observarSeccion}>
            <h3 className="crediscope-exp-titulo">Lo que decide este caso</h3>

            <div className="crediscope-veredictos">
              <Veredicto
                rot="Nivel de riesgo"
                valor={nivelDeRiesgo ?? (analisis?.indicador_riesgo ? capitalizar(analisis.indicador_riesgo) : "Sin evaluar")}
                pie={nivelDeRiesgo ? "Según las reglas de la institución" : analisis ? "Según el Análisis con IA" : "todavía no se corrió el análisis"}
                titulo={analisis?.rules_version ? `Criterio usado: ${analisis.rules_version}` : undefined}
                color={nivelDeRiesgo ? COLOR_DEL_NIVEL[analisis.veredicto_riesgo] : analisis?.indicador_riesgo ? colorRiesgo(analisis.indicador_riesgo) : null}
              />
              <Veredicto
                rot="Historial crediticio"
                valor={historialDeLasReglas ?? (analisis?.indicador_historial ? capitalizar(analisis.indicador_historial) : "Sin evaluar")}
                pie="Según bancos, cooperativas y BIESS"
                color={historialDeLasReglas ? COLOR_DEL_HISTORIAL_DE_LAS_REGLAS[historialDeLasReglas] : analisis?.indicador_historial ? colorHistorial(analisis.indicador_historial) : null}
              />
              <Veredicto
                rot="Evidencia del ingreso"
                valor={f?.estadoSegmento ? (ETIQUETA_ESTADO[f.estadoSegmento] ?? f.estadoSegmento) : "—"}
                pie={f?.corteIessUsado ? `Información IESS: ${mesLegible(f.corteIessUsado)}` : null}
                color={f?.estadoSegmento === "confirmada" ? "var(--good)" : f?.estadoSegmento === "provisional" ? "var(--warn)" : null}
              />
              <Veredicto
                rot="Empleos vigentes"
                valor={(spLeido?.laboral?.empleosActuales?.length ?? (spLeido?.laboral?.empleoActual ? 1 : 0)) || "Ninguno"}
                pie={spLeido?.laboral?.antiguedadEmpleoActualMeses ? `${plural(spLeido.laboral.antiguedadEmpleoActualMeses, "mes", "meses")} de antigüedad` : null}
              />
              <Veredicto rot="Veces consultada" valor={consultas.length} pie={plural(analisisPrevios.length, "análisis hecho", "análisis hechos")} />
            </div>

            {/* Qué se pudo medir y qué no. No es información de la
                persona: es si el expediente está completo -- y decidir
                sobre un expediente con dos secciones sin medir, sin
                saberlo, es distinto de decidir sobre uno completo.
                Se listan sólo las NO MEDIDAS: las que contestaron "no
                hay nada" no son un hueco, y nombrarlas al lado de las
                caídas es volver a mezclar las dos cosas que esta
                pantalla tiene que distinguir.
                Los perfiles viejos cuentan bloques y se dice, porque
                "9 de 9" y "18 de 52" no son la misma medida. */}
            {meta ? (
              <p className="crediscope-muted" style={{ marginTop: 0 }}>
                {meta.porBloques ? "Consulta antigua, medida por bloques: " : "De las fuentes consultadas: "}
                <strong>{entero(meta.conDatos.length)}</strong> trajeron datos
                {meta.sinDatos.length ? `, ${entero(meta.sinDatos.length)} dijeron que no hay registros de esta persona` : ""}
                {meta.noMedidas.length ? ` y ${entero(meta.noMedidas.length)} no se pudieron medir` : ""}.
                {meta.noMedidas.length ? ` Sin medir: ${fuentesParaElAnalista(meta.noMedidas, meta.porBloques)}.` : ""}
              </p>
            ) : null}

            <ListaControlPanel controlBloqueo={perfil?.control_bloqueo} />

            {/* El hueco, dicho. Es lo primero que va a ocupar este lugar
                cuando exista la solicitud. */}
            {/* Hasta el 2026-11-05 decía que la capacidad no se podía calcular porque
                el monto y el plazo «no se registran»: era de antes de la solicitud
                (17/10), y quien seguía la pantalla al pie de la letra se quedaba ahí. */}
            <div className="crediscope-pendiente" style={{ marginTop: 12 }}>
              <p>
                <strong>Capacidad de pago:</strong> se calcula con el monto y el plazo del crédito pedido.
              </p>
              <p style={{ margin: "8px 0 0", display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Link className="crediscope-btn crediscope-btn-ghost" to={`/capacidad/${encodeURIComponent(cedula)}`}>
                  Calcular la capacidad de pago
                </Link>
                <Link className="crediscope-btn crediscope-btn-ghost" to={`/solicitud/nueva?cedula=${encodeURIComponent(cedula)}`}>
                  Nueva solicitud
                </Link>
              </p>
            </div>
          </section>

          {/* ---------- FUENTES DE INGRESO ---------- */}
          <section id="ingresos" className="crediscope-exp-seccion" ref={observarSeccion} style={{ marginTop: 28 }}>
            <h3 className="crediscope-exp-titulo">Con qué paga</h3>
            <SeccionIngresos f={f} laboral={spLeido?.laboral} />
          </section>

          {/* ---------- PERFIL ---------- */}
          <section id="perfil" className="crediscope-exp-seccion" ref={observarSeccion} style={{ marginTop: 28 }}>
            <h3 className="crediscope-exp-titulo">Todo lo recopilado</h3>
            {sp ? (
              // Plegado: ciento veinticinco campos planos esconden lo
              // importante adentro de lo irrelevante.
              <SegmentosPerfil standardProfile={sp} segmentConfig={segmentConfig} controlBloqueo={perfil?.control_bloqueo} collapsible mostrarAviso={false} />
            ) : (
              <p className="crediscope-muted">Todavía no se consultó la fuente de datos para esta persona.</p>
            )}
          </section>

          {/* ---------- ANÁLISIS ---------- */}
          <section id="analisis" className="crediscope-exp-seccion" ref={observarSeccion} style={{ marginTop: 28 }}>
            <h3 className="crediscope-exp-titulo">Qué dijo el modelo</h3>
            {analisis ? (
              <AnalisisResultado result={analisis} ocultarListaControl perfil={perfil} cedula={cedula} />
            ) : (
              <div className="crediscope-card">
                <p className="crediscope-muted" style={{ margin: 0 }}>
                  Esta persona todavía no tiene un Análisis con IA. Se corre desde{" "}
                  <Link to={`/analisis/${cedula}`}>Análisis con IA</Link>.
                </p>
              </div>
            )}
          </section>

          {/* ---------- LÍNEA DE TIEMPO ---------- */}
          <section id="tiempo" className="crediscope-exp-seccion" ref={observarSeccion} style={{ marginTop: 28 }}>
            <h3 className="crediscope-exp-titulo">Qué pasó con este caso</h3>
            <div className="crediscope-card">
              <div className="crediscope-tiempo">
                {/* El hito vacío del final no es un adorno: deja a la
                    vista que nadie registró nunca qué se decidió, que es
                    el dato que el módulo de retroalimentación está
                    esperando desde que se construyó. */}
                <div className="crediscope-hito crediscope-hito-pendiente">
                  <div className="crediscope-hito-cuando">Pendiente</div>
                  <p className="crediscope-hito-que" style={{ color: "var(--text-muted)" }}>
                    Decisión
                  </p>
                  <p className="crediscope-hito-quien">Nadie registró qué se resolvió con esta persona.</p>
                </div>

                {hitos.map((h) => (
                  <div key={h.clave} className="crediscope-hito">
                    <div className="crediscope-hito-cuando">{formatearFechaHora(h.cuando)}</div>
                    <p className="crediscope-hito-que" style={h.color ? { color: h.color } : undefined}>
                      {h.que}
                    </p>
                    {h.quien ? <p className="crediscope-hito-quien">{h.quien}</p> : null}
                    {h.enlace ? (
                      <div className="crediscope-hito-acciones">
                        <Link className="crediscope-btn crediscope-btn-ghost" style={{ padding: "3px 10px", fontSize: 13 }} to={h.enlace}>
                          <FileSearch size={13} style={{ marginRight: 5, verticalAlign: "-2px" }} />
                          Ver cómo quedó ese día
                        </Link>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ---------- AUDITORÍA ---------- */}
          <section id="auditoria" className="crediscope-exp-seccion" ref={observarSeccion} style={{ marginTop: 28 }}>
            <h3 className="crediscope-exp-titulo">Quién vio esta información</h3>
            <div className="crediscope-card">
              <p className="crediscope-muted" style={{ marginTop: 0 }}>
                Cada acceso queda registrado.
              </p>
              {auditoria.length === 0 ? (
                <p className="crediscope-muted" style={{ margin: 0 }}>Sin registros.</p>
              ) : (
                <table className="crediscope-table">
                  <thead>
                    <tr>
                      <th>Cuándo</th>
                      <th>Qué</th>
                      <th>Quién</th>
                      <th>Detalle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditoria.map((a) => (
                      <tr key={a.id}>
                        <td className="crediscope-num">{formatearFechaHora(a.created_at)}</td>
                        <td title={ETIQUETA_ACCION[a.action] ? undefined : a.action}>{ETIQUETA_ACCION[a.action] ?? "Otra acción"}</td>
                        <td>{quienEs(a.actor, session?.user?.id, miPerfil?.nombre_corto)}</td>
                        <td className="crediscope-muted">{detalleAuditoria(a.meta)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* Limitación real, dicha donde se nota. */}
              <div className="crediscope-pendiente" style={{ marginTop: 14 }}>
                <p>
                  <strong>Los demás usuarios salen como «Otro usuario».</strong> Cada usuario sólo puede leer su propia ficha, por
                  eso acá no se puede nombrar a los demás.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

// ---------- piezas ----------

function Sello({ etiqueta, valor, color }) {
  return (
    <div className="crediscope-sello">
      <span className="crediscope-sello-etiqueta">{etiqueta}</span>
      <span className="crediscope-sello-valor" style={color ? { color } : undefined}>
        {valor}
      </span>
    </div>
  );
}

function Veredicto({ rot, valor, pie, color, titulo }) {
  return (
    <div className="crediscope-veredicto" style={color ? { borderTopColor: color } : undefined} title={titulo}>
      <p className="crediscope-veredicto-rot">{rot}</p>
      <p className="crediscope-veredicto-valor" style={color ? { color } : undefined}>
        {valor}
      </p>
      {pie ? <p className="crediscope-veredicto-pie">{pie}</p> : null}
    </div>
  );
}

function SeccionIngresos({ f, laboral }) {
  if (!f?.segmento)
    return (
      <div className="crediscope-card">
        <p className="crediscope-muted" style={{ margin: 0 }}>Sin clasificación de fuentes de ingreso para esta persona.</p>
      </div>
    );

  const fuentes = f.fuentes ?? [];
  const empleos = laboral?.empleosActuales ?? (laboral?.empleoActual ? [laboral.empleoActual] : []);

  return (
    <div className="crediscope-card">
      <div className="crediscope-pares" style={{ marginBottom: 14 }}>
        <Par etiqueta="Segmento" valor={ETIQUETA_SEGMENTO[f.segmento] ?? f.segmento} />
        <Par etiqueta="Clasificación" valor={ETIQUETA_ESTADO[f.estadoSegmento] ?? f.estadoSegmento} />
        <Par etiqueta="Ingreso reportado al IESS" valor={textoIngresoReportado(f.pisoIngresoMensualReportado, f.corteIessUsado)} />
        <Par etiqueta="Información IESS" valor={mesLegible(f.corteIessUsado)} />
        <Par
          etiqueta="Información actual en el IESS"
          valor={f.apareceEnUltimoCorte === null || f.apareceEnUltimoCorte === undefined ? "—" : f.apareceEnUltimoCorte ? "Sí" : "No"}
        />
        <Par etiqueta="Empleadores activos (24m)" valor={laboral?.numeroEmpleadoresUltimos24Meses ?? "—"} />
      </div>

      {/* Por qué quedó en ese segmento. Sin esto, discutir una
          clasificación con el área de crédito es discutir contra una
          caja negra. */}
      {f.motivoSegmento ? (
        <p style={{ margin: "0 0 14px", fontSize: 14 }}>
          <span className="crediscope-muted">Por qué: </span>
          {humanizarTexto(f.motivoSegmento)}
        </p>
      ) : null}

      {f.corteDesactualizado ? (
        <p style={{ color: "var(--warn)", fontSize: 14, margin: "0 0 14px" }}>
          La información IESS que usó esta clasificación es anterior a la más reciente de la cartera.
        </p>
      ) : null}

      {empleos.length > 0 ? (
        <>
          <h4 style={{ fontSize: 14, margin: "0 0 6px" }}>Empleos vigentes</h4>
          <table className="crediscope-table" style={{ marginBottom: 14 }}>
            <thead>
              <tr>
                <th>Empleador</th>
                <th>Cargo</th>
                <th className="crediscope-cifra">Salario aproximado</th>
              </tr>
            </thead>
            <tbody>
              {empleos.map((e, i) => (
                <tr key={i}>
                  <td className="crediscope-celda-fuerte">{e.empleador ?? "—"}</td>
                  <td>{e.cargo ?? "—"}</td>
                  <td className="crediscope-cifra">
                    {e.salarioAprox ? formatMoneda(e.salarioAprox) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      {fuentes.length > 0 ? (
        <>
          <h4 style={{ fontSize: 14, margin: "0 0 6px" }}>Fuentes detectadas</h4>
          <table className="crediscope-table" style={{ marginBottom: 14 }}>
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Origen</th>
                <th>Declarado por</th>
                <th className="crediscope-cifra">Monto reportado</th>
                <th>Vigente</th>
              </tr>
            </thead>
            <tbody>
              {fuentes.map((fu, i) => (
                <tr key={i}>
                  <td>
                    <span className="crediscope-celda-fuerte">{capitalizar(fu.tipo)}</span>
                    {fu.detalle ? <span className="crediscope-celda-sub">{humanizarTexto(fu.detalle)}</span> : null}
                  </td>
                  <td>{fu.empleador ?? "—"}</td>
                  <td>{quienDeclara(fu, { laboral })}</td>
                  <td className="crediscope-cifra">
                    {fu.montoMensualReportado ? formatMoneda(fu.montoMensualReportado) : "—"}
                  </td>
                  <td style={{ color: fu.vigenteAlCorte ? "var(--good)" : "var(--text-muted)" }}>{fu.vigenteAlCorte ? "Sí" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      {(f.senalesDeEscala ?? []).length > 0 ? (
        <>
          <h4 style={{ fontSize: 14, margin: "0 0 6px" }}>Tamaño del negocio</h4>
          <ul className="crediscope-list" style={{ fontSize: 14, marginBottom: 14 }}>
            {f.senalesDeEscala.map((s, i) => (
              <li key={i}>
                <strong>{ETIQUETA_SENAL[s.senal] ?? s.senal}</strong>
                {s.valor !== null && s.valor !== undefined ? `: ${s.valor}` : ""} — {humanizarTexto(s.detalle)}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {(f.paraConfirmar ?? []).length > 0 ? (
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
          <h4 style={{ fontSize: 14, margin: "0 0 6px" }}>{DOCUMENTOS_DE_CONFIRMACION}</h4>
          <ul className="crediscope-list" style={{ fontSize: 14, margin: 0 }}>
            {f.paraConfirmar.map((p, i) => (
              <li key={i}>{humanizarTexto(p)}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

// Las fuentes que no se pudieron medir, en palabras del analista: el tema de cada
// una (`FUENTES`), sin repetir, y las secundarias contadas. Hasta el 2026-11-05 se
// listaban con el nombre de Proveedor_Info_1 («trabajoHistoricosMecanizado»,
// «telefonos»): 44 nombres internos en la tarjeta principal. Una consulta vieja,
// medida por bloques, no tiene esos nombres y se deja como estaba.
function fuentesParaElAnalista(fuentes, porBloques) {
  if (porBloques) return fuentes.join(", ");
  const temas = [...new Set(fuentes.map((f) => FUENTES[f]?.tema).filter(Boolean))];
  const secundarias = fuentes.filter((f) => !FUENTES[f]?.tema).length;
  const partes = secundarias ? [...temas, plural(secundarias, "fuente secundaria", "fuentes secundarias")] : temas;
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}` : partes[0];
}

function Par({ etiqueta, valor }) {
  return (
    <div className="crediscope-par">
      <span className="crediscope-par-etiqueta">{etiqueta}</span>
      <span className="crediscope-par-valor">{valor}</span>
    </div>
  );
}

// ---------- datos ----------

// La línea de tiempo se arma con las consultas y los análisis, no con
// el registro de auditoría. Los dos guardan lo mismo -- cada consulta
// deja también su fila de auditoría -- y mezclarlos duplicaba cada
// evento. La auditoría tiene su propia sección y contesta otra
// pregunta: quién accedió, no qué pasó.
function construirLineaDeTiempo(datos) {
  if (!datos) return [];

  const deConsultas = (datos.consultas ?? []).map((c) => ({
    clave: `perfil-${c.id}`,
    cuando: c.created_at,
    que: c.origen === "lote" ? "Consulta dentro de una corrida por lote" : "Consulta a la fuente de datos",
    quien: [
      c.structure_version,
      c.fuente_segmento ? `${ETIQUETA_SEGMENTO[c.fuente_segmento] ?? c.fuente_segmento}` : null,
      c.fuente_piso_ingreso ? `ingreso reportado al IESS ${textoIngresoReportado(c.fuente_piso_ingreso, c.fuente_corte)}` : null,
      c.duracion_ms ? segundos(c.duracion_ms) : null,
    ]
      .filter(Boolean)
      .join(" · "),
    enlace: `/historial/perfil/${c.id}`,
  }));

  const estadoPorPerfil = new Map((datos.consultas ?? []).map((c) => [c.id, c.estado_por_fuente]));
  const deAnalisis = (datos.analisisPrevios ?? []).map((a) => ({
    clave: `analisis-${a.id}`,
    cuando: a.created_at,
    que: a.fallo_tipo ? "Análisis con IA — no se completó" : "Análisis con IA",
    color: a.fallo_tipo ? "var(--bad)" : undefined,
    quien: a.fallo_tipo
      ? `${ETIQUETA_FALLO[a.fallo_tipo] ?? "falla sin clasificar"} · ${a.rules_version}`
      : [
          `Score ${a.crediscope_score}`,
          textoRecomendacion(recomendacionDeLaEntrega(a.recomendacion, completitudDeLaConsulta(estadoPorPerfil.get(a.client_profile_id)))),
          porQueElAnalisisSeMarca(estadoPorPerfil.get(a.client_profile_id)) ? "consulta incompleta" : null,
          a.rules_version,
          a.veredicto_origen === "control_bloqueo" ? "decidió un control de bloqueo, no el modelo" : null,
        ]
          .filter(Boolean)
          .join(" · "),
    enlace: `/historial/analisis/${a.id}`,
  }));

  // El alta cierra la línea por abajo: es cuándo esta persona entró al
  // sistema. Sin este hito, la línea empieza en la primera consulta y
  // no se distingue "entró y se la consultó el mismo día" de "estaba
  // cargada hace meses y recién ahora alguien la miró".
  const alta = datos.client ? [{ clave: "alta", cuando: datos.client.created_at, que: "Primera vez en el sistema" }] : [];

  return [...deConsultas, ...deAnalisis, ...alta].sort((a, b) => new Date(b.cuando) - new Date(a.cuando));
}

// Hasta que exista una vista con los nombres, solo se puede nombrar a
// quien está mirando. Decir "otro usuario" es peor que decir un nombre,
// pero mucho mejor que inventarlo.
//
// Y sin actor NO se dice "proceso automático": eso afirma algo que no
// consta. Las 2.637 consultas con actor nulo las ordenó una persona a
// través de un guion que se autenticaba con la clave de servicio; lo
// que falta no es el responsable, es el registro. Desde el 2026-09-16
// el guion no arranca sin uno.
function quienEs(actor, miId, miNombre) {
  if (!actor) return "Sin registrar";
  if (actor === miId) return miNombre ?? "Vos";
  return "Otro usuario";
}

function detalleAuditoria(meta) {
  if (!meta || typeof meta !== "object") return "—";
  const partes = [];
  if (meta.lote_id) partes.push("corrida por lote");
  if (meta.score) partes.push(`puntaje ${meta.score}`);
  if (meta.fallo_tipo) partes.push(ETIQUETA_FALLO[meta.fallo_tipo] ?? meta.fallo_tipo);
  if (meta.origen) partes.push(String(meta.origen));
  return partes.length ? partes.join(" · ") : "—";
}

function capitalizar(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function colorRiesgo(nivel) {
  if (nivel === "muy bajo" || nivel === "bajo") return "var(--good)";
  if (nivel === "moderado") return "var(--warn)";
  return "var(--bad)";
}

function colorHistorial(nivel) {
  if (nivel === "excelente" || nivel === "bueno") return "var(--good)";
  if (nivel === "regular") return "var(--warn)";
  if (nivel === "sin historial") return "var(--text-muted)";
  return "var(--bad)";
}
