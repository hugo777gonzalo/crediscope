// Los textos que arma la capacidad de pago: sus avisos, las frases de la escalera del ingreso
// (docs/escalera-del-ingreso.md, 3.2; tabla de V8 del plan de marco-v37) y los nombres de pantalla que
// eligió el negocio (V8, 2026-12-22). En un solo lugar: cambiar una frase es cambiar una línea de acá.
//
// Sin valores importados: lo usan `capacidad-de-pago.ts`, `escalera-del-ingreso.ts` y las pantallas.

import type { TipoDePersona } from "./escalera-del-ingreso.ts";

/** 1234567 → "1.234.567": el locale `es` no agrupa los de cuatro cifras. */
const conMiles = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
/** USD con puntos de miles y sin decimales, para las frases. */
export const textoUsd = (n: number) => `USD ${conMiles(n)}`;
const porcentaje = (fraccion: number) => `${Math.round(fraccion * 100)}%`;

// ---------------------------------------------------------------- nombres de pantalla

/** «Dependiente con Ingresos Adicionales» lo eligió el negocio el 2026-12-01 (V8); el resto, como en el diseño de la escalera. */
export const NOMBRE_DEL_TIPO_DE_PERSONA: Record<TipoDePersona, string> = {
  dependiente: "Dependiente",
  dependiente_con_ingreso_extra: "Dependiente con Ingresos Adicionales",
  independiente_formal: "Independiente formal",
  independiente_semiformal: "Independiente semiformal",
  independiente_poco_formal: "Independiente poco formal",
  independiente_ruc_activo_no_obligado: "Independiente con RUC activo, no obligado a llevar contabilidad",
  rentista: "Rentista",
  pensionista: "Pensionista",
  informal: "Informal",
  sin_clasificar: "Sin clasificar",
};

/** Los seis peldaños de la escalera del ingreso, con los nombres del negocio (I1, 2026-11-18). */
export const NOMBRE_DEL_PELDANO: Record<string, string> = {
  verificado_por_un_tercero: "Verificado por un tercero",
  verificado_con_documento: "Verificado con documento",
  cota_por_credito_otorgado: "Cota por crédito otorgado",
  minimo_certificado: "Mínimo certificado",
  declarado: "Declarado",
  referencia_del_tipo_de_persona: "Referencia del tipo de persona",
};

/**
 * De qué peldaño sale el mayor monto que le alcanza (negocio, 2026-12-22): puede no ser el que sostiene el cálculo. Si dos dan el
 * mismo, el más fuerte. null si no hay escalera (capacidad-v7) o ninguno da monto.
 */
export function peldanoDelMontoMaximo(
  ingreso: { escalera?: Array<{ peldano: string; hipotetico: boolean; veredicto: string; montoMaximoAlPlazo: number | null }> } | null | undefined,
): string | null {
  let mejor: { peldano: string; monto: number } | null = null;
  for (const f of ingreso?.escalera ?? []) {
    if (f.hipotetico || f.veredicto === "no_sostiene" || !f.montoMaximoAlPlazo) continue;
    if (mejor === null || f.montoMaximoAlPlazo > mejor.monto) mejor = { peldano: f.peldano, monto: f.montoMaximoAlPlazo };
  }
  return mejor?.peldano ?? null;
}

/** De qué sale una cifra dentro de un peldaño. Nombres por confirmar con los textos de la escalera (decisiones-v37). */
export const NOMBRE_DEL_COMPONENTE: Record<string, string> = {
  sueldo_iess: "sueldo reportado al IESS",
  documento: "documento",
  cuotas_al_dia: "cuotas al día",
  cuotas_al_dia_con_margen: "cuotas al día, con margen",
  impuesto_a_la_renta: "impuesto a la renta",
  aporte_propio: "aporte propio al IESS",
  cupo_de_tarjetas: "cupo de tarjetas",
  predictor: "predictor de ingresos",
  adicional_estimado: "con el ingreso adicional estimado",
  declarado: "ingreso declarado",
  referencia: "referencia del tipo de persona",
};

/** El nombre del tope final: el mayor ingreso que dan los peldaños, informativo; no cambia el veredicto (negocio, 2026-12-01 y 22, V18). */
export const INGRESO_ESTIMADO_MAXIMO = "Ingreso Estimado Máximo";

export const textoDelIngresoEstimadoMaximo = (ingreso: number) => `${INGRESO_ESTIMADO_MAXIMO}: ${textoUsd(ingreso)}`;

// ---------------------------------------------------------------- lo que no se pudo ver (V7, opción a)

export const APORTES_AL_IESS = "aportes al IESS";
export const IMPUESTO_A_LA_RENTA = "impuesto a la renta";

/** Toda fuente que no contestó, error o faltante: de ingresos, de cuotas o de las dos. null si contestaron todas. */
export function avisoDeFuentesSinConsultar(deIngresos: string[], deCuotas: string[]): string | null {
  const nombres = [...deIngresos, ...deCuotas];
  if (nombres.length === 0) return null;
  const que = deIngresos.length > 0 && deCuotas.length > 0 ? "ingresos o cuotas" : deIngresos.length > 0 ? "ingresos" : "cuotas";
  return `No se pudo consultar: ${nombres.join(", ")}. Si tiene ${que} ahí, no están en este cálculo.`;
}

export const AVISO_SIN_INGRESO = "No hay un ingreso reportado al IESS ni declarado con el que medir la cuota.";
/** Sin la fuente de los aportes no se dice que no hay ingreso: no se pudo ver. */
export const AVISO_SIN_APORTES = "No se pudo consultar los aportes al IESS: no hay un ingreso con el que medir la cuota.";
export const AVISO_INGRESO_DECLARADO = "El ingreso es el que declara la persona: no está verificado.";
/** Texto nuevo, por confirmar: con la escalera un declarado sin respaldo no sostiene, y «no hay un ingreso declarado» sería falso. */
export const AVISO_DECLARADO_SIN_RESPALDO = "El ingreso declarado no tiene con qué respaldarse: no sostiene el cálculo.";
export const AVISO_SOLO_SBU = "El ingreso es un aporte propio sobre el Salario Básico Unificado: no muestra lo que gana la persona.";
export const AVISO_CUOTA_DE_BANCOS_ESTIMADA = "Incluye la cuota de bancos estimada sobre el saldo: la fuente no la informa.";

// ---------------------------------------------------------------- las frases de la escalera (V8)

export const fraseDelSueldo = (neto: number) => `Alcanza con el sueldo reportado al IESS (${textoUsd(neto)} netos).`;
export const fraseDelDocumento = (ingreso: number) => `Alcanza con el documento validado (${textoUsd(ingreso)}).`;
export const fraseDeLoQuePaga = (loQuePaga: number, margen: number) => `Alcanza con lo que paga al día (${textoUsd(loQuePaga)} al mes, con un margen de ${porcentaje(margen)}).`;
export const fraseDeLaRenta = (anio: string, base: number) => `Alcanza con el impuesto a la renta de ${anio}: consta una base de al menos ${textoUsd(base)} al mes.`;
export const fraseDelAporte = (ingreso: number) => `Alcanza con el aporte propio al IESS (${textoUsd(ingreso)}).`;
export const FRASE_DEL_COMPUESTO = "Alcanza con el sueldo reportado al IESS y un ingreso adicional estimado (sin verificar).";
export const fraseDelMinimo = (ingreso: number) => `Alcanza con el mínimo certificado (${textoUsd(ingreso)}, estimado).`;
export const fraseDelDeclarado = (declarado: number, fraccion: number) => `Alcanza con el ingreso declarado (${textoUsd(declarado)}; se toma el ${porcentaje(fraccion)}).`;
export const CON_LA_CARGA_EXTENDIDA = "Con la carga extendida.";

const necesario = (ingresoNecesario: number | null) => (ingresoNecesario === null ? "" : ` Para lo pedido hace falta un ingreso neto de ${textoUsd(ingresoNecesario)}.`);

export function fraseNoAlcanza(ingresoNecesario: number | null, mejora: { montoMaximo: number | null; deLoDeclarado: boolean } | null): string {
  const conDocumento = mejora ? ` Con un documento que pruebe ${mejora.deLoDeclarado ? "lo declarado" : "el ingreso estimado"} alcanzaría hasta ${textoUsd(mejora.montoMaximo ?? 0)}.` : "";
  return `No alcanza.${necesario(ingresoNecesario)}${conDocumento}`;
}

/** No nombra un documento: la institución confirma el ingreso como lo haga siempre (negocio, 2026-12-23). */
export const fraseYaPagaMasQueLoVerificado = (ingresoNecesario: number | null) =>
  `Ya paga más que su ingreso verificado. Lo pedido entra si la institución confirma un ingreso neto de ${ingresoNecesario === null ? "más" : textoUsd(ingresoNecesario)}.`;

export const fraseSinMedir = (ingresoNecesario: number | null) => `Sin ingreso con qué medir.${necesario(ingresoNecesario)}`;
export const FRASE_PENSION_SIN_MONTO = "Cobra una pensión del IESS; la fuente no da el monto. Con el comprobante de pensión se calcula.";

// El documento que prueba el ingreso, por tipo de persona (sección 3.2).
export const DOCUMENTO_POR_TIPO: Record<TipoDePersona, { evidencia: string; texto: string; validado: string }> = {
  dependiente: { evidencia: "rol_de_pagos", texto: "el rol de pagos", validado: "validado" },
  dependiente_con_ingreso_extra: { evidencia: "declaracion_de_renta_o_de_iva", texto: "la declaración de renta o de IVA", validado: "validada" },
  independiente_formal: { evidencia: "declaracion_de_renta_o_estados_financieros", texto: "la declaración de renta o los estados financieros", validado: "validados" },
  independiente_semiformal: { evidencia: "declaracion_de_iva", texto: "la declaración de IVA", validado: "validada" },
  independiente_poco_formal: { evidencia: "declaracion_de_iva", texto: "la declaración de IVA", validado: "validada" },
  independiente_ruc_activo_no_obligado: { evidencia: "declaracion_de_iva", texto: "la declaración de IVA", validado: "validada" },
  rentista: { evidencia: "declaracion_de_renta", texto: "la declaración de renta", validado: "validada" },
  pensionista: { evidencia: "comprobante_de_pension", texto: "el comprobante de pensión", validado: "validado" },
  informal: { evidencia: "certificado_de_ingresos", texto: "un certificado de ingresos", validado: "validado" },
  sin_clasificar: { evidencia: "certificado_de_ingresos", texto: "un certificado de ingresos", validado: "validado" },
};
