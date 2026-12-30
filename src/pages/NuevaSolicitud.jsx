import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Layers } from "lucide-react";
import { evaluarSolicitud, getDiasDeValidez, getSolicitudesDeLaPersona, getSolicitudesRecientes, getSolicitudesSinAnalizar } from "../lib/api.js";
import { useBuro } from "../lib/useBuro.js";
import { useProfile, esAdmin } from "../lib/useProfile.js";
import { aNumero, useCondicionesDelCredito } from "../lib/credito.js";
import { entero, moneda, plural } from "../lib/formatos.js";
import { formatearFecha, formatearFechaHora } from "../lib/fechas.js";
import { otrasDeLaPersona } from "../lib/solicitudDeLaPersona.js";
import CondicionesDelCredito from "../components/credito/CondicionesDelCredito.jsx";
import ConfirmarPlus from "../components/credito/ConfirmarPlus.jsx";
import IngresoDeclarado from "../components/credito/IngresoDeclarado.jsx";
import OtrasSolicitudes from "../components/persona/OtrasSolicitudes.jsx";
import Aviso from "../components/ui/Aviso.jsx";
import AvisoDeError from "../components/ui/AvisoDeError.jsx";
import Cargando from "../components/ui/Cargando.jsx";
import { MODALIDADES, NOMBRE_DEL_PASO } from "../../supabase/functions/_shared/modalidades.ts";
import { clasificarIdentificacion } from "../../supabase/functions/_shared/identificacion.ts";
import { textoDeLaSolicitud } from "../../supabase/functions/_shared/respuesta-de-la-solicitud.ts";
import { validarPedido } from "../../supabase/functions/_shared/simulador-credito.ts";

// Nueva solicitud de crédito (133; docs/plan-demo-ifi.md, pasos 3 y 4): quién
// pide, en qué modalidad y con qué condiciones. La evaluación la arma el
// servidor (`evaluar-solicitud`); esta pantalla sólo junta el pedido y lleva
// a la solicitud, que muestra el avance.
//
// Las modalidades son tarjetas que dicen qué hace cada una, para que alguien
// que no estuvo en el diseño entienda la diferencia sin preguntar.

function ListaDeSolicitudes({ solicitudes }) {
  return (
    <div className="crediscope-capacidad-lista">
      {solicitudes.map((s) => (
        <Link key={s.id} to={`/solicitud/${s.id}`} className="crediscope-capacidad-fila crediscope-solicitud-reciente">
          <span>
            <strong>{MODALIDADES[s.modalidad]?.nombre}</strong> · {s.identificacion}
            {s.monto ? ` · ${moneda(Number(s.monto))} a ${plural(s.plazo_meses, "mes", "meses")}` : ""}
            <span className="crediscope-celda-sub">{formatearFechaHora(s.creada_el)}</span>
          </span>
          <span>{textoDeLaSolicitud(s)}</span>
        </Link>
      ))}
    </div>
  );
}

export default function NuevaSolicitud() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { buro } = useBuro();
  const { profile } = useProfile();
  const admin = esAdmin(profile);
  const [cedula, setCedula] = useState(params.get("cedula") ?? "");
  // Desde la pantalla de la persona llega con las condiciones de la solicitud que se estaba mirando: se pueden cambiar.
  const [modalidad, setModalidad] = useState(Object.hasOwn(MODALIDADES, params.get("modalidad") ?? "") ? params.get("modalidad") : "pro");
  const [declarado, setDeclarado] = useState("");
  const { valores, cambiar, pedido } = useCondicionesDelCredito({ monto: params.get("monto") ?? undefined, plazo: params.get("plazo") ?? undefined });
  const [enviando, setEnviando] = useState(null);
  const [error, setError] = useState(null);
  const [recientes, setRecientes] = useState(null);
  const [errorRecientes, setErrorRecientes] = useState(null);
  // Las que alguien guardó sin analizar: sin esta lista, una que ya no está entre las recientes sólo se encontraba sabiendo la cédula.
  const [sinAnalizar, setSinAnalizar] = useState({ filas: [], total: 0 });
  const [errorSinAnalizar, setErrorSinAnalizar] = useState(null);
  const [deLaPersona, setDeLaPersona] = useState({ cedula: null, solicitudes: [], error: null });
  const [diasDeValidez, setDiasDeValidez] = useState(null);
  // A qué (modalidad y persona) se le pidió confirmar: si cambia cualquiera de las dos, hay que confirmar de nuevo.
  const [confirmadaPara, setConfirmadaPara] = useState(null);
  const botonesDeModalidad = useRef({});

  function cargarRecientes() {
    setErrorRecientes(null);
    getSolicitudesRecientes().then(setRecientes).catch((err) => {
      // Una lista que no cargó no es una lista vacía: se dice qué pasó.
      setRecientes([]);
      setErrorRecientes(err);
    });
    setErrorSinAnalizar(null);
    getSolicitudesSinAnalizar().then(setSinAnalizar).catch(setErrorSinAnalizar);
  }

  useEffect(cargarRecientes, []);

  useEffect(() => {
    // Sin el dato, el texto no dice cuántos días: mejor eso que un número que la institución pudo haber cambiado.
    getDiasDeValidez().then(setDiasDeValidez).catch(() => {});
  }, []);

  const ident = useMemo(() => clasificarIdentificacion(cedula), [cedula]);
  const consultable = ident.consultable ? ident.cedula : null;

  // Las otras solicitudes de quien pide, apenas la cédula está completa: se avisa antes de crear, no después (negocio, 2026-12-29).
  useEffect(() => {
    if (!consultable) return undefined;
    let vigente = true;
    getSolicitudesDeLaPersona(consultable)
      .then((solicitudes) => vigente && setDeLaPersona({ cedula: consultable, solicitudes, error: null }))
      .catch((err) => vigente && setDeLaPersona({ cedula: consultable, solicitudes: [], error: err }));
    return () => {
      vigente = false;
    };
  }, [consultable]);

  const suyas = deLaPersona.cedula === consultable ? deLaPersona : null;
  // La que ésta continúa (desde el Seguimiento). Si se cambia la cédula, deja de valer: es otra persona.
  const vieneDe = consultable && consultable === params.get("cedula") ? params.get("vieneDe") : null;
  const otras = otrasDeLaPersona(suyas?.solicitudes);
  const anterior = vieneDe ? otras.find((o) => o.id === vieneDe) : null;
  const cedulaConError = Boolean(cedula.trim()) && !ident.consultable;
  const def = MODALIDADES[modalidad];
  const plusDisponible = buro === "equifax";
  const erroresCondiciones = def.exigeCondiciones ? validarPedido(pedido) : [];
  const listo = ident.consultable && erroresCondiciones.length === 0 && !(modalidad === "plus" && !plusDisponible);

  // Plus puede consultar Equifax, que se cobra: nunca sale de un solo clic (negocio, 2026-10-17).
  const llaveDeConfirmacion = `${modalidad}|${ident.cedula}`;
  const pideConfirmar = modalidad === "plus" && admin;
  const confirmando = pideConfirmar && confirmadaPara === llaveDeConfirmacion;

  function enviar(e) {
    e.preventDefault();
    if (!listo || enviando) return;
    if (pideConfirmar && !confirmando) {
      setConfirmadaPara(llaveDeConfirmacion);
      return;
    }
    crear({ analizar: true });
  }

  // Las modalidades son un grupo de opciones: una sola parada con el tabulador y las flechas para cambiar.
  function moverModalidad(e, clave) {
    const habilitadas = Object.keys(MODALIDADES).filter((k) => !(k === "plus" && !plusDisponible));
    const i = habilitadas.indexOf(clave);
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!paso) return;
    e.preventDefault();
    const siguiente = habilitadas[(i + paso + habilitadas.length) % habilitadas.length];
    setModalidad(siguiente);
    botonesDeModalidad.current[siguiente]?.focus();
  }

  // `enviando` guarda cuál de los dos botones se apretó.
  async function crear({ analizar }) {
    setConfirmadaPara(null);
    setEnviando(analizar ? "analizar" : "guardar");
    setError(null);
    try {
      const declaradoNumero = aNumero(declarado);
      const ingresoDeclarado = Number.isFinite(declaradoNumero) && declaradoNumero > 0 ? { ingresoDeclarado: declaradoNumero } : {};
      const creada = await evaluarSolicitud({
        accion: "crear",
        cedula: ident.cedula,
        modalidad,
        // Como en la especificación de la API: las condiciones y el Ingreso
        // declarado juntos, dentro de `solicitudDeCredito`.
        ...(def.exigeCondiciones ? { solicitudDeCredito: { ...pedido, ...ingresoDeclarado } } : {}),
        ...(vieneDe ? { vieneDe } : {}),
      });
      navigate(`/solicitud/${creada.id}`, { state: { analizar } });
    } catch (err) {
      setError(err);
      setEnviando(null);
    }
  }

  return (
    <form onSubmit={enviar}>
      <div className="crediscope-pagina-cabecera" style={{ marginBottom: 20 }}>
        <h2 style={{ marginBottom: 4 }}>Nueva solicitud</h2>
      </div>

      <div className="crediscope-card crediscope-credito-formulario">
        <div className="crediscope-credito-campo" style={{ marginBottom: 0, maxWidth: 360 }}>
          <label htmlFor="solicitud-cedula">Cédula de quien pide</label>
          <div className={`crediscope-credito-entrada${cedulaConError ? " crediscope-credito-entrada-invalida" : ""}`}>
            <input
              id="solicitud-cedula"
              inputMode="numeric"
              autoComplete="off"
              value={cedula}
              onChange={(e) => setCedula(e.target.value)}
              aria-invalid={cedulaConError || undefined}
              aria-describedby={cedulaConError ? "solicitud-cedula-error" : undefined}
            />
          </div>
          {cedulaConError ? (
            <p id="solicitud-cedula-error" className="crediscope-credito-ayuda" style={{ color: "var(--bad)" }}>
              {ident.mensaje}
            </p>
          ) : null}
        </div>
      </div>

      {anterior ? (
        <Aviso tipo="informacion" titulo={`Continúa la solicitud del ${formatearFecha(anterior.creadaEl)}`}>
          <p style={{ margin: 0 }}>
            {[anterior.credito, anterior.estado].filter(Boolean).join(" · ")}. Al crear ésta, la anterior queda con el seguimiento «Nueva solicitud».
          </p>
        </Aviso>
      ) : null}
      <OtrasSolicitudes otras={otras.filter((o) => o.id !== vieneDe)} irATodas={`/solicitudes/${consultable}`} />
      {suyas?.error ? <AvisoDeError titulo="No se pudo ver si ya tiene otras solicitudes" error={suyas.error} /> : null}

      <h3 className="crediscope-capacidad-subtitulo" style={{ margin: "8px 0 12px" }}>
        <Layers size={17} aria-hidden="true" />
        Modalidad
      </h3>
      <div className="crediscope-modalidades" role="radiogroup" aria-label="Modalidad de la evaluación">
        {Object.entries(MODALIDADES).map(([clave, m]) => {
          const deshabilitada = clave === "plus" && !plusDisponible;
          const elegida = modalidad === clave;
          return (
            <button
              key={clave}
              type="button"
              role="radio"
              aria-checked={elegida}
              tabIndex={elegida ? 0 : -1}
              ref={(el) => {
                botonesDeModalidad.current[clave] = el;
              }}
              onKeyDown={(e) => moverModalidad(e, clave)}
              disabled={deshabilitada}
              className={`crediscope-modalidad${elegida ? " crediscope-modalidad-elegida" : ""}`}
              onClick={() => setModalidad(clave)}
            >
              <span className="crediscope-modalidad-nombre">
                {m.nombre}
                {elegida ? <CheckCircle2 size={18} aria-hidden="true" /> : null}
              </span>
              <span className="crediscope-modalidad-descripcion">{m.descripcion}</span>
              <ol className="crediscope-modalidad-pasos">
                {m.pasos.map((p) => (
                  <li key={p}>{NOMBRE_DEL_PASO[p]}</li>
                ))}
              </ol>
              {deshabilitada ? <span className="crediscope-modalidad-nota">El buró de esta institución no es Equifax.</span> : null}
              {clave === "plus" && plusDisponible ? (
                <span className="crediscope-modalidad-nota">
                  {admin
                    ? "Si la persona no tiene una consulta de Equifax vigente, se hace y se cobra."
                    : "Si la persona no tiene una consulta de Equifax vigente, la hace un administrador (se cobra)."}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {def.exigeCondiciones ? (
        <div className="crediscope-credito-grid" style={{ marginTop: 16 }}>
          <CondicionesDelCredito valores={valores} cambiar={cambiar} />
          <IngresoDeclarado valor={declarado} alCambiar={setDeclarado} />
        </div>
      ) : null}

      {def.exigeCondiciones && erroresCondiciones.length > 0 ? (
        <Aviso tipo="advertencia" titulo="Revisá las condiciones del crédito">
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
            {erroresCondiciones.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Aviso>
      ) : null}

      {error ? <AvisoDeError error={error} /> : null}

      {confirmando ? (
        <ConfirmarPlus
          texto={enviando ? "Creando la solicitud..." : "Sí, evaluar en Plus"}
          enviando={Boolean(enviando)}
          alConfirmar={() => crear({ analizar: true })}
          alCancelar={() => setConfirmadaPara(null)}
        />
      ) : (
        <div className="crediscope-solicitud-acciones">
          <button type="submit" className="crediscope-btn crediscope-solicitud-evaluar" disabled={!listo || Boolean(enviando)}>
            {enviando === "analizar" ? "Creando la solicitud..." : `Evaluar en ${def.nombre}`}
          </button>
          <button
            type="button"
            className="crediscope-btn crediscope-btn-ghost crediscope-solicitud-evaluar"
            disabled={!listo || Boolean(enviando)}
            onClick={() => crear({ analizar: false })}
          >
            {enviando === "guardar" ? "Guardando..." : "Guardar sin analizar"}
          </button>
          <span className="crediscope-muted">
            {modalidad === "basico" ? `Consulta a la persona si no tiene un perfil ${diasDeValidez ? `de los últimos ${plural(diasDeValidez, "día")}` : "vigente"} y arma la recomendación.` : "Consulta a la persona si hace falta, arma la recomendación y calcula la cuota y la capacidad."}
          </span>
        </div>
      )}

      {errorSinAnalizar ? <AvisoDeError error={errorSinAnalizar} alReintentar={cargarRecientes} /> : null}
      {sinAnalizar.total ? (
        <section className="crediscope-card" style={{ marginTop: 24 }}>
          <h3 style={{ marginTop: 0 }}>Ingresadas sin analizar · {entero(sinAnalizar.total)}</h3>
          <ListaDeSolicitudes solicitudes={sinAnalizar.filas} />
          {sinAnalizar.total > sinAnalizar.filas.length ? (
            <p className="crediscope-credito-ayuda">Se muestran las {entero(sinAnalizar.filas.length)} más antiguas.</p>
          ) : null}
        </section>
      ) : null}

      <section className="crediscope-card" style={{ marginTop: 24 }}>
        <h3 style={{ marginTop: 0 }}>Solicitudes recientes</h3>
        {recientes === null ? (
          <Cargando />
        ) : errorRecientes ? (
          <AvisoDeError error={errorRecientes} alReintentar={() => {
              setRecientes(null);
              cargarRecientes();
            }} />
        ) : recientes.length === 0 ? (
          <p className="crediscope-muted" style={{ margin: 0 }}>
            Todavía no hay solicitudes.
          </p>
        ) : (
          <ListaDeSolicitudes solicitudes={recientes} />
        )}
      </section>
    </form>
  );
}
