import { supabase } from "./supabaseClient.js";
import { leerLaEstimacionDelPerfil } from "../../supabase/functions/_shared/capacidad-vigente.ts";
import { leerElEstandarVigente } from "../../supabase/functions/_shared/estandar/estandar-vigente.ts";

// Lo que la pantalla de capacidad de pago necesita además del perfil: el estándar vigente y la estimación guardada de
// ese perfil, leídos con la sesión del analista y con las mismas funciones que usa el servicio `capacidad-de-pago`.
// Aparte de api.js para que la escalera y el estándar no entren en el paquete principal: sólo los usa esa pantalla.

export function getEstandarVigente() {
  return leerElEstandarVigente(supabase);
}

// El nivel de riesgo define la carga máxima y sale del crudo de la consulta, que la pantalla no puede leer: se lo pide al servicio. Con una
// falla se sigue con la carga general y la pantalla lo avisa: mejor una cuenta más estricta y dicha que ninguna.
export async function getNivelDeRiesgo(cedula) {
  const { data, error } = await supabase.functions.invoke("capacidad-de-pago", { body: { cedula, soloNivelDeRiesgo: true } });
  if (error) {
    console.error("getNivelDeRiesgo:", error.message);
    return { nivel: null, fallo: true };
  }
  return { nivel: data?.nivelDeRiesgo ?? null, fallo: false };
}

export function getEstimacionDelPerfil(clientProfileId) {
  return leerLaEstimacionDelPerfil(supabase, clientProfileId);
}
