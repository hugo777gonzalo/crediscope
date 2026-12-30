import { useId, useState } from "react";
import { Gavel, RotateCcw } from "lucide-react";
import { evaluarSolicitud } from "../../lib/api.js";
import { aNumero } from "../../lib/credito.js";
import { formatearFecha, formatearFechaHora } from "../../lib/fechas.js";
import { decimal, entero, plural } from "../../lib/formatos.js";
import { CLASE_DE_LA_RESPUESTA, CONDICIONES, condicionesEnTexto, condicionesPedidas } from "../../lib/solicitudDeLaPersona.js";
import Aviso from "../ui/Aviso.jsx";
import AvisoDeError from "../ui/AvisoDeError.jsx";
import EntradaDeMonto from "./EntradaDeMonto.jsx";
import { faltanAntesDeAprobar, requisitosConSuMarca } from "../../../supabase/functions/_shared/requisitos-de-la-solicitud.ts";
import {
  esRespuesta,
  estaVencida,
  MOTIVO_MAXIMO,
  MOTIVO_MINIMO,
  NOMBRE_DE_LA_RESPUESTA,
  OTRA_CONDICION_MAXIMO,
  reabierta,
  respuestaVigente,
  sePuedeReabrir,
  sePuedeResponder,
  validarRespuesta,
  vigenteHasta,
  yaNoSigue,
} from "../../../supabase/functions/_shared/respuesta-de-la-solicitud.ts";

// Lo que contesta la institución sobre la solicitud: lo marca una persona, con motivo; no lo calcula el modelo (negocio, 2026-10-18). Una
// respuesta no se pisa: para cambiarla se reabre, y la anterior queda en el historial (169).
const AYUDA = {
  aprobado: "Se aprueba el crédito como se pidió.",
  aprobado_con_condiciones: "Se aprueba con otro monto, plazo, tasa o seguro, o con otra condición.",
  rechazado: "No se aprueba el crédito.",
};

const escrito = (v, clave) => (v === null || v === undefined ? "" : clave === "monto" && Number.isInteger(Number(v)) ? entero(v) : clave === "plazoMeses" ? String(v) : decimal(v, clave === "monto" ? 2 : Number.isInteger(Number(v) * 10) ? 1 : 2));

/** Lo que ya viene escrito: lo pedido, con el monto y el plazo que propone CrediScope si propuso otros. */
function condicionesDeInicio(solicitud) {
  const oferta = solicitud.resultado?.analisis?.oferta ?? null;
  const c = { ...condicionesPedidas(solicitud), ...(oferta ? { monto: oferta.monto, plazoMeses: oferta.plazoMeses } : {}) };
  return Object.fromEntries(CONDICIONES.map(({ clave }) => [clave, escrito(c[clave], clave)]));
}

/** De lo escrito al dato. Un campo vacío es una condición que no se pone; uno que no es un número lo rechaza la validación. */
const leer = (textos) =>
  Object.fromEntries(
    Object.entries(textos)
      .filter(([, t]) => t.trim() !== "")
      .map(([clave, t]) => [clave, clave === "otra" ? t : aNumero(t)]),
  );

function Condiciones({ solicitud, textos, alCambiar }) {
  const id = useId();
  const pedidas = Object.fromEntries(condicionesEnTexto(condicionesPedidas(solicitud)).map((c) => [c.clave, c.texto]));
  const propuesta = solicitud.resultado?.analisis?.oferta;
  return (
    <fieldset className="crediscope-decision-condiciones">
      <legend className="crediscope-decision-etiqueta">Con qué condiciones</legend>
      {propuesta ? <p className="crediscope-muted">El monto y el plazo son los que propone CrediScope.</p> : null}
      {CONDICIONES.map(({ clave, nombre, prefijo, sufijo }) => (
        <div key={clave} className={clave === "otra" ? "crediscope-decision-condicion-ancha" : undefined}>
          <label htmlFor={`${id}-${clave}`}>{nombre}</label>
          {clave === "otra" ? (
            <input id={`${id}-${clave}`} className="crediscope-input" maxLength={OTRA_CONDICION_MAXIMO} value={textos.otra} onChange={(e) => alCambiar({ ...textos, otra: e.target.value })} autoComplete="off" />
          ) : (
            <EntradaDeMonto id={`${id}-${clave}`} prefijo={prefijo} sufijo={sufijo} valor={textos[clave]} alCambiar={(v) => alCambiar({ ...textos, [clave]: v })} />
          )}
          {pedidas[clave] ? <small>Pedido: {pedidas[clave]}</small> : null}
        </div>
      ))}
    </fieldset>
  );
}

function CampoDelMotivo({ valor, alCambiar, indicacion }) {
  const id = useId();
  return (
    <>
      <label htmlFor={id} className="crediscope-decision-etiqueta">
        Motivo
      </label>
      <textarea id={id} className="crediscope-input" rows={3} maxLength={MOTIVO_MAXIMO} value={valor} onChange={(e) => alCambiar(e.target.value)} placeholder={indicacion} />
    </>
  );
}

// `plegada`: en la columna lateral de la persona el formulario se abre con un botón.
export default function RespuestaDeLaSolicitud({ solicitud, alAnotar, plegada = false }) {
  const [abierto, setAbierto] = useState(false);
  const [respuesta, setRespuesta] = useState(null);
  const [condiciones, setCondiciones] = useState(() => condicionesDeInicio(solicitud));
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errores, setErrores] = useState([]);
  const [error, setError] = useState(null);

  const vigente = respuestaVigente(solicitud);
  const historial = solicitud.decisiones ?? [];
  // La que ya se lee arriba (la respuesta vigente o la última reapertura) no se repite abajo.
  const aLaVista = vigente ? historial.findLastIndex((d) => esRespuesta(d.decision)) : reabierta(solicitud) && !yaNoSigue(solicitud) ? historial.length - 1 : -1;
  // Un `desistido` guardado antes de la 169 va en el Seguimiento.
  const anteriores = historial.filter((d, i) => i !== aLaVista && (d.decision === "reabierta" || esRespuesta(d.decision))).reverse();
  // Sólo avisa: aprobar con un requisito sin recibir lo resuelve la institución (negocio, 2026-12-26). Sin la columna no se sabe qué falta.
  const faltan = Array.isArray(solicitud.requisitos_recibidos)
    ? faltanAntesDeAprobar(requisitosConSuMarca(solicitud.resultado?.analisis?.requisitos, solicitud.requisitos_recibidos)).length
    : 0;
  const puedeResponder = sePuedeResponder(solicitud);
  const puedeReabrir = sePuedeReabrir(solicitud) && !puedeResponder;
  const hasta = puedeResponder ? vigenteHasta(solicitud.resultado) : null;

  function cerrar() {
    setAbierto(false);
    setRespuesta(null);
    setMotivo("");
    setErrores([]);
    setError(null);
  }

  async function mandar(cuerpo) {
    setEnviando(true);
    setErrores([]);
    setError(null);
    try {
      const fila = await evaluarSolicitud({ ...cuerpo, id: solicitud.id, motivo: motivo.trim() });
      cerrar();
      alAnotar(fila);
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  function responder(e) {
    e.preventDefault();
    const pedido = { respuesta, motivo, ...(respuesta === "aprobado_con_condiciones" ? { condiciones: leer(condiciones) } : {}) };
    const validada = validarRespuesta(pedido, solicitud);
    if (!validada.ok) return setErrores(validada.errores);
    mandar({ accion: "responder", respuesta, ...(validada.condiciones ? { condiciones: validada.condiciones } : {}) });
  }

  function reabrir(e) {
    e.preventDefault();
    mandar({ accion: "reabrir" });
  }

  // En análisis todavía no hay nada que responder: la pantalla ya dice que está en curso.
  if (!vigente && !puedeResponder && !puedeReabrir) return null;

  const motivoListo = motivo.trim().length >= MOTIVO_MINIMO;
  const avisos = (
    <>
      {errores.length ? (
        <Aviso titulo="Revisá la respuesta">
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
            {errores.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Aviso>
      ) : null}
      {error ? <AvisoDeError error={error} /> : null}
    </>
  );
  const cancelar = (
    <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={cerrar} disabled={enviando}>
      Cancelar
    </button>
  );

  const ultima = historial.at(-1);
  return (
    <section className="crediscope-card crediscope-decision">
      <h3 className="crediscope-capacidad-subtitulo">
        <Gavel size={17} aria-hidden="true" />
        Respuesta de la institución
      </h3>

      {vigente ? (
        <>
          <p style={{ margin: "0 0 8px" }}>
            <span className={`crediscope-tag ${CLASE_DE_LA_RESPUESTA[vigente.respuesta]}`}>{NOMBRE_DE_LA_RESPUESTA[vigente.respuesta]}</span>
            <span className="crediscope-muted"> · el {formatearFechaHora(vigente.el)}</span>
          </p>
          {vigente.condiciones ? (
            <dl className="crediscope-decision-aprobado">
              {condicionesEnTexto(vigente.condiciones).map((c) => (
                <div key={c.clave}>
                  <dt>{c.nombre}</dt>
                  <dd>{c.texto}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {vigente.motivo ? <p style={{ margin: "0 0 12px" }}>{vigente.motivo}</p> : null}
        </>
      ) : yaNoSigue(solicitud) ? (
        <p style={{ margin: "0 0 12px" }}>Sin respuesta: quien pidió el crédito desistió.</p>
      ) : (
        <>
          {reabierta(solicitud) ? (
            <p style={{ margin: "0 0 8px" }}>
              Reabierta el {formatearFechaHora(ultima.decididaEl)}: {ultima.motivo}
            </p>
          ) : null}
          {hasta && !estaVencida(hasta) ? (
            <p className="crediscope-muted" style={{ margin: "0 0 12px" }}>
              La calificación vale hasta el {formatearFecha(hasta)}.
            </p>
          ) : null}
        </>
      )}

      {puedeResponder ? (
        plegada && !abierto ? (
          <button type="button" className="crediscope-btn" onClick={() => setAbierto(true)}>
            Responder
          </button>
        ) : (
          <form onSubmit={responder} className="crediscope-decision-formulario">
            <fieldset className="crediscope-decision-opciones">
              <legend className="crediscope-decision-etiqueta">Respuesta</legend>
              {Object.entries(NOMBRE_DE_LA_RESPUESTA).map(([clave, nombre]) => (
                <label key={clave} className={`crediscope-decision-opcion${respuesta === clave ? " crediscope-decision-opcion-elegida" : ""}`}>
                  <input type="radio" name="respuesta" value={clave} checked={respuesta === clave} onChange={() => setRespuesta(clave)} />
                  <span>
                    <strong>{nombre}</strong>
                    <small>{AYUDA[clave]}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            {respuesta && respuesta !== "rechazado" && faltan ? (
              <Aviso titulo={`${faltan === 1 ? "Falta" : "Faltan"} ${plural(faltan, "requisito")} antes de aprobar`}>
                <p style={{ margin: 0 }}>Podés responder igual.</p>
              </Aviso>
            ) : null}
            {respuesta === "aprobado_con_condiciones" ? <Condiciones solicitud={solicitud} textos={condiciones} alCambiar={setCondiciones} /> : null}
            <CampoDelMotivo valor={motivo} alCambiar={setMotivo} indicacion="Por qué se responde así: queda registrado con tu nombre." />
            {avisos}
            <div className="crediscope-equifax-confirmar-botones">
              <button type="submit" className="crediscope-btn" disabled={!respuesta || !motivoListo || enviando}>
                {enviando ? "Anotando..." : "Anotar la respuesta"}
              </button>
              {plegada ? cancelar : null}
            </div>
          </form>
        )
      ) : null}

      {anteriores.length ? (
        <details className="crediscope-plegable crediscope-decision-anteriores">
          <summary>Historial · {plural(anteriores.length, "anotación", "anotaciones")}</summary>
          <ul className="crediscope-decision-historial">
            {anteriores.map((d, i) => (
              <li key={`${d.decididaEl}-${i}`}>
                <strong>{d.decision === "reabierta" ? "Reabierta" : NOMBRE_DE_LA_RESPUESTA[d.decision]}</strong> · {formatearFechaHora(d.decididaEl)}
                {[...condicionesEnTexto(d.condiciones).map((c) => `${c.nombre}: ${c.texto}`), d.motivo].filter(Boolean).map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {puedeReabrir ? (
        abierto ? (
          <form onSubmit={reabrir} className="crediscope-decision-formulario">
            <CampoDelMotivo valor={motivo} alCambiar={setMotivo} indicacion="Por qué se reabre: queda registrado con tu nombre." />
            {avisos}
            <div className="crediscope-equifax-confirmar-botones">
              <button type="submit" className="crediscope-btn" disabled={!motivoListo || enviando}>
                {enviando ? "Reabriendo..." : "Reabrir la solicitud"}
              </button>
              {cancelar}
            </div>
          </form>
        ) : (
          <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={() => setAbierto(true)}>
            <RotateCcw size={15} aria-hidden="true" /> Reabrir
          </button>
        )
      ) : null}
    </section>
  );
}
