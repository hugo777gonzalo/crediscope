import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from "lucide-react";
import { moneda } from "../../lib/formatos.js";
import InfoTooltip from "../InfoTooltip.jsx";
import MedidorDeCarga, { escalaDelMedidor } from "./MedidorDeCarga.jsx";
import {
  INGRESO_ESTIMADO_MAXIMO,
  NOMBRE_DEL_COMPONENTE,
} from "../../../supabase/functions/_shared/textos-de-la-capacidad.ts";
import { NOMBRE_DEL_NIVEL_DE_RIESGO } from "../../../supabase/functions/_shared/textos-de-la-salida.ts";

// El resultado de la capacidad de pago: el veredicto, la frase de lo que lo sostiene, un medidor con lo que ya paga,
// lo que sumaría este crédito y el tope, y el Ingreso Estimado Máximo. Con `ingreso` (capacidad-v9) la frase sale de
// la escalera. Sin él es una solicitud calculada con capacidad-v7, que se sigue leyendo como se calculó.

export const VEREDICTOS = {
  alcanza: { titulo: "Le alcanza", Icono: CheckCircle2 },
  justo: { titulo: "Le alcanza, pero justo", Icono: AlertTriangle },
  extendida: { titulo: "Le alcanza con la carga extendida", Icono: AlertTriangle },
  no_alcanza: { titulo: "No le alcanza", Icono: XCircle },
  sin_ingreso: { titulo: "No se puede medir", Icono: HelpCircle },
};

// El mayor ingreso que dan las evidencias: se ve siempre, y no cambia el veredicto (negocio, 2026-12-01, V18).
function IngresoEstimadoMaximo({ maximo }) {
  const sinVerificar = maximo && (maximo.peldano === "minimo_certificado" || maximo.peldano === "declarado");
  return (
    <div className="crediscope-capacidad-comparacion">
      <p style={{ margin: 0 }}>
        {INGRESO_ESTIMADO_MAXIMO}: <strong>{maximo ? moneda(maximo.ingreso, 2) : "Sin medir"}</strong>{" "}
        <InfoTooltip etiqueta={`Qué es el ${INGRESO_ESTIMADO_MAXIMO}`}>
          El mayor ingreso que dan las evidencias, incluidas las no verificadas. Es un tope informativo: no sostiene el cálculo ni cambia el veredicto.
        </InfoTooltip>
        {sinVerificar ? <span className="crediscope-tag crediscope-tag-warn" style={{ marginLeft: 8 }}>Sin verificar</span> : null}
      </p>
      {maximo ? (
        <p className="crediscope-credito-ayuda" style={{ margin: "4px 0 0" }}>
          Sale de: {NOMBRE_DEL_COMPONENTE[maximo.componente] ?? maximo.componente}
        </p>
      ) : null}
    </div>
  );
}

export default function VeredictoDeCapacidad({ capacidad: c, ingreso = null, soloIess = null, nivelDeRiesgo = null }) {
  const { titulo, Icono } = VEREDICTOS[c.veredicto];
  const deCien = (fraccion) => moneda(Math.round(fraccion * 100));
  const yaSupera = (c.cargaActual ?? 0) >= 1;
  // Con la escalera, la cuenta es sobre el peldaño que sostiene o, si ninguno, el más fuerte que puede sostener.
  const quienDecide = ingreso?.sostieneElCalculo?.numero ?? ingreso?.escalera.find((x) => !x.hipotetico && x.veredicto !== "no_sostiene")?.numero;
  // Sólo con el sueldo la cuenta es sobre lo que recibe; con otro peldaño, sobre lo que se acepta de él.
  const sobreElSueldo = !ingreso || quienDecide === 1;
  // Con mal comportamiento no hay una carga propia: rige la general y no se dice que sale del riesgo.
  const porSuRiesgo = nivelDeRiesgo && nivelDeRiesgo !== "mal_comportamiento" ? ` por su riesgo ${NOMBRE_DEL_NIVEL_DE_RIESGO[nivelDeRiesgo]}` : "";
  const suIngreso = sobreElSueldo ? (c.ingresoDeclarado ? "su ingreso declarado" : "su ingreso neto") : "el ingreso aceptado";
  const deSuIngreso = sobreElSueldo ? `de ${suIngreso}` : "del ingreso aceptado";
  // Lo calculado con capacidad-v7 no trae la escalera: la cifra del ingreso va en la frase.
  const cifraDelIngreso = ingreso ? "" : ` (${moneda(c.ingresoNeto, 2)})`;
  // La cota (3) prueba que paga, no cuánto gana: el análisis la llama «Sin verificar» y pide confirmarla. Acá salía en verde y sin aclaración
  // (negocio, 2026-12-25).
  const sinVerificar = c.ingresoDeclarado
    ? "Con el Ingreso declarado, sin verificar"
    : quienDecide === 4
      ? "Con un ingreso estimado, sin verificar"
      : quienDecide === 3
        ? "Ingreso sin verificar"
        : null;

  return (
    <section className={`crediscope-capacidad-veredicto crediscope-capacidad-${c.veredicto}`} aria-live="polite">
      <p className="crediscope-capacidad-titulo">
        <Icono size={26} aria-hidden="true" />
        {titulo}
      </p>
      {sinVerificar ? (
        <p style={{ margin: "8px 0 0" }}>
          <span className="crediscope-tag crediscope-tag-warn">{sinVerificar}</span>
        </p>
      ) : null}
      {ingreso ? <p className="crediscope-capacidad-frase">{ingreso.explicacion}</p> : null}

      {c.veredicto === "sin_ingreso" ? (
        ingreso ? null : (
          <p className="crediscope-capacidad-frase">
            No hay un ingreso reportado al IESS con el que comparar la cuota de {moneda(c.cuotaNueva, 2)}. Completá el Ingreso declarado con lo que la
            persona dice recibir, o pedí un documento que lo confirme.
          </p>
        )
      ) : (
        <>
          {yaSupera ? (
            <p className="crediscope-capacidad-frase">
              Lo que ya paga por mes (<strong>{moneda(c.obligacionesActuales, 2)}</strong>) es más que {suIngreso}
              {cifraDelIngreso}: no hay espacio para otra cuota.
            </p>
          ) : (
            <p className="crediscope-capacidad-frase">
              Con este crédito, de cada {moneda(100)} {sobreElSueldo ? "que recibe" : "del ingreso aceptado"} se irían{" "}
              <strong>{deCien(c.cargaConElCredito)}</strong> en cuotas.{" "}
              {c.veredicto === "extendida" ? `La carga máxima es de ${deCien(c.cargaMaxima)}: pasa con la extendida.` : `La institución acepta hasta ${deCien(c.cargaMaxima)}${porSuRiesgo}.`}
            </p>
          )}

          <MedidorDeCarga c={c} deSuIngreso={deSuIngreso} />
          <p className="crediscope-capacidad-pie">
            {c.disponibleDespues >= 0
              ? `Le quedarían ${moneda(c.disponibleDespues, 2)} por mes ${deSuIngreso}${ingreso ? "" : ` de ${moneda(c.ingresoNeto, 2)}`}.`
              : `Con este crédito le faltarían ${moneda(-c.disponibleDespues, 2)} por mes para cubrir todas sus cuotas.`}
            {escalaDelMedidor(c) > 1 ? ` La línea punteada marca todo ${suIngreso}.` : ""}
          </p>
        </>
      )}

      {ingreso ? <IngresoEstimadoMaximo maximo={ingreso.capacidadMaxima} /> : null}

      {soloIess ? (
        <p className="crediscope-capacidad-comparacion">
          {soloIess.veredicto === "sin_ingreso" ? (
            <>Con sólo lo reportado al IESS no se podría medir: no tiene un ingreso reportado.</>
          ) : (
            <>
              Con sólo lo reportado al IESS ({moneda(soloIess.ingresoNeto, 2)} netos): <strong>{VEREDICTOS[soloIess.veredicto].titulo}</strong>.
            </>
          )}
        </p>
      ) : null}
    </section>
  );
}
