import { supabase } from "./supabaseClient.js";
import { leerLaEstimacionDelPerfil } from "../../supabase/functions/_shared/capacidad-vigente.ts";
import { leerElEstandarVigente } from "../../supabase/functions/_shared/estandar/estandar-vigente.ts";

// Lo que la pantalla de capacidad de pago necesita además del perfil: el estándar vigente y la estimación guardada de
// ese perfil, leídos con la sesión del analista y con las mismas funciones que usa el servicio `capacidad-de-pago`.
// Aparte de api.js para que la escalera y el estándar no entren en el paquete principal: sólo los usa esa pantalla.

export function getEstandarVigente() {
  return leerElEstandarVigente(supabase);
}

export function getEstimacionDelPerfil(clientProfileId) {
  return leerLaEstimacionDelPerfil(supabase, clientProfileId);
}
