import { Activity, TrendingUp, TrendingDown } from "lucide-react";
import { TituloTarjeta, Cifra } from "../reporte/Piezas.jsx";
import { formatearValorAval } from "../../lib/avalCampos.js";
import { duracionLegible, mesLegible, mesesHasta } from "../../lib/ingresosCampos.js";
import { entero } from "../../lib/formatos.js";

// Qué tan sostenido es el ingreso: cuánto lleva en el empleo, si aporta
// todos los meses o con huecos, y si el sueldo reportado sube o baja. Un
// ingreso reportado de $1.000 que viene de 24 meses seguidos no es el
// mismo dato que uno que apareció el mes pasado.

// Las 24 barras del historial. Una sola serie -- el total aportado por mes
// -- así que un solo tono y sin leyenda. Los meses sin aporte se dibujan
// como hueco y no se omiten: el hueco es justamente lo que hay que ver.
function GraficoAportes({ detalle, corte }) {
  const meses = mesesHasta(corte, 24);
  const porMes = new Map(detalle.aportesPorMes.map((m) => [m.mes, m]));
  const maximo = Math.max(...detalle.aportesPorMes.map((m) => m.total), 1);
  const conAporte = meses.filter((m) => porMes.has(m)).length;

  return (
    <div>
      <div
        className="crediscope-ing-grafico"
        role="img"
        aria-label={`Aportes al IESS de ${mesLegible(meses[0])} a ${mesLegible(meses[meses.length - 1])}: ${conAporte} de 24 meses con aporte.`}
      >
        {meses.map((mes) => {
          const dato = porMes.get(mes);
          return (
            <div key={mes} className="crediscope-ing-columna">
              {dato ? (
                <div className="crediscope-ing-barra" style={{ height: `${Math.max(3, (dato.total / maximo) * 100)}%` }} />
              ) : (
                <div className="crediscope-ing-hueco" />
              )}
              <span className="crediscope-ing-globo">
                <strong>{mesLegible(mes)}</strong>
                <br />
                {dato
                  ? `${formatearValorAval(dato.total, "dinero")}${dato.empleadores > 1 ? ` · ${dato.empleadores} empleadores` : ""}`
                  : "sin aporte"}
              </span>
            </div>
          );
        })}
      </div>
      <div className="crediscope-ing-eje">
        <span>{mesLegible(meses[0])}</span>
        <span>{mesLegible(meses[12])}</span>
        <span>{mesLegible(meses[meses.length - 1])}</span>
      </div>
    </div>
  );
}

function Variacion({ hoy, antes }) {
  if (!hoy || !antes) return "—";
  const pct = Math.round(((hoy - antes) / antes) * 100);
  if (Math.abs(pct) < 5) return "Igual";
  const Icono = pct > 0 ? TrendingUp : TrendingDown;
  return (
    <span className={pct < 0 ? "crediscope-aval-malo" : undefined} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <Icono size={17} />
      {pct > 0 ? "+" : ""}
      {pct}%
    </span>
  );
}

// La continuidad laboral (fuentes-v5) es la cifra que abre la tarjeta: mide
// la estabilidad total, que la antigüedad en el empleo actual no ve --
// quien cambió de empleo sin dejar de trabajar aparece con una antigüedad
// corta aunque lleve años trabajando. `undefined` = el perfil es anterior
// a la v5; `null` = nunca trabajó con un empleador según el IESS.
function textoContinuidad(co) {
  if (co === undefined) return "—";
  if (co === null) return "Sin trabajo registrado";
  if (!co.vigente) return "0";
  return duracionLegible(co.meses);
}

// Desde fuentes-v6 el aporte propio cuenta en los meses con RUC activo;
// en un perfil v5 (sin mesesCuentaPropiaConRuc) no contaba nunca, y el
// texto tiene que decir la regla con que se calculó ESE número.
function explicacionContinuidad(co) {
  if (co === undefined) return "Existe desde la versión fuentes-v5 de las reglas: reconsultá para verla.";
  const regla =
    co?.mesesCuentaPropiaConRuc === undefined
      ? "No cuentan los aportes voluntarios ni unipersonales."
      : "El aporte por cuenta propia cuenta sólo en los meses con RUC activo.";
  if (co === null) return `El IESS no registra trabajo con un empleador ni actividad propia con RUC activo. ${regla}`;
  const empleadores = `${co.empleadores} ${co.empleadores === 1 ? "empleador" : "empleadores"}`;
  const huecos = co.mesesSinAporte ? `, ${co.mesesSinAporte} ${co.mesesSinAporte === 1 ? "mes" : "meses"} sin aporte entre empleos` : ", sin meses vacíos";
  const propios = co.mesesCuentaPropiaConRuc
    ? ` (${duracionLegible(co.mesesCuentaPropiaConRuc)} por cuenta propia con RUC activo)`
    : "";
  const tramo = `de ${mesLegible(co.desde)} a ${mesLegible(co.hasta)}: ${duracionLegible(co.meses)}${propios} con ${empleadores}${huecos}`;
  return co.vigente
    ? `Trabaja sin interrupciones de más de ${co.toleranciaMeses} meses ${tramo}. ${regla}`
    : `Hoy no trabaja con un empleador ni por cuenta propia con RUC activo. Su última continuidad fue ${tramo}.`;
}

export default function Estabilidad({ f, laboral }) {
  const d = f.detalle ?? null;
  const promedio6 = d?.promedioUltimos6 ?? laboral?.ingresoPromedioUltimos6Meses ?? null;
  const continuidad = d ? d.continuidadLaboral : undefined;
  // Hasta estructura-v14 (2026-10-20) la antigüedad contaba cualquier
  // afiliación vigente y la continuidad sólo el trabajo: 46 de 2.567 perfiles
  // mostraban una antigüedad mayor que la continuidad, o una antigüedad de
  // años al lado de una continuidad en 0, sin nada que lo explicara. Con la
  // regla nueva no pasa; queda en los perfiles armados antes, hasta
  // reconsultar. Un mes de diferencia es redondeo: una se mide por día y la
  // otra por mes.
  const antiguedad = laboral?.antiguedadEmpleoActualMeses ?? null;
  const antiguedadDeOtraRegla = Boolean(continuidad) && antiguedad !== null && (!continuidad.vigente || continuidad.meses + 1 < antiguedad);
  // Sin aportes en el último año no hay promedio, y se dice hasta cuándo trabajó (negocio, 2026-12-26). Hasta estructura-v42 se mostraba el
  // promedio de los últimos meses que hubiera, aunque fueran de hace años.
  const trabajoHasta = !promedio6 && d?.mesesConAporteUltimos12 === 0 && continuidad && !continuidad.vigente ? continuidad.hasta : null;
  const promedioIgualAlActual = Boolean(promedio6) && Math.round(promedio6 * 100) === Math.round((f.pisoIngresoMensualReportado ?? 0) * 100);

  return (
    <div className="crediscope-card">
      <TituloTarjeta Icono={Activity}>Estabilidad y trayectoria</TituloTarjeta>

      <div className="crediscope-aval-cifras">
        {d ? (
          <Cifra etiqueta="Continuidad laboral" titulo={explicacionContinuidad(continuidad)}>
            <span className={continuidad && !continuidad.vigente ? "crediscope-aval-malo" : undefined}>{textoContinuidad(continuidad)}</span>
          </Cifra>
        ) : null}
        <Cifra
          etiqueta="Antigüedad en el empleo actual"
          titulo="Según el IESS, con la regla de la continuidad: el aporte por cuenta propia cuenta desde que abrió el RUC, y el voluntario sin RUC o el del hogar no es un empleo. Se informa sólo con 3 meses o más de evidencia en ese empleo."
        >
          {duracionLegible(laboral?.antiguedadEmpleoActualMeses)}
        </Cifra>
        {/* Cuando el empleo más largo es el actual, las dos cifras de al lado
            eran la misma duración. */}
        <Cifra etiqueta="Empleo más largo registrado">
          {laboral?.duracionEmpleoMasLargoMeses != null && laboral.duracionEmpleoMasLargoMeses === laboral.antiguedadEmpleoActualMeses
            ? "El actual"
            : duracionLegible(laboral?.duracionEmpleoMasLargoMeses)}
        </Cifra>
        <Cifra etiqueta="Empleadores en 2 años">
          {entero(laboral?.numeroEmpleadoresUltimos24Meses)}
        </Cifra>
        {d ? (
          <Cifra etiqueta="Meses con aporte, último año">
            <span className={d.mesesConAporteUltimos12 < 12 && d.mesesConAporteUltimos12 > 0 ? "crediscope-aval-malo" : d.mesesConAporteUltimos12 === 12 ? "crediscope-aval-bueno" : undefined}>
              {d.mesesConAporteUltimos12} de 12
            </span>
          </Cifra>
        ) : null}
        {/* En 1.093 de las 1.713 personas con monto (medido el 2026-10-19) el
            promedio es el mismo ingreso del encabezado: dicho con palabras,
            la cifra no se repite y lo que importa -- que no varió -- se lee
            igual. */}
        <Cifra
          etiqueta="Promedio declarado, 6 meses"
          titulo={
            promedioIgualAlActual
              ? `Promedio de los meses con aporte: ${formatearValorAval(promedio6, "dinero")}, lo mismo que el ingreso reportado al IESS del encabezado.`
              : trabajoHasta
                ? "En los últimos 12 meses no hay aportes al IESS: no hay un promedio reciente."
                : "Promedio de los meses con aporte. Es lo reportado al IESS, igual que el del encabezado."
          }
        >
          {promedioIgualAlActual ? "Igual al actual" : promedio6 ? formatearValorAval(promedio6, "dinero") : trabajoHasta ? `Trabajó hasta ${mesLegible(trabajoHasta)}` : "—"}
        </Cifra>
        {d ? (
          <Cifra etiqueta="Frente a hace un año" titulo={d.totalHace12Meses ? `Hace 12 meses: ${formatearValorAval(d.totalHace12Meses, "dinero")}` : "Sin aporte hace 12 meses"}>
            <Variacion hoy={f.pisoIngresoMensualReportado} antes={d.totalHace12Meses} />
          </Cifra>
        ) : null}
      </div>

      {antiguedadDeOtraRegla ? (
        <p className="crediscope-aval-nota" style={{ marginTop: -4 }}>
          La antigüedad de este perfil cuenta también el aporte por cuenta propia sin RUC activo, o una afiliación que no es
          trabajo, y la continuidad no. Desde el 20/10/2026 las dos usan la misma regla: reconsultá para ponerlo al día.
        </p>
      ) : null}

      {/* La explicación de la continuidad es larga y cambia con cada caso:
          plegada, para que la tarjeta se lea de un vistazo. */}
      {d ? (
        <details className="crediscope-ing-desplegable" style={{ marginTop: -4, marginBottom: 12 }}>
          <summary>Cómo se midió la continuidad</summary>
          <div className="crediscope-ing-desplegado">{explicacionContinuidad(continuidad)}</div>
        </details>
      ) : null}

      {d && d.aportesPorMes.length > 0 ? (
        <section className="crediscope-aval-subseccion">
          <p className="crediscope-aval-subtitulo">
            Aportes al IESS mes a mes <small>· total declarado, últimos 24 meses</small>
          </p>
          <GraficoAportes detalle={d} corte={f.corteIessUsado} />
        </section>
      ) : d ? (
        <p className="crediscope-aval-nota">Sin aportes al IESS en los últimos 24 meses.</p>
      ) : (
        <p className="crediscope-aval-nota">
          El historial mes a mes, la actividad económica y la renta por año existen desde la versión fuentes-v4 de las reglas.
          Esta clasificación es {f.version ?? "anterior"}: reconsultá para verlos.
        </p>
      )}
    </div>
  );
}
