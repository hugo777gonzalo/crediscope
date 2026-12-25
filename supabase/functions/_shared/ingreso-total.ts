// El ingreso total estimado: cuánto gana la persona por mes en total, con su rango y su nivel de confianza (negocio, 2026-12-23 y 25).
//
// - TODA persona consultada lleva una estimación (negocio, 2026-12-25): lo que no se sabe se dice con el rango y la confianza, no callando el
//   monto. La única excepción es la consulta incompleta (sin la edad, los aportes o el RUC): falta reconsultar, no es alguien sin ingreso.
// - NO entra en la capacidad de pago. Es otra estimación que la de `estimacion-de-ingreso.ts` y vive en otra tabla justamente por eso:
//   `leerLaEstimacionDelPerfil()` alimenta la escalera del ingreso y nunca tiene que encontrar ésta.
// - La cuenta es la del modelo congelado (total-v2, q3_examen2.py): los árboles, el piso del sueldo vigente y la corrección por camino.
//
// Sin dependencias de Deno: la usan las funciones y los guiones.

import { evaluarCuantilesLog, type ModeloDeIngreso } from "./predictor-ingresos.ts";
import { variablesDelBuroDeEquifax } from "./variables-de-ingreso.ts";
import { type CaminoDelIngreso, type CrudoPorFuente, faltaParaElIngresoTotal, variablesDelIngresoTotal } from "./variables-del-ingreso-total.ts";

export const INGRESO_TOTAL_VERSION = "ingreso-total-v1";

/** Alta: dependiente. Media: quien tiene RUC activo, pensión, deuda o bienes. Baja: quien no deja ningún rastro (negocio, 2026-12-25). */
export type ConfianzaDelIngreso = "alta" | "media" | "baja";

export interface IngresoTotal {
  total: number;
  desde: number;
  hasta: number;
  confianza: ConfianzaDelIngreso;
  camino: CaminoDelIngreso;
  conEquifax: boolean;
  /** Las variables con que se evaluó, sin identificadores: con ellas se rehace la cuenta. */
  variables: Record<string, number | null>;
}

export type ResultadoDelIngresoTotal = { estimado: IngresoTotal; falta: null } | { estimado: null; falta: string[] };

export interface EntradaDelIngresoTotal {
  crudo: CrudoPorFuente;
  identificacion: string;
  /** AAAA-MM-DD, el día de la consulta en Ecuador. */
  fecha: string;
  /** AAAA-MM, el último mes informado por el IESS ese día. */
  corteIess: string | null;
  modeloSinEquifax: ModeloDeIngreso;
  /** Con la respuesta cruda de Equifax y su modelo se usa la versión que acierta más. */
  equifax?: { respuestaCruda: unknown; consultadoEl: string; modelo: ModeloDeIngreso } | null;
}

// El límite bajo puede quedar 10% por debajo del sueldo, como se entrenó.
const MARGEN_DEL_SUELDO = 0.1;

export function estimarElIngresoTotal(e: EntradaDelIngresoTotal): ResultadoDelIngresoTotal {
  const falta = faltaParaElIngresoTotal(e.crudo);
  if (falta.length > 0) return { estimado: null, falta };
  const persona = variablesDelIngresoTotal(e.crudo, e.identificacion, e.fecha, e.corteIess);
  if (!persona) return { estimado: null, falta: ["general"] };

  // Una consulta de Equifax sin ningún dato de deudas no agrega nada: el modelo con Equifax aprendió de personas que sí los tenían.
  const buro = e.equifax ? variablesDelBuroDeEquifax(e.equifax.respuestaCruda, e.equifax.consultadoEl) : null;
  const conEquifax = buro !== null && Object.values(buro).some((v) => v !== null);
  const modelo = conEquifax ? e.equifax!.modelo : e.modeloSinEquifax;
  // Con Equifax `saldo` es el de Equifax: reemplaza al de Proveedor_Info_1, como en el entrenamiento.
  const todas: Record<string, number | null> = conEquifax ? { ...persona.variables, ...buro } : persona.variables;
  const variables = Object.fromEntries(modelo.variables.map(({ nombre }) => {
    if (!(nombre in todas)) throw new Error(`El modelo ${modelo.version} pide la variable «${nombre}» y nadie la arma`);
    return [nombre, todas[nombre]];
  }));

  const correccion = modelo.correcciones?.[persona.camino];
  if (!correccion) throw new Error(`El modelo ${modelo.version} no trae la corrección del camino «${persona.camino}»`);
  const [bajo, centro, alto] = evaluarCuantilesLog(modelo, variables);
  const sueldoLog = persona.sueldoNeto === null ? -Infinity : Math.log(persona.sueldoNeto);
  // El total nunca se muestra por debajo del sueldo que ya le pagan: la corrección por camino, sola, lo podía bajar hasta 9%.
  const total = Math.max(sueldoLog, Math.max(centro, sueldoLog) + correccion.sesgoLog);
  const desde = Math.min(total, Math.max(bajo, sueldoLog - MARGEN_DEL_SUELDO) + correccion.sesgoLog - correccion.anchoLog);
  const hasta = Math.max(total, Math.max(alto, sueldoLog) + correccion.sesgoLog + correccion.anchoLog);
  const dolares = (log: number) => Math.round(Math.exp(log));
  return {
    estimado: {
      total: dolares(total), desde: dolares(desde), hasta: dolares(hasta),
      confianza: persona.camino === "1 dependiente" ? "alta" : persona.sinRastro ? "baja" : "media",
      camino: persona.camino, conEquifax, variables,
    },
    falta: null,
  };
}
