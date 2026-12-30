import { Link } from "react-router-dom";
import RecomendacionBadge from "../components/RecomendacionBadge.jsx";
import { Buscador, EstadosDeLaLista, Filtro, ListaDeControl, PieDeLaLista, SinFilas } from "../components/lista/PiezasDeLaLista.jsx";
import AvisoDeError from "../components/ui/AvisoDeError.jsx";
import Cargando from "../components/ui/Cargando.jsx";
import { colorScore } from "../lib/bandeja.js";
import { hoyEcuador } from "../lib/fechas.js";
import {
  creditoDeLaFila,
  detalleDeLaRecomendacion,
  detalleDelCredito,
  enQueEstaLaFila,
  ETAPAS_DE_LA_BANDEJA,
  FILTROS_DE_LA_BANDEJA,
  filtrosDeLaBandeja,
  hayFiltros,
  ORDENES_DE_LA_BANDEJA,
  otrasDeLaFila,
  rutaDeLaSolicitud,
  SIN_SOLICITUDES,
  vigenciaDeLaFila,
} from "../lib/listas.js";
import { getBandejaDeSolicitudes } from "../lib/listasDeLaBase.js";
import { nombreCorto } from "../lib/perfilClienteCampos.js";
import { CLASE_DE_LA_RESPUESTA } from "../lib/solicitudDeLaPersona.js";
import { useLista } from "../lib/useLista.js";

// La bandeja: una fila por SOLICITUD (negocio, 2026-12-29). Hasta la 171 listaba personas; ésas tienen su propia pantalla (Personas.jsx).
// Abre en lo que espera una respuesta, con lo que vence antes arriba.
export default function Solicitudes() {
  const { datos, cargando, error, filtros, cambiar, limpiar } = useLista({ ruta: "/solicitudes", leerFiltros: filtrosDeLaBandeja, traer: getBandejaDeSolicitudes });
  const conFiltros = hayFiltros(filtros);

  return (
    <div className="crediscope-pantalla-lista">
      <header className="crediscope-lista-titulo">
        <h2>Bandeja de solicitudes</h2>
        <Link className="crediscope-btn" to="/solicitud/nueva">
          Nueva solicitud
        </Link>
      </header>

      <EstadosDeLaLista
        rotulo="En qué está la solicitud"
        estados={ETAPAS_DE_LA_BANDEJA}
        conteos={datos?.conteos}
        elegido={filtros.estado}
        // Cada estado tiene su orden y sus filtros propios: los del anterior dejarían la lista a medias.
        alElegir={(estado) => cambiar({ estado, orden: "", respuesta: "", seguimiento: "", desde: "", hasta: "" })}
      />

      <section className="crediscope-card crediscope-lista-caja" aria-label="Solicitudes">
        <div className="crediscope-bandeja-filtros">
          <Buscador id="b-q" aplicado={filtros.busqueda} alBuscar={(q) => cambiar({ q })} />
          <Filtro id="b-recomendacion" rotulo="Recomendación" sinElegir="Todas" valor={filtros.recomendada} opciones={FILTROS_DE_LA_BANDEJA.recomendada} alCambiar={(recomendada) => cambiar({ recomendada })} />
          {filtros.hayRespuestas ? (
            <>
              <Filtro id="b-respuesta" rotulo="Respuesta" sinElegir="Todas" valor={filtros.respuesta} opciones={FILTROS_DE_LA_BANDEJA.respuesta} alCambiar={(respuesta) => cambiar({ respuesta })} />
              <Filtro id="b-seguimiento" rotulo="Seguimiento" sinElegir="Todos" valor={filtros.seguimiento} opciones={FILTROS_DE_LA_BANDEJA.seguimiento} alCambiar={(seguimiento) => cambiar({ seguimiento })} />
            </>
          ) : null}
          <Filtro id="b-origen" rotulo="Origen" sinElegir="Todos" valor={filtros.origen} opciones={FILTROS_DE_LA_BANDEJA.origen} alCambiar={(origen) => cambiar({ origen })} />
          {filtros.hayFechas ? (
            <>
              <div className="crediscope-filtro">
                <label htmlFor="b-desde">Ingresada desde</label>
                <input id="b-desde" type="date" max={hoyEcuador()} value={filtros.desde} onChange={(e) => cambiar({ desde: e.target.value })} />
              </div>
              <div className="crediscope-filtro">
                <label htmlFor="b-hasta">Hasta</label>
                <input id="b-hasta" type="date" max={hoyEcuador()} value={filtros.hasta} onChange={(e) => cambiar({ hasta: e.target.value })} />
              </div>
            </>
          ) : null}
          <Filtro id="b-orden" rotulo="Ordenar por" valor={filtros.orden} opciones={ORDENES_DE_LA_BANDEJA} alCambiar={(orden) => cambiar({ orden })} />
        </div>

        {error ? <AvisoDeError error={error} /> : null}
        {cargando && !datos ? <Cargando /> : null}
        {datos && !datos.filas.length ? (
          <SinFilas texto={conFiltros ? "Ninguna solicitud coincide con estos filtros." : SIN_SOLICITUDES[filtros.estado]} conFiltros={conFiltros} alLimpiar={limpiar} />
        ) : null}

        {datos?.filas.length ? (
          <div className="crediscope-bandeja-scroll" aria-busy={cargando}>
            <table className="crediscope-lista">
              <thead>
                <tr>
                  <th scope="col" style={{ width: "19%" }}>Persona</th>
                  <th scope="col" style={{ width: "22%" }}>Crédito pedido</th>
                  <th scope="col" style={{ width: "21%" }}>Recomendación</th>
                  <th scope="col" style={{ width: "7%" }}>Score</th>
                  <th scope="col" style={{ width: "22%" }}>En qué está</th>
                  <th scope="col" style={{ width: "9%" }}><span className="crediscope-solo-lectores">Abrir</span></th>
                </tr>
              </thead>
              <tbody>
                {datos.filas.map((f) => (
                  <FilaDeLaBandeja key={f.id} f={f} />
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {datos ? <PieDeLaLista datos={datos} cargando={cargando} uno="solicitud" varios="solicitudes" alCambiar={(pagina) => cambiar({ pagina })} /> : null}
      </section>
    </div>
  );
}

function FilaDeLaBandeja({ f }) {
  const nombre = nombreCorto(f.nombre);
  const credito = creditoDeLaFila(f);
  const otras = otrasDeLaFila(f);
  const situacion = enQueEstaLaFila(f);
  const vigencia = vigenciaDeLaFila(f);
  const detalle = detalleDeLaRecomendacion(f);

  return (
    <tr>
      <td data-rotulo="Persona">
        {nombre ? <span className="crediscope-lista-fuerte">{nombre}</span> : null}
        <span className={nombre ? "crediscope-lista-sub crediscope-num" : "crediscope-lista-fuerte crediscope-num"}>{f.identificacion}</span>
        {otras ? (
          <Link className="crediscope-lista-enlace" to={otras.a}>
            {otras.texto}
          </Link>
        ) : null}
      </td>

      <td data-rotulo="Crédito pedido">
        <span className="crediscope-lista-fuerte crediscope-num">{credito}</span>
        <span className="crediscope-lista-sub">{detalleDelCredito(f)}</span>
      </td>

      <td data-rotulo={f.recomendada || detalle ? "Recomendación" : undefined}>
        <RecomendacionBadge recomendacion={f.recomendacion} salida={f.salida} size="small" />
        {detalle ? <span className="crediscope-lista-sub">{detalle}</span> : null}
        {f.tiene_bloqueante ? <ListaDeControl /> : null}
      </td>

      <td data-rotulo={f.score === null ? undefined : "Score"}>
        {f.score === null ? null : (
          <span className="crediscope-lista-score" style={{ color: colorScore(f.score) }}>
            {f.score}
          </span>
        )}
      </td>

      <td data-rotulo="En qué está">
        {situacion.respuesta ? (
          <span className={`crediscope-tag ${CLASE_DE_LA_RESPUESTA[situacion.respuesta]}`}>{situacion.estado}</span>
        ) : (
          <span className="crediscope-lista-fuerte">{situacion.estado}</span>
        )}
        {situacion.detalle ? <span className="crediscope-lista-sub">{situacion.detalle}</span> : null}
        {vigencia ? <span className={`crediscope-lista-sub${vigencia.tono ? ` crediscope-lista-${vigencia.tono}` : ""}`}>{vigencia.texto}</span> : null}
      </td>

      <td className="crediscope-lista-abrir">
        <Link className="crediscope-abrir" to={rutaDeLaSolicitud(f)} aria-label={`Abrir la solicitud de ${nombre ?? f.identificacion}: ${credito}`}>
          Abrir
        </Link>
      </td>
    </tr>
  );
}
