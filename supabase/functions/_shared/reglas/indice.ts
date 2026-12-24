// El levantamiento de las reglas de negocio: los pasos del proceso y todas las fichas, en orden. Es la única lista: el documento, la medición
// del impacto y el módulo que viene salen de acá. Cómo se agrega una regla, en docs/levantamiento-de-reglas.md.

import { FICHAS_DE_CAPACIDAD } from "./capacidad.ts";
import { FICHAS_DE_CONTROLES } from "./controles.ts";
import { FICHAS_DE_DECISION } from "./decision.ts";
import type { NombreDePlantilla, Salida } from "../estandar/estandar.ts";
import type { FichaDeRegla, Nivel, Paso } from "./ficha.ts";
import { FICHAS_DE_IA } from "./ia.ts";
import impacto from "./impacto-medido.json" with { type: "json" };
import { FICHAS_DE_INFORMACION } from "./informacion.ts";
import { FICHAS_DE_INGRESO } from "./ingreso.ts";
import { FICHAS_DE_LIMITES } from "./limites.ts";
import { FICHAS_DE_REQUISITOS } from "./requisitos.ts";
import { FICHAS_DE_RIESGO } from "./riesgo.ts";

export const PASOS: ReadonlyArray<{ clave: Paso; nombre: string; pregunta: string; explicacion: string }> = [
  { clave: "informacion", nombre: "Información completa", pregunta: "¿Contestaron las fuentes que hacen falta?", explicacion: "Antes de juzgar a nadie, se mira si la información está completa y es reciente. Si falta algo indispensable, no hay análisis." },
  { clave: "controles", nombre: "Controles", pregunta: "¿Hay algo que impide prestarle?", explicacion: "Identidad, listas de control y delitos graves. Un bloqueo niega sin mirar nada más; los demás controles ponen un límite a la salida." },
  { clave: "riesgo", nombre: "Riesgo de pago", pregunta: "¿Cómo paga?", explicacion: "La mora de hoy, los atrasos pasados, los juicios y otras señales dan uno de cuatro niveles. Manda la peor señal, y el nivel fija la banda del score." },
  { clave: "ingreso", nombre: "Ingreso", pregunta: "¿Cuánto gana y qué tan seguro es ese dato?", explicacion: "Cada evidencia del ingreso vale distinto: lo que informa un tercero se acepta entero; lo que sólo se declara, en parte o nada." },
  { clave: "capacidad", nombre: "Capacidad de pago", pregunta: "¿Le alcanza para la cuota?", explicacion: "Se suman las cuotas que ya paga y la nueva, y se comparan con el ingreso aceptado." },
  { clave: "limites", nombre: "Límites", pregunta: "¿Hasta cuánto y a qué plazo?", explicacion: "Los límites del producto y, según lo que se sabe del ingreso y del historial, los de esa persona." },
  { clave: "decision", nombre: "Decisión", pregunta: "¿Qué sale de las reglas?", explicacion: "El nivel de riesgo se cruza con la capacidad y da una de las seis salidas. La Aprobación Directa pide condiciones propias." },
  { clave: "ia", nombre: "Margen de la IA", pregunta: "¿Qué puede cambiar la IA?", explicacion: "La IA lee el caso completo y puede mover la salida dentro de un margen, citando un hecho. Este paso lo ajusta sólo CrediScope." },
  { clave: "requisitos", nombre: "Requisitos", pregunta: "¿Qué hay que traer?", explicacion: "Lo que se le pide a la persona cuando la salida es Aprobado con Requisitos, y en qué momento." },
];

export const FICHAS: readonly FichaDeRegla[] = [
  ...FICHAS_DE_INFORMACION, ...FICHAS_DE_CONTROLES, ...FICHAS_DE_RIESGO, ...FICHAS_DE_INGRESO, ...FICHAS_DE_CAPACIDAD, ...FICHAS_DE_LIMITES, ...FICHAS_DE_DECISION, ...FICHAS_DE_IA, ...FICHAS_DE_REQUISITOS,
];

/** Rutas del estándar que no son reglas: identifican el documento. */
export const SIN_FICHA = ["forma", "plantilla"];

export interface MedidaDeUnSentido {
  cambianDeSalida: number;
  mejoran: number;
  empeoran: number;
  cambianSoloElDetalle: number;
}
export interface ImpactoMedido {
  medidoEl: string;
  personas: number;
  analizables: number;
  /** Cuántas personas analizables caen en cada salida con cada plantilla, pidiendo el crédito de referencia, antes de la IA. */
  plantillas: Record<NombreDePlantilla, Partial<Record<Salida, number>>>;
  reglas: Record<string, { masEstricto: MedidaDeUnSentido | null; masFlexible: MedidaDeUnSentido | null }>;
}
export const IMPACTO = impacto as ImpactoMedido;

/** Los cortes del nivel de impacto (negocio, 2026-12-24): el porcentaje de personas a las que les cambia la salida al mover la regla un paso. */
export const CORTES_DEL_IMPACTO = { alto: 0.05, medio: 0.01 };

/** null: no está medido, y no es lo mismo que «no mueve a nadie». Manda el sentido que más personas mueve. */
export function impactoDe(ficha: FichaDeRegla, medido: ImpactoMedido = IMPACTO): { nivel: Nivel; personas: number; fraccion: number; soloDetalle: number } | null {
  const r = medido.reglas[ficha.id];
  if (!ficha.prueba || !r) return null;
  const de = (campo: keyof MedidaDeUnSentido) => Math.max(r.masEstricto?.[campo] ?? 0, r.masFlexible?.[campo] ?? 0);
  const personas = de("cambianDeSalida");
  // Las obligatorias se miden sobre toda la cartera: a quien le falta una no tiene salida, y por eso no está entre los analizables.
  const total = ficha.nivelDeFuente === "obligatoria" ? medido.personas : medido.analizables;
  const fraccion = total ? personas / total : 0;
  return { nivel: fraccion >= CORTES_DEL_IMPACTO.alto ? "alto" : fraccion >= CORTES_DEL_IMPACTO.medio ? "medio" : "bajo", personas, fraccion, soloDetalle: de("cambianSoloElDetalle") };
}
