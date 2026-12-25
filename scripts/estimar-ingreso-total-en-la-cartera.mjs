// El ingreso total estimado del último perfil de cada persona, desde el crudo guardado: completa a quienes se consultaron antes de que la
// aplicación lo calculara sola (negocio, 2026-12-25: toda persona lleva una estimación).
//
//   node scripts/estimar-ingreso-total-en-la-cartera.mjs --modelos=<carpeta de los exportados> [--limite=N]
//   node scripts/estimar-ingreso-total-en-la-cartera.mjs --aplicar
//
// Por omisión SOLO LEE: estima con los dos archivos de --modelos (sin publicarlos), deja una línea por persona en
// research/ingreso-total/AAAA-MM-DD.jsonl (fuera de git) y por consola sólo conteos. Con --aplicar usa el modelo publicado y guarda con la
// misma función que la consulta; repetirlo no duplica: a quien ya la tiene igual no le escribe nada. No consulta a ninguna fuente ni al
// modelo de lenguaje: no cuesta. `--limite` toma una muestra al azar, siempre la misma.
//
// AVISO: este archivo no pasa por lint ni build. Después de tocarlo, correrlo con --limite=50 y abrir el archivo.

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { carpetaDeResearch, cargarEntorno } from "./_comun/entorno.mjs";
import { abrirEjecucion } from "./_comun/ejecucion.mjs";

const RAIZ = path.resolve(import.meta.dirname, "..");
const opcion = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const APLICAR = process.argv.includes("--aplicar");
const LIMITE = Number(opcion("limite") ?? Infinity);
const A_LA_VEZ = 16;
const compartido = (a) => import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared", a)).href);
const { estimarElIngresoTotal } = await compartido("ingreso-total.ts");
const { estimarYGuardarElIngresoTotal } = await compartido("ingreso-total-guardado.ts");
const { leerCrudoGuardadoDelPerfil } = await compartido("crudo-proveedor-info-1.ts");
const { buroDeLaPersonaParaElAnalisis, crudoDeLaConsultaDelBuro } = await compartido("buro-de-la-institucion.ts");
const { prepararModelo } = await compartido("predictor-ingresos.ts");
const { fechaEnEcuador } = await compartido("equifax-estructura.ts");

cargarEntorno(RAIZ);
const url = process.env.SUPABASE_URL, clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
const db = createClient(url, clave, { auth: { persistSession: false } });

const modelos = {};
if (APLICAR) {
  const { data, error } = await db.from("modelos_de_ingreso").select("nivel").eq("tipo", "total").eq("estado", "vigente");
  if (error) throw new Error(error.message);
  if ((data ?? []).length !== 2) throw new Error("Faltan los dos modelos del ingreso total publicados y vigentes (scripts/publicar-modelo-de-ingreso.mjs).");
} else {
  if (!opcion("modelos")) throw new Error("Falta --modelos=<carpeta con total-v2-nivel1.json.gz y total-v2-nivel2.json.gz>.");
  for (const n of [1, 2]) modelos[n] = prepararModelo(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(opcion("modelos"), `total-v2-nivel${n}.json.gz`)))));
}

// PostgREST corta en 1.000: se pagina por id.
async function todas(tabla, columnas, filtrar = (q) => q) {
  const filas = [];
  for (let despues = null; ;) {
    let q = filtrar(db.from(tabla).select(columnas)).order("id").limit(1000);
    if (despues) q = q.gt("id", despues);
    const { data, error } = await q;
    if (error) throw new Error(`${tabla}: ${error.message}`);
    filas.push(...data);
    if (data.length < 1000) return filas;
    despues = data.at(-1).id;
  }
}
const [personas, perfiles] = await Promise.all([
  todas("clients", "id, cedula", (q) => q.eq("es_sintetico", false)),
  todas("client_profiles", "id, client_id, created_at, crudo_ruta, corteIess:standard_profile->fuentesIngreso->>corteIessUsado"),
]);
const ultimo = new Map();
for (const p of perfiles) if (!ultimo.has(p.client_id) || p.created_at > ultimo.get(p.client_id).created_at) ultimo.set(p.client_id, p);
const azar = (id) => createHash("sha256").update(id).digest("hex");
const elegidas = personas.filter((p) => ultimo.has(p.id)).sort((a, b) => (azar(a.id) < azar(b.id) ? -1 : 1)).slice(0, LIMITE);

const ejecucion = APLICAR ? await abrirEjecucion({ url, clave, guion: "estimar-ingreso-total-en-la-cartera" }) : null;
const lineas = [];
const cuenta = { estimadas: 0, sinCrudo: 0, incompletas: 0, fallaron: 0 };

async function una(persona) {
  const perfil = ultimo.get(persona.id);
  if (!perfil.crudo_ruta) return void cuenta.sinCrudo++;
  const { raw, capturadoEl } = await leerCrudoGuardadoDelPerfil(db, perfil.crudo_ruta);
  if (APLICAR) {
    const r = await estimarYGuardarElIngresoTotal(db, { clientId: persona.id, clientProfileId: perfil.id, cedula: persona.cedula, raw, capturadoEl, corteIess: perfil.corteIess });
    return void (r ? cuenta.estimadas++ : cuenta.incompletas++);
  }
  const buro = await buroDeLaPersonaParaElAnalisis(db, persona);
  const equifax = buro ? { respuestaCruda: await crudoDeLaConsultaDelBuro(db, buro), consultadoEl: buro.consultadoEl, modelo: modelos[2] } : null;
  const { estimado, falta } = estimarElIngresoTotal({ crudo: raw, identificacion: persona.cedula, fecha: fechaEnEcuador(capturadoEl), corteIess: perfil.corteIess, modeloSinEquifax: modelos[1], equifax });
  if (!estimado) cuenta.incompletas++;
  else cuenta.estimadas++;
  lineas.push({ client_id: persona.id, falta, ...estimado });
}
const cola = [...elegidas];
await Promise.all(Array.from({ length: A_LA_VEZ }, async () => {
  for (let p; (p = cola.shift());) {
    try {
      await una(p);
    } catch (e) {
      cuenta.fallaron++;
      console.error(`c-${p.id.slice(0, 8)}: ${e?.message ?? e}`);
    }
  }
}));

console.log(`personas: ${elegidas.length} ·`, cuenta);
if (APLICAR) {
  ejecucion.sumarFilas(cuenta.estimadas);
  ejecucion.anotar(cuenta);
} else {
  const salida = path.join(carpetaDeResearch(RAIZ, "ingreso-total"), `${fechaEnEcuador(new Date().toISOString())}.jsonl`);
  fs.writeFileSync(salida, lineas.map((l) => JSON.stringify(l)).join("\n") + "\n");
  const con = lineas.filter((l) => l.total);
  const mediana = (v) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)];
  for (const campo of ["confianza", "camino", "conEquifax"]) {
    for (const g of [...new Set(con.map((l) => l[campo]))].sort()) {
      const x = con.filter((l) => l[campo] === g);
      console.log(`${campo} ${g}: ${x.length} · mediana USD ${mediana(x.map((l) => l.total))} · rango de ${mediana(x.map((l) => l.desde))} a ${mediana(x.map((l) => l.hasta))}`);
    }
  }
  console.log(`detalle: ${salida}`);
}
