import { FICHAS, IMPACTO, PASOS, impactoDe } from "../../supabase/functions/_shared/reglas/indice.ts";
import { deDondeSale, valoresDe } from "../../supabase/functions/_shared/reglas/presentacion.ts";
import { plantillaCompleta } from "../../supabase/functions/_shared/estandar/configurar-estandar.ts";
import { formatearDia } from "./fechas.js";
import { decimal, moneda } from "./formatos.js";

// Lo que arma la pantalla Modelo de riesgo desde las fichas de las reglas. Los textos y los valores son los del documento
// (docs/levantamiento-de-reglas.md): salen del mismo módulo, y acá sólo se escriben los números como en el resto de la aplicación.

export const NOMBRE_DEL_ESTANDAR = { vigente: "Vigente", base: "Base", conservadora: "Conservadora", optimista: "Optimista" };
export { IMPACTO, PASOS };

const decimales = (n) => (String(n).split(".")[1] ?? "").length;
const FORMATO = {
  numero: (n) => decimal(n, decimales(n)),
  usd: (n) => moneda(n, decimales(n)),
  porcentaje: (n) => `${decimal(n, decimales(n))}%`,
};

// Las fichas citan el día de una decisión como 2026-10-17: en pantalla, 17/10/2026.
const conFechas = (t) => t?.replace(/\b\d{4}-\d{2}-\d{2}\b/g, formatearDia);
const TEXTOS = ["queDice", "queMide", "paraQue", "siSeEndurece", "siSeAfloja", "ejemplo", "topes", "sinConectar", "sinMedida"];

export const sinTildes = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** `aplicado`: lo que devuelve leerElEstandarVigente(). Sólo suma una columna propia si la institución cargó el suyo; si no, rige una plantilla. */
export function armarModelo(aplicado = null) {
  const estandares = Object.fromEntries(["base", "conservadora", "optimista"].map((p) => [p, plantillaCompleta(p)]));
  const propio = aplicado?.origen === "institucion";
  if (propio) estandares.vigente = aplicado.estandar;
  const reglas = FICHAS.map((f) => ({
    ...f,
    ...Object.fromEntries(TEXTOS.map((k) => [k, conFechas(f[k])])),
    aTenerEnCuenta: f.aTenerEnCuenta.map(conFechas),
    riesgo: { ...f.riesgo, porque: conFechas(f.riesgo.porque) },
    impacto: impactoDe(f),
    valores: valoresDe(f, estandares, FORMATO),
    deDonde: deDondeSale(f),
    buscable: sinTildes([f.nombre, f.seccion, f.queDice, f.queMide, f.paraQue, ...f.aTenerEnCuenta].join(" ")),
  }));
  return { reglas, vigente: propio ? "vigente" : aplicado?.plantilla ?? null, columnas: [...(propio ? ["vigente"] : []), "base", "conservadora", "optimista"] };
}

/** Quién la mueve, para filtrar y para la etiqueta. Una que no tiene efecto no la mueve nadie, sea de quien sea. */
export function quienLaMueve(regla) {
  if (regla.sinConectar) return "sin_efecto";
  return regla.ajusta === "con_topes" || regla.ajusta === "libre" ? "institucion" : regla.ajusta;
}

const SIN_FILTROS = { texto: "", impacto: "", riesgo: "", quien: "" };
export const hayFiltros = (f) => Object.keys(SIN_FILTROS).some((k) => f[k]);

export function filtrarReglas(reglas, f) {
  const texto = sinTildes((f.texto ?? "").trim());
  return reglas.filter((r) =>
    (!texto || r.buscable.includes(texto)) &&
    (!f.impacto || (f.impacto === "sin_medir" ? !r.impacto : r.impacto?.nivel === f.impacto)) &&
    (!f.riesgo || r.riesgo.nivel === f.riesgo) &&
    (!f.quien || quienLaMueve(r) === f.quien));
}

/** Las reglas con algún valor distinto entre dos estándares, y sólo esos valores. */
export function diferencias(reglas, a, b) {
  return reglas
    .map((r) => ({ regla: r, valores: r.valores.filter((v) => v.en[a] !== v.en[b]) }))
    .filter((x) => x.valores.length);
}
