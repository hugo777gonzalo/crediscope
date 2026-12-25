// La forma de una ficha del levantamiento de reglas (negocio, 2026-12-24). Cada regla que puede cambiar la salida, el score, el monto o los
// requisitos tiene una ficha, y de las fichas salen el documento (docs/levantamiento-de-reglas.md) y, después, el módulo con que una
// institución ajusta su modelo de riesgo. Por eso los textos están escritos para quien decide y no para quien programa.
//
// El valor vigente NO se escribe acá: se lee de las plantillas con las `claves` de la ficha. Copiado, quedaría viejo solo.
// reglas.test.ts exige una ficha por parámetro, control, lectura y fuente: una regla nueva sin ficha no pasa los controles.

import type { Cambios } from "../estandar/cambios.ts";

export type Paso = "informacion" | "controles" | "riesgo" | "ingreso" | "capacidad" | "limites" | "decision" | "ia" | "requisitos";

/**
 * - `fija`: no la mueve nadie (una ley, un bloqueo, o una definición del sistema).
 * - `con_topes`: la institución la ajusta, dentro de un rango que pone CrediScope.
 * - `libre`: la institución elige; ninguna opción es peligrosa.
 * - `crediscope`: la ajusta CrediScope. El marco, el margen de la IA y lo que ella lee (negocio, 2026-12-24: «es algo muy delicado»).
 */
export type QuienLaAjusta = "fija" | "con_topes" | "libre" | "crediscope";
export type Nivel = "alto" | "medio" | "bajo";
/** `con_la_v37`: construida y sin conectar a la producción de hoy. `sin_construir`: el parámetro existe y el dato que necesita, no. */
export type EstadoDeLaRegla = "en_produccion" | "con_la_v37" | "sin_construir";
/** Lo que alimenta una regla y no es una fuente de `FUENTES`. */
export type OtroOrigen = "equifax" | "solicitud" | "declarado" | "documento" | "predictor" | "parametro";
/** En cuál de los dos flujos rige: sólo Proveedor_Info_1 y fuentes públicas, o también con buró de crédito. */
export type Flujo = "ambos" | "sin_buro" | "con_buro";

/** Lo que se corre para medir el impacto: el parámetro un paso para cada lado, o la persona sin lo que la regla mira. */
export interface Variante {
  cambios?: Cambios;
  sinElHallazgo?: string;
  comoSiContestaran?: "obligatorias" | "de_peso";
}
export interface Prueba {
  masEstricto?: Variante;
  masFlexible?: Variante;
  /**
   * Con qué crédito se mide. `referencia`: USD 5.000 a 36 meses, sin solicitud. `solicitud`: lo mismo, pedido (sólo así hay Aprobación
   * Directa). `monto_grande`: USD 20.000 a 60 meses (sólo así se ven los límites de monto y plazo).
   */
  escenario?: "referencia" | "solicitud" | "monto_grande";
}

export interface FichaDeRegla {
  id: string;
  paso: Paso;
  seccion: string;
  nombre: string;
  queDice: string;
  queMide: string;
  paraQue: string;
  /** Qué les pasa a las personas si se ajusta hacia cada lado. Sólo en las que alguien puede mover. */
  siSeEndurece?: string;
  siSeAfloja?: string;
  /** Lo que conviene saber antes de tocarla. */
  aTenerEnCuenta: readonly string[];
  ejemplo?: string;
  /** Claves de `FUENTES` (calidad-de-la-consulta.ts) u otros orígenes. */
  fuentes: readonly string[];
  flujo: Flujo;
  /** `persona`: describe a la persona y vale igual para todo producto. `producto`: puede ser distinta en cada producto. */
  alcance: "persona" | "producto";
  ajusta: QuienLaAjusta;
  topes?: string;
  /** Qué pasa si se configura mal (negocio, 2026-12-24). */
  riesgo: { nivel: Nivel; porque: string };
  /** Niega sin mirar nada más. */
  niegaPorSiSola?: true;
  estado: EstadoDeLaRegla;
  /** El parámetro existe y moverlo no cambia nada, porque el código no lo lee: por qué. Se muestra y no se deja mover. */
  sinConectar?: string;
  /** Rutas del estándar que cubre; una ruta cubre todo lo que cuelga de ella. */
  claves: readonly string[];
  unidad?: "porcentaje" | "usd" | "dias" | "meses" | "anios" | "veces";
  hallazgos?: readonly string[];
  /** Lecturas de `hechos/senales/lecturas.ts`: tema y nombre, sin la última parte. */
  lecturas?: readonly string[];
  nivelDeFuente?: "obligatoria" | "secundaria_de_peso" | "secundaria";
  /** «archivo#texto que está en ese archivo», desde `_shared/`. */
  codigo: readonly string[];
  prueba?: Prueba;
  /** Por qué no tiene un impacto medido. Obligatorio si no hay `prueba`. */
  sinMedida?: string;
  /** Un cambio que el validador tiene que rechazar: prueba que es fija o que el tope existe. */
  rechaza?: Cambios;
}

/** Las fichas de un paso, sin repetir el paso en cada una. */
export const delPaso = (paso: Paso, fichas: Array<Omit<FichaDeRegla, "paso">>): FichaDeRegla[] => fichas.map((f) => ({ ...f, paso }));
