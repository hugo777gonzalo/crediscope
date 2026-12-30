// La salida base del estándar de la institución (paso 3 de docs/plan-marco-v37.md; docs/estandar-de-la-institucion.md,
// sección 0 y 4): junta los controles, la completitud, el riesgo y la capacidad de pago, y dice qué recomienda la institución
// ANTES de que opine el modelo, por qué, qué se pide, qué se ofrece y cuánto puede moverse la IA.
//
// Función pura: ni reloj, ni base, ni modelo. NO ESTÁ CONECTADA: la lee sólo scripts/medir-salida-base.mjs. El análisis la
// empieza a leer con marco-v37 (paso 4).
//
// Lo que se resuelve con un documento es Aprobado con Requisitos (`condicionado`); lo que se resuelve con otro monto o plazo,
// Cambio de Condiciones; Revisar queda para lo que pide criterio.

import { obligatoriasSinRespuesta, secundariasDePesoConError } from "../calidad-de-la-consulta.ts";
import { cuotaPorFactorDeSaldo, type DatosDeCapacidad } from "../capacidad-de-pago.ts";
import { capacidadConElMargen, type CapacidadVigente, capacidadVigente, type EntradaDeLaCapacidad } from "../capacidad-vigente.ts";
import { parametrosSegunElRiesgo } from "./lectura-de-la-escalera.ts";
import type { EntradaDeRiesgo, OperacionDeRiesgo } from "../riesgo/entrada.ts";
import { calcularVeredictoDeRiesgo, type VeredictoDeRiesgo } from "../riesgo/veredicto-de-riesgo.ts";
import { montoMaximoParaCuota, PRODUCTO_CONSUMO } from "../simulador-credito.ts";
import type { CodigoControlBloqueo, HallazgoControlBloqueo } from "../types.ts";
import type {
  ClaveDeCelda, ControlConfigurable, EstandarDeLaInstitucion, EvidenciaDeLaCelda, HistorialDeLaCelda, REQUISITOS_FIJOS, Salida, VeredictoDeCapacidad,
} from "./estandar.ts";
import { exigirEstandarValido } from "./validar-estandar.ts";

export const SALIDA_BASE_VERSION = "salida-base-v9";

export type CodigoDeRequisito = (typeof REQUISITOS_FIJOS)[number];

// Los cinco escalones (sección 0): Cambio de Condiciones y Aprobado con Requisitos comparten el suyo.
export const ESCALON: Record<Salida, number> = { aprobacion_directa: 4, aprobar: 3, cambio_de_condiciones: 2, condicionado: 2, revisar: 1, negar: 0 };
const SALIDA_DEL_ESCALON: Salida[] = ["negar", "revisar", "condicionado", "aprobar"];
const limitar = (salida: Salida, maxima: Salida): Salida => (ESCALON[salida] > ESCALON[maxima] ? maxima : salida);

export type MotivoDeLaSalida =
  | "control_de_bloqueo"
  | "consulta_incompleta"
  | "consulta_parcial"
  | "limite_de_un_control"
  | "mal_comportamiento"
  | "riesgo_deteriorado"
  | "atraso_regularizado"
  | "atraso_de_un_monto_chico"
  | "problema_de_pago_de_hoy_sin_atenuante"
  | "riesgo_con_observaciones_y_capacidad_justa"
  | "pension_alimenticia_en_mora"
  | "alcanza"
  | "el_monto_no_entra"
  | "no_alcanza"
  | "no_alcanza_con_un_ingreso_sin_verificar"
  | "alcanza_justo_con_un_ingreso_sin_verificar"
  | "ya_paga_mas_que_lo_verificado"
  | "la_deuda_crece_sin_un_ingreso_verificado"
  | "sin_ingreso_con_que_medir"
  | "depende_de_una_cuota_estimada"
  | "supera_la_mayor_cuota_que_ya_paga"
  | "supera_el_monto_o_plazo_de_la_celda"
  | "supera_el_monto_sin_colateral"
  | "limite_de_la_celda"
  | "cumple_la_aprobacion_directa";

export interface EntradaDeLaSalidaBase {
  estandar: EstandarDeLaInstitucion;
  /** De `evaluarControlesBloqueo()`. */
  hallazgos: HallazgoControlBloqueo[];
  /** `client_profiles.estado_por_fuente`. */
  estadoPorFuente: Record<string, string> | null;
  /** Días desde la consulta hasta el análisis; null si no se sabe. */
  diasDeLaConsulta: number | null;
  /** Con el reporte de Equifax ya puesto por `conElBuro()` si la persona tiene uno. */
  riesgo: EntradaDeRiesgo;
  capacidad: Omit<EntradaDeLaCapacidad, "estandar">;
  /** Sin solicitud se mide con el crédito de referencia del estándar, y no hay Aprobación Directa (4.4, criterio 10). */
  esCreditoDeReferencia: boolean;
  /** Códigos `dif.*` de la capa de hechos. Sin medir si alguna cambia un veredicto: sólo quitan la Aprobación Directa (criterio 8). */
  diferenciasEntreFuentes: string[];
  /** V4 (negocio, 2026-12-22): apagada al lanzar, aunque la plantilla la traiga habilitada. Sin decirlo, apagada. */
  aprobacionDirectaEncendida?: boolean;
}

export interface OfertaDeLaSalida {
  monto: number;
  plazoMeses: number;
}

export interface RequisitoPedido {
  codigo: CodigoDeRequisito;
  momento: string;
  /** Sólo en el sustento y en la confirmación del ingreso: el ingreso neto mensual con que lo pedido entra. */
  ingresoNecesario?: number | null;
}

export interface LimiteDeLaSalida {
  codigo: string;
  salidaMaxima: Salida;
}

export interface MargenDelCaso {
  /** Lo más alto a lo que puede llevar la IA; null: no puede subir. */
  subeHasta: Salida | null;
  /** Lo más bajo; null: no puede bajar. */
  bajaHasta: Salida | null;
  /** Desde un mal comportamiento: uno de estos atenuantes tiene que citarse para subir (R4-14). */
  citaUnAtenuanteDe: string[];
}

export interface CriterioDeLaAprobacionDirecta {
  codigo: string;
  cumple: boolean;
}

export interface SalidaBase {
  version: typeof SALIDA_BASE_VERSION;
  /** null: con una fuente obligatoria sin respuesta no se analiza. */
  salida: Salida | null;
  /** El que decidió la salida. */
  motivo: MotivoDeLaSalida;
  /** Todos los pasos que la movieron, en orden. */
  recorrido: Array<{ motivo: MotivoDeLaSalida; salida: Salida }>;
  requisitos: RequisitoPedido[];
  oferta: OfertaDeLaSalida | null;
  /** Con una base que no lleva oferta (Negar) y un margen que llega a Cambio de Condiciones: la oferta con que subiría. */
  ofertaSiSube: OfertaDeLaSalida | null;
  celda: ClaveDeCelda;
  capacidadParaLaMatriz: VeredictoDeCapacidad;
  /** El resultado cambia según se cuenten o no las cuotas que estimamos sobre el saldo. */
  dependeDeCuotasEstimadas: boolean;
  /** Paga por mes más que lo verificado: el margen sobre lo que paga al día no creó espacio, y pide confirmar el ingreso si no alcanza de otra forma. */
  yaPagaMasQueLoVerificado: boolean;
  limites: LimiteDeLaSalida[];
  bandaDelScore: [number, number];
  margen: MargenDelCaso;
  /** `cumpleTodo` se calcula aunque esté apagada: es lo que dice a cuántas llegaría. El score lo pone la IA (criterio 9). */
  aprobacionDirecta: { encendida: boolean; cumpleTodo: boolean; criterios: CriterioDeLaAprobacionDirecta[] };
  riesgo: VeredictoDeRiesgo;
  capacidad: CapacidadVigente;
}

// ---------------------------------------------------------------- los controles

// Lo que hoy avisa sin bloquear, con su control del estándar. Lo que hoy BLOQUEA sigue bloqueando entero: la capa de hechos no
// separa todavía el mal pagador del fraude documental dentro de la lista negra (4.3 pide medir esa regla sobre el crudo antes de
// aflojarla).
const CONTROL_DEL_HALLAZGO: Record<CodigoControlBloqueo, ControlConfigurable | null> = {
  fallecido: null,
  lista_control: null,
  lista_negra: null,
  listas_control_interno: null,
  delito_seguridad_ciudadana: null,
  cedula_inconsistente: "cedula_inconsistente",
  homonimo_en_lista_control: "homonimo_en_lista",
  posible_coincidencia_ofac: "ofac_sin_identificacion",
  posible_homonimo_en_demanda_penal: "posible_homonimo_en_demanda_penal",
  providencia_certificacion: "providencia_de_certificacion",
  pep: "pep",
};

function veredictoDeControles(hallazgos: HallazgoControlBloqueo[], e: EstandarDeLaInstitucion) {
  let bloqueado = false;
  const limites: LimiteDeLaSalida[] = [];
  const requisitos: CodigoDeRequisito[] = [];
  for (const h of hallazgos) {
    if (h.bloqueante) {
      bloqueado = true;
      continue;
    }
    const control = CONTROL_DEL_HALLAZGO[h.code];
    const efecto = control ? e.controles.efectos[e.controles.configurables[control]] : null;
    if (efecto?.salida === "negar") bloqueado = true;
    if (efecto?.salidaMaxima) limites.push({ codigo: h.code, salidaMaxima: efecto.salidaMaxima });
    if (h.salidaMaxima) limites.push({ codigo: h.code, salidaMaxima: h.salidaMaxima });
    if (efecto?.requisito) requisitos.push(efecto.requisito as CodigoDeRequisito);
  }
  return { bloqueado, limites, requisitos };
}

// ---------------------------------------------------------------- la celda

const saldoDe = (o: OperacionDeRiesgo) => o.saldoVigente ?? o.saldoTotal ?? 0;

// Vigente y al día, del titular. Las casas comerciales no: el dato del proveedor es de julio de 2025 (decisión 6: es historial).
const vigentesAlDia = (r: EntradaDeRiesgo) =>
  r.operaciones.filter((o) =>
    o.rol === "titular" && o.sistema !== "comercial" && (o.diasDeMora ?? 0) === 0 && (o.calificacion === null || o.calificacion === "A1" || o.calificacion === "AL") && saldoDe(o) > 0
  );

export function profundidadDelHistorial(r: EntradaDeRiesgo, e: EstandarDeLaInstitucion): HistorialDeLaCelda {
  const alDia = vigentesAlDia(r);
  const formal = alDia.filter((o) => o.sistema !== "iess_biess").reduce((t, o) => t + saldoDe(o), 0);
  const p = e.capacidad.historialProbado;
  if (formal >= p.deudaAlDiaDesdeUsd || alDia.length >= p.operacionesAlDiaDesde) return "probado";
  return r.operaciones.length > 0 ? "corto" : "sin_historial";
}

// La mayor cuota que ya paga al día, para el reemplazo de cuota. Donde la fuente no la informa se estima con el factor de su saldo.
function mayorCuotaAlDia(r: EntradaDeRiesgo): number | null {
  const cuotas = vigentesAlDia(r).map((o) => o.cuotaMensual ?? cuotaPorFactorDeSaldo(saldoDe(o))).filter((c): c is number => c !== null && c > 0);
  return cuotas.length ? Math.max(...cuotas) : null;
}

const EVIDENCIA_DEL_PELDANO: Record<string, EvidenciaDeLaCelda> = {
  verificado_por_un_tercero: "verificado",
  verificado_con_documento: "verificado",
  cota_por_credito_otorgado: "inferido",
  minimo_certificado: "inferido",
  declarado_coherente: "inferido",
};

// ---------------------------------------------------------------- el núcleo: riesgo, capacidad, celda y matriz

interface Nucleo {
  salida: Salida;
  motivo: MotivoDeLaSalida;
  recorrido: SalidaBase["recorrido"];
  requisitos: CodigoDeRequisito[];
  oferta: OfertaDeLaSalida | null;
  evidencia: EvidenciaDeLaCelda;
  celda: ClaveDeCelda;
  veredicto: VeredictoDeCapacidad;
  riesgo: VeredictoDeRiesgo;
  capacidad: CapacidadVigente;
  yaPagaDemasiado: boolean;
}

// Sin reporte de Equifax no se sabe, y no saberlo no es un punto en contra.
function laDeudaCrece(r: EntradaDeRiesgo, e: EstandarDeLaInstitucion): boolean {
  const c = e.ingreso.confirmarSiLaDeudaCrece;
  if (c.conSobreendeudamientoAlto && r.sobreendeudamientoAlto === true) return true;
  if (!r.deudaDelBuro) return false;
  const suba = r.deudaDelBuro.hoyUsd - r.deudaDelBuro.hace12MesesUsd;
  return suba > 0 && suba >= c.subaMinimaUsd && suba >= r.deudaDelBuro.hace12MesesUsd * c.subaMinima;
}

// La carga máxima según el riesgo (C2; rige desde el 2026-12-24). El nivel no depende de la capacidad: se puede calcular antes. Con mal
// comportamiento no hay una carga propia y rige la general, que sólo sirve para mostrar la cuenta. Si el pedido trae su carga, manda esa.
function conLaCargaDelRiesgo(entrada: EntradaDeLaSalidaBase, e: EstandarDeLaInstitucion): EntradaDeLaSalidaBase {
  const parametros = parametrosSegunElRiesgo(e, calcularVeredictoDeRiesgo(entrada.riesgo, e).nivel, entrada.capacidad.parametros);
  return { ...entrada, capacidad: { ...entrada.capacidad, parametros } };
}

function nucleo(entrada: EntradaDeLaSalidaBase, e: EstandarDeLaInstitucion, datos: EntradaDeLaCapacidad["datos"]): Nucleo {
  const condiciones = entrada.capacidad.condiciones;
  const capacidad = capacidadVigente({ ...entrada.capacidad, datos, estandar: e });
  const yaPagaDemasiado = capacidad.yaPagaMasQueLoVerificado;
  const conElMargen = yaPagaDemasiado ? capacidadConElMargen({ ...entrada.capacidad, datos, estandar: e }) : capacidad;
  const riesgo = calcularVeredictoDeRiesgo(entrada.riesgo, e, { capacidadAlcanza: capacidad.veredicto === "sin_medir" ? null : capacidad.veredicto === "alcanza" });

  // La celda sale del peldaño que sostiene o, si ninguno alcanza, del que da la oferta.
  // Quien ya paga demasiado conserva la evidencia que da lo que paga: quitarle el margen no convierte su sueldo en todo su ingreso.
  const peldano = capacidad.ingreso.sostieneElCalculo?.peldano ?? (conElMargen.ingreso.sostieneElCalculo ?? conElMargen.ingreso.oferta)?.peldano ?? null;
  const evidencia = (peldano && EVIDENCIA_DEL_PELDANO[peldano]) || "sin_evidencia";
  const historial = profundidadDelHistorial(entrada.riesgo, e);
  const celda: ClaveDeCelda = `${evidencia}/${historial}`;
  const limites = e.celdas[celda];
  const ingresoAceptado = capacidad.ingreso.sostieneElCalculo?.ingresoAceptado ?? capacidad.ingreso.oferta?.ingresoAceptado ?? null;
  const producto = PRODUCTO_CONSUMO.limites;

  // ---- los topes de la celda ----
  const topeDeIngresos = limites.montoMaximoEnIngresos !== undefined && ingresoAceptado !== null ? limites.montoMaximoEnIngresos * ingresoAceptado : Infinity;
  const topeDeMonto = limites.montoMaximo ?? Infinity;
  const pideColateral = Object.values(e.productos)[0]?.colateral === "lo_pide_segun_la_celda";
  const topeSinColateral = pideColateral ? limites.montoMaximoSinColateral ?? Infinity : Infinity;
  const plazoTope = Math.min(limites.plazoMaximoMeses ?? Infinity, producto.plazoMaximoMeses);

  // La oferta: lo más que entra, al plazo pedido si se puede y si no al más largo permitido. Nunca más que lo pedido.
  const ofrecer = (): OfertaDeLaSalida | null => {
    const cuotaTope = capacidad.ingreso.oferta?.cuotaTope ?? null;
    const techo = Math.min(condiciones.monto, topeDeIngresos, topeDeMonto, e.siSeSuperaElMontoSinColateral === "cambio_de_condiciones" ? topeSinColateral : Infinity);
    const { monto: _monto, ...sinMonto } = condiciones;
    for (const plazoMeses of new Set([Math.min(condiciones.plazoMeses, plazoTope), plazoTope])) {
      // Sin ingreso con qué medir no hay cuota tope: la oferta es sólo el límite de la celda.
      const porCuota = cuotaTope === null ? Infinity : montoMaximoParaCuota(cuotaTope, { ...sinMonto, plazoMeses }) ?? 0;
      const monto = Math.floor(Math.min(techo, porCuota));
      if (monto >= producto.montoMinimo) return { monto, plazoMeses };
    }
    return null;
  };

  // ---- el veredicto de capacidad de la matriz (4.1) ----
  let oferta: OfertaDeLaSalida | null = null;
  let veredicto: VeredictoDeCapacidad;
  const x = e.capacidad.cargaExtendida;
  const cumpleLaExtendida = capacidad.veredicto === "extendida" && riesgo.nivel === x.exigeRiesgo && historial === x.exigeHistorial && evidencia === x.exigeEvidencia;
  if (capacidad.veredicto === "no_alcanza" || (capacidad.veredicto === "extendida" && !cumpleLaExtendida)) {
    oferta = ofrecer();
    veredicto = oferta ? "alcanza_con_cambio" : "no_alcanza";
  } else veredicto = capacidad.veredicto;

  // ---- la matriz ----
  const requisitos: CodigoDeRequisito[] = [];
  const recorrido: SalidaBase["recorrido"] = [];
  let salida = e.matriz[riesgo.nivel][veredicto];
  // Con sólo atrasos ya regularizados, el motivo lo dice: «deteriorado» a secas suena a una mora de hoy.
  const deterioran = riesgo.motivos.filter((m) => m.nivel === "deteriorado");
  const soloRegularizado = deterioran.length > 0 && deterioran.every((m) => m.codigo === "atraso_regularizado" || (riesgo.atrasoRegularizado as string[]).includes(m.codigo));
  const porElRiesgo: MotivoDeLaSalida = soloRegularizado ? "atraso_regularizado" : "riesgo_deteriorado";
  let motivo: MotivoDeLaSalida = riesgo.nivel === "mal_comportamiento" ? "mal_comportamiento"
    : veredicto === "no_alcanza" ? "no_alcanza"
    : riesgo.nivel === "deteriorado" ? porElRiesgo
    : veredicto === "sin_medir" ? "sin_ingreso_con_que_medir"
    : veredicto === "alcanza_con_cambio" ? "el_monto_no_entra"
    : salida === "revisar" ? "riesgo_con_observaciones_y_capacidad_justa"
    : "alcanza";
  recorrido.push({ motivo, salida });
  const mover = (nueva: Salida, porque: MotivoDeLaSalida) => {
    if (nueva === salida) return;
    salida = nueva;
    motivo = porque;
    recorrido.push({ motivo, salida });
  };
  const pedir = (r: CodigoDeRequisito) => {
    if (!requisitos.includes(r)) requisitos.push(r);
  };
  // CrediScope estima el ingreso y la institución decide cómo lo valida: a quien paga más que su sueldo no se le exige un documento
  // (negocio, 2026-12-23).
  const pedirElIngreso = () => pedir(yaPagaDemasiado ? "confirmacion_del_ingreso" : "sustento_de_ingreso");

  if (riesgo.nivel !== "mal_comportamiento") {
    // Alcanzar justo tampoco puede salir peor que no alcanzar (negocio, 2026-12-24): con observaciones era Revisar contra Aprobado con Requisitos.
    const { justo, sin_medir } = e.matriz[riesgo.nivel];
    const justoSinVerificar = ESCALON[justo] < ESCALON[sin_medir] ? sin_medir : justo;
    if (veredicto === "justo" && evidencia !== "verificado" && justoSinVerificar !== salida) {
      mover(justoSinVerificar, "alcanza_justo_con_un_ingreso_sin_verificar");
      pedirElIngreso();
    }
    // Negar por capacidad sólo es honesto si el ingreso es de verdad el que se midió. Sin eso vale lo mismo que «sin medir», y nunca más:
    // quien tiene un riesgo deteriorado no puede quedar mejor por no alcanzar.
    const cotaMayor = capacidad.ingreso.diferencias.some((d) => d.clave === "cota_supera_lo_verificado");
    if (veredicto === "no_alcanza" && (evidencia !== "verificado" || cotaMayor)) {
      // Quien ya paga demasiado tampoco puede quedar mejor que con el margen .
      const conMargen = !yaPagaDemasiado ? "aprobar" : conElMargen.veredicto === "justo" ? justoSinVerificar : e.matriz[riesgo.nivel][conElMargen.veredicto === "no_alcanza" ? "alcanza_con_cambio" : conElMargen.veredicto];
      mover(limitar(e.matriz[riesgo.nivel].sin_medir, conMargen), yaPagaDemasiado ? "ya_paga_mas_que_lo_verificado" : "no_alcanza_con_un_ingreso_sin_verificar");
      pedirElIngreso();
    }
    if (veredicto === "sin_medir") pedirElIngreso();
    if (riesgo.nivel === "deteriorado") {
      for (const m of riesgo.motivos.filter((y) => y.nivel === "deteriorado")) {
        if (m.codigo === "demanda_de_cobro") pedir("certificado_del_juicio");
        else if (m.codigo === "pension_alimenticia_sobre_la_tolerancia") pedir("certificado_de_pension_alimenticia");
        else pedir("certificado_de_estar_al_dia");
      }
    }
    // R3 y R6: lo que la mora de hoy y la pensión alimenticia dejan llegar.
    if (riesgo.salidaPorLaMora.salidaMaxima) mover(limitar(salida, riesgo.salidaPorLaMora.salidaMaxima), porElRiesgo);
    // Lo que antes negaba no salta a aprobar: lo mira la institución.
    if (riesgo.atrasoRegularizado.length) mover(limitar(salida, "revisar"), "atraso_regularizado");
    if (riesgo.motivos.some((m) => m.codigo === "pension_alimenticia_sobre_la_tolerancia")) mover(limitar(salida, e.riesgo.senales.pensionAlimenticiaEnMora.porEncima), "pension_alimenticia_en_mora");

    // ---- la celda ----
    if (ESCALON[salida] >= ESCALON.condicionado) {
      const { monto, plazoMeses } = condiciones;
      if (limites.cuotaMaxima === "la_mayor_cuota_pagada_al_dia" && veredicto !== "alcanza_con_cambio") {
        const mayor = mayorCuotaAlDia(entrada.riesgo);
        if (mayor === null || capacidad.cuotaNueva > mayor) {
          pedirElIngreso();
          mover(limitar(salida, "condicionado"), "supera_la_mayor_cuota_que_ya_paga");
        }
      }
      if (monto > topeDeIngresos || monto > topeDeMonto || plazoMeses > plazoTope) {
        oferta ??= ofrecer();
        // Con un ingreso inferido, más monto se resuelve sustentando el ingreso (3.3); con uno verificado, con otro monto o plazo.
        const conDocumento = oferta === null || (evidencia === "inferido" && monto > topeDeIngresos);
        if (conDocumento) pedirElIngreso();
        mover(limitar(salida, conDocumento ? "condicionado" : "cambio_de_condiciones"), "supera_el_monto_o_plazo_de_la_celda");
      }
      if (monto > topeSinColateral) {
        if (e.siSeSuperaElMontoSinColateral === "condicionado") pedir("constitucion_de_colateral");
        else oferta ??= ofrecer();
        mover(limitar(salida, e.siSeSuperaElMontoSinColateral), "supera_el_monto_sin_colateral");
      }
    }
    if (ESCALON[salida] > ESCALON[limites.salidaMaxima]) {
      if (evidencia !== "verificado") pedirElIngreso();
      mover(limites.salidaMaxima, "limite_de_la_celda");
    }
  }
  return { salida, motivo, recorrido, requisitos, oferta, evidencia, celda, veredicto, riesgo, capacidad, yaPagaDemasiado };
}

// ---------------------------------------------------------------- la Aprobación Directa (4.4)

// Criterio 6: cada deuda sin cuota que no es hipotecaria, con el factor más alto. Lo que sube va aparte y no prueba ingreso.
function conLaPruebaDeEstres(datos: EntradaDeLaCapacidad["datos"], fraccion: number): EntradaDeLaCapacidad["datos"] {
  let sube = 0;
  const hipotecario = datos.obligaciones.filter((o) => o.metodoDeEstimacion === "factor_saldo" && /hipotecario/i.test(o.concepto)).map((o) => o.montoMensual);
  for (const d of datos.deudasSinCuota) {
    if (d.saldo === null || d.cuotaEstimada === undefined || hipotecario.includes(d.cuotaEstimada)) continue;
    sube += Math.max(0, d.saldo * fraccion - d.cuotaEstimada);
  }
  return sube === 0 ? datos : { ...datos, obligaciones: [...datos.obligaciones, { concepto: "Prueba de estrés", montoMensual: Math.round(sube * 100) / 100, origen: "Estándar", montoQuePrueba: 0 }] };
}

// Las diferencias entre fuentes que tocan el ingreso, el empleo o la deuda (criterio 8).
const DIFERENCIA_QUE_TOCA = /^dif\.(ing|lab|ruc|end|ban|biess|inst)\./;

function criteriosDeLaAprobacionDirecta(entrada: EntradaDeLaSalidaBase, e: EstandarDeLaInstitucion, n: Nucleo, limpio: boolean, completa: boolean): CriterioDeLaAprobacionDirecta[] {
  const a = e.aprobacionDirecta;
  const sostiene = n.capacidad.ingreso.sostieneElCalculo;
  const { monto, plazoMeses } = entrada.capacidad.condiciones;
  const anio = new Date(entrada.riesgo.fechaDeLaConsulta).getUTCFullYear();
  const demandas = entrada.riesgo.demandasDeCobro;
  const historial = n.celda.split("/")[1] as HistorialDeLaCelda;
  const sinCuotaNiEstimacion = entrada.capacidad.datos.deudasSinCuota.some((d) => d.cuotaEstimada === undefined);
  const conEstres = capacidadVigente({ ...entrada.capacidad, datos: conLaPruebaDeEstres(entrada.capacidad.datos, e.capacidad.cuotaEstimadaDeDeudaSinCuota.fraccionParaLaAprobacionDirecta), estandar: e });
  return [
    { codigo: "controles_limpios", cumple: limpio },
    { codigo: "consulta_completa_y_reciente", cumple: completa && entrada.diasDeLaConsulta !== null && entrada.diasDeLaConsulta <= a.diasMaximosDeLaConsulta },
    {
      codigo: "riesgo",
      cumple: n.riesgo.nivel === a.exigeRiesgo && n.riesgo.sinMedir.every((s) => s !== "fuente_de_demandas_sin_respuesta" && !s.includes("fuente_sin_respuesta")) &&
        !n.riesgo.mora.garanteDeUnaOperacionEnAtraso && demandas !== null && demandas.every((d) => d.anio !== null && anio - d.anio > a.aniosSinDemandaDeCobro),
    },
    { codigo: "ingreso", cumple: sostiene?.peldano === a.exigePeldano && (entrada.riesgo.estabilidadMeses ?? -1) >= a.mesesMinimosDeEstabilidad },
    { codigo: "historial", cumple: a.historialesAdmitidos.includes(historial) },
    { codigo: "capacidad_con_estres", cumple: n.veredicto === a.exigeCapacidad && conEstres.veredicto === a.exigeCapacidad && !sinCuotaNiEstimacion },
    { codigo: "monto_y_plazo", cumple: sostiene !== null && monto <= Math.min(a.montoMaximo, a.montoMaximoEnIngresos * sostiene.ingresoAceptado) && plazoMeses <= a.plazoMaximoMeses },
    { codigo: "fuentes_que_coinciden", cumple: !entrada.diferenciasEntreFuentes.some((d) => DIFERENCIA_QUE_TOCA.test(d)) },
    { codigo: "hay_una_solicitud", cumple: !entrada.esCreditoDeReferencia },
  ];
}

// ---------------------------------------------------------------- el margen de la IA (4.5)

const SIN_MARGEN: MargenDelCaso = { subeHasta: null, bajaHasta: null, citaUnAtenuanteDe: [] };

function margenDeLaIA(salida: Salida, techo: Salida, n: Nucleo, e: EstandarDeLaInstitucion): MargenDelCaso {
  const m = e.margenDeLaIA;
  const subir = (hasta: Salida | null) => {
    if (hasta === null) return null;
    const s = limitar(hasta, techo);
    return ESCALON[s] > ESCALON[salida] ? s : null;
  };
  if (n.riesgo.nivel === "mal_comportamiento") {
    // R3-9 y R4-14: el techo ya es Revisar con mora de hoy. Si lo pedido no entra, tampoco se aprueba tal cual.
    const porCapacidad: Salida = n.veredicto === "alcanza_con_cambio" ? "cambio_de_condiciones" : n.veredicto === "sin_medir" ? "condicionado" : n.veredicto === "no_alcanza" ? "revisar" : "aprobar";
    const ia = n.riesgo.ia;
    const subeHasta = ia?.techo ? subir(limitar(ia.techo, porCapacidad)) : null;
    return { subeHasta, bajaHasta: null, citaUnAtenuanteDe: subeHasta ? ia!.permiso.atenuantesQueSostienen : [] };
  }
  if (salida === "aprobacion_directa") return { subeHasta: null, bajaHasta: m.puedeQuitarLaAprobacionDirecta ? "aprobar" : null, citaUnAtenuanteDe: [] };
  const escalon = ESCALON[salida];
  const arriba = Math.min(ESCALON.aprobar, escalon + m.escalonesHaciaArriba);
  const puedeSubir = arriba > escalon && (salida !== "cambio_de_condiciones" || m.puedeSubirDesdeCambioDeCondiciones);
  const abajo = Math.max(0, escalon - m.escalonesHaciaAbajo);
  return { subeHasta: puedeSubir ? subir(SALIDA_DEL_ESCALON[arriba]) : null, bajaHasta: abajo < escalon ? SALIDA_DEL_ESCALON[abajo] : null, citaUnAtenuanteDe: [] };
}

// ---------------------------------------------------------------- la salida base

/** Los mismos datos con las cuotas que estimamos sobre el saldo achicadas a `parte`: como deuda y como prueba de ingreso. */
function conUnaParteDeLoEstimado(datos: DatosDeCapacidad, parte: number): DatosDeCapacidad {
  const achicar = (x: number) => Math.round(x * parte * 100) / 100;
  return {
    ...datos,
    obligaciones: datos.obligaciones.flatMap((o) => {
      if (o.metodoDeEstimacion !== "factor_saldo") return [o];
      const montoMensual = achicar(o.montoMensual);
      return montoMensual > 0 ? [{ ...o, montoMensual, ...(o.montoQuePrueba === undefined ? {} : { montoQuePrueba: achicar(o.montoQuePrueba) }) }] : [];
    }),
  };
}

export function calcularSalidaBase(pedido: EntradaDeLaSalidaBase): SalidaBase {
  const e = exigirEstandarValido(pedido.estandar);
  const entrada = conLaCargaDelRiesgo(pedido, e);
  const datos = entrada.capacidad.datos;
  const con = nucleo(entrada, e, datos);

  // ---- ¿depende de una cuota que estimamos nosotros? (4.1) ----
  // Sólo las del factor sobre el saldo: la del BIESS sale de una anualidad que reproduce la de Equifax. La estimación pesa de los dos
  // lados: como deuda y, en el 3a con margen, como prueba de ingreso. En los dos lo resuelve el estado de cuenta de esa deuda.
  const hayEstimadas = datos.obligaciones.some((o) => o.metodoDeEstimacion === "factor_saldo");
  let salida = con.salida;
  let motivo = con.motivo;
  const recorrido = [...con.recorrido];
  let requisitos = con.requisitos;
  let depende = false;
  let subioPorLaEstimacion = false;
  if (hayEstimadas && con.riesgo.nivel !== "mal_comportamiento") {
    let sin = nucleo(entrada, e, { ...datos, obligaciones: datos.obligaciones.filter((o) => o.metodoDeEstimacion !== "factor_saldo") });
    // Para subir desde Negar o Revisar no alcanza con borrar la deuda: tiene que salir mejor contando todavía una parte de lo estimado
    // (negocio, 2026-12-26). Con cero subían 114 personas a Aprobado con Requisitos, y a 69 no les alcanzaba ni con la cuarta parte. A quien
    // ya sale Aprobado con Requisitos o Cambio de Condiciones se lo sigue midiendo sin ella: cambiarlo no se decidió (estándar, 7.11).
    if (ESCALON[con.salida] < ESCALON.condicionado && ESCALON[sin.salida] > ESCALON[con.salida]) sin = nucleo(entrada, e, conUnaParteDeLoEstimado(datos, e.capacidad.cuotaEstimadaDeDeudaSinCuota.parteQueSeCuentaAlProbar));
    if (ESCALON[sin.salida] !== ESCALON[con.salida]) {
      depende = true;
      const mejorSinEllas = ESCALON[sin.salida] > ESCALON[con.salida];
      const mejor = mejorSinEllas ? sin : con;
      // Mejor sin ellas: falta el documento, así que es Aprobado con Requisitos y nunca Cambio de Condiciones (esa oferta sale de una
      // cuenta sin la deuda). Mejor con ellas: el ingreso se prueba con lo que estimamos que paga; vale su oferta, con el documento.
      // Ni a Revisar porque sin ellas alcanza justo: con más carga admitida, 5 personas salían peor que con el 40%.
      const quedaJusto = sin.motivo === "riesgo_con_observaciones_y_capacidad_justa";
      const nueva = mejorSinEllas && (quedaJusto || ESCALON[sin.salida] >= ESCALON.condicionado) ? "condicionado" : limitar(mejor.salida, "condicionado");
      requisitos = [...mejor.requisitos, "detalle_de_la_deuda_sin_cuota"];
      if (nueva !== salida || mejorSinEllas) {
        subioPorLaEstimacion = ESCALON[nueva] > ESCALON[salida];
        salida = nueva;
        motivo = "depende_de_una_cuota_estimada";
        recorrido.push({ motivo, salida });
      }
    }
  }

  // Pagar al día prueba un ingreso, no que alcance para una deuda que crece (negocio, 2026-12-24). La institución lo confirma a su manera.
  // Va después de las cuotas estimadas: adentro del núcleo empataba las dos cuentas y 4 personas cambiaban un requisito por una oferta.
  if (salida === "aprobar" && con.evidencia === "inferido" && laDeudaCrece(entrada.riesgo, e)) {
    salida = "condicionado";
    motivo = "la_deuda_crece_sin_un_ingreso_verificado";
    recorrido.push({ motivo, salida });
    requisitos = [...requisitos, "confirmacion_del_ingreso"];
  }

  // ---- los límites por encima de la matriz (4.3) ----
  const controles = veredictoDeControles(entrada.hallazgos, e);
  const incompleta = obligatoriasSinRespuesta(entrada.estadoPorFuente).length > 0;
  const parcial = secundariasDePesoConError(entrada.estadoPorFuente).length > 0;
  const limites: LimiteDeLaSalida[] = [...controles.limites];
  if (parcial) limites.push({ codigo: "consulta_parcial", salidaMaxima: e.controles.consultaParcial.salidaMaxima });
  for (const l of limites) {
    const nueva = limitar(salida, l.salidaMaxima);
    if (nueva === salida) continue;
    salida = nueva;
    motivo = l.codigo === "consulta_parcial" ? "consulta_parcial" : "limite_de_un_control";
    recorrido.push({ motivo, salida });
  }
  requisitos = [...requisitos, ...controles.requisitos];

  // Riesgo deteriorado, un problema de pago de hoy y nada que lo compense (negocio, 2026-12-24). Va al final porque sólo mueve lo que iba a
  // quedar en Revisar y, desde el 2026-12-26, lo que subió de ahí o de Negar por una cuota estimada: 20 personas la esquivaban, porque el
  // estado de cuenta de esa deuda no resuelve un problema de pago. La IA puede volver a Revisar con su margen, si cita un hecho.
  const hoy = con.riesgo.problemaDePagoDeHoy;
  const nadaLoCompensa = (salida === "revisar" || (salida === "condicionado" && subioPorLaEstimacion)) && e.riesgo.problemaDePagoDeHoy.sinAtenuante === "negar" && hoy !== null && hoy.loCompensan.length === 0;
  // Un atraso ya regularizado no es un problema de hoy: queda en Revisar, y no más arriba (negocio, 2026-12-29).
  const { regularizada, soloComoGarante } = con.riesgo.mora;
  // Un atraso de hoy por un monto chico, tampoco niega ni pasa de ahí (negocio, 2026-12-29). A quien le alcanza la capacidad no lo toca: sigue en
  // Aprobado con Requisitos, con el certificado de estar al día.
  const porMontoChico = nadaLoCompensa && hoy.porMontoChico && hoy.causas.length === 0;
  const noPasaDeRevisar = con.riesgo.nivel === "deteriorado" &&
    (porMontoChico || con.riesgo.atrasoRegularizado.length > 0 || (nadaLoCompensa && regularizada?.mandaEnElTramo === true && (!soloComoGarante || e.riesgo.problemaDePagoDeHoy.cuentaLaMoraComoGarante)));
  if (noPasaDeRevisar && ESCALON[salida] > ESCALON.revisar) {
    salida = "revisar";
    motivo = porMontoChico ? "atraso_de_un_monto_chico" : "atraso_regularizado";
    recorrido.push({ motivo, salida });
    depende = false;
  }
  if (nadaLoCompensa && hoy.causas.length > 0) {
    salida = "negar";
    motivo = "problema_de_pago_de_hoy_sin_atenuante";
    recorrido.push({ motivo, salida });
    // Niega por el problema de pago, se cuente o no lo estimado.
    depende = false;
  }

  // ---- la Aprobación Directa ----
  const sabeQueContestaron = !!entrada.estadoPorFuente && Object.keys(entrada.estadoPorFuente).length > 0;
  const limpio = !controles.bloqueado && controles.limites.length === 0;
  const criterios = criteriosDeLaAprobacionDirecta(entrada, e, con, limpio, sabeQueContestaron && !incompleta && !parcial);
  const cumpleTodo = e.aprobacionDirecta.habilitada && salida === "aprobar" && e.celdas[con.celda].salidaMaxima === "aprobacion_directa" && !depende && criterios.every((c) => c.cumple);
  const encendida = entrada.aprobacionDirectaEncendida === true && e.aprobacionDirecta.habilitada;
  if (encendida && cumpleTodo) {
    salida = "aprobacion_directa";
    motivo = "cumple_la_aprobacion_directa";
    recorrido.push({ motivo, salida });
  }

  // ---- el margen: la IA tampoco pasa de los límites, y la celda es uno (4.3) ----
  const techo = limites.reduce<Salida>((t, l) => limitar(t, l.salidaMaxima), limitar(noPasaDeRevisar ? "revisar" : "aprobar", e.celdas[con.celda].salidaMaxima));
  let margen = margenDeLaIA(salida, techo, con, e);
  let banda: [number, number] = con.riesgo.scoreMaximo === null ? con.riesgo.banda : [con.riesgo.banda[0], Math.min(con.riesgo.banda[1], con.riesgo.scoreMaximo)];

  let final: Salida | null = salida;
  // Un bloqueo es un hecho aunque falte otra fuente: niega. Los veredictos se guardan igual (O-2).
  if (controles.bloqueado) {
    const score = e.controles.efectos.bloquea.score ?? 1;
    final = "negar";
    motivo = "control_de_bloqueo";
    banda = [score, score];
    margen = SIN_MARGEN;
    recorrido.push({ motivo, salida: "negar" });
  } else if (incompleta) {
    final = null;
    motivo = "consulta_incompleta";
    margen = SIN_MARGEN;
  }

  const conRequisitos = final !== null && ESCALON[final] >= ESCALON.condicionado;
  return {
    version: SALIDA_BASE_VERSION,
    salida: final,
    motivo,
    recorrido,
    requisitos: conRequisitos
      ? [...new Set(requisitos)].map((codigo) => ({
        codigo,
        momento: e.requisitos[codigo].momento,
        ...(e.requisitos[codigo].llevaIngresoNecesario ? { ingresoNecesario: con.capacidad.ingreso.ingresoNecesario } : {}),
      }))
      : [],
    oferta: conRequisitos ? con.oferta : null,
    ofertaSiSube: margen.subeHasta === "cambio_de_condiciones" ? con.oferta : null,
    celda: con.celda,
    capacidadParaLaMatriz: con.veredicto,
    dependeDeCuotasEstimadas: depende,
    yaPagaMasQueLoVerificado: con.yaPagaDemasiado,
    limites,
    bandaDelScore: banda,
    margen,
    aprobacionDirecta: { encendida, cumpleTodo, criterios },
    riesgo: con.riesgo,
    capacidad: con.capacidad,
  };
}
