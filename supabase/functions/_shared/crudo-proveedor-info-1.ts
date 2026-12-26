// El crudo de Proveedor_Info_1 de cada consulta, guardado en Storage (090).
//
// Hasta el 2026-10-03 se descartaba: en la base quedaba sólo el perfil
// estandarizado y el crudo existía como respaldo local en research/. El
// Laboratorio de Inteligencia de Negocio necesita rastrear un dato desde la
// fuente hasta la respuesta del modelo, y una regla nueva necesita el crudo
// para aplicarse a los perfiles guardados sin reconsultar (el 2026-09-25 hubo
// que reconsultar la cartera entera por eso).
//
// Va a Storage y no a una columna: pesa ~150 KB por persona contra ~4 KB del
// perfil y del crudo de Aval. En la base habría duplicado su tamaño en una
// sola carga de cartera; comprimido con gzip queda en ~8 KB (2.567 crudos
// subidos el 2026-10-03: 20 MB).
//
// Misma forma que los archivos de research/ ({ cedula, capturadoEl,
// perfilId, raw }), así los scripts de recálculo leen cualquiera de los dos.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";
import { descomprimirTexto } from "./crudo-equifax-migrado.ts";
import type { RespuestaProveedorInfo1 } from "./types.ts";

export const BUCKET_CRUDO_PROVEEDOR_INFO_1 = "crudo-proveedor-info-1";

// Por client_id y no por cédula: el nombre de un objeto aparece en listados
// y registros donde la cédula no tiene por qué estar.
export function rutaDelCrudo(clientId: string, perfilId: string): string {
  return `${clientId}/${perfilId}.json.gz`;
}

const PENSION = "pensionAlimenticia";
const PENSION_ACTUAL = "pensionAlimenticiaProveedorInfo1";

// Un crudo anterior al 2026-10-31 trae la pensión alimenticia con el nombre de antes del proveedor (scripts/_comun/crudo-del-ultimo-perfil.mjs):
// sin esto, a quien la debe se le leería que no tiene.
export function conLaClaveActualDeLaPension(raw: Record<string, unknown>): Record<string, unknown> {
  if (PENSION_ACTUAL in raw) return raw;
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.startsWith(PENSION) && k.length > PENSION.length ? PENSION_ACTUAL : k, v]));
}

/** El crudo que guardó `guardarCrudoProveedorInfo1()`. Lanza si no se puede leer. */
// deno-lint-ignore no-explicit-any
export async function leerCrudoGuardadoDelPerfil(db: any, ruta: string): Promise<{ capturadoEl: string; raw: RespuestaProveedorInfo1 }> {
  const { data, error } = await db.storage.from(BUCKET_CRUDO_PROVEEDOR_INFO_1).download(ruta);
  if (error || !data) throw new Error("no se pudo bajar el crudo de Proveedor_Info_1 de Storage");
  const crudo = JSON.parse(await descomprimirTexto(new Uint8Array(await data.arrayBuffer())));
  if (!crudo?.raw || !crudo.capturadoEl) throw new Error("el crudo guardado de Proveedor_Info_1 no tiene la forma esperada");
  return { capturadoEl: crudo.capturadoEl, raw: conLaClaveActualDeLaPension(crudo.raw) as unknown as RespuestaProveedorInfo1 };
}

// Devuelve la ruta guardada, o null si no se pudo. Nunca lanza: el perfil ya
// está guardado y la consulta salió bien, y perder la copia del crudo no
// justifica contestarle un error a quien consultó. El hueco queda visible
// como crudo_ruta null.
export async function guardarCrudoProveedorInfo1(
  client: SupabaseClient,
  clientId: string,
  perfilId: string,
  cedula: string,
  raw: unknown,
): Promise<string | null> {
  try {
    const ruta = rutaDelCrudo(clientId, perfilId);
    const json = JSON.stringify({ cedula, capturadoEl: new Date().toISOString(), perfilId, raw });
    // Bytes y no un Blob: con un Blob, supabase-js arma un formulario,
    // ignora contentType y el archivo llega como application/octet-stream,
    // que el depósito (sólo application/gzip) rechaza. Así se perdió el
    // crudo de todas las consultas desde la 090 hasta el 2026-10-04: 0 de
    // los 2.567 perfiles de la reconsulta del 03/10 lo tenían.
    const comprimido = new Uint8Array(await new Response(
      new Blob([json]).stream().pipeThrough(new CompressionStream("gzip")),
    ).arrayBuffer());

    const { error: errorSubida } = await client.storage
      .from(BUCKET_CRUDO_PROVEEDOR_INFO_1)
      .upload(ruta, comprimido, { contentType: "application/gzip", upsert: false });
    if (errorSubida) throw errorSubida;

    // Se pide la fila de vuelta: una actualización que no toca nada no da
    // error, y un crudo subido sin su ruta en el perfil es un crudo perdido.
    const { data, error: errorRuta } = await client
      .from("client_profiles")
      .update({ crudo_ruta: ruta })
      .eq("id", perfilId)
      .select("id");
    if (errorRuta) throw errorRuta;
    if (!data?.length) throw new Error(`el perfil ${perfilId} no se actualizó`);
    return ruta;
  } catch (err) {
    const e = err as { message?: string; details?: string; code?: string };
    console.error("No se pudo guardar el crudo de Proveedor_Info_1", perfilId, e?.message ?? String(err), e?.details ?? "", e?.code ?? "");
    return null;
  }
}
