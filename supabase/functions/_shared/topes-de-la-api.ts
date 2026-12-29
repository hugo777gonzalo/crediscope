// Los topes de la API: cuántas evaluaciones por minuto y por día, cuántos pedidos
// de cualquier tipo, y si una evaluación nueva llega a su plazo. El conteo es de la
// base (`consumir_topes_de_la_api`, 167); acá, los encabezados y qué se contesta.

import { PLAZO_DIFERIDA_MS, PLAZO_INTERACTIVA_MS } from "./cola-de-evaluaciones.ts";
import type { CodigoDeProblema } from "./problema.ts";

export interface Tope {
  nombre: string;
  tope: number;
  segundos: number;
}

export type ResultadoDeLosTopes = { encabezados: Record<string, string>; rechazo: null | { codigo: CodigoDeProblema; detalle: string } };

const DIA_S = 86_400;

// deno-lint-ignore no-explicit-any
export async function consumirTopes(db: any, quien: string, topes: Tope[]): Promise<ResultadoDeLosTopes> {
  const { data, error } = await db.rpc("consumir_topes_de_la_api", { p_quien: quien, p_topes: topes });
  // Sin poder contar no se deja pasar: el tope cuida lo que se cobra.
  if (error || !Array.isArray(data) || data.length !== topes.length) throw new Error("no se pudieron contar los topes");
  const de = (t: Tope) => data.find((f) => f.nombre === t.nombre);
  const encabezados: Record<string, string> = {
    "RateLimit-Policy": topes.map((t) => `"${t.nombre}";q=${t.tope};w=${t.segundos}`).join(", "),
    "RateLimit": topes.map((t) => `"${t.nombre}";r=${de(t).quedan};t=${de(t).renueva_en}`).join(", "),
  };
  // Si no entra en más de uno, manda el que más tarda en renovarse: reintentar antes no sirve.
  const [excedido] = topes.filter((t) => !de(t).entra).sort((a, b) => de(b).renueva_en - de(a).renueva_en);
  if (!excedido) return { encabezados, rechazo: null };
  const delDia = excedido.segundos >= DIA_S;
  return {
    encabezados: { ...encabezados, "Retry-After": String(de(excedido).renueva_en) },
    rechazo: {
      codigo: delDia ? "cuota-agotada" : "limite-de-velocidad",
      detalle: delDia ? `Se agotó el tope de ${excedido.tope} evaluaciones por día. Se renueva a la medianoche de Ecuador.` : `El tope es de ${excedido.tope} por minuto. Reintentá después de Retry-After.`,
    },
  };
}

// Segundos que se estiman para terminar, según lo que corre cada modalidad
// (Proveedor_Info_1 ~60 s, Equifax unos segundos, el modelo ~25 s; docs de la propuesta, 2.1 a 2.4).
const ESPERA_BASE_S: Record<string, number> = { basico: 90, pro: 95, plus: 105 };
// Las que el trabajador corre a la vez (`TOPE_EN_VUELO`), y lo que tarda cada tanda.
const A_LA_VEZ = 8;
const TANDA_S = 60;

/** Cuánto se estima que tarda una evaluación con `adelante` por delante en la cola. */
export const esperaEstimada = (modalidad: string, adelante: number): number => (ESPERA_BASE_S[modalidad] ?? 90) + Math.floor(adelante / A_LA_VEZ) * TANDA_S;

/**
 * Si no va a llegar a su plazo, se dice ya: la institución decide en un segundo, y no
 * se consulta ni se cobra algo que se va a entregar vencido. Null: llega.
 */
export function noLlegaAlPlazo(modalidad: string, prioridad: string | null | undefined, adelante: number): { detalle: string; reintentarEn: number } | null {
  const plazo = (prioridad === "diferida" ? PLAZO_DIFERIDA_MS : PLAZO_INTERACTIVA_MS) / 1000;
  const espera = esperaEstimada(modalidad, adelante);
  if (espera <= plazo) return null;
  const minutos = (s: number) => Math.ceil(s / 60);
  return { detalle: `La espera estimada es de ${minutos(espera)} minutos y el plazo es de ${minutos(plazo)}.`, reintentarEn: Math.max(TANDA_S, espera - plazo) };
}
