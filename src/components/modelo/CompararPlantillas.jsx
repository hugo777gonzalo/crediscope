import { SALIDAS } from "../../../supabase/functions/_shared/estandar/estandar.ts";
import { NOMBRE_DE_LA_SALIDA } from "../../../supabase/functions/_shared/textos-de-la-salida.ts";
import { diferencias, IMPACTO, NOMBRE_DEL_ESTANDAR, PASOS } from "../../lib/modeloDeRiesgo.js";
import { entero, moneda, plural, porcentajeDe } from "../../lib/formatos.js";
import { formatearDia } from "../../lib/fechas.js";
import { etiquetaDeLaSalida } from "../RecomendacionBadge.jsx";
import InfoTooltip from "../InfoTooltip.jsx";
import { EtiquetaDelImpacto, TablaDeValores } from "./FichaDeLaRegla.jsx";

function QuePasaConLaCartera({ columnas }) {
  return (
    <section className="crediscope-card" aria-labelledby="cartera-por-plantilla">
      <h3 id="cartera-por-plantilla" style={{ marginTop: 0 }}>
        Qué sale para la cartera con cada una
        <InfoTooltip etiqueta="Cómo se midió">
          Salida de las reglas antes de la IA, si cada persona pidiera {moneda(5000)} a 36 meses. Medido el {formatearDia(IMPACTO.medidoEl)} sobre{" "}
          {plural(IMPACTO.analizables, "persona")} con información suficiente, de {entero(IMPACTO.personas)}.
        </InfoTooltip>
      </h3>
      <div className="crediscope-regla-valores">
        <table className="crediscope-table crediscope-modelo-cartera">
          <thead>
            <tr>
              <th scope="col">Salida</th>
              {columnas.map((c) => <th scope="col" key={c}>{NOMBRE_DEL_ESTANDAR[c]}</th>)}
            </tr>
          </thead>
          <tbody>
            {SALIDAS.map((s) => (
              <tr key={s}>
                <th scope="row">{NOMBRE_DE_LA_SALIDA[s]}</th>
                {columnas.map((c) => {
                  const medida = IMPACTO.plantillas[c];
                  if (!medida) return <td key={c} className="crediscope-muted">No medido</td>;
                  const n = medida[s] ?? 0;
                  return (
                    <td key={c}>
                      <span className="crediscope-modelo-barra" aria-hidden="true">
                        <span style={{ width: n ? `max(${(n / IMPACTO.analizables) * 100}%, 3px)` : 0, background: etiquetaDeLaSalida(s).color }} />
                      </span>
                      {porcentajeDe(n, IMPACTO.analizables, 1)} <span className="crediscope-muted">({entero(n)})</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function CompararPlantillas({ modelo, a, b, elegir, alAbrir }) {
  const distintas = diferencias(modelo.reglas, a, b);
  const valores = distintas.reduce((n, d) => n + d.valores.length, 0);
  const opciones = modelo.columnas.map((c) => <option key={c} value={c}>{NOMBRE_DEL_ESTANDAR[c]}</option>);
  return (
    <>
      <div className="crediscope-card crediscope-bandeja-filtros">
        <div className="crediscope-filtro">
          <label htmlFor="modelo-a">Comparar</label>
          <select id="modelo-a" value={a} onChange={(e) => elegir({ a: e.target.value })}>{opciones}</select>
        </div>
        <div className="crediscope-filtro">
          <label htmlFor="modelo-b">Con</label>
          <select id="modelo-b" value={b} onChange={(e) => elegir({ b: e.target.value })}>{opciones}</select>
        </div>
      </div>
      <QuePasaConLaCartera columnas={a === b ? [a] : [a, b]} />
      <section className="crediscope-card" aria-labelledby="valores-distintos">
        <h3 id="valores-distintos" style={{ marginTop: 0 }}>En qué se diferencian</h3>
        <p className="crediscope-muted" role="status">
          {a === b ? "Elegí dos distintas para comparar sus valores."
            : distintas.length ? `${plural(valores, "valor", "valores")} en ${plural(distintas.length, "regla")}. Las demás son iguales.`
            : "Las dos tienen los mismos valores."}
        </p>
        {PASOS.map((p) => {
          const suyas = distintas.filter((d) => d.regla.paso === p.clave);
          return suyas.length ? (
            <div key={p.clave} className="crediscope-modelo-grupo">
              <h4>{p.nombre}</h4>
              {suyas.map(({ regla, valores: v }) => (
                <div key={regla.id} className="crediscope-modelo-distinta">
                  <div>
                    <button type="button" className="crediscope-modelo-enlace" onClick={() => alAbrir(regla)}>{regla.nombre}</button>
                    <EtiquetaDelImpacto regla={regla} />
                  </div>
                  <TablaDeValores valores={v} columnas={[a, b]} />
                </div>
              ))}
            </div>
          ) : null;
        })}
      </section>
    </>
  );
}
