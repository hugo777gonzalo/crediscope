// Escribe docs/levantamiento-de-reglas.md desde las fichas (supabase/functions/_shared/reglas/), las plantillas del estándar y el impacto medido.
// El documento no se edita a mano: se cambia la ficha y se vuelve a escribir.
//
//   node scripts/escribir-levantamiento-de-reglas.mjs                   lo escribe
//   node scripts/escribir-levantamiento-de-reglas.mjs --comprobar       corta si quedó viejo (lo corre controles.yml)
//   node scripts/escribir-levantamiento-de-reglas.mjs --datos=<archivo> deja los mismos datos en JSON, para armar una página
//
// No lee la base ni usa secretos.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DESTINO = path.join(RAIZ, "docs/levantamiento-de-reglas.md");
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")).map(([k, v]) => [k, v ?? true]));

const { FICHAS, IMPACTO, PASOS, impactoDe } = await import("../supabase/functions/_shared/reglas/indice.ts");
const { plantillaSinValidar } = await import("../supabase/functions/_shared/estandar/plantillas.ts");
const { FUENTES } = await import("../supabase/functions/_shared/calidad-de-la-consulta.ts");
const { NOMBRE_DE_LA_SALIDA, NOMBRE_DEL_REQUISITO } = await import("../supabase/functions/_shared/textos-de-la-salida.ts");
const PLANTILLAS = Object.fromEntries(["base", "conservadora", "optimista"].map((p) => [p, plantillaSinValidar(p)]));

const NIVEL = { alto: "Alto", medio: "Medio", bajo: "Bajo" };
const AJUSTA = { fija: "Nadie: es fija", con_topes: "La institución, con topes", libre: "La institución, libre", crediscope: "CrediScope" };
const ESTADO = { en_produccion: "En producción", con_la_v37: "Lista, entra con marco-v37", sin_construir: "Sin construir" };
const FLUJO = { ambos: "Con y sin buró", sin_buro: "Sólo sin buró", con_buro: "Sólo con buró" };
const ALCANCE = { persona: "Igual para todos los productos", producto: "Puede cambiar por producto" };
const OTRO_ORIGEN = {
  equifax: "Equifax", solicitud: "la solicitud de crédito", declarado: "lo que declara la persona", documento: "el documento que trae la persona", predictor: "el predictor de ingresos",
  parametro: "ninguna: es una definición",
};
const SIN_TEMA = {
  direcciones: "las direcciones", telefonos: "los teléfonos", correo: "el correo", titulos: "los títulos de estudio", deudasAnt: "las multas de la ANT", deudasAmt: "las multas de la AMT",
  deudasEmov: "las multas de la EMOV",
};
const fuente = (f) => OTRO_ORIGEN[f] ?? FUENTES[f]?.tema ?? SIN_TEMA[f] ?? f;

// ---- los valores vigentes, leídos de las plantillas
const FRACCION = /^(cargaMaxima|margenJusto|aportePersonalIess|cargaParaLaCotaPorCuotas|margenSobreLoQuePagaAlDia|aceptadoDelAdicionalDelDependiente|hipotecarioSinPlazo|fraccionParaLaAprobacionDirecta|factor|hasta|bajaMinima|subaMinima|verificado_.*|declarado_.*|cota_.*|minimo_certificado)$/;
const numero = (n) => String(n).replace(".", ",").replace(/^(\d+)(\d{3})(?=,|$)/, "$1.$2");
// Los nombres internos van sin tildes ni eñes: se las devuelve palabra por palabra.
const TILDES = Object.fromEntries(("días día máxima máximo mínima mínimo mínimos máximos última último últimos años año crédito según básicos básico públicos público operación operaciones situación peldaño" +
  " cédula políticamente retención certificación variación revisión próxima calificación fracción aprobación identificación").split(" ").map((p) => [p.normalize("NFD").replace(/[\u0300-\u036f]/g, ""), p]));
Object.assign(TILDES, { anio: "año", anios: "años", iess: "IESS", biess: "BIESS", ia: "IA", sbu: "SBU", pep: "PEP", ofac: "OFAC", ruc: "RUC", sbs: "bancos (SBS)", seps: "cooperativas (SEPS)", homonimo: "homónimo", mas: "más", buro: "buró", institucion: "institución", atras: "atrás" });
const palabras = (t) => t.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").replaceAll("_", " ").toLowerCase().replace(/ (usd|porcentaje)$/, "").replace(/[a-z]+/g, (p) => TILDES[p] ?? p);
function valor(v, ruta) {
  const clave = ruta.at(-1);
  if (v === undefined) return "sin límite";
  if (v === null) return "sin tope";
  if (typeof v === "boolean") return v ? "sí" : "no";
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x === "number") && v.length === 2) return `de ${v[0]} a ${v[1]}`;
    return v.length ? v.map((x) => (typeof x === "object" && x !== null ? Object.entries(x).map(([k, y]) => `${palabras(k)} ${valor(y, [k])}`).join(": ") : valor(x, ruta))).join("; ") : "ninguno";
  }
  if (typeof v === "number") {
    if (FRACCION.test(clave) || ruta.includes("porNivel")) return `${numero(Math.round(v * 1e6) / 1e4)}%`;
    if (/Porcentaje$/.test(clave)) return `${numero(v)}%`;
    return /(Usd|^monto(Maximo|Minimo|MaximoSinColateral)?|SaldoPorOperacion)$/.test(clave) ? `USD ${numero(v)}` : numero(v);
  }
  return NOMBRE_DE_LA_SALIDA[v] ?? NOMBRE_DEL_REQUISITO[v] ?? (/^[A-Z]\d?$|^\d{4}-/.test(v) ? v : palabras(v));
}
const leer = (objeto, ruta) => ruta.reduce((o, k) => o?.[k], objeto);
const esRama = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
function valoresDe(ficha) {
  const filas = [];
  const bajar = (ruta, raiz) => {
    const ramas = Object.values(PLANTILLAS).map((p) => leer(p, ruta)).filter(esRama);
    if (ramas.length) {
      for (const k of new Set(ramas.flatMap((r) => Object.keys(r)))) bajar([...ruta, k], raiz);
      return;
    }
    const [base, conservadora, optimista] = ["base", "conservadora", "optimista"].map((p) => valor(leer(PLANTILLAS[p], ruta), ruta));
    // El nombre es lo que cuelga de la clave de la ficha; la clave misma, si es un solo valor.
    const resto = ruta.slice(raiz.length);
    filas.push({ nombre: palabras((resto.length ? resto : ruta.slice(-1)).join(": ")), base, conservadora, optimista });
  };
  for (const c of ficha.claves) bajar(c.split("."), c.split("."));
  return filas;
}

const porcentaje = (f) => (f > 0 && f < 0.001 ? "menos de 0,1%" : `${numero(Math.round(f * 1000) / 10)}%`);
const reglas = FICHAS.map((f) => {
  const i = impactoDe(f);
  return {
    ...f, valores: valoresDe(f), impacto: i && { ...i, porcentaje: porcentaje(i.fraccion) }, deDonde: [...new Set(f.fuentes.map(fuente))],
    mide: IMPACTO.reglas[f.id] ?? null, textoAjusta: AJUSTA[f.ajusta], textoEstado: ESTADO[f.estado], textoFlujo: FLUJO[f.flujo], textoAlcance: ALCANCE[f.alcance],
  };
});
if (typeof args.datos === "string") {
  const sinPrueba = ({ prueba: _p, rechaza: _r, ...resto }) => resto;
  fs.writeFileSync(args.datos, JSON.stringify({ pasos: PASOS, medidoEl: IMPACTO.medidoEl, personas: IMPACTO.personas, analizables: IMPACTO.analizables, reglas: reglas.map(sinPrueba) }));
}

// ---- el documento
const cuantas = (condicion) => reglas.filter(condicion).length;
const textoDelImpacto = (r) => {
  if (!r.impacto) return `Sin medir. ${r.sinMedida}`;
  const personas = `${numero(r.impacto.personas)} personas (${r.impacto.porcentaje})`;
  const detalle = r.impacto.soloDetalle ? ` A otras ${numero(r.impacto.soloDetalle)} les cambia sólo el score, los requisitos, la oferta o el margen de la IA.` : "";
  return `${NIVEL[r.impacto.nivel]}: a ${personas} les cambia la salida al moverla un paso.${detalle}`;
};
const celda = (r) => (r.impacto ? `${NIVEL[r.impacto.nivel]} (${r.impacto.porcentaje})` : "Sin medir");
const L = [];
L.push(
  "# Levantamiento de las reglas de negocio", "",
  "<!-- Lo escribe scripts/escribir-levantamiento-de-reglas.mjs desde supabase/functions/_shared/reglas/. No se edita a mano. -->", "",
  "Todas las reglas que pueden cambiar la salida, el score, el monto o los requisitos de una persona, en el orden en que se aplican.", "",
  `Son **${reglas.length} reglas** en ${PASOS.length} pasos. ${cuantas((r) => r.ajusta === "con_topes" || r.ajusta === "libre")} las puede ajustar la institución, ${cuantas((r) => r.ajusta === "crediscope")} sólo CrediScope y ${cuantas((r) => r.ajusta === "fija")} son fijas. ${cuantas((r) => r.sinConectar)} tienen un parámetro que hoy no hace nada.`, "",
  "## Cómo se lee", "",
  `- **Impacto**: a cuántas personas les cambia la salida al mover la regla un paso, medido el ${IMPACTO.medidoEl} sobre ${numero(IMPACTO.analizables)} personas analizables de ${numero(IMPACTO.personas)}. Alto desde el 5%, Medio desde el 1%, Bajo por debajo. Es la salida de las reglas, antes de la IA, con la plantilla Base.`,
  "- **Riesgo**: qué pasa si se configura mal. Alto: aprueba a quien no debía o incumple una norma. Medio: niega o frena a buenos pagadores. Bajo: sólo cambia un requisito o la explicación.",
  "- **Un impacto Bajo no quiere decir que sobre**: un bloqueo toca a pocas personas y es de riesgo Alto.",
  "- «Un paso» es el valor de otra plantilla o uno vecino. Los límites de monto se miden con USD 20.000 a 60 meses, la Aprobación Directa con una solicitud de USD 5.000 a 36 meses y lo demás con ese mismo crédito como referencia.",
  "- Entre Aprobar y Cambio de Condiciones no hay mejor ni peor: cuentan como un cambio de salida.", "",
  "## Cómo se agrega una regla", "",
  "1. Escribir su ficha en `supabase/functions/_shared/reglas/`, en el archivo de su paso.",
  "2. Medir: `node scripts/medir-impacto-de-las-reglas.mjs --escribir`. La primera vez, o para actualizar la cartera, antes con `--depositar`. No tiene costo.",
  "3. Escribir este documento: `node scripts/escribir-levantamiento-de-reglas.mjs`.", "",
  "`reglas.test.ts` corta si un parámetro del estándar, un control, una lectura de la IA o un nivel de fuente no tiene ficha, si una ficha nombra algo que ya no existe o si un tope no se cumple. Una regla escrita sólo como un número en el código no la detecta nadie: por eso las nuevas van al estándar.", "",
  "## Las reglas que más mueven", "", "| Regla | Paso | Impacto | Riesgo | Quién la ajusta |", "|---|---|---|---|---|",
);
const nombreDelPaso = Object.fromEntries(PASOS.map((p) => [p.clave, p.nombre]));
for (const r of reglas.filter((x) => x.impacto && x.impacto.nivel !== "bajo").sort((a, b) => b.impacto.fraccion - a.impacto.fraccion)) {
  L.push(`| ${r.nombre} | ${nombreDelPaso[r.paso]} | ${celda(r)} | ${NIVEL[r.riesgo.nivel]} | ${r.textoAjusta} |`);
}
L.push("", "## Parámetros que hoy no hacen nada", "", "Se muestran y no se dejan mover. Falta decidir, uno por uno, si se conectan o se quitan.", "", "| Regla | Por qué |", "|---|---|");
for (const r of reglas.filter((x) => x.sinConectar)) L.push(`| ${r.nombre} | ${r.sinConectar} |`);

PASOS.forEach((p, n) => {
  L.push("", `## ${n + 1}. ${p.nombre}`, "", `**${p.pregunta}** ${p.explicacion}`);
  let seccion = null;
  for (const r of reglas.filter((x) => x.paso === p.clave)) {
    if (r.seccion !== seccion) L.push("", `### ${(seccion = r.seccion)}`);
    L.push("", `#### ${r.nombre}`, "", r.queDice, "");
    if (r.sinConectar) L.push(`- **Hoy moverla no hace nada**: ${r.sinConectar}`);
    L.push(`- **Qué mide**: ${r.queMide}`, `- **Para qué**: ${r.paraQue}`);
    if (r.siSeEndurece) L.push(`- **Si se endurece**: ${r.siSeEndurece}`);
    if (r.siSeAfloja) L.push(`- **Si se afloja**: ${r.siSeAfloja}`);
    if (r.ejemplo) L.push(`- **Ejemplo**: ${r.ejemplo}`);
    L.push(`- **A tener en cuenta**: ${r.aTenerEnCuenta.join(" ")}`);
    L.push(`- **De dónde sale**: ${r.deDonde.length ? r.deDonde.join(", ") : "las demás fuentes de Proveedor_Info_1"}`);
    L.push(`- **Impacto**: ${textoDelImpacto(r)}${r.niegaPorSiSola ? " Niega por sí sola." : ""}`, `- **Riesgo**: ${NIVEL[r.riesgo.nivel]}. ${r.riesgo.porque}`);
    L.push(`- **Quién la ajusta**: ${r.textoAjusta}.${r.topes ? ` ${r.topes}` : ""}`, `- **Dónde rige**: ${r.textoFlujo}. ${r.textoAlcance}. ${r.textoEstado}.`);
    L.push(`- **En el código**: \`${r.id}\` · ${[...new Set(r.codigo.map((c) => c.split("#")[0]))].map((c) => `\`${c}\``).join(", ")}`);
    if (r.valores.length) {
      L.push("", "| Valor | Base | Conservadora | Optimista |", "|---|---|---|---|", ...r.valores.map((v) => `| ${v.nombre} | ${v.base} | ${v.conservadora} | ${v.optimista} |`));
    }
  }
});
const texto = `${L.join("\n")}\n`;

if (args.comprobar) {
  const hoy = fs.existsSync(DESTINO) ? fs.readFileSync(DESTINO, "utf8").replaceAll("\r\n", "\n") : "";
  if (hoy !== texto) {
    console.error("docs/levantamiento-de-reglas.md quedó viejo: correr node scripts/escribir-levantamiento-de-reglas.mjs y commitearlo.");
    process.exit(1);
  }
  console.log(`El levantamiento está al día: ${reglas.length} reglas.`);
} else {
  fs.writeFileSync(DESTINO, texto);
  console.log(`${reglas.length} reglas en ${path.relative(RAIZ, DESTINO)}.`);
}
