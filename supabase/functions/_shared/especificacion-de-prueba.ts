// Para las pruebas de la API: compara una respuesta con los esquemas de `api/openapi.yaml`, no con una copia.
// No es un archivo de pruebas ni lo importa ninguna función.

import { assert } from "jsr:@std/assert@1.0.19";
import { parse } from "jsr:@std/yaml@1.3.0";
import Ajv2020 from "https://esm.sh/ajv@8.17.1/dist/2020?no-dts";
import formatos from "https://esm.sh/ajv-formats@3.0.1?no-dts";

// deno-lint-ignore no-explicit-any
export const especificacion = parse(await Deno.readTextFile(new URL("../../../api/openapi.yaml", import.meta.url))) as Record<string, any>;
// deno-lint-ignore no-explicit-any
const ajv = new (Ajv2020 as any)({ strict: false, allErrors: true });
// deno-lint-ignore no-explicit-any
(formatos as any)(ajv);
ajv.addSchema({ ...especificacion, $id: "openapi" }, "openapi");

export function erroresContraLaEspecificacion(esquema: string, cuerpo: unknown): unknown[] {
  const validar = ajv.compile({ $ref: `openapi#/components/schemas/${esquema}` });
  return validar(cuerpo) ? [] : validar.errors;
}

export function cumpleLaEspecificacion(esquema: string, cuerpo: unknown) {
  const errores = erroresContraLaEspecificacion(esquema, cuerpo);
  assert(errores.length === 0, `No cumple ${esquema}: ${JSON.stringify(errores.slice(0, 5))}\n${JSON.stringify(cuerpo)}`);
}
