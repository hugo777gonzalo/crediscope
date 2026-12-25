import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import CompararPlantillas from "../components/modelo/CompararPlantillas.jsx";
import FichaDeLaRegla from "../components/modelo/FichaDeLaRegla.jsx";
import AvisoDeError from "../components/ui/AvisoDeError.jsx";
import { getEstandarVigente } from "../lib/capacidad.js";
import { formatearDia } from "../lib/fechas.js";
import { entero, plural } from "../lib/formatos.js";
import { armarModelo, filtrarReglas, hayFiltros, IMPACTO, NOMBRE_DEL_ESTANDAR, PASOS } from "../lib/modeloDeRiesgo.js";

// Las reglas que deciden un crédito, en el orden en que se aplican, y las plantillas con que se configuran (negocio, 2026-12-24). SÓLO
// MUESTRA: proponer, simular y activar un cambio es el paso que sigue, con marco-v37 en producción.
//
// Es la excepción a «las pantallas no explican»: el negocio pidió que cada paso y cada regla digan qué miden, qué regulan y qué pasa al
// moverlas, para que quien decide pueda hacerlo bien. Los textos salen de las fichas (`_shared/reglas/`): no se escriben acá.

const FILTROS = [
  { clave: "impacto", nombre: "Impacto", opciones: [["alto", "Alto"], ["medio", "Medio"], ["bajo", "Bajo"], ["sin_medir", "No medido"]] },
  { clave: "riesgo", nombre: "Riesgo", opciones: [["alto", "Alto"], ["medio", "Medio"], ["bajo", "Bajo"]] },
  { clave: "quien", nombre: "Quién la ajusta", opciones: [["institucion", "La institución"], ["crediscope", "CrediScope"], ["fija", "Nadie: es fija"], ["sin_efecto", "Sin efecto hoy"]] },
];
const PASO_INICIAL = PASOS[0].clave;

function Reglas({ modelo, params, poner }) {
  const filtros = { texto: params.get("buscar") ?? "", impacto: params.get("impacto") ?? "", riesgo: params.get("riesgo") ?? "", quien: params.get("quien") ?? "" };
  const filtrando = hayFiltros(filtros);
  const elegido = PASOS.find((p) => p.clave === params.get("paso")) ?? null;
  const abierta = params.get("regla");
  const cumplen = filtrarReglas(modelo.reglas, filtros);
  // Sin filtros se recorre de a un paso; al filtrar sin haber elegido uno, se busca en los nueve.
  const pasos = elegido ? [elegido] : filtrando ? PASOS : [PASOS[0]];
  const visibles = cumplen.filter((r) => pasos.some((p) => p.clave === r.paso));

  // En un teléfono los pasos se deslizan: el elegido tiene que quedar a la vista. Se mueve sólo la fila, no la página.
  const recorrido = useRef(null);
  const claveActiva = elegido?.clave ?? null;
  useEffect(() => {
    const fila = recorrido.current;
    const boton = claveActiva ? fila?.querySelector('[aria-pressed="true"]') : null;
    if (boton) fila.scrollLeft = boton.offsetLeft - fila.offsetLeft - (fila.clientWidth - boton.clientWidth) / 2;
  }, [claveActiva]);

  return (
    <>
      <nav ref={recorrido} className="crediscope-modelo-recorrido" aria-label="Los pasos del análisis">
        {PASOS.map((p, i) => {
          const n = cumplen.filter((r) => r.paso === p.clave).length;
          const activo = p.clave === (elegido?.clave ?? (filtrando ? null : PASO_INICIAL));
          return (
            <button key={p.clave} type="button" aria-pressed={activo} className={activo ? "crediscope-modelo-paso-activo" : undefined}
              onClick={() => poner({ paso: activo && filtrando ? null : p.clave, regla: null })}>
              <span className="crediscope-modelo-paso-numero" aria-hidden="true">{entero(i + 1)}</span>
              <span className="crediscope-modelo-paso-nombre">{p.nombre}</span>
              <span className="crediscope-muted">{plural(n, "regla")}</span>
            </button>
          );
        })}
      </nav>

      <div className="crediscope-card crediscope-bandeja-filtros">
        <div className="crediscope-filtro" style={{ flex: "1 1 220px" }}>
          <label htmlFor="modelo-buscar">Buscar</label>
          <input id="modelo-buscar" type="search" value={filtros.texto} placeholder="Mora, colateral, pensión" onChange={(e) => poner({ buscar: e.target.value, regla: null }, true)} />
        </div>
        {FILTROS.map((f) => (
          <div className="crediscope-filtro" key={f.clave}>
            <label htmlFor={`modelo-${f.clave}`}>{f.nombre}</label>
            <select id={`modelo-${f.clave}`} value={filtros[f.clave]} onChange={(e) => poner({ [f.clave]: e.target.value, regla: null })}>
              <option value="">Todos</option>
              {f.opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </div>
        ))}
        {filtrando ? (
          <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={() => poner({ buscar: null, impacto: null, riesgo: null, quien: null, regla: null })}>Quitar filtros</button>
        ) : null}
      </div>

      {!visibles.length ? (
        <div className="crediscope-card" role="status">
          <p style={{ margin: 0 }}>{elegido ? `Ninguna regla de «${elegido.nombre}» cumple con esos filtros.` : "Ninguna regla cumple con esos filtros."} Probá quitando uno{elegido ? " o elegí otro paso" : ""}.</p>
        </div>
      ) : null}
      {pasos.map((p) => {
        const suyas = visibles.filter((r) => r.paso === p.clave);
        if (!suyas.length) return null;
        const secciones = [...new Set(suyas.map((r) => r.seccion))];
        return (
          <section key={p.clave} className="crediscope-card" aria-labelledby={`paso-${p.clave}`}>
            <h3 id={`paso-${p.clave}`} style={{ marginTop: 0 }}>{p.nombre}: {p.pregunta}</h3>
            <p className="crediscope-modelo-explicacion">{p.explicacion}</p>
            {secciones.map((s) => (
              <div key={s} className="crediscope-modelo-grupo">
                <h4>{s}</h4>
                {suyas.filter((r) => r.seccion === s).map((r) => (
                  <FichaDeLaRegla key={r.id} regla={r} columnas={modelo.columnas} vigente={modelo.vigente} abierta={abierta === r.id}
                    alternar={() => poner({ regla: abierta === r.id ? null : r.id }, true)} />
                ))}
              </div>
            ))}
          </section>
        );
      })}
    </>
  );
}

export default function ModeloDeRiesgo() {
  const [params, setParams] = useSearchParams();
  const [aplicado, setAplicado] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getEstandarVigente().then(setAplicado).catch(setError);
  }, []);
  // Las plantillas están en el código: la pantalla se dibuja sin esperar a la base, y la vigente se marca cuando llega.
  const modelo = useMemo(() => armarModelo(aplicado), [aplicado]);

  const poner = (cambios, reemplazar = false) =>
    setParams((antes) => {
      const p = new URLSearchParams(antes);
      for (const [k, v] of Object.entries(cambios)) if (v) p.set(k, v);
      else p.delete(k);
      return p;
    }, { replace: reemplazar });

  const comparando = params.get("vista") === "comparar";
  const conocida = (c, otra) => (modelo.columnas.includes(c) ? c : otra);
  const a = conocida(params.get("a"), modelo.vigente ?? "base");
  const b = conocida(params.get("b"), a === "conservadora" ? "base" : "conservadora");
  const seAplican = modelo.reglas.filter((r) => r.estado === "en_produccion" && !r.sinConectar).length;

  return (
    <div>
      <div className="crediscope-pagina-cabecera">
        <h2>Modelo de riesgo</h2>
        <span className="crediscope-tag crediscope-tag-neutral">Sólo consulta</span>
      </div>
      {error ? <AvisoDeError error={error} titulo="No se pudo leer qué plantilla rige" /> : null}
      <p className="crediscope-modelo-explicacion">
        {aplicado ? (aplicado.origen === "institucion" ? "Rige el estándar propio de la institución. " : `Rige la plantilla ${NOMBRE_DEL_ESTANDAR[aplicado.plantilla]}. `) : null}
        Hoy se aplican {entero(seAplican)} de las {plural(modelo.reglas.length, "regla")}. Impacto medido el {formatearDia(IMPACTO.medidoEl)}.
      </p>
      <div className="crediscope-tabs" role="tablist" aria-label="Modelo de riesgo">
        {[[false, "Reglas"], [true, "Comparar plantillas"]].map(([v, t]) => (
          <button key={t} type="button" role="tab" aria-selected={comparando === v} className={`crediscope-tab crediscope-modelo-tab ${comparando === v ? "crediscope-tab-active" : ""}`}
            onClick={() => poner({ vista: v ? "comparar" : null })}>{t}</button>
        ))}
      </div>
      {comparando ? (
        <CompararPlantillas modelo={modelo} a={a} b={b} elegir={poner}
          alAbrir={(r) => poner({ vista: null, buscar: null, impacto: null, riesgo: null, quien: null, paso: r.paso, regla: r.id })} />
      ) : (
        <Reglas modelo={modelo} params={params} poner={poner} />
      )}
    </div>
  );
}
