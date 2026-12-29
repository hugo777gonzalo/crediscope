// Quien estuvo en la lista negra sigue bloqueado aunque la consulta nueva venga vacía.
//
// La lista contesta «sin registros» igual cuando la persona no figura que cuando la fuente falla: en diciembre de 2026 no trajo ninguno en
// 723 consultas, y antes traía cerca del 1,6%. c-77c9533b, bloqueada en tres consultas, quedó sin bloqueo al reconsultarla. De 50 veces que
// se reconsultó a alguien de la lista, 49 seguía, y la que salió es esa: que un registro desaparezca es casi siempre la fuente.
//
// Sólo cubre a quien ya se vio en la lista. De quien se consulta por primera vez con la fuente vacía no se puede saber nada desde acá.
// Con la fuente caída o apagada no hace falta: es obligatoria, y la consulta ya queda incompleta.
//
// El bloqueo se mantiene hasta que se verifique con la fuente; no vence solo. Lo levanta un administrador, con motivo
// (levantar_bloqueo_de_lista_negra(), 164): la constancia en audit_log es el levantamiento, y desde esa fecha no se miran las consultas de antes.

import type { HallazgoControlBloqueo, ResultadoControlBloqueo } from "./types.ts";
import { fechaEnEcuador } from "./equifax-estructura.ts";

export const LEVANTAMIENTO = "bloqueo.lista_negra_levantado";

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

/** El control sin el bloqueo mantenido, para volver a decidirlo. */
function sinElMantenido(control: ResultadoControlBloqueo): ResultadoControlBloqueo {
  const hallazgos = control.hallazgos.filter((h) => !(h.code === "lista_negra" && h.vistoEl));
  const bloqueado = hallazgos.some((h) => h.bloqueante);
  return { ...control, hallazgos, bloqueado, salidaMaxima: !bloqueado && hallazgos.some((h) => h.salidaMaxima === "revisar") ? "revisar" : null };
}

/** Busca en toda la historia y no sólo en la consulta anterior: entre medio pudo haber una con la fuente caída. Si la base falla, lanza. */
// deno-lint-ignore no-explicit-any
export async function conElBloqueoDeListaNegra(db: any, clientId: string, control: ResultadoControlBloqueo, estadoPorFuente: Record<string, string>): Promise<ResultadoControlBloqueo> {
  if (estadoPorFuente.listaNegra !== "ok_vacio") return control;
  // Un análisis que reutiliza el perfil guardado trae el bloqueo ya mantenido: pudo levantarse después.
  const actual = enLaLista(control);
  if (actual && !actual.vistoEl) return control;

  const { data: levantamientos, error: falloAlLeer } = await db
    .from("audit_log")
    .select("created_at")
    .eq("client_id", clientId)
    .eq("action", LEVANTAMIENTO)
    .order("created_at", { ascending: false })
    .limit(1);
  if (falloAlLeer) throw falloAlLeer;
  const levantadoEl: string | undefined = levantamientos?.[0]?.created_at;
  if (actual && !levantadoEl) return control;

  let consulta = db
    .from("client_profiles")
    .select("created_at, control_bloqueo")
    .eq("client_id", clientId)
    .contains("control_bloqueo", { hallazgos: [{ code: "lista_negra", bloqueante: true }] });
  // Si la lista la volvió a traer después del levantamiento, vuelve a valer.
  if (levantadoEl) consulta = consulta.gt("created_at", levantadoEl);
  const { data, error } = await consulta.order("created_at", { ascending: false }).limit(1);
  if (error) throw error;
  const anterior = data?.[0];
  const limpio = sinElMantenido(control);
  return anterior ? mantenerElBloqueo(limpio, anterior.control_bloqueo, anterior.created_at) : actual ? limpio : control;
}
