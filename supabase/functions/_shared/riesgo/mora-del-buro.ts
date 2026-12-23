// La mora que muestra el buró de la institución (Equifax) y que Proveedor_Info_1 no trae (negocio, 2026-12-23): si es grave, la IA
// puede bajar hasta Negar citándola, aunque la salida base sea Aprobar. NO cambia la salida base ni el nivel de riesgo, que se
// calculan sin buró (V6): `c-3cec8b5f` sale Aprobar sin él, y con un solo escalón la IA no llegaba a Negar.
//
// «Grave» es una de dos, siempre con más de 30 días de atraso hoy:
// - `por_el_monto`: el tramo Negar de R2, con los umbrales en dólares del estándar por sector sobre lo vencido a más de 30 días: lo que
//   ya sería mal comportamiento si el riesgo se calculara con buró;
// - `reincidente`: algún mes de los últimos 24 con más de 90 días. Sólo con el monto, `c-3cec8b5f` no entraba: debe USD 95 a 31 días, y
//   lo que el negocio leyó es que está atrasado HOY y viene de 3 meses con más de 90 días (152 el peor).
// Y de un reporte reciente: pasada la primera ventana del decaimiento (R4, 6 meses en la Base) es historial, no mora de hoy.
//
// Función pura sobre la estructura guardada de la consulta (`calcularEstructura()`): la fecha del análisis entra como parámetro.

import type { EstandarDeLaInstitucion } from "../estandar/estandar.ts";
import { exigirEstandarValido } from "../estandar/validar-estandar.ts";
import { TRAMOS_DE_MORA } from "../equifax-estructura.ts";
import type { Sector } from "./entrada.ts";
import { mesesEntre } from "./historial.ts";

export interface MoraGraveDelBuro {
  motivo: "por_el_monto" | "reincidente";
  sector: Sector;
  /** Lo vencido a más de 30 días en ese sector: lo que se comparó con el umbral. */
  vencidoUsd: number;
  diasDeMoraMaxima: number;
  /** De los últimos 24. */
  mesesConMasDe90Dias: number;
  fechaDelReporte: string;
}

type Registro = Record<string, unknown>;
const objeto = (v: unknown): Registro | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Registro) : null);
const numero = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

const SISTEMA_DEL_SECTOR: Array<[string, Sector]> = [["bancos", "sbs"], ["cooperativas", "seps"], ["comercial", "comercial"]];

/** null: no hay mora grave en el reporte, el reporte es viejo o no hay reporte. Si hay en varios sectores, primero la que pasa el umbral y después la de más dólares. */
export function moraGraveDelBuro(estructura: Registro | null, consultadoEl: string | null, estandar: EstandarDeLaInstitucion, fechaDelAnalisis: string): MoraGraveDelBuro | null {
  const e = exigirEstandarValido(estandar);
  if (!estructura || !consultadoEl || mesesEntre(consultadoEl, fechaDelAnalisis) >= e.riesgo.historial.decaimientoEnMeses[0]) return null;
  const { masDeDias, sectores } = e.riesgo.moraVigente;
  const mora = objeto(estructura.moraActual);
  const titular = objeto(estructura.deudaActualTitular);
  // Los tramos traen lo vencido del titular por días, sin el sector; cada sector trae lo suyo sin los días. El menor de los dos nunca
  // cuenta como de más de 30 días algo que no lo es en todo el reporte.
  const deMasDeDias = TRAMOS_DE_MORA.filter((t) => t.hasta > masDeDias).reduce((a, t) => a + numero(mora?.[t.campo]), 0);
  const mesesConMasDe90Dias = numero(objeto(estructura.conductaDePago)?.mesesConMoraDeMasDe90Dias);
  let peor: MoraGraveDelBuro | null = null;
  for (const [sistema, sector] of SISTEMA_DEL_SECTOR) {
    const s = objeto(titular?.[sistema]);
    const dias = numero(s?.maximoDiasDeMora);
    if (dias <= masDeDias) continue;
    const vencidoUsd = Math.min(numero(s?.saldoVencidoUsd), deMasDeDias);
    const motivo = vencidoUsd > sectores[sector].revisarHastaUsd ? "por_el_monto" : mesesConMasDe90Dias > 0 ? "reincidente" : null;
    if (motivo === null) continue;
    const esPeor = peor === null || (motivo === peor.motivo ? vencidoUsd > peor.vencidoUsd : motivo === "por_el_monto");
    if (esPeor) peor = { motivo, sector, vencidoUsd, diasDeMoraMaxima: dias, mesesConMasDe90Dias, fechaDelReporte: consultadoEl };
  }
  return peor;
}
