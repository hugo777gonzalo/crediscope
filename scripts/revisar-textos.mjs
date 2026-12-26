// Control de textos de pantalla: aplica el glosario del negocio a todo lo que
// un analista lee en CrediScope. Lo usa la habilidad `revision-ux`.
//
//   node scripts/revisar-textos.mjs                     revisa todo src/
//   node scripts/revisar-textos.mjs --archivo=src/pages/Costos.jsx
//   node scripts/revisar-textos.mjs --estricto          las advertencias también cortan (exit 1)
//   node scripts/revisar-textos.mjs --inventario        vuelca todos los textos, uno por línea
//   node scripts/revisar-textos.mjs --glosario          lista las reglas y por qué existen
//   node scripts/revisar-textos.mjs --explicativos --archivo=src/pages/X.jsx
//                                                       los textos que explican (párrafos bajo un
//                                                       título, ayudas ⓘ, title) de una pantalla,
//                                                       para revisarlos uno por uno
//
// Sale con 1 si hay un error (una palabra que el negocio retiró o una regla de
// la casa rota). Las ADVERTENCIAS son lo que casi siempre está mal pero admite
// excepciones: se miran, no cortan.
//
// Una excepción justificada se marca en el código, en la misma línea o en la
// anterior:   // revisar-textos: permitir <id-de-la-regla> -- por qué
//
// Por qué un analizador y no un grep: el 2026-10-10 un grep de términos sobre
// src/ devolvió 569 coincidencias y casi ninguna era un texto de pantalla
// (comentarios, clases de CSS, rutas). Acá sólo se miran los textos que se
// dibujan: ver scripts/lib/textos-de-pantalla.mjs.

import fs from "node:fs";
import path from "node:path";
import { REGLAS } from "./lib/reglas-de-textos.mjs";
import { todosLosTextos, textosDeArchivo, archivosDePantalla, parrafosBajoTitulos } from "./lib/textos-de-pantalla.mjs";

const RAIZ = path.resolve(import.meta.dirname, "..");

export { REGLAS };

// Bajo el título de una página no va una frase que diga qué hace la pantalla
// ni qué es un concepto de crédito (negocio, 2026-10-20: las pantallas son para
// personal de crédito capacitado). Lo propio de CrediScope (de dónde sale una
// cifra, qué se cobra, una regla nuestra) va en una etiqueta junto al dato o en
// un InfoTooltip. Se mide por el tramo de texto fijo más largo del párrafo: una
// línea de datos («Ventana de 12 meses · congelado el {fecha}») queda debajo.
// Excepciones: Login y NoEncontrada, y un estado vacío o un error, que se marca
//   // revisar-textos: permitir subtitulo-de-pagina -- estado vacío
export const REGLA_SUBTITULO = {
  id: "subtitulo-de-pagina",
  nivel: "error",
  motivo: "Bajo el título de una página no va una frase que explique la pantalla (negocio, 2026-10-20: es para personal de crédito capacitado).",
  cambiar: "borrarla; lo propio de CrediScope (origen de una cifra, un cobro, una regla nuestra) pasa a una etiqueta junto al dato o a un InfoTooltip",
  palabrasMinimas: 5,
  archivosExentos: ["src/pages/Login.jsx", "src/pages/NoEncontrada.jsx"],
};

function subtitulosDePagina(archivos) {
  const hallazgos = [];
  for (const a of archivos) {
    if (REGLA_SUBTITULO.archivosExentos.includes(a)) continue;
    const r = parrafosBajoTitulos(a);
    if (r.errores.length) {
      console.error(`No se pudo leer ${a}: ${r.errores.join("; ")}`);
      process.exit(2);
    }
    for (const h of r.hallazgos) {
      if (h.titulo !== "h2" || h.palabras < REGLA_SUBTITULO.palabrasMinimas) continue;
      if (permitidoPorMarca(a, h.linea, REGLA_SUBTITULO.id)) continue;
      hallazgos.push({ ...h, regla: REGLA_SUBTITULO });
    }
  }
  return hallazgos;
}

// Para revisar una pantalla uno por uno: todo lo que explica algo (el párrafo
// que sigue a un título, las ayudas ⓘ y los title) con su lugar en el archivo.
function listarExplicativos(archivo) {
  const salida = [];
  for (const h of parrafosBajoTitulos(archivo).hallazgos) {
    const error = h.titulo === "h2" && h.palabras >= REGLA_SUBTITULO.palabrasMinimas ? " (¡error!)" : "";
    salida.push({ linea: h.linea, tipo: `párrafo bajo ${h.titulo}${error}`, texto: h.texto });
  }
  const fuente = fs.readFileSync(path.join(RAIZ, archivo), "utf8");
  const lineaDe = (pos) => fuente.slice(0, pos).split("\n").length;
  for (const m of fuente.matchAll(/<InfoTooltip\b[^>]*>([\s\S]*?)<\/InfoTooltip>/g)) {
    salida.push({ linea: lineaDe(m.index), tipo: "ayuda ⓘ", texto: m[1].replace(/\s+/g, " ").trim() });
  }
  for (const t of textosDeArchivo(archivo).textos) {
    if (t.tipo === "atributo:title" || t.tipo === "atributo:texto") salida.push({ linea: t.linea, tipo: t.tipo.replace("atributo:", "ayuda "), texto: t.texto });
  }
  return salida.sort((x, y) => x.linea - y.linea);
}

function leerOpciones() {
  const o = { archivo: null, estricto: false, inventario: false, glosario: false, explicativos: false };
  for (const a of process.argv.slice(2)) {
    if (a === "--estricto") o.estricto = true;
    else if (a === "--explicativos") o.explicativos = true;
    else if (a === "--inventario") o.inventario = true;
    else if (a === "--glosario") o.glosario = true;
    else if (a.startsWith("--archivo=")) o.archivo = a.slice("--archivo=".length);
    else {
      console.error(`Opción desconocida: ${a}`);
      process.exit(2);
    }
  }
  return o;
}

// ¿La línea (o la anterior) trae la marca de excepción para esta regla?
const lineasDe = new Map();
function permitidoPorMarca(archivo, linea, id) {
  if (!lineasDe.has(archivo)) lineasDe.set(archivo, fs.readFileSync(path.join(RAIZ, archivo), "utf8").split(/\r?\n/));
  const l = lineasDe.get(archivo);
  const marca = new RegExp(`revisar-textos:\\s*permitir\\s+(${id}|todo)\\b`);
  return [l[linea - 1], l[linea - 2]].some((x) => x && marca.test(x));
}

export function revisar(textos) {
  const hallazgos = [];
  for (const t of textos) {
    for (const r of REGLAS) {
      const m = t.texto.match(r.patron);
      if (!m) continue;
      if (r.permitir && r.permitir.test(t.texto)) continue;
      if (permitidoPorMarca(t.archivo, t.linea, r.id)) continue;
      hallazgos.push({ ...t, regla: r });
    }
  }
  return hallazgos;
}

function main() {
  const o = leerOpciones();

  if (o.glosario) {
    for (const r of [...REGLAS, REGLA_SUBTITULO]) console.log(`${r.id.padEnd(28)} [${r.nivel}]  ${r.motivo}  →  ${r.cambiar}`);
    return;
  }

  if (o.explicativos) {
    if (!o.archivo) {
      console.error("--explicativos pide --archivo=src/pages/X.jsx");
      process.exit(2);
    }
    for (const e of listarExplicativos(o.archivo)) console.log(`${o.archivo}:${e.linea}\t${e.tipo}\t${e.texto}`);
    return;
  }

  let textos;
  if (o.archivo) {
    const r = textosDeArchivo(o.archivo);
    if (r.errores.length) {
      console.error(`No se pudo leer ${o.archivo}: ${r.errores.join("; ")}`);
      process.exit(2);
    }
    textos = r.textos;
  } else {
    const r = todosLosTextos();
    if (r.fallos.length) {
      for (const f of r.fallos) console.error(`No se pudo leer ${f.archivo}: ${f.errores.join("; ")}`);
      process.exit(2);
    }
    textos = r.textos;
  }

  if (o.inventario) {
    for (const t of textos) console.log(`${t.archivo}:${t.linea}\t${t.tipo}\t${t.texto}`);
    return;
  }

  const hallazgos = [
    ...revisar(textos),
    ...subtitulosDePagina(o.archivo ? [o.archivo] : archivosDePantalla({ incluirLib: false })),
  ];
  const errores = hallazgos.filter((h) => h.regla.nivel === "error");
  const avisos = hallazgos.filter((h) => h.regla.nivel === "aviso");

  const imprimir = (lista, etiqueta) => {
    for (const h of lista) {
      const corto = h.texto.length > 110 ? `${h.texto.slice(0, 107)}...` : h.texto;
      console.log(`${etiqueta} ${h.archivo}:${h.linea}  [${h.regla.id}]  «${corto}»\n        → ${h.regla.cambiar}. ${h.regla.motivo}`);
    }
  };
  imprimir(errores, "ERROR");
  imprimir(avisos, "aviso");

  console.log(`\n${textos.length} textos revisados · ${errores.length} errores · ${avisos.length} avisos`);
  if (errores.length || (o.estricto && avisos.length)) process.exit(1);
}

// Se puede importar (REGLAS, revisar) sin correr el informe.
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) main();
