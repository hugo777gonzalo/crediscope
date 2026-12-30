// Prueba en un Postgres en memoria el Explorador por grupo de Monitoreo (172):
//
//   node scripts/probar-explorador-por-grupo.mjs
//
// `agregar_campos_del_grupo()` calcula el grupo entero en una lectura y tiene que dar lo mismo que `agregar_por_campo()`, campo por campo, en
// los 16 grupos y con los campos que pide la pantalla. Además: que las personas sintéticas no cuenten y que un campo con datos nunca salga vacío.
//
// Sin base alojada, sin red y sin datos de personas: corre en cada PR.
//
// AVISO: este archivo no pasa por lint ni build.

import fs from "node:fs";
import path from "node:path";
import { baseVacia, enTransaccion } from "./_comun/base-simulada.mjs";
import { RAIZ, rellenar } from "./_comun/bases.mjs";
import { GRUPOS_CONFIG, ORDEN_GRUPOS } from "../src/lib/perfilClienteCampos.js";
import { textoDelPromedio, textoDelValorFrecuente } from "../src/lib/reporteGerencial.js";

process.on("uncaughtException", (e) => {
  console.error(`La prueba se cortó: ${e.message}`);
  process.exit(1);
});

const MARCADORES = { PROYECTO_URL: "https://base-de-prueba.invalid", VIGIA_CLAVE: "clave-de-prueba" };
const leer = (...partes) => rellenar(fs.readFileSync(path.join(RAIZ, "supabase", ...partes), "utf8").replaceAll("\r\n", "\n"), MARCADORES);
const { version } = JSON.parse(fs.readFileSync(path.join(RAIZ, "supabase", "linea-base", "huellas.json"), "utf8"));

let fallas = 0;
const comprobar = (que, visto, esperado) => {
  const [a, b] = [JSON.stringify(visto), JSON.stringify(esperado)];
  if (a !== b) fallas++;
  console.log(`${a === b ? "  OK   " : "  FALLA"} ${que}${a === b ? "" : `\n          esperado ${b}\n          visto    ${a}`}`);
};

const db = await baseVacia();
await enTransaccion(db, leer("linea-base", "linea-base.sql"));
const siguen = fs.readdirSync(path.join(RAIZ, "supabase", "migrations")).filter((f) => /^\d+_.*\.sql$/.test(f) && Number.parseInt(f) > version);
for (const f of siguen.sort((a, b) => Number.parseInt(a) - Number.parseInt(b))) await enTransaccion(db, leer("migrations", f));
// Las cédulas de acá empiezan con 99, que no es de ninguna provincia: no pueden ser de nadie, y la base no las aceptaría.
await db.query("alter table clients drop constraint clients_cedula_bien_formada");

const NUMERICOS = ["numero", "moneda", "meses"];
/** Un valor inventado por persona, que pasa por todo lo que puede traer un campo: dato, null, texto vacío, lista vacía, otro tipo o ausente. */
function valor(tipo, i) {
  if (i % 7 === 5) return null;
  if (i % 7 === 6) return undefined;
  if (tipo === "booleano_si_true") return i % 3 === 0;
  if (NUMERICOS.includes(tipo)) return i % 11 === 0 ? "sin número" : i * 1.5;
  if (tipo === "empleos") return i % 5 === 0 ? [] : [{ empleador: `EMPRESA ${i % 4}`, cargo: "CARGO INVENTADO", salarioAprox: 500 }];
  if (tipo === "categorias") return i % 5 === 0 ? [] : [{ categoria: `Categoría ${i % 4}`, cantidad: 2, tipos: ["Uno", "Dos"] }];
  if (tipo === "texto") return i % 5 === 0 ? "" : `valor ${"abcdefghi"[Math.floor(Math.sqrt(i * 2))]}`;
  return i % 5 === 0 ? [] : [`uno ${i % 4}`, `dos ${i % 9}`, null];
}
const poner = (objeto, ruta, v) => {
  if (v === undefined) return;
  const claves = ruta.split(".");
  const ultima = claves.pop();
  let o = objeto;
  for (const c of claves) o = o[c] ??= {};
  o[ultima] = v;
};

async function persona(i, perfil, sintetica = false) {
  const cedula = String(9900000000 + i);
  const [{ id }] = (await db.query("insert into clients (cedula, es_sintetico) values ($1, $2) returning id", [cedula, sintetica])).rows;
  const [{ id: perfilId }] = (await db.query("insert into client_profiles (client_id, structure_version, standard_profile) values ($1, 'prueba', $2) returning id", [id, JSON.stringify(perfil)])).rows;
  await db.query("delete from resumen_por_persona where client_id = $1", [id]);
  const ahora = "2026-12-30T15:00:00Z";
  await db.query("insert into resumen_por_persona (client_id, cedula, es_sintetico, estado, ingreso_at, ultima_actividad, consultas, perfil_id) values ($1, $2, $3, 'sin_analisis', $4, $4, 1, $5)", [id, cedula, sintetica, ahora, perfilId]);
}
for (let i = 0; i < 40; i++) {
  const perfil = {};
  for (const g of ORDEN_GRUPOS) for (const [campo, , tipo] of GRUPOS_CONFIG[g].campos) poner((perfil[g] ??= {}), campo, valor(tipo, i));
  await persona(i, perfil);
}
await persona(900, { cumplimiento: { causalImpedimento: "de una sintética", soloSintetica: "x" } }, true);

const delGrupo = async (grupo, campos) => (await db.query("select agregar_campos_del_grupo($1, $2::jsonb) as r", [grupo, JSON.stringify(campos)])).rows[0].r;
const porCampo = async (ruta, tipo) => (await db.query("select agregar_por_campo($1, $2) as r", [ruta, tipo])).rows[0].r;
// La anterior no fija el orden de un empate: se comparan las cantidades, en orden, y los valores que no empatan con el corte de los seis.
const comparable = (r) => {
  if (!r?.top) return r;
  const corte = r.top.at(-1)?.[1];
  return { ...r, top: r.top.map(([, n]) => n), firmes: r.top.filter(([, n]) => n > corte).map((x) => x.join("=")).sort() };
};

const tipos = new Set();
const ilegibles = [];
for (const g of ORDEN_GRUPOS) {
  const campos = GRUPOS_CONFIG[g].campos.map(([campo, , tipo]) => ({ campo, tipo }));
  const nuevo = await delGrupo(g, campos);
  const distintos = [];
  for (const { campo, tipo } of campos) {
    const viejo = await porCampo(`${g}.${campo}`, tipo);
    tipos.add(nuevo[campo]?.tipo);
    for (const [v] of nuevo[campo]?.top ?? []) {
      try {
        const texto = textoDelValorFrecuente(v, tipo);
        if (!texto || /[{}]|undefined|\[object/.test(texto)) ilegibles.push([campo, texto]);
      } catch (e) {
        ilegibles.push([campo, e.message]);
      }
    }
    const orden = (r) => JSON.stringify(Object.entries(comparable(r) ?? {}).sort());
    if (orden(nuevo[campo]) !== orden(viejo)) distintos.push({ campo, nuevo: nuevo[campo], viejo });
  }
  comprobar(`${g}: lo mismo que campo por campo (${campos.length})`, distintos, []);
}
comprobar("Todo valor frecuente se puede escribir en la pantalla", ilegibles, []);
comprobar("Un promedio se escribe con coma y con separador de miles", [textoDelPromedio(2.1534, "numero"), textoDelPromedio(1234.5, "numero"), textoDelPromedio(6086.333, "moneda"), textoDelPromedio(13.6, "meses")],
  ["2,15", "1.234,50", "$6.086,33", "1 año 2 meses"]);
comprobar("Los casos pasan por las tres formas de agregar", ["distribucion", "porcentaje", "promedio"].filter((t) => !tipos.has(t)), []);

const casos = await delGrupo("cumplimiento", [{ campo: "causalImpedimento", tipo: "texto" }, { campo: "soloSintetica", tipo: "texto" }, { campo: "noExiste.nada", tipo: "numero" }]);
comprobar("Una persona sintética no cuenta", [casos.soloSintetica, JSON.stringify(casos.causalImpedimento).includes("sintética")], [{ tipo: "vacio", conDato: 0 }, false]);
comprobar("Un campo sin ningún dato sale vacío", casos["noExiste.nada"], { tipo: "vacio", conDato: 0 });
comprobar("Un grupo que nadie tiene sale vacío, no falta", await delGrupo("noExiste", [{ campo: "x", tipo: "texto" }]), { x: { tipo: "vacio", conDato: 0 } });
comprobar("Sin campos, nada", await delGrupo("cumplimiento", []), {});
const [permisos] = (await db.query("select has_function_privilege('authenticated', 'agregar_campos_del_grupo(text, jsonb)', 'execute') as si, has_function_privilege('anon', 'agregar_campos_del_grupo(text, jsonb)', 'execute') as no")).rows;
comprobar("La ejecuta la pantalla y no el rol anónimo", permisos, { si: true, no: false });

console.log(fallas ? `\n${fallas} fallas.` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
