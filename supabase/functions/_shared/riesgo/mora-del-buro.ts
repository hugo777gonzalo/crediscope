// La mora que muestra el buró de la institución (Equifax) y que Proveedor_Info_1 no trae (negocio, 2026-12-23): si es grave, la IA
// puede bajar hasta Negar citándola, aunque la salida base sea Aprobar. NO cambia la salida base ni el nivel de riesgo, que se
// calculan sin buró (V6).
//
// «Grave» es una de dos, siempre con más de 30 días de atraso y lo vencido en el tramo Negar de R2 para el sector que la reporta:
// - `por_el_monto`: la mora de hoy;
// - `por_la_historia`: un mes pasado, con lo que se debía ENTONCES y el decaimiento de R4 (historial.ts). Pesa como hoy hasta 6 meses
//   atrás, o hasta 12 si pasó de 90 días (en la Base), y deja de pesar si la persona ya lo superó.
// La primera versión contaba meses sin mirar cuánto se debía: 11 de 18 entraban por una deuda comercial de USD 0 a 95 que el negocio tolera.
//
// Sólo vale un reporte reciente (la primera ventana del decaimiento). Una estructura anterior a `equifax-estructura-v3` no trae los
// meses: la historia queda sin medir y sólo cuenta la mora de hoy.
//
// Función pura sobre la estructura guardada de la consulta (`calcularEstructura()`): la fecha del análisis entra como parámetro.

import type { EstandarDeLaInstitucion } from "../estandar/estandar.ts";
import { exigirEstandarValido } from "../estandar/validar-estandar.ts";
import { type MesConMora, TRAMOS_DE_MORA } from "../equifax-estructura.ts";
import type { Sector } from "./entrada.ts";
import { filaDelDecaimiento, mesesEntre } from "./historial.ts";

export interface MoraGraveDelBuro {
  motivo: "por_el_monto" | "por_la_historia";
  sector: Sector;
  /** Lo vencido a más de 30 días en ese sector, de hoy o del mes que se cita: lo que se comparó con el umbral. */
  vencidoUsd: number;
  diasDeMoraMaxima: number;
  /** El mes de la mora (aaaa-mm) si es de la historia; null si es la de hoy. */
  mes: string | null;
  fechaDelReporte: string;
}

type Registro = Record<string, unknown>;
const objeto = (v: unknown): Registro | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Registro) : null);
const numero = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

const SECTOR_DEL_SISTEMA: Record<string, Sector> = { bancos: "sbs", cooperativas: "seps", comercial: "comercial" };

/** null: no hay mora grave en el reporte, el reporte es viejo o no hay reporte. La de hoy manda sobre la pasada; dentro de cada una, la de más dólares. */
export function moraGraveDelBuro(estructura: Registro | null, consultadoEl: string | null, estandar: EstandarDeLaInstitucion, fechaDelAnalisis: string): MoraGraveDelBuro | null {
  const e = exigirEstandarValido(estandar);
  if (!estructura || !consultadoEl || mesesEntre(consultadoEl, fechaDelAnalisis) >= e.riesgo.historial.decaimientoEnMeses[0]) return null;
  return moraDeHoy(estructura, consultadoEl, e) ?? moraPasada(estructura, consultadoEl, e, fechaDelAnalisis);
}

function moraDeHoy(estructura: Registro, consultadoEl: string, e: EstandarDeLaInstitucion): MoraGraveDelBuro | null {
  const { masDeDias, sectores } = e.riesgo.moraVigente;
  const mora = objeto(estructura.moraActual);
  const titular = objeto(estructura.deudaActualTitular);
  // Los tramos traen lo vencido del titular por días, sin el sector; cada sector trae lo suyo sin los días. El menor de los dos nunca
  // cuenta como de más de 30 días algo que no lo es en todo el reporte.
  const deMasDeDias = TRAMOS_DE_MORA.filter((t) => t.hasta > masDeDias).reduce((a, t) => a + numero(mora?.[t.campo]), 0);
  let peor: MoraGraveDelBuro | null = null;
  for (const [sistema, sector] of Object.entries(SECTOR_DEL_SISTEMA)) {
    const s = objeto(titular?.[sistema]);
    const dias = numero(s?.maximoDiasDeMora);
    const vencidoUsd = Math.min(numero(s?.saldoVencidoUsd), deMasDeDias);
    if (dias <= masDeDias || vencidoUsd <= sectores[sector].revisarHastaUsd || (peor && vencidoUsd <= peor.vencidoUsd)) continue;
    peor = { motivo: "por_el_monto", sector, vencidoUsd, diasDeMoraMaxima: dias, mes: null, fechaDelReporte: consultadoEl };
  }
  return peor;
}

function moraPasada(estructura: Registro, consultadoEl: string, e: EstandarDeLaInstitucion, fechaDelAnalisis: string): MoraGraveDelBuro | null {
  const { masDeDias, sectores } = e.riesgo.moraVigente;
  const { atrasoLargoDesdeDias, superado } = e.riesgo.historial;
  const meses = Array.isArray(estructura.mesesConMoraPorSistema) ? (estructura.mesesConMoraPorSistema as MesConMora[]) : [];
  // Un evento de R4: más de 30 días y lo vencido sobre la tolerancia de Aceptar de su sector.
  const eventos = meses
    .map((m) => ({ ...m, sector: SECTOR_DEL_SISTEMA[m.sistema], hace: mesesEntre(`${m.mes}-01T00:00:00Z`, fechaDelAnalisis) }))
    .filter((m) => m.sector && m.maximoDiasDeMora > masDeDias && m.vencidoUsd > sectores[m.sector].aceptarHastaUsd);
  if (eventos.length === 0) return null;

  // Superado (decisión 10), leído en el mismo reporte: hoy al día en todo, una deuda formal al día y los meses sin mora que pide el estándar.
  const titular = objeto(estructura.deudaActualTitular);
  const sistemas = Object.keys(SECTOR_DEL_SISTEMA).map((s) => ({ s, b: objeto(titular?.[s]) }));
  const alDia = sistemas.every(({ b }) => b !== null && numero(b.maximoDiasDeMora) === 0);
  const formal = sistemas.some(({ s, b }) => s !== "comercial" && b !== null && numero(b.maximoDiasDeMora) === 0 && numero(b.saldoPorVencerUsd) >= superado.deudaFormalAlDiaDesdeUsd);
  if (alDia && formal && Math.min(...eventos.map((m) => m.hace)) >= superado.mesesSinMoraConBuro) return null;

  let peor: MoraGraveDelBuro | null = null;
  for (const m of eventos) {
    if (filaDelDecaimiento(m.hace, m.maximoDiasDeMora > atrasoLargoDesdeDias, e) !== 0) continue;
    if (m.vencidoUsd <= sectores[m.sector].revisarHastaUsd || (peor && m.vencidoUsd <= peor.vencidoUsd)) continue;
    peor = { motivo: "por_la_historia", sector: m.sector, vencidoUsd: m.vencidoUsd, diasDeMoraMaxima: m.maximoDiasDeMora, mes: m.mes, fechaDelReporte: consultadoEl };
  }
  return peor;
}
