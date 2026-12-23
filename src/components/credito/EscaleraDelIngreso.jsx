import { Wallet } from "lucide-react";
import { mesAnio, moneda, porcentaje } from "../../lib/formatos.js";
import Aviso from "../ui/Aviso.jsx";
import {
  APORTES_AL_IESS,
  AVISO_SIN_INGRESO,
  NOMBRE_DEL_PELDANO,
  NOMBRE_DEL_TIPO_DE_PERSONA,
} from "../../../supabase/functions/_shared/textos-de-la-capacidad.ts";

// La escalera del ingreso: cada evidencia medida por separado, de la más fuerte a la más débil. La comparten la
// capacidad de pago y la solicitud. Lee la forma de la respuesta (`ingreso` y `datos`): una solicitud calculada con
// capacidad-v7 no la trae y no la dibuja.

const VEREDICTO_DEL_PELDANO = { alcanza: "Alcanza", justo: "Justo", extendida: "Con la carga extendida", no_alcanza: "No alcanza" };

function porQueNoSostiene(fila, escalera) {
  if (fila.peldano === "cota_por_credito_otorgado" && fila.ingresoAceptado === null) return "No crea espacio para otra cuota";
  if (fila.peldano === "declarado") {
    const hayVerificado = escalera.some((c) => !c.hipotetico && c.numero <= 2);
    return hayVerificado && fila.ingresoAceptado > 0 ? "No sostiene: hay un ingreso verificado" : "Sin respaldo";
  }
  if (fila.componentes) return "El estándar no acepta el adicional";
  if (fila.peldano === "minimo_certificado") return "El estándar no lo acepta";
  return "No sostiene";
}

function resultadoDeLaFila(fila, escalera) {
  if (fila.veredicto === "no_sostiene") return porQueNoSostiene(fila, escalera);
  const hasta = fila.montoMaximoAlPlazo ? ` · hasta ${moneda(Math.floor(fila.montoMaximoAlPlazo))}` : "";
  return `${VEREDICTO_DEL_PELDANO[fila.veredicto] ?? fila.veredicto}${hasta}`;
}

// De qué sale la cifra de un peldaño, cuando se puede decir con los datos del cálculo.
function DetalleDeLaFila({ fila, datos, aportePersonalIess }) {
  if (fila.componentes) {
    return fila.componentes.map((c) => (
      <span key={c.clave} className="crediscope-celda-sub">
        {c.clave === "adicional_estimado" ? "Ingreso adicional estimado" : "Sueldo neto"}: {moneda(c.montoMensual, 2)}
        {c.fraccionAceptada < 1 ? `, se toma el ${porcentaje(c.fraccionAceptada)}` : ""}
      </span>
    ));
  }
  const tipo = fila.peldano === "verificado_por_un_tercero" ? "sueldo" : fila.peldano === "cota_por_credito_otorgado" ? "aporte_propio" : null;
  const ingresos = tipo && datos ? datos.ingresos.filter((x) => x.tipo === tipo) : [];
  return (
    <>
      {ingresos.map((x, i) => (
        <span key={i} className="crediscope-celda-sub">
          {x.concepto}: {moneda(x.montoMensual, 2)}
          {x.esIngresoMinimoSbu ? <span className="crediscope-tag crediscope-tag-warn" style={{ marginLeft: 8 }}>Ingreso Mínimo SBU</span> : null}
        </span>
      ))}
      {tipo === "sueldo" && ingresos.length > 0 && aportePersonalIess ? (
        <span className="crediscope-celda-sub">Menos el aporte personal al IESS ({porcentaje(aportePersonalIess, 2)})</span>
      ) : null}
      {fila.fraccionAceptada > 0 && fila.fraccionAceptada < 1 ? <span className="crediscope-celda-sub">Se toma el {porcentaje(fila.fraccionAceptada)}</span> : null}
    </>
  );
}

function Fila({ fila, escalera, sostiene, datos, aportePersonalIess }) {
  return (
    <div className="crediscope-capacidad-fila crediscope-escalera-fila">
      <span>
        {NOMBRE_DEL_PELDANO[fila.peldano] ?? fila.peldano}
        {fila.hipotetico ? <span className="crediscope-tag crediscope-tag-neutral" style={{ marginLeft: 8 }}>Si se presenta</span> : null}
        {sostiene ? <span className="crediscope-tag crediscope-tag-ok" style={{ marginLeft: 8 }}>Sostiene el cálculo</span> : null}
        {fila.peldano === "declarado" || fila.peldano === "minimo_certificado" ? (
          <span className="crediscope-tag crediscope-tag-warn" style={{ marginLeft: 8 }}>{fila.peldano === "declarado" ? "Sin verificar" : "Estimado"}</span>
        ) : null}
        <DetalleDeLaFila fila={fila} datos={datos} aportePersonalIess={aportePersonalIess} />
      </span>
      <span className={fila.hipotetico || fila.veredicto === "no_sostiene" ? "crediscope-escalera-tenue" : undefined}>
        {fila.ingresoAceptado > 0 ? moneda(fila.ingresoAceptado, 2) : "—"}
        <span className="crediscope-celda-sub">{resultadoDeLaFila(fila, escalera)}</span>
      </span>
    </div>
  );
}

function textoDelEstandar(estandar) {
  if (!estandar) return null;
  const nombre = { base: "Base", conservadora: "Conservadora", optimista: "Optimista" }[estandar.plantilla] ?? estandar.plantilla;
  return estandar.origen === "institucion" ? "Estándar de la institución" : `Estándar: plantilla ${nombre}`;
}

export default function EscaleraDelIngreso({ ingreso, datos, estandar = null, aportePersonalIess = null }) {
  const escalera = ingreso.escalera;
  const sostiene = ingreso.sostieneElCalculo?.numero ?? null;
  const sinAportes = datos?.ingresosSinConsultar?.includes(APORTES_AL_IESS);
  const sinSueldo = !escalera.some((c) => c.numero === 1);
  const delIess = datos?.corteIess ? `IESS: información de ${mesAnio(datos.corteIess)}` : null;

  return (
    <section className="crediscope-card">
      <h3 className="crediscope-capacidad-subtitulo">
        <Wallet size={17} aria-hidden="true" />
        De dónde sale el ingreso
      </h3>
      <p className="crediscope-muted" style={{ margin: "0 0 4px" }}>
        Tipo de persona: {NOMBRE_DEL_TIPO_DE_PERSONA[ingreso.tipoDePersona] ?? ingreso.tipoDePersona}
      </p>

      <div className="crediscope-capacidad-lista">
        {sinSueldo ? (
          <div className="crediscope-capacidad-fila crediscope-capacidad-fila-tenue">
            <span>{NOMBRE_DEL_PELDANO.verificado_por_un_tercero}</span>
            <span>{sinAportes ? "No se pudo consultar" : "Sin sueldo reportado"}</span>
          </div>
        ) : null}
        {escalera.map((fila, i) => (
          <Fila
            key={i}
            fila={fila}
            escalera={escalera}
            sostiene={!fila.hipotetico && fila.numero === sostiene}
            datos={datos}
            aportePersonalIess={aportePersonalIess}
          />
        ))}
      </div>

      {ingreso.sensibilidad.length > 0 ? (
        <details className="crediscope-plegable" style={{ marginTop: 12 }}>
          <summary>Con menos ingreso</summary>
          <div className="crediscope-capacidad-lista">
            {ingreso.sensibilidad.map((x) => (
              <div key={x.menosIngreso} className="crediscope-capacidad-fila">
                <span>
                  {porcentaje(x.menosIngreso)} menos: {moneda(x.ingresoAceptado, 2)}
                </span>
                <span>{resultadoDeLaFila({ ...x, peldano: null }, escalera)}</span>
              </div>
            ))}
          </div>
        </details>
      ) : null}

      <p className="crediscope-capacidad-origen">{[delIess, textoDelEstandar(estandar)].filter(Boolean).join(" · ")}</p>
    </section>
  );
}

export function DiferenciasDelIngreso({ ingreso }) {
  if (!ingreso || ingreso.diferencias.length === 0) return null;
  return (
    <Aviso tipo="advertencia" titulo="Diferencias entre las evidencias">
      <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
        {ingreso.diferencias.map((d) => (
          <li key={d.clave}>{d.detalle}</li>
        ))}
      </ul>
    </Aviso>
  );
}

// Los avisos del cálculo. «No hay un ingreso…» ya lo dice la frase del veredicto.
export function AvisosDeLaCapacidad({ capacidad }) {
  const avisos = capacidad.avisos.filter((a) => a !== AVISO_SIN_INGRESO);
  if (avisos.length === 0) return null;
  return (
    <Aviso tipo="advertencia" titulo="Lo que este cálculo no ve">
      <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
        {avisos.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </Aviso>
  );
}
