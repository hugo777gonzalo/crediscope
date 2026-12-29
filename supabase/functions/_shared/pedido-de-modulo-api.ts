// Los pedidos de los módulos sueltos de la API (api/openapi.yaml: PedidoDeSimulacion, PedidoDeCapacidad y
// PedidoDeEstimacion). Como en `POST /evaluaciones`, un campo de más o fuera de rango es un error y no se ignora:
// una `cargaMaxima` de 40 en vez de 0,40, ignorada, le devolvía a la institución una cuenta con otro tope.
//
// Función pura: la usan la puerta y las pruebas. Las condiciones del crédito las valida el simulador
// (`erroresDelPedido`), con sus códigos; acá sólo se le pone el puntero del campo.

import { clasificarIdentificacion } from "./identificacion.ts";
import type { ErrorDeCampo } from "./datos-de-la-solicitud.ts";
import type { ParametrosCapacidad } from "./capacidad-de-pago.ts";
import { condicionesDelPedidoExterno, erroresDelPedido, type PedidoDeSimulacion } from "./simulador-credito.ts";
import { uuidDeLaEvaluacion } from "./cola-de-evaluaciones.ts";
import { esCasoDelSandbox } from "./sandbox-casos.ts";

type Objeto = Record<string, unknown>;
export type PedidoInvalido = { ok: false; codigo: "cuerpo-invalido" | "identificacion-invalida"; detalle: string; errores: ErrorDeCampo[] };
type Resultado<T> = { ok: true; pedido: T } | PedidoInvalido;

export interface SimulacionPedida {
  condiciones: PedidoDeSimulacion;
  incluirTabla: boolean;
}
export interface CapacidadPedida {
  /** La cédula, o null si la institución manda los datos. */
  identificacion: string | null;
  datos: { ingresos: unknown[]; obligaciones: unknown[]; deudasSinCuota: unknown[] };
  ingresoDeclarado: number | null;
  condiciones: PedidoDeSimulacion;
  parametros: Partial<ParametrosCapacidad>;
}
export interface EstimacionPedida {
  identificacion: string;
  /** El uuid de la solicitud, desde `ev_...`. */
  evaluacionId: string | null;
}

const esObjeto = (v: unknown): v is Objeto => Boolean(v) && typeof v === "object" && !Array.isArray(v);
// JSON.parse("1e999") es Infinity: un número del pedido puede no ser finito.
const numeroDesde = (min: number, max = Number.MAX_VALUE) => (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const textoDeHasta = (max: number) => (v: unknown) => typeof v === "string" && [...v].length <= max;
const unoDe = (...valores: string[]) => (v: unknown) => valores.includes(v as string);
const booleano = (v: unknown) => typeof v === "boolean";
// RFC 6901: «~» y «/» dentro de un nombre se escriben «~0» y «~1».
const puntero = (nombre: string) => nombre.replaceAll("~", "~0").replaceAll("/", "~1");

export interface Campo {
  vale: (v: unknown) => boolean;
  motivo: string;
  obligatorio?: boolean;
}
type Forma = Record<string, Campo>;

const MONTO = { vale: numeroDesde(0), motivo: "Es un número en dólares por mes, no negativo." };
const CONCEPTO = { vale: textoDeHasta(200), motivo: "Es un texto de hasta 200 caracteres." };
const ORIGEN = { vale: textoDeHasta(100), motivo: "Es un texto de hasta 100 caracteres." };
const BOOLEANO = { vale: booleano, motivo: "Es verdadero o falso." };
const FRACCION = { vale: numeroDesde(0, 1), motivo: "Es una fracción de 0 a 1: 0.4 quiere decir 40%." };

const INGRESO: Forma = {
  concepto: CONCEPTO,
  montoMensual: { ...MONTO, obligatorio: true },
  tipo: { vale: unoDe("sueldo", "aporte_propio", "declarado"), motivo: "Es «sueldo», «aporte_propio» o «declarado».", obligatorio: true },
  origen: ORIGEN,
  esIngresoMinimoSbu: BOOLEANO,
};
const OBLIGACION: Forma = {
  concepto: CONCEPTO,
  montoMensual: { ...MONTO, obligatorio: true },
  origen: ORIGEN,
  estimada: BOOLEANO,
  metodoDeEstimacion: { vale: unoDe("anualidad", "factor_saldo"), motivo: "Es «anualidad» o «factor_saldo»." },
  montoQuePrueba: MONTO,
};
const DEUDA: Forma = {
  concepto: { ...CONCEPTO, obligatorio: true },
  saldo: { vale: (v) => v === null || (typeof v === "number" && Number.isFinite(v)), motivo: "Es un número en dólares, o null si no se conoce." },
  origen: ORIGEN,
  cuotaEstimada: MONTO,
};
const PARAMETROS: Forma = { cargaMaxima: FRACCION, margenJusto: FRACCION, aportePersonalIess: FRACCION };

const DE_MAS = "Este campo no existe en la especificación de la API.";

function clavesDeMas(o: Objeto, permitidas: string[], base: string, errores: ErrorDeCampo[]) {
  for (const clave of Object.keys(o)) if (!permitidas.includes(clave)) errores.push({ campo: `${base}/${puntero(clave)}`, motivo: DE_MAS });
}

function revisar(v: unknown, forma: Forma, base: string, errores: ErrorDeCampo[]) {
  if (!esObjeto(v)) {
    errores.push({ campo: base, motivo: "Tiene que ser un objeto." });
    return;
  }
  clavesDeMas(v, Object.keys(forma), base, errores);
  for (const [clave, campo] of Object.entries(forma)) {
    if (v[clave] === undefined) {
      if (campo.obligatorio) errores.push({ campo: `${base}/${clave}`, motivo: "Es obligatorio." });
    } else if (!campo.vale(v[clave])) errores.push({ campo: `${base}/${clave}`, motivo: campo.motivo });
  }
}

function lista(cuerpo: Objeto, clave: string, forma: Forma, maximo: number, errores: ErrorDeCampo[]): unknown[] {
  const v = cuerpo[clave];
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > maximo) {
    errores.push({ campo: `/${clave}`, motivo: `Es una lista de hasta ${maximo} elementos.` });
    return [];
  }
  v.forEach((x, i) => revisar(x, forma, `/${clave}/${i}`, errores));
  return v;
}

const CLAVES_DE_LA_SIMULACION = ["monto", "plazoMeses", "tasaNominalAnualPorcentaje", "sistema", "desgravamen", "incluirTabla"];

function condiciones(v: unknown, base: string, errores: ErrorDeCampo[]): PedidoDeSimulacion {
  const pedido = condicionesDelPedidoExterno(v);
  if (!esObjeto(v)) {
    errores.push({ campo: base, motivo: "Faltan las condiciones del crédito: monto y plazo.", codigo: "faltan-condiciones" });
    return pedido;
  }
  clavesDeMas(v, CLAVES_DE_LA_SIMULACION, base, errores);
  // El simulador lee un nulo o un texto vacío como «no lo dijo» (así los manda la pantalla). En la API, no mandarlo es no mandarlo.
  for (const [clave, codigo] of [["tasaNominalAnualPorcentaje", "tasa-invalida"], ["sistema", "sistema-invalido"], ["desgravamen", "desgravamen-invalido"]]) {
    if (v[clave] === null || v[clave] === "") errores.push({ campo: `${base}/${clave}`, motivo: "Sin un valor, el campo no se manda.", codigo });
  }
  if (esObjeto(v.desgravamen)) clavesDeMas(v.desgravamen, ["tasaPorcentaje", "periodicidad", "base"], `${base}/desgravamen`, errores);
  if (v.incluirTabla !== undefined && !booleano(v.incluirTabla)) errores.push({ campo: `${base}/incluirTabla`, motivo: BOOLEANO.motivo });
  for (const e of erroresDelPedido(pedido)) {
    const campo = base + e.campo;
    if (!errores.some((x) => x.campo === campo)) errores.push({ campo, motivo: e.motivo, codigo: e.codigo });
  }
  return pedido;
}

function identificacionDelPedido(v: unknown, sandbox: boolean, errores: ErrorDeCampo[]): { cedula: string | null; invalida: string | null } {
  if (typeof v !== "string" || !/^[0-9]{10}([0-9]{3})?$/.test(v)) {
    errores.push({ campo: "/identificacion", motivo: "La identificación son 10 dígitos (cédula) o 13 (RUC), sin espacios ni guiones." });
    return { cedula: null, invalida: null };
  }
  if (sandbox && esCasoDelSandbox(v)) return { cedula: v, invalida: null };
  const c = clasificarIdentificacion(v);
  return c.consultable ? { cedula: c.cedula, invalida: null } : { cedula: null, invalida: c.mensaje };
}

const noCumple = (errores: ErrorDeCampo[]): PedidoInvalido => ({ ok: false, codigo: "cuerpo-invalido", detalle: "El pedido no cumple la especificación de la API.", errores });
const NO_ES_OBJETO = noCumple([{ campo: "", motivo: "El cuerpo tiene que ser un objeto JSON." }]);

// La identificación que no pasa el dígito verificador tiene su propio código sólo cuando es lo único mal.
function conLaIdentificacion(invalida: string | null, errores: ErrorDeCampo[]): PedidoInvalido | null {
  const deLaIdentificacion = invalida === null ? [] : [{ campo: "/identificacion", motivo: invalida }];
  if (invalida !== null && errores.length === 0) return { ok: false, codigo: "identificacion-invalida", detalle: invalida, errores: deLaIdentificacion };
  return errores.length > 0 ? noCumple([...errores, ...deLaIdentificacion]) : null;
}

/** Un cuerpo plano contra su forma: los obligatorios, los de más y cada valor. Null si cumple. */
export function validarForma(cuerpo: unknown, forma: Record<string, Campo>): PedidoInvalido | null {
  if (!esObjeto(cuerpo)) return NO_ES_OBJETO;
  const errores: ErrorDeCampo[] = [];
  revisar(cuerpo, forma, "", errores);
  return errores.length > 0 ? noCumple(errores) : null;
}

export function validarPedidoDeSimulacion(cuerpo: unknown): Resultado<SimulacionPedida> {
  if (!esObjeto(cuerpo)) return NO_ES_OBJETO;
  const errores: ErrorDeCampo[] = [];
  const c = condiciones(cuerpo, "", errores);
  return errores.length > 0 ? noCumple(errores) : { ok: true, pedido: { condiciones: c, incluirTabla: cuerpo.incluirTabla !== false } };
}

export function validarPedidoDeCapacidad(cuerpo: unknown, opciones: { sandbox?: boolean } = {}): Resultado<CapacidadPedida> {
  if (!esObjeto(cuerpo)) return NO_ES_OBJETO;
  const errores: ErrorDeCampo[] = [];
  clavesDeMas(cuerpo, ["identificacion", "ingresos", "obligaciones", "deudasSinCuota", "ingresoDeclarado", "solicitud", "parametros"], "", errores);
  const ident = cuerpo.identificacion === undefined ? { cedula: null, invalida: null } : identificacionDelPedido(cuerpo.identificacion, opciones.sandbox === true, errores);
  // Con la identificación no se usan, pero un dato mal formado se dice igual: la especificación los valida siempre.
  const datos = {
    ingresos: lista(cuerpo, "ingresos", INGRESO, 20, errores),
    obligaciones: lista(cuerpo, "obligaciones", OBLIGACION, 50, errores),
    deudasSinCuota: lista(cuerpo, "deudasSinCuota", DEUDA, 50, errores),
  };
  if (cuerpo.ingresoDeclarado !== undefined && !MONTO.vale(cuerpo.ingresoDeclarado)) errores.push({ campo: "/ingresoDeclarado", motivo: MONTO.motivo });
  if (cuerpo.parametros !== undefined) revisar(cuerpo.parametros, PARAMETROS, "/parametros", errores);
  const c = condiciones(cuerpo.solicitud, "/solicitud", errores);
  return conLaIdentificacion(ident.invalida, errores) ??
    { ok: true, pedido: { identificacion: ident.cedula, datos, ingresoDeclarado: (cuerpo.ingresoDeclarado ?? null) as number | null, condiciones: c, parametros: (cuerpo.parametros ?? {}) as Partial<ParametrosCapacidad> } };
}

export function validarPedidoDeEstimacion(cuerpo: unknown, opciones: { sandbox?: boolean } = {}): Resultado<EstimacionPedida> {
  if (!esObjeto(cuerpo)) return NO_ES_OBJETO;
  const errores: ErrorDeCampo[] = [];
  clavesDeMas(cuerpo, ["identificacion", "evaluacion"], "", errores);
  const ident = identificacionDelPedido(cuerpo.identificacion, opciones.sandbox === true, errores);
  let evaluacionId: string | null = null;
  if (cuerpo.evaluacion !== undefined) {
    evaluacionId = uuidDeLaEvaluacion(cuerpo.evaluacion);
    if (!evaluacionId) errores.push({ campo: "/evaluacion", motivo: "Es el id de una evaluación: «ev_» y 26 caracteres." });
  }
  return conLaIdentificacion(ident.invalida, errores) ?? { ok: true, pedido: { identificacion: ident.cedula as string, evaluacionId } };
}
