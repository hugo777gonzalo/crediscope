import { BadgeDollarSign, ShieldCheck, FileClock, Wallet } from "lucide-react";
import { NOMBRE_DE_LA_CAPACIDAD, NOMBRE_DEL_NIVEL_DE_RIESGO, partesDeLaCelda } from "../../supabase/functions/_shared/textos-de-la-salida.ts";

// Los dos indicadores de lectura rápida que devuelve el análisis
// (marco-v15): nivel de riesgo e historial de pago. Son etiquetas, no
// texto -- el porqué está en el resumen.
//
// El tercero del diseño, capacidad de pago, se muestra «Sin calcular» a
// propósito: el análisis no conoce el monto ni el plazo. Desde el 2026-10-17
// se calcula en Capacidad de pago y en la solicitud, y la ayuda dice dónde
// (hasta el 2026-11-05 decía que el monto y el plazo «no se registran»).

export const COLOR_RIESGO = {
  "muy bajo": "var(--good)",
  bajo: "var(--good)",
  moderado: "var(--warn)",
  alto: "var(--bad)",
  "muy alto": "var(--bad)",
};

export const COLOR_HISTORIAL = {
  excelente: "var(--good)",
  bueno: "var(--good)",
  regular: "var(--warn)",
  malo: "var(--bad)",
  "sin historial": "var(--text-muted)",
};

// Desde marco-v37 el riesgo, la capacidad, el ingreso y el historial los calculan las reglas de la institución, y reemplazan a los del
// modelo: dos niveles de riesgo en la misma tarjeta se contradirían.
export const COLOR_DEL_NIVEL = { bajo: "var(--good)", con_observaciones: "var(--warn)", deteriorado: "var(--bad)", mal_comportamiento: "var(--bad)" };
export const COLOR_DE_LA_CAPACIDAD = { alcanza: "var(--good)", justo: "var(--warn)", extendida: "var(--warn)", alcanza_con_cambio: "var(--warn)", no_alcanza: "var(--bad)", sin_medir: "var(--text-muted)" };
export const COLOR_DE_LA_EVIDENCIA = { Verificado: "var(--good)", "Sin verificar": "var(--warn)", "Sin evidencia": "var(--text-muted)" };
export const COLOR_DEL_HISTORIAL_DE_LAS_REGLAS = { Probado: "var(--good)", Corto: "var(--warn)", "Sin historial": "var(--text-muted)" };

function VeredictosDeLasReglas({ analisis }) {
  const { evidencia, historial } = partesDeLaCelda(analisis.veredicto_celda);
  const capacidad = analisis.veredicto_capacidad;
  return (
    <div className="crediscope-indicadores crediscope-indicadores-de-a-dos">
      <Indicador Icono={ShieldCheck} etiqueta="Riesgo" valor={NOMBRE_DEL_NIVEL_DE_RIESGO[analisis.veredicto_riesgo] ?? "Sin medir"} color={COLOR_DEL_NIVEL[analisis.veredicto_riesgo] ?? "var(--text)"} />
      <Indicador Icono={Wallet} etiqueta="Capacidad" valor={NOMBRE_DE_LA_CAPACIDAD[capacidad] ?? "Sin medir"} color={COLOR_DE_LA_CAPACIDAD[capacidad] ?? "var(--text)"} />
      {evidencia ? <Indicador Icono={BadgeDollarSign} etiqueta="Ingreso" valor={evidencia} color={COLOR_DE_LA_EVIDENCIA[evidencia]} /> : null}
      {historial ? <Indicador Icono={FileClock} etiqueta="Historial" valor={historial} color={COLOR_DEL_HISTORIAL_DE_LAS_REGLAS[historial]} /> : null}
    </div>
  );
}

function mayuscula(texto) {
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : "";
}

function Indicador({ Icono, etiqueta, valor, color, titulo }) {
  return (
    <div className="crediscope-indicador" title={titulo}>
      <span className="crediscope-indicador-icono" style={{ color }}>
        <Icono size={17} />
      </span>
      <span>
        <span className="crediscope-indicador-etiqueta">{etiqueta}</span>
        <span className="crediscope-indicador-valor" style={{ color }}>
          {valor}
        </span>
      </span>
    </div>
  );
}

/** `analisis`: la fila de analysis_results. */
export default function IndicadoresAnalisis({ analisis }) {
  if (analisis?.veredicto_riesgo) return <VeredictosDeLasReglas analisis={analisis} />;
  const riesgo = analisis?.indicador_riesgo;
  const historial = analisis?.indicador_historial;
  if (!riesgo && !historial) return null;

  return (
    <div className="crediscope-indicadores">
      {riesgo ? (
        <Indicador
          Icono={ShieldCheck}
          etiqueta="Riesgo"
          valor={mayuscula(riesgo)}
          color={COLOR_RIESGO[riesgo] ?? "var(--text)"}
          titulo="Nivel de riesgo crediticio general, según el mismo análisis que produjo el score."
        />
      ) : null}
      {historial ? (
        <Indicador
          Icono={FileClock}
          etiqueta="Historial"
          valor={mayuscula(historial)}
          color={COLOR_HISTORIAL[historial] ?? "var(--text)"}
          titulo="Calidad del comportamiento de pago demostrado (bancos, cooperativas, comportamiento interno y demandas de cobro)."
        />
      ) : null}
      <Indicador
        Icono={Wallet}
        etiqueta="Capacidad"
        valor="Sin calcular"
        color="var(--text-muted)"
        titulo="Se calcula en Capacidad de pago o en una solicitud Pro o Plus, con el monto y el plazo del crédito pedido."
      />
    </div>
  );
}
