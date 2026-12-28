// Quien estuvo en la lista negra sigue bloqueado aunque la consulta nueva venga vacía.
//
// La lista contesta «sin registros» igual cuando la persona no figura que cuando la fuente falla: en diciembre de 2026 no trajo ninguno en
// 723 consultas, y antes traía cerca del 1,6%. c-77c9533b, bloqueada en tres consultas, quedó sin bloqueo al reconsultarla. De 50 veces que
// se reconsultó a alguien de la lista, 49 seguía, y la que salió es esa: que un registro desaparezca es casi siempre la fuente.
//
// Sólo cubre a quien ya se vio en la lista. De quien se consulta por primera vez con la fuente vacía no se puede saber nada desde acá.
// Con la fuente caída o apagada no hace falta: es obligatoria, y la consulta ya queda incompleta.
//
// El bloqueo se mantiene hasta que se verifique con la fuente; no vence solo. Levantarlo es una decisión del negocio, todavía sin pantalla.

import type { HallazgoControlBloqueo, ResultadoControlBloqueo } from "./types.ts";
import { fechaEnEcuador } from "./equifax-estructura.ts";

const enLaLista = (control: ResultadoControlBloqueo | null | undefined): HallazgoControlBloqueo | undefined =>
  control?.hallazgos?.find((h) => h.code === "lista_negra" && h.bloqueante);

/** El control con el bloqueo de `anterior`, la última consulta en que la persona figuró. `el` es la fecha de esa consulta. */
export function mantenerElBloqueo(control: ResultadoControlBloqueo, anterior: ResultadoControlBloqueo, el: string): ResultadoControlBloqueo {
  const visto = enLaLista(anterior);
  if (!visto || enLaLista(control)) return control;
  // Si el anterior ya era uno mantenido, la fecha que vale es la de cuando se la vio de verdad.
  const vistoEl = visto.vistoEl ?? fechaEnEcuador(el);
  const [anio, mes, dia] = vistoEl.split("-");
  const hallazgo: HallazgoControlBloqueo = {
    code: "lista_negra",
    message: `Aparecía en la lista negra interna de Proveedor_Info_1 en la consulta del ${dia}/${mes}/${anio} y ahora la lista vino vacía. Puede ser una falla de la fuente: el bloqueo se mantiene hasta verificarlo con Proveedor_Info_1`,
    bloqueante: true,
    vistoEl,
  };
  return { ...control, bloqueado: true, hallazgos: [...control.hallazgos, hallazgo], salidaMaxima: null };
}

/** Busca en toda la historia y no sólo en la consulta anterior: entre medio pudo haber una con la fuente caída. Si la base falla, lanza. */
// deno-lint-ignore no-explicit-any
export async function conElBloqueoDeListaNegra(db: any, clientId: string, control: ResultadoControlBloqueo, estadoPorFuente: Record<string, string>): Promise<ResultadoControlBloqueo> {
  if (estadoPorFuente.listaNegra !== "ok_vacio" || enLaLista(control)) return control;
  const { data, error } = await db
    .from("client_profiles")
    .select("created_at, control_bloqueo")
    .eq("client_id", clientId)
    .contains("control_bloqueo", { hallazgos: [{ code: "lista_negra", bloqueante: true }] })
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const anterior = data?.[0];
  return anterior ? mantenerElBloqueo(control, anterior.control_bloqueo, anterior.created_at) : control;
}
