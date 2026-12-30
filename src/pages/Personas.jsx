import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Buscador, EstadosDeLaLista, Filtro, ListaDeControl, PieDeLaLista, SinFilas } from "../components/lista/PiezasDeLaLista.jsx";
import AvisoDeError from "../components/ui/AvisoDeError.jsx";
import Cargando from "../components/ui/Cargando.jsx";
import { NOMBRE_DEL_ESTADO_DE_CALIFICACION } from "../../supabase/functions/_shared/estado-de-la-persona.ts";
import { NOMBRE_DE_LA_RESPUESTA, textoDeLaSolicitud } from "../../supabase/functions/_shared/respuesta-de-la-solicitud.ts";
import { getSegmentosDeLaCartera } from "../lib/api.js";
import { colorScore } from "../lib/bandeja.js";
import { formatearFecha } from "../lib/fechas.js";
import { entero, moneda } from "../lib/formatos.js";
import { ETIQUETA_SEGMENTO } from "../lib/fuentesIngresoConsolidado.js";
import { esIngresoMinimoSbu, INGRESO_MINIMO_SBU } from "../lib/ingresosCampos.js";
import {
  avisoDeLaConsulta,
  creditoDeLaFila,
  ESTADOS_DE_PERSONAS,
  FILTROS_DE_PERSONAS,
  filtrosDePersonas,
  hayFiltros,
  ORDENES_DE_PERSONAS,
  rutaDeLaPersona,
  rutaDeLaSolicitud,
  solicitudesALaVista,
} from "../lib/listas.js";
import { getPersonas } from "../lib/listasDeLaBase.js";
import { nombreCorto } from "../lib/perfilClienteCampos.js";
import { CLASE_DE_LA_RESPUESTA, estaAbierta } from "../lib/solicitudDeLaPersona.js";
import { useLista } from "../lib/useLista.js";

// Una fila por persona, con su estado de calificación y sus solicitudes (negocio, 2026-12-29). Es la puerta al Expediente.
export default function Personas() {
  const { datos, cargando, error, filtros, cambiar, limpiar } = useLista({ ruta: "/personas", leerFiltros: filtrosDePersonas, traer: getPersonas });
  const [segmentos, setSegmentos] = useState([]);
  const conFiltros = hayFiltros(filtros);

  useEffect(() => {
    // Sin la lista, el filtro queda en «Todos»: no vale la pena frenar la pantalla.
    getSegmentosDeLaCartera().then(setSegmentos).catch(() => {});
  }, []);
  // El de la dirección se ve elegido aunque la lista todavía no haya llegado.
  const opcionesDeSegmento = [...new Set([...segmentos, filtros.segmento].filter(Boolean))].map((s) => [s, ETIQUETA_SEGMENTO[s] ?? s]);

  return (
    <div className="crediscope-pantalla-lista">
      <header className="crediscope-lista-titulo">
        <h2>Personas</h2>
      </header>

      <EstadosDeLaLista rotulo="Estado de calificación" estados={ESTADOS_DE_PERSONAS} conteos={datos?.conteos} elegido={filtros.estado} alElegir={(estado) => cambiar({ estado })} />

      <section className="crediscope-card crediscope-lista-caja" aria-label="Personas">
        <div className="crediscope-bandeja-filtros">
          <Buscador id="p-q" aplicado={filtros.busqueda} alBuscar={(q) => cambiar({ q })} />
          <Filtro id="p-segmento" rotulo="Segmento" sinElegir="Todos" valor={filtros.segmento} opciones={opcionesDeSegmento} alCambiar={(segmento) => cambiar({ segmento })} />
          <Filtro id="p-consulta" rotulo="Consulta" valor={filtros.consulta} opciones={FILTROS_DE_PERSONAS.consulta} alCambiar={(consulta) => cambiar({ consulta })} />
          <Filtro id="p-solicitudes" rotulo="Solicitudes" sinElegir="Con o sin" valor={filtros.solicitudes} opciones={FILTROS_DE_PERSONAS.solicitudes} alCambiar={(solicitudes) => cambiar({ solicitudes })} />
          <Filtro id="p-orden" rotulo="Ordenar por" valor={filtros.orden} opciones={ORDENES_DE_PERSONAS} alCambiar={(orden) => cambiar({ orden })} />
        </div>

        {error ? <AvisoDeError error={error} /> : null}
        {cargando && !datos ? <Cargando /> : null}
        {datos && !datos.filas.length ? <SinFilas texto="Ninguna persona coincide con estos filtros." conFiltros={conFiltros} alLimpiar={limpiar} /> : null}

        {datos?.filas.length ? (
          <div className="crediscope-bandeja-scroll" aria-busy={cargando}>
            <table className="crediscope-lista">
              <thead>
                <tr>
                  <th scope="col" style={{ width: "18%" }}>Persona</th>
                  <th scope="col" style={{ width: "21%" }}>Estado de calificación</th>
                  <th scope="col" style={{ width: "21%" }}>Solicitudes</th>
                  <th scope="col" style={{ width: "15%" }}>Ingreso reportado al IESS</th>
                  <th scope="col" style={{ width: "16%" }}>Última consulta</th>
                  <th scope="col" style={{ width: "9%" }}><span className="crediscope-solo-lectores">Abrir</span></th>
                </tr>
              </thead>
              <tbody>
                {datos.filas.map((p) => (
                  <FilaDeLaPersona key={p.client_id} p={p} />
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {datos ? <PieDeLaLista datos={datos} cargando={cargando} uno="persona" varios="personas" alCambiar={(pagina) => cambiar({ pagina })} /> : null}
      </section>
    </div>
  );
}

function FilaDeLaPersona({ p }) {
  const nombre = nombreCorto(p.nombre);
  const { aLaVista, total, irATodas } = solicitudesALaVista(p.lasSolicitudes);
  const ingreso = p.fuente_piso_ingreso ? Number(p.fuente_piso_ingreso) : null;
  const aviso = avisoDeLaConsulta(p);
  const lugar = [p.edad ? `${entero(p.edad)} años` : null, p.provincia].filter(Boolean).join(" · ");

  return (
    <tr>
      <td data-rotulo="Persona">
        {nombre ? <span className="crediscope-lista-fuerte">{nombre}</span> : null}
        <span className={nombre ? "crediscope-lista-sub crediscope-num" : "crediscope-lista-fuerte crediscope-num"}>{p.cedula}</span>
        {lugar ? <span className="crediscope-lista-sub">{lugar}</span> : null}
      </td>

      <td data-rotulo="Estado de calificación">
        <span className="crediscope-lista-fuerte">{NOMBRE_DEL_ESTADO_DE_CALIFICACION[p.estado_de_calificacion]}</span>
        {p.respuesta ? <span className={`crediscope-tag ${CLASE_DE_LA_RESPUESTA[p.respuesta]}`}>{NOMBRE_DE_LA_RESPUESTA[p.respuesta]}</span> : null}
        {p.score === null ? null : (
          <span className="crediscope-lista-sub">
            Score <strong style={{ color: colorScore(p.score) }}>{p.score}</strong>
          </span>
        )}
        {p.estado_de_la_consulta === "no_completado" ? <span className="crediscope-lista-sub crediscope-lista-cuidado">El análisis no se completó</span> : null}
        {p.tiene_bloqueante ? <ListaDeControl /> : null}
      </td>

      <td data-rotulo="Solicitudes">
        {aLaVista.map((s) => (
          <Link key={s.id} className="crediscope-lista-solicitud" to={rutaDeLaSolicitud(s)}>
            <span>{creditoDeLaFila(s)}</span>
            <span className={`crediscope-lista-sub${estaAbierta(s) ? " crediscope-lista-marca" : ""}`}>{textoDeLaSolicitud(s)}</span>
          </Link>
        ))}
        {irATodas ? (
          <Link className="crediscope-lista-enlace" to={irATodas}>
            Ver las {entero(total)}
          </Link>
        ) : null}
        {total ? null : <span className="crediscope-muted">Sin solicitudes</span>}
      </td>

      <td data-rotulo={!ingreso && p.fuente_segmento ? "Segmento" : "Ingreso reportado al IESS"}>
        {ingreso ? <span className="crediscope-lista-fuerte crediscope-num">{moneda(ingreso)}</span> : null}
        {ingreso && esIngresoMinimoSbu(ingreso, p.fuente_corte) ? <span className="crediscope-lista-sub">{INGRESO_MINIMO_SBU}</span> : null}
        {p.fuente_segmento ? <span className={ingreso ? "crediscope-lista-sub" : undefined}>{ETIQUETA_SEGMENTO[p.fuente_segmento] ?? p.fuente_segmento}</span> : null}
        {ingreso || p.fuente_segmento ? null : <span className="crediscope-muted">—</span>}
      </td>

      <td data-rotulo="Última consulta">
        {p.perfil_at ? <span className="crediscope-num">{formatearFecha(p.perfil_at)}</span> : <span className="crediscope-muted">Sin consultar</span>}
        {aviso ? <span className="crediscope-lista-sub crediscope-lista-cuidado">{aviso}</span> : null}
      </td>

      <td className="crediscope-lista-abrir">
        <Link className="crediscope-abrir" to={rutaDeLaPersona(p.cedula)} aria-label={`Abrir el Expediente de ${nombre ?? p.cedula}`}>
          Abrir
        </Link>
      </td>
    </tr>
  );
}
