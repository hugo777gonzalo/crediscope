// Los nombres de pantalla de las seis salidas, los tres veredictos y los requisitos (marco-v37, paso 5 de docs/plan-marco-v37.md). En un
// solo lugar: cambiar un nombre es cambiar una línea de acá. Los de las salidas los eligió el negocio (2026-11-11 y 2026-11-18).
//
// Sin valores importados, como textos-de-la-capacidad.ts: lo usa la pantalla. Un requisito que agregue una institución no tiene texto acá:
// textoDelRequisito() lo arma desde su código.

import type { EvidenciaDeLaCelda, HistorialDeLaCelda, NivelDeRiesgo, Salida, VeredictoDeCapacidad } from "./estandar/estandar.ts";
import type { MotivoDeLaSalida } from "./estandar/salida-base.ts";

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

/**
 * Qué regla dio la salida (`motivo_de_la_salida_base`), después de «Por qué:». El negocio decidió mostrarla a todos y aprobó los 25
 * textos: 23 el 2026-12-25, y los dos de los atrasos (el regularizado y el de un monto menor), con sus palabras, el 2026-12-30. Cada uno
 * dice sólo lo que la regla comprobó: la de la deuda que crece también salta por el sobreendeudamiento alto que marca Equifax, y la de la
 * mayor cuota, cuando no consta ninguna. El del atraso regularizado no habla del monto: sin Equifax sólo consta la letra del banco.
 */
export const TEXTO_DEL_MOTIVO: Record<MotivoDeLaSalida, string> = {
  cumple_la_aprobacion_directa: "Cumple todos los criterios de la Aprobación Directa.",
  alcanza: "La cuota entra en su ingreso y su riesgo lo permite.",
  el_monto_no_entra: "Lo pedido no entra en su ingreso; con otro monto o plazo, sí.",
  no_alcanza: "La cuota no entra en su ingreso, tampoco con otro monto o plazo.",
  no_alcanza_con_un_ingreso_sin_verificar: "No le alcanza, pero su ingreso está sin verificar.",
  alcanza_justo_con_un_ingreso_sin_verificar: "Le alcanza justo y su ingreso está sin verificar.",
  ya_paga_mas_que_lo_verificado: "Ya paga en cuotas más que su ingreso verificado.",
  la_deuda_crece_sin_un_ingreso_verificado: "Su deuda crece o ya es muy alta, y no hay un ingreso verificado.",
  sin_ingreso_con_que_medir: "No hay un ingreso con el que medir la cuota.",
  depende_de_una_cuota_estimada: "El resultado depende de una cuota estimada.",
  supera_la_mayor_cuota_que_ya_paga: "No consta que haya pagado al día una cuota como esta.",
  supera_el_monto_o_plazo_de_la_celda: "Pide más monto o plazo del que se acepta con su ingreso y su historial.",
  supera_el_monto_sin_colateral: "Pide más de lo que se presta sin colateral.",
  limite_de_la_celda: "Su ingreso y su historial no permiten una salida mejor.",
  riesgo_con_observaciones_y_capacidad_justa: "Su riesgo tiene observaciones y le alcanza justo.",
  riesgo_deteriorado: "Su riesgo de pago está deteriorado.",
  atraso_regularizado: "Con atraso histórico y hoy está regularizado.",
  atraso_de_un_monto_chico: "Hoy tiene un atraso, por un monto menor.",
  mal_comportamiento: "Tiene mal comportamiento de pago.",
  problema_de_pago_de_hoy_sin_atenuante: "Tiene un problema de pago hoy y nada lo compensa.",
  pension_alimenticia_en_mora: "Tiene una pensión alimenticia en mora.",
  limite_de_un_control: "Un control no permite una salida mejor.",
  consulta_parcial: "Faltó una fuente de peso en la consulta.",
  control_de_bloqueo: "Está en un control que siempre niega.",
  consulta_incompleta: "Faltó una fuente obligatoria en la consulta.",
};

/** null si el análisis no lo trae o trae uno que no se conoce: mejor nada que un código en pantalla. */
export function textoDelMotivo(codigo: string | null | undefined): string | null {
  return codigo && Object.hasOwn(TEXTO_DEL_MOTIVO, codigo) ? TEXTO_DEL_MOTIVO[codigo as MotivoDeLaSalida] : null;
}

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
