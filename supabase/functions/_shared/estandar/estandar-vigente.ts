// El estándar con que se calcula la capacidad: la fila vigente de `estandares_de_institucion` (155,
// `estandar_vigente()`). Lo leen la función `capacidad-de-pago`, la solicitud y la API.
//
// Si la base no tiene ninguna fila, o todavía no tiene la 155, se calcula con la plantilla Base, que es
// la que dan las constantes de siempre, y se dice cuál se usó (`origen`). Cualquier otro error no se
// disimula: calcular con otro estándar sin avisar cambia veredictos.

import { type EstandarDeLaInstitucion, FORMA_DEL_ESTANDAR, type NombreDePlantilla } from "./estandar.ts";
import { plantillaCompleta } from "./configurar-estandar.ts";
import { validarEstandar } from "./validar-estandar.ts";

// TODO V3 (decisiones-v37): qué plantilla se carga en la base de producción está sin decidir. Mientras la
// tabla esté vacía rige esta. Cargar la fila escribe en producción y se hace con su sí.
export const PLANTILLA_SIN_ESTANDAR_CARGADO: NombreDePlantilla = "base";

export interface EstandarAplicado {
  estandar: EstandarDeLaInstitucion;
  /** `institucion`: la fila vigente de la base. `plantilla`: no hay una cargada. */
  origen: "institucion" | "plantilla";
  plantilla: NombreDePlantilla;
  /** La versión y la huella de la fila; null sin fila. */
  version: string | null;
  huella: string | null;
}

export function estandarDeLaPlantilla(): EstandarAplicado {
  const estandar = plantillaCompleta(PLANTILLA_SIN_ESTANDAR_CARGADO);
  return { estandar, origen: "plantilla", plantilla: PLANTILLA_SIN_ESTANDAR_CARGADO, version: null, huella: null };
}

// Una base sin la 155: PostgREST no encuentra la función (PGRST202) o Postgres no la tiene (42883, 42P01).
const SIN_LA_MIGRACION = new Set(["PGRST202", "42883", "42P01"]);

// deno-lint-ignore no-explicit-any
export async function leerElEstandarVigente(db: any): Promise<EstandarAplicado> {
  const { data, error } = await db.rpc("estandar_vigente");
  if (error) {
    if (SIN_LA_MIGRACION.has(error.code ?? "")) return estandarDeLaPlantilla();
    throw new Error(`No se pudo leer el estándar vigente: ${error.message ?? error.code ?? "error sin detalle"}`);
  }
  const fila = (Array.isArray(data) ? data[0] : data) as { version?: string; huella?: string; contenido?: unknown } | null | undefined;
  if (!fila || !fila.contenido) return estandarDeLaPlantilla();
  const r = validarEstandar(fila.contenido);
  if (!r.ok) throw new Error(`El estándar vigente (${fila.version ?? "sin versión"}, ${FORMA_DEL_ESTANDAR}) no pasa el validador: ${r.errores.join(" ")}`);
  return { estandar: r.estandar, origen: "institucion", plantilla: r.estandar.plantilla, version: fila.version ?? null, huella: fila.huella ?? null };
}
