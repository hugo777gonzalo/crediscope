// Arma el análisis de marco-v37 de una persona con lo ya leído: los hechos del crudo, la salida base de las reglas, los veredictos y el
// pedido al modelo. Función pura: no lee la base ni llama al modelo. La usan el análisis (`analisis-de-la-persona.ts`) y el banco de casos.

import { armarPedidoV37, interpretarV37, type ResultadoV37 } from "./analisis-v37.ts";
import type { BuroDeLaInstitucion } from "./perfil-del-modelo.ts";
import { datosDeCapacidad } from "./capacidad-de-pago.ts";
import type { EstandarAplicado } from "./estandar/estandar-vigente.ts";
import { calcularSalidaBase, type SalidaBase } from "./estandar/salida-base.ts";
import type { RespuestaDeEstimacion } from "./estimacion-de-ingreso.ts";
import { derivarHechos } from "./hechos/indice.ts";
import { derivarLecturas } from "./hechos/senales/lecturas.ts";
import type { ConfigRazonamiento } from "./llm-scoring.ts";
import { conElBuro } from "./riesgo/con-el-buro.ts";
import { entradaDeRiesgoDesdeHechos } from "./riesgo/entrada.ts";
import { type PedidoDeSimulacion, PRODUCTO_CONSUMO } from "./simulador-credito.ts";
import type { RespuestaProveedorInfo1, ResultadoControlBloqueo } from "./types.ts";
import { type IngresoTotalEstimado, veredictosParaElModelo } from "./veredictos-del-modelo-v37.ts";

type Registro = Record<string, unknown>;

export interface EntradaDelAnalisisV37 {
  cedula: string;
  raw: RespuestaProveedorInfo1;
  /** Cuándo se consultó (ISO): el reloj de los hechos. */
  capturadoEl: string;
  corteIess: string;
  perfil: Registro;
  /** null en una llamada de prueba: no se juzga si la consulta quedó completa. */
  estadoPorFuente: Record<string, string> | null;
  controlBloqueo: ResultadoControlBloqueo;
  /** Con las operaciones para el riesgo (`conLasOperaciones()`). */
  buro: (BuroDeLaInstitucion & { consultadoEl: string }) | null;
  estandar: EstandarAplicado;
  /** Lo que pidió la persona; null: se mide con el crédito de referencia de la institución. */
  credito: PedidoDeSimulacion | null;
  ingresoDeclarado?: number | null;
  estimacion?: RespuestaDeEstimacion | null;
  /** El total estimado (ingreso-total-guardado.ts): informa a la IA y no entra en la capacidad. Sin él, «no_calculado». */
  ingresoEstimado?: IngresoTotalEstimado | null;
  camposDeshabilitados: Set<string>;
  /** El día del análisis: con él se cuenta la antigüedad del reporte del buró, igual que en marco-v36. */
  ahora?: Date;
  config?: ConfigRazonamiento;
}

export interface AnalisisV37Preparado {
  pedido: Registro;
  base: SalidaBase;
  condiciones: { monto: number; plazoMeses: number; esDeReferencia: boolean };
  leer: (data: Registro, modelo: string) => ResultadoV37;
}

export function prepararAnalisisV37(e: EntradaDelAnalisisV37): AnalisisV37Preparado {
  const estandar = e.estandar.estandar;
  const ahora = e.ahora ?? new Date();
  const hechos = derivarHechos(e.raw, {
    cedula: e.cedula, consulta: "analisis", fechaDeLaConsulta: e.capturadoEl, corteIess: e.corteIess, persona: { nombre: null, fechaDeNacimiento: null },
  });
  const estructuraEquifax = e.buro?.estructura ?? null;
  const datos = datosDeCapacidad(e.perfil, estructuraEquifax, ahora, e.estadoPorFuente);
  const { monto, plazoMeses } = estandar.capacidad.creditoDeReferencia;
  const esCreditoDeReferencia = e.credito === null;
  const condiciones: PedidoDeSimulacion = e.credito ?? { monto, plazoMeses, tasaNominalAnualPorcentaje: PRODUCTO_CONSUMO.tasaNominalMaximaPorcentaje };
  const base = calcularSalidaBase({
    estandar,
    hallazgos: e.controlBloqueo.hallazgos,
    estadoPorFuente: e.estadoPorFuente,
    // Sólo la mira la Aprobación Directa, que está apagada (V4).
    diasDeLaConsulta: Math.max(0, Math.floor((ahora.getTime() - Date.parse(e.capturadoEl)) / 86_400_000)),
    riesgo: conElBuro(entradaDeRiesgoDesdeHechos(hechos), e.buro && { estructura: e.buro.estructura, consultadoEl: e.buro.consultadoEl }, estandar),
    capacidad: { perfil: e.perfil, datos, estructuraEquifax, estimacion: e.estimacion ?? null, condiciones, ingresoDeclarado: e.ingresoDeclarado ?? null },
    esCreditoDeReferencia,
    diferenciasEntreFuentes: hechos.diferencias.map((d) => d.codigo),
  });
  const veredictos = veredictosParaElModelo({
    salidaBase: base,
    condiciones,
    esCreditoDeReferencia,
    ingresoEstimado: e.ingresoEstimado ?? "no_calculado",
    cuotasEstimadas: datos.obligaciones.filter((o) => o.estimada).reduce((a, o) => a + (o.montoMensual ?? 0), 0),
  });
  if (!veredictos) throw new Error("Las reglas dicen que la consulta está incompleta: el modelo no debía correr.");
  const pedido = armarPedidoV37({
    perfil: e.perfil,
    controlBloqueo: e.controlBloqueo,
    camposDeshabilitados: e.camposDeshabilitados,
    lecturas: derivarLecturas(hechos, { fechaDelAnalisis: e.capturadoEl }),
    buro: e.buro,
    ahora,
    veredictos,
    config: e.config,
  });
  const mensaje = JSON.parse((pedido.messages as Array<{ content: string }>)[0].content) as Registro;
  return {
    pedido,
    base,
    condiciones: { monto: condiciones.monto, plazoMeses: condiciones.plazoMeses, esDeReferencia: esCreditoDeReferencia },
    leer: (data, modelo) => interpretarV37(data, modelo, base, estandar, mensaje),
  };
}
