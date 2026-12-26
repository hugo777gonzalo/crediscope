// Cómo se leen las fichas y los valores del estándar: lo usan el documento (scripts/escribir-levantamiento-de-reglas.mjs) y la pantalla
// Modelo de riesgo. En un solo lugar para que los dos digan lo mismo. Los números los escribe quien llama (`Formato`): la pantalla, con
// src/lib/formatos.js; el documento, con los suyos.

import { FUENTES } from "../calidad-de-la-consulta.ts";
import type { EstandarDeLaInstitucion, Salida } from "../estandar/estandar.ts";
import { NOMBRE_DE_LA_SALIDA, NOMBRE_DEL_REQUISITO } from "../textos-de-la-salida.ts";
import type { EstadoDeLaRegla, FichaDeRegla, Flujo, Nivel, QuienLaAjusta } from "./ficha.ts";

export const NOMBRE_DEL_NIVEL: Record<Nivel, string> = { alto: "Alto", medio: "Medio", bajo: "Bajo" };
export const QUIEN_LA_AJUSTA: Record<QuienLaAjusta, string> = { fija: "Nadie: es fija", con_topes: "La institución, con topes", libre: "La institución, libre", crediscope: "CrediScope" };
export const ESTADO: Record<EstadoDeLaRegla, string> = { en_produccion: "En producción", sin_desplegar: "Lista, falta publicarla", sin_construir: "Sin construir" };
export const FLUJO: Record<Flujo, string> = { ambos: "Con y sin buró", sin_buro: "Sólo sin buró", con_buro: "Sólo con buró" };
export const ALCANCE: Record<FichaDeRegla["alcance"], string> = { persona: "Igual para todos los productos", producto: "Puede cambiar por producto" };

const OTRO_ORIGEN: Record<string, string> = {
  equifax: "Equifax", solicitud: "la solicitud de crédito", declarado: "lo que declara la persona", documento: "el documento que trae la persona", predictor: "el predictor de ingresos",
  parametro: "ninguna: es una definición",
};
const SIN_TEMA: Record<string, string> = {
  direcciones: "las direcciones", telefonos: "los teléfonos", correo: "el correo", titulos: "los títulos de estudio", deudasAnt: "las multas de la ANT", deudasAmt: "las multas de la AMT",
  deudasEmov: "las multas de la EMOV",
};
/** De dónde sale el dato, sin repetir: varias fuentes hablan del mismo tema. Vacío: las demás fuentes de Proveedor_Info_1. */
export const deDondeSale = (ficha: FichaDeRegla): string[] => [...new Set(ficha.fuentes.map((f) => OTRO_ORIGEN[f] ?? (FUENTES as Record<string, { tema?: string }>)[f]?.tema ?? SIN_TEMA[f] ?? f))];

// ---------------------------------------------------------------- los valores del estándar

export interface Formato {
  numero: (n: number) => string;
  usd: (n: number) => string;
  /** Recibe puntos: 9,45 es «9,45%». */
  porcentaje: (puntos: number) => string;
}

// Los nombres internos van sin tildes ni eñes: se las devuelve palabra por palabra.
const TILDES: Record<string, string> = Object.fromEntries((
  "días día máxima máximo mínima mínimo mínimos máximos última último últimos años año crédito según básicos básico públicos público operación operaciones situación peldaño" +
  " cédula políticamente retención certificación variación revisión próxima calificación fracción aprobación identificación"
).split(" ").map((p) => [p.normalize("NFD").replace(/[\u0300-\u036f]/g, ""), p]));
Object.assign(TILDES, {
  anio: "año", anios: "años", iess: "IESS", biess: "BIESS", ia: "IA", sbu: "SBU", pep: "PEP", ofac: "OFAC", ruc: "RUC", sbs: "bancos (SBS)", seps: "cooperativas (SEPS)", homonimo: "homónimo",
  mas: "más", buro: "buró", institucion: "institución", atras: "atrás",
});
const palabras = (t: string) =>
  t.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").replaceAll("_", " ").toLowerCase().replace(/ (usd|porcentaje)$/, "").replace(/[a-z]+/g, (p) => TILDES[p] ?? p);

const FRACCION = /^(cargaMaxima|margenJusto|aportePersonalIess|cargaParaLaCotaPorCuotas|margenSobreLoQuePagaAlDia|aceptadoDelAdicionalDelDependiente|hipotecarioSinPlazo|fraccionParaLaAprobacionDirecta|parteQueSeCuentaAlProbar|factor|hasta|bajaMinima|subaMinima|verificado_.*|declarado_.*|cota_.*|minimo_certificado)$/;
const EN_DOLARES = /(Usd|^monto(Maximo|Minimo|MaximoSinColateral)?|SaldoPorOperacion)$/;

function valor(v: unknown, ruta: string[], f: Formato): string {
  const clave = ruta.at(-1) ?? "";
  if (v === undefined) return "sin límite";
  if (v === null) return "sin tope";
  if (typeof v === "boolean") return v ? "sí" : "no";
  if (Array.isArray(v)) {
    if (v.length === 2 && v.every((x) => typeof x === "number")) return `de ${v[0]} a ${v[1]}`;
    if (!v.length) return "ninguno";
    return v.map((x) => (typeof x === "object" && x !== null ? Object.entries(x).map(([k, y]) => `${palabras(k)} ${valor(y, [k], f)}`).join(": ") : valor(x, ruta, f))).join("; ");
  }
  if (typeof v === "number") {
    if (FRACCION.test(clave) || ruta.includes("porNivel")) return f.porcentaje(Math.round(v * 1e6) / 1e4);
    if (clave.endsWith("Porcentaje")) return f.porcentaje(v);
    return EN_DOLARES.test(clave) ? f.usd(v) : f.numero(v);
  }
  const t = String(v);
  return NOMBRE_DE_LA_SALIDA[t as Salida] ?? NOMBRE_DEL_REQUISITO[t] ?? (/^[A-Z]\d?$|^\d{4}-/.test(t) ? t : palabras(t));
}

const leer = (objeto: unknown, ruta: string[]): unknown => ruta.reduce<unknown>((o, k) => (o as Record<string, unknown> | null | undefined)?.[k], objeto);
const esRama = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export interface ValorDeLaRegla {
  /** La ruta en el estándar: «capacidad.cargaMaxima». */
  ruta: string;
  nombre: string;
  /** El valor en cada estándar, con la clave con que llegó. */
  en: Record<string, string>;
}

/** Los valores que rige una ficha, en cada uno de los estándares que se le pasan. Una clave que sólo está en uno también sale. */
export function valoresDe(ficha: FichaDeRegla, estandares: Record<string, EstandarDeLaInstitucion>, formato: Formato): ValorDeLaRegla[] {
  const filas: ValorDeLaRegla[] = [];
  const bajar = (ruta: string[], raiz: string[]) => {
    const ramas = Object.values(estandares).map((e) => leer(e, ruta)).filter(esRama);
    if (ramas.length) {
      for (const k of new Set(ramas.flatMap((r) => Object.keys(r)))) bajar([...ruta, k], raiz);
      return;
    }
    // El nombre es lo que cuelga de la clave de la ficha; la clave misma, si es un solo valor.
    const resto = ruta.slice(raiz.length);
    filas.push({ ruta: ruta.join("."), nombre: palabras((resto.length ? resto : ruta.slice(-1)).join(": ")), en: Object.fromEntries(Object.entries(estandares).map(([k, e]) => [k, valor(leer(e, ruta), ruta, formato)])) });
  };
  for (const c of ficha.claves) bajar(c.split("."), c.split("."));
  return filas;
}
