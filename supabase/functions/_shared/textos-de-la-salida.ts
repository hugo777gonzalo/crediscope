// Los nombres de pantalla de las seis salidas, los tres veredictos y los requisitos (marco-v37, paso 5 de docs/plan-marco-v37.md). En un
// solo lugar: cambiar un nombre es cambiar una línea de acá. Los de las salidas los eligió el negocio (2026-11-11 y 2026-11-18).
//
// Sin valores importados, como textos-de-la-capacidad.ts: lo usa la pantalla. Un requisito que agregue una institución no tiene texto acá:
// textoDelRequisito() lo arma desde su código.

import type { EvidenciaDeLaCelda, HistorialDeLaCelda, NivelDeRiesgo, Salida, VeredictoDeCapacidad } from "./estandar/estandar.ts";

export const NOMBRE_DE_LA_SALIDA: Record<Salida, string> = {
  aprobacion_directa: "Aprobación Directa",
  aprobar: "Aprobar",
  cambio_de_condiciones: "Cambio de Condiciones",
  condicionado: "Aprobado con Requisitos",
  revisar: "Revisar",
  negar: "Negar",
};

export const NOMBRE_DEL_NIVEL_DE_RIESGO: Record<NivelDeRiesgo, string> = {
  bajo: "Bajo",
  con_observaciones: "Con observaciones",
  deteriorado: "Deteriorado",
  mal_comportamiento: "Mal comportamiento",
};

export const NOMBRE_DE_LA_CAPACIDAD: Record<VeredictoDeCapacidad, string> = {
  alcanza: "Alcanza",
  justo: "Alcanza justo",
  extendida: "Con la carga extendida",
  alcanza_con_cambio: "Con otro monto o plazo",
  no_alcanza: "No alcanza",
  sin_medir: "Sin medir",
};

export const NOMBRE_DE_LA_EVIDENCIA: Record<EvidenciaDeLaCelda, string> = {
  verificado: "Verificado",
  inferido: "Sin verificar",
  sin_evidencia: "Sin evidencia",
};

export const NOMBRE_DEL_HISTORIAL: Record<HistorialDeLaCelda, string> = {
  probado: "Probado",
  corto: "Corto",
  sin_historial: "Sin historial",
};

/** Los que llevan un monto lo suman en la pantalla: «... de al menos $1.635». */
export const NOMBRE_DEL_REQUISITO: Record<string, string> = {
  sustento_de_ingreso: "Sustentar el ingreso neto mensual",
  confirmacion_del_ingreso: "Confirmar el ingreso neto mensual, como lo haga la institución",
  detalle_de_la_deuda_sin_cuota: "Detalle de la deuda sin cuota (tabla de amortización o estado de cuenta)",
  certificado_de_estar_al_dia: "Certificado de estar al día",
  certificado_del_juicio: "Certificado del estado del juicio",
  certificado_de_pension_alimenticia: "Certificado de estar al día en la pensión alimenticia",
  certificado_laboral_vigente: "Certificado laboral vigente",
  ruc_activo_y_declaraciones: "RUC activo y sus últimas declaraciones",
  aclaracion_entre_fuentes: "Aclarar la diferencia entre las fuentes",
  verificacion_de_identidad: "Verificar la identidad",
  debida_diligencia_reforzada: "Debida diligencia reforzada",
  constitucion_de_colateral: "Constituir el colateral",
  actualizacion_de_datos: "Actualizar los datos de la persona",
};

export function textoDelRequisito(codigo: string): string {
  const conocido = Object.hasOwn(NOMBRE_DEL_REQUISITO, codigo) ? NOMBRE_DEL_REQUISITO[codigo] : null;
  if (conocido) return conocido;
  const texto = codigo.replaceAll("_", " ").trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** `analysis_results.veredicto_celda`: «verificado/probado». Un valor que no se reconoce queda en null y no se muestra. */
export function partesDeLaCelda(celda: string | null | undefined): { evidencia: string | null; historial: string | null } {
  const [e, h] = String(celda ?? "").split("/");
  const de = (nombres: Record<string, string>, clave: string | undefined) => (clave && Object.hasOwn(nombres, clave) ? nombres[clave] : null);
  return { evidencia: de(NOMBRE_DE_LA_EVIDENCIA, e), historial: de(NOMBRE_DEL_HISTORIAL, h) };
}
