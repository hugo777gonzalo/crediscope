import { ALCANCE, FLUJO, NOMBRE_DEL_NIVEL, QUIEN_LA_AJUSTA } from "../../../supabase/functions/_shared/reglas/presentacion.ts";
import { ChevronDown } from "lucide-react";
import { NOMBRE_DEL_ESTANDAR, quienLaMueve } from "../../lib/modeloDeRiesgo.js";
import { plural, porcentaje } from "../../lib/formatos.js";

const oracion = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const fraccion = (f) => (f === 0 ? "0%" : f < 0.001 ? "<0,1%" : porcentaje(f, 1));
const CLASE_DEL_RIESGO = { alto: "crediscope-tag-bad", medio: "crediscope-tag-warn", bajo: "crediscope-tag-neutral" };
const QUIEN_CORTO = { sin_efecto: "Sin efecto hoy", institucion: "La institución", crediscope: "CrediScope", fija: "Fija" };

export function EtiquetaDelImpacto({ regla }) {
  if (regla.sinConectar) return null;
  if (!regla.impacto) return <span className="crediscope-muted">Impacto no medido</span>;
  const { nivel, fraccion: f } = regla.impacto;
  return <span className={`crediscope-regla-impacto crediscope-regla-impacto-${nivel}`}>Impacto {NOMBRE_DEL_NIVEL[nivel].toLowerCase()} · {fraccion(f)}</span>;
}

function Punto({ titulo, children }) {
  return children ? (
    <div>
      <dt>{titulo}</dt>
      <dd>{children}</dd>
    </div>
  ) : null;
}

/** Los valores de la regla, en cada estándar. Marca los que se apartan de la columna de referencia. */
export function TablaDeValores({ valores, columnas, vigente = null, referencia = null }) {
  return (
    <div className="crediscope-regla-valores">
      <table className="crediscope-table">
        <thead>
          <tr>
            <th scope="col">Valor</th>
            {columnas.map((c) => (
              <th scope="col" key={c}>
                {NOMBRE_DEL_ESTANDAR[c]}
                {c === vigente && c !== "vigente" ? " (vigente)" : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {valores.map((v) => (
            <tr key={v.ruta}>
              <th scope="row">{oracion(v.nombre)}</th>
              {columnas.map((c) => (
                <td key={c} className={referencia && v.en[c] !== v.en[referencia] ? "crediscope-regla-distinto" : undefined}>{oracion(v.en[c])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Impacto({ regla }) {
  if (!regla.impacto) return <>No medido. {regla.sinMedida}</>;
  const { personas, soloDetalle, fraccion: f } = regla.impacto;
  return (
    <>
      Al moverla un paso, {personas === 1 ? "cambia" : "cambian"} de salida {plural(personas, "persona")} ({fraccion(f)}).
      {soloDetalle ? ` A otras ${plural(soloDetalle, "persona")} les cambia sólo el score, los requisitos, la oferta o el margen de la IA.` : null}
      {regla.niegaPorSiSola ? " Niega por sí sola." : null}
    </>
  );
}

export default function FichaDeLaRegla({ regla, columnas, vigente, abierta, alternar }) {
  const quien = quienLaMueve(regla);
  // Los textos de las fichas citan los valores de la plantilla Base: con otro valor vigente, la frase diría una cosa y la cifra otra.
  const seAparta = vigente && vigente !== "base" && regla.valores.some((v) => v.en[vigente] !== v.en.base);
  const unico = regla.valores.length === 1 ? regla.valores[0].en[vigente ?? "base"] : null;
  return (
    <article className={`crediscope-regla ${abierta ? "crediscope-regla-abierta" : ""}`}>
      <button type="button" className="crediscope-regla-cabecera" aria-expanded={abierta} onClick={alternar}>
        <span className="crediscope-regla-texto">
          <strong>{regla.nombre}</strong>
          <span>{regla.queDice}{seAparta ? " Son los valores de la plantilla Base." : null}</span>
        </span>
        <span className="crediscope-regla-etiquetas">
          {unico ? <span className="crediscope-regla-valor">{oracion(unico)}</span> : null}
          <EtiquetaDelImpacto regla={regla} />
          <span className={`crediscope-tag ${CLASE_DEL_RIESGO[regla.riesgo.nivel]}`}>Riesgo {NOMBRE_DEL_NIVEL[regla.riesgo.nivel].toLowerCase()}</span>
          <span className="crediscope-tag crediscope-tag-neutral">{QUIEN_CORTO[quien]}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className="crediscope-regla-flecha" />
      </button>
      {abierta ? (
        <div className="crediscope-regla-cuerpo">
          {regla.sinConectar ? <p className="crediscope-regla-sin-efecto"><strong>Cambiarla hoy no tiene efecto.</strong> {regla.sinConectar}</p> : null}
          {!regla.sinConectar && regla.estado !== "en_produccion" ? <p className="crediscope-regla-sin-efecto"><strong>Todavía no se aplica</strong> a los análisis de hoy.</p> : null}
          <dl className="crediscope-regla-puntos">
            <Punto titulo="Qué mide">{regla.queMide}</Punto>
            <Punto titulo="Para qué">{regla.paraQue}</Punto>
            <Punto titulo="Si se endurece">{regla.siSeEndurece}</Punto>
            <Punto titulo="Si se afloja">{regla.siSeAfloja}</Punto>
            <Punto titulo="Impacto"><Impacto regla={regla} /></Punto>
            <Punto titulo="Riesgo si se configura mal">{NOMBRE_DEL_NIVEL[regla.riesgo.nivel]}. {regla.riesgo.porque}</Punto>
            <Punto titulo="A tener en cuenta">{regla.aTenerEnCuenta.join(" ")}</Punto>
            <Punto titulo="Ejemplo">{regla.ejemplo}</Punto>
            <Punto titulo="De dónde sale">{regla.deDonde.length ? oracion(regla.deDonde.join(", ")) : "Las demás fuentes de Proveedor_Info_1"}</Punto>
            <Punto titulo="Quién la ajusta">{QUIEN_LA_AJUSTA[regla.ajusta]}.{regla.topes ? ` ${regla.topes}` : ""}</Punto>
            <Punto titulo="Dónde rige">{FLUJO[regla.flujo]}. {ALCANCE[regla.alcance]}.</Punto>
          </dl>
          {regla.valores.length ? <TablaDeValores valores={regla.valores} columnas={columnas} vigente={vigente} referencia={vigente ?? "base"} /> : null}
        </div>
      ) : null}
    </article>
  );
}
