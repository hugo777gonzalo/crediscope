// Lo que calcularon las reglas y va a leer la IA en marco-v37 (paso 4a, segunda parte): la salida base con su margen, el riesgo y la
// capacidad. La IA no recalcula ninguno: parte de la salida base, se mueve dentro del margen y dice por qué.
//
// Son códigos y cifras: las frases las pone el marco (4b). No viaja nada que identifique: ni las claves de las operaciones (`derivaDe`),
// que llevan el nombre de la entidad, ni el recorrido interno de la salida.
//
// El bloque `ingreso` lleva lo verificado y lo que estima el predictor nuevo (docs/propuesta-predictor-de-ingresos-para-todos.md, 5.1), que
// informa y no entra en la capacidad. Hasta que ese predictor pase su examen no hay estimación: `sinEstimacion` lo dice. La de
// `ingreso-v1` NO va acá: es un mínimo certificado, no un ingreso total.

import type { Salida } from "./estandar/estandar.ts";
import { ingresoVerificado } from "./capacidad-vigente.ts";
import { ESCALON, type SalidaBase } from "./estandar/salida-base.ts";
import type { PedidoDeSimulacion } from "./simulador-credito.ts";

type Registro = Record<string, unknown>;
const dolares = (n: number | null | undefined): number | null => (typeof n === "number" && Number.isFinite(n) ? Math.round(n) : null);
const porcentaje = (n: number | null | undefined): number | null => (typeof n === "number" && Number.isFinite(n) ? Math.round(n * 100) : null);

/** Lo que devuelve el predictor nuevo: el ingreso total de la persona por mes y el rango donde cae el 80% de los casos. */
export interface IngresoTotalEstimado {
  total: number;
  desde: number;
  hasta: number;
}
/** Por qué no hay una cifra. Sin ningún rastro no se muestra ninguna, ni la del INEC (negocio, 2026-12-23). */
export type SinEstimacion = "sin_informacion_suficiente" | "no_calculado";

export interface EntradaDeLosVeredictos {
  salidaBase: SalidaBase;
  condiciones: PedidoDeSimulacion;
  /** Sin solicitud, la capacidad es la del crédito de referencia de la institución: la persona no lo pidió. */
  esCreditoDeReferencia: boolean;
  /** La parte de lo que ya paga que estimamos sobre el saldo (`datosDeCapacidad()`). */
  cuotasEstimadas: number;
  /** Sin decirlo, «no_calculado»: el predictor no corrió para esta consulta. */
  ingresoEstimado?: IngresoTotalEstimado | SinEstimacion;
}

/**
 * Las dos cifras y su diferencia, nunca sumadas: el total estimado ya incluye el sueldo. Si el total queda por debajo de lo
 * verificado no hay «otros ingresos» que decir: es cero, no una resta negativa.
 */
export function bloqueDelIngreso(verificado: number, estimado: IngresoTotalEstimado | SinEstimacion = "no_calculado"): Registro {
  const hay = typeof estimado === "object" ? estimado : null;
  if (hay && !(hay.desde > 0 && hay.desde <= hay.total && hay.total <= hay.hasta && Number.isFinite(hay.hasta))) {
    throw new Error("La estimación del ingreso no es coherente: el total tiene que estar dentro de su rango");
  }
  return {
    verificado: verificado > 0 ? dolares(verificado) : null,
    totalEstimado: dolares(hay?.total),
    totalEstimadoDesde: dolares(hay?.desde),
    totalEstimadoHasta: dolares(hay?.hasta),
    otrosIngresosEstimados: hay && verificado > 0 ? dolares(Math.max(0, hay.total - verificado)) : null,
    sinEstimacion: hay ? null : estimado,
  };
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

// En el veredicto, `vigente` separa el mal comportamiento de hoy del histórico y éstos van en false. Para la IA «false» es «de antes», y una
// pensión en mora o un impedimento son la situación de hoy.
const SON_DE_HOY = new Set(["pension_alimenticia_sobre_la_tolerancia", "impedimento_para_cargos_publicos"]);

/** null: la consulta está incompleta y no se analiza. */
export function veredictosParaElModelo(e: EntradaDeLosVeredictos): Registro | null {
  const s = e.salidaBase;
  if (s.salida === null) return null;
  const { riesgo, capacidad, margen } = s;
  // El hecho detrás del motivo: con él la IA lo explica sin tener que buscarlo entre las dos fuentes.
  const hechoDe = (codigo: string): Registro => {
    const hoy = riesgo.mora.mandaElSector ? riesgo.mora.sectores[riesgo.mora.mandaElSector] : null;
    const antes = riesgo.historial.mandaElEvento;
    if (codigo === "mora_vigente" && hoy) return { sector: hoy.sector, vencidoUsd: dolares(hoy.montoUsd), diasDeMoraMaxima: hoy.diasMaximos, ...(hoy.esDeUnGarante ? { comoGarante: true } : {}) };
    if (codigo === "atraso_regularizado" && hoy) return { sector: hoy.sector, vencidoUsd: 0, ...(hoy.esDeUnGarante ? { comoGarante: true } : {}) };
    if (codigo === "historial" && antes) return { sector: antes.sector, vencidoUsd: dolares(antes.vencidoUsd), diasDeMoraMaxima: antes.diasMaximos, mes: antes.fecha.slice(0, 7) };
    // Sin el monto: el reporte de estos meses puede venir en cero, y la IA leería que no debía nada.
    const r = riesgo.atrasosRepetidos;
    if (codigo === "atrasos_repetidos" && r) return { mesesConAtrasoDeMasDe30Dias: r.meses, diasDeMoraMaxima: r.diasMaximos, ultimoMes: r.ultimoMes };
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
      motivos: riesgo.motivos.map((m) => ({ codigo: m.codigo, nivel: m.nivel, vigente: m.vigente || SON_DE_HOY.has(m.codigo), detalle: m.detalle, ...hechoDe(m.codigo) })),
      // Sólo se evalúan con mal comportamiento.
      atenuantes: factores(riesgo.atenuantes),
      agravantes: factores(riesgo.agravantes),
      ...(riesgo.atenuantesDelDeteriorado ? { atenuantesDelDeteriorado: riesgo.atenuantesDelDeteriorado } : {}),
      ...(riesgo.problemaDePagoDeHoy?.causas.length ? { problemaDePagoDeHoy: riesgo.problemaDePagoDeHoy.causas } : {}),
      sinMedir: [...new Set(riesgo.sinMedir)],
      // Un reporte viejo llega en el mensaje y no entra al nivel (`conElBuro()`): la IA tiene que saberlo.
      miraElBuroDeLaInstitucion: riesgo.conBuro,
    },
    ingreso: bloqueDelIngreso(ingresoVerificado(capacidad), e.ingresoEstimado),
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
