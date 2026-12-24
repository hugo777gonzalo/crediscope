// Lo que calcularon las reglas y va a leer la IA en marco-v37 (paso 4a, segunda parte): la salida base con su margen, el riesgo y la
// capacidad. SIN CONECTAR. La IA no recalcula ninguno: parte de la salida base, se mueve dentro del margen y dice por qué.
//
// Son códigos y cifras: las frases las pone el marco (4b). No viaja nada que identifique: ni las claves de las operaciones (`derivaDe`),
// que llevan el nombre de la entidad, ni el recorrido interno de la salida.
//
// Falta el bloque `ingreso` (la escalera con el predictor): espera la revisión del predictor. Mientras tanto la capacidad dice con qué
// ingreso se midió y qué lo prueba, que es lo que la salida base ya usó.

import type { Salida } from "./estandar/estandar.ts";
import { ESCALON, type SalidaBase } from "./estandar/salida-base.ts";
import type { PedidoDeSimulacion } from "./simulador-credito.ts";

type Registro = Record<string, unknown>;
const dolares = (n: number | null | undefined): number | null => (typeof n === "number" && Number.isFinite(n) ? Math.round(n) : null);
const porcentaje = (n: number | null | undefined): number | null => (typeof n === "number" && Number.isFinite(n) ? Math.round(n * 100) : null);

export interface EntradaDeLosVeredictos {
  salidaBase: SalidaBase;
  condiciones: PedidoDeSimulacion;
  /** Sin solicitud, la capacidad es la del crédito de referencia de la institución: la persona no lo pidió. */
  esCreditoDeReferencia: boolean;
  /** La parte de lo que ya paga que estimamos sobre el saldo (`datosDeCapacidad()`). */
  cuotasEstimadas: number;
}

/**
 * Las salidas que la IA puede contestar, de la mejor a la peor. Los topes son exactos: donde el margen llega a Cambio de Condiciones no
 * entra Aprobado con Requisitos aunque compartan escalón, porque cuál de los dos es lo decide la causa. En el medio va Aprobado con
 * Requisitos: una oferta la calculan las reglas, nunca la IA.
 */
export function salidasPosibles(s: SalidaBase): Salida[] {
  if (s.salida === null) return [];
  const { subeHasta, bajaHasta } = s.margen;
  const base = ESCALON[s.salida];
  const alto = subeHasta ? ESCALON[subeHasta] : base;
  const bajo = bajaHasta ? ESCALON[bajaHasta] : base;
  const delMedio = (["aprobar", "condicionado", "revisar", "negar"] as Salida[]).filter((x) => ESCALON[x] < alto && ESCALON[x] > bajo && ESCALON[x] !== base);
  return [...new Set([s.salida, ...(subeHasta ? [subeHasta] : []), ...(bajaHasta ? [bajaHasta] : []), ...delMedio])].sort((a, b) => ESCALON[b] - ESCALON[a]);
}

/** null: la consulta está incompleta y no se analiza. */
export function veredictosParaElModelo(e: EntradaDeLosVeredictos): Registro | null {
  const s = e.salidaBase;
  if (s.salida === null) return null;
  const { riesgo, capacidad, margen } = s;
  // El hecho detrás del motivo: con él la IA lo explica sin tener que buscarlo entre las dos fuentes.
  const hechoDe = (codigo: string): Registro => {
    const hoy = riesgo.mora.mandaElSector ? riesgo.mora.sectores[riesgo.mora.mandaElSector] : null;
    const antes = riesgo.historial.mandaElEvento;
    if (codigo === "mora_vigente" && hoy) return { sector: hoy.sector, vencidoUsd: dolares(hoy.montoUsd), diasDeMoraMaxima: hoy.diasMaximos };
    if (codigo === "historial" && antes) return { sector: antes.sector, vencidoUsd: dolares(antes.vencidoUsd), diasDeMoraMaxima: antes.diasMaximos, mes: antes.fecha.slice(0, 7) };
    return {};
  };
  const factores = (lista: typeof riesgo.atenuantes | typeof riesgo.agravantes) =>
    (lista ?? []).filter((f) => f.estado !== "no_se_cumple").map((f) => ({ id: f.id, puesto: f.puesto, estado: f.estado, valor: f.valor }));
  const sostiene = capacidad.ingreso.sostieneElCalculo;
  return {
    salidaBase: {
      salida: s.salida,
      motivo: s.motivo,
      requisitos: s.requisitos.map((r) => ({ codigo: r.codigo, momento: r.momento, ...("ingresoNecesario" in r ? { ingresoNecesario: dolares(r.ingresoNecesario) } : {}) })),
      oferta: s.oferta,
      limites: s.limites,
      bandaDelScore: s.bandaDelScore,
      margen: {
        puedeResponder: salidasPosibles(s),
        // La que calcularon las reglas para el caso de que suba hasta Cambio de Condiciones.
        ...(s.ofertaSiSube ? { ofertaSiSube: s.ofertaSiSube } : {}),
        citaUnAtenuanteDe: margen.citaUnAtenuanteDe,
      },
    },
    riesgo: {
      nivel: riesgo.nivel,
      sinHistorialDeCredito: riesgo.sinHistorialDeCredito,
      motivos: riesgo.motivos.map((m) => ({ codigo: m.codigo, nivel: m.nivel, vigente: m.vigente, detalle: m.detalle, ...hechoDe(m.codigo) })),
      // Sólo se evalúan con mal comportamiento.
      atenuantes: factores(riesgo.atenuantes),
      agravantes: factores(riesgo.agravantes),
      sinMedir: [...new Set(riesgo.sinMedir)],
      // Un reporte viejo llega en el mensaje y no entra al nivel (`conElBuro()`): la IA tiene que saberlo.
      miraElBuroDeLaInstitucion: riesgo.conBuro,
    },
    capacidad: {
      credito: {
        // Sin la tasa: el mensaje lleva sólo enteros (limpiarValores()) y 15,6 llegaría como 16. La cuota ya la incluye.
        esDeReferencia: e.esCreditoDeReferencia, monto: e.condiciones.monto, plazoMeses: e.condiciones.plazoMeses,
      },
      veredicto: capacidad.veredicto,
      veredictoEnLaMatriz: s.capacidadParaLaMatriz,
      cuotaNueva: dolares(capacidad.cuotaNueva),
      cuotasQueYaPaga: dolares(capacidad.obligacionesActuales),
      deEllasEstimadas: dolares(e.cuotasEstimadas),
      faltanCuotasPorConocer: capacidad.obligacionesIncompletas,
      dependeDeCuotasEstimadas: s.dependeDeCuotasEstimadas,
      yaPagaMasQueLoVerificado: s.yaPagaMasQueLoVerificado,
      ingresoConQueSeMidio: capacidad.veredicto === "sin_medir" ? null : dolares(capacidad.capacidad.ingresoNeto),
      loPrueba: sostiene?.peldano ?? null,
      cargaConElCreditoPorcentaje: capacidad.veredicto === "sin_medir" ? null : porcentaje(capacidad.capacidad.cargaConElCredito),
      ingresoNecesario: dolares(capacidad.ingreso.ingresoNecesario),
    },
  };
}
