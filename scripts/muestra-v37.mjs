// La muestra con la IA de marco-v37 (etapa 3 de docs/estandar-de-la-institucion.md, 7.1; paso 6 de docs/plan-marco-v37.md): 60 personas
// repartidas por salida de las reglas, nivel de riesgo y si tienen reporte de Equifax. Mide cuánto y hacia dónde mueve la IA.
//
// Va por la API de lotes (la mitad del precio) y con el marco en caché. Nada se guarda en la base: marco-v37 no está conectado y un análisis suyo
// en `analysis_results` se leería como uno de producción. Las respuestas van a research/muestra-v37/<fecha>/ (fuera de git: son de personas).
//
// Uso, en tres pasos:
//   node scripts/muestra-v37.mjs preparar --base=<archivo de medir-salida-base.mjs --con-buro --salida=...>
//   node scripts/muestra-v37.mjs enviar --lote=1 --desde=0 --cantidad=40 [--confirmo-costo]
//   node scripts/muestra-v37.mjs recoger --lote=1
// La consola no lleva datos de personas: los casos se citan como c-xxxxxxxx.
//
// AVISO: este guion no pasa por lint ni build.

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { exigirConfirmoCosto } from "./_comun/costo-del-modelo.mjs";
import { cargarEntorno } from "./_comun/entorno.mjs";
import { accesoASupabase, consultar, motivo, PRINCIPAL, RAIZ } from "./revision-del-analisis/comun.mjs";
import { prepararV37 } from "./banco-de-casos-de-oro/pedido-v37.mjs";
import { leerCasos } from "./banco-de-casos-de-oro/formato.mjs";

const PASO = process.argv[2];
const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const CARPETA = path.join(PRINCIPAL, "research", "muestra-v37", arg("fecha", new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Guayaquil" }).format(new Date())));
const archivo = (n) => path.join(CARPETA, n);
const leer = (n) => JSON.parse(fs.readFileSync(archivo(n), "utf8"));

// Más peso donde la IA decide: Revisar con riesgo deteriorado es donde puede bajar a Negar.
const CUPOS = {
  "revisar|deteriorado|eq": 8, "revisar|deteriorado|sin": 8, "condicionado|deteriorado|eq": 2, "condicionado|deteriorado|sin": 2,
  "condicionado|con_observaciones|eq": 3, "condicionado|con_observaciones|sin": 4, "condicionado|bajo|eq": 5, "condicionado|bajo|sin": 7,
  "aprobar|bajo|eq": 4, "aprobar|bajo|sin": 4, "cambio_de_condiciones|bajo|eq": 2, "cambio_de_condiciones|bajo|sin": 2,
  "negar|mal_comportamiento|eq": 3, "negar|mal_comportamiento|sin": 3, "negar|deteriorado|eq": 1, "negar|con_observaciones|eq": 1, "negar|con_observaciones|sin": 1,
};

// El orden es reproducible sin sorteo: la referencia es el comienzo de un uuid al azar. Se intercala para que un lote parcial quede repartido.
function preparar() {
  const base = JSON.parse(fs.readFileSync(path.resolve(arg("base")), "utf8"));
  const deOro = new Set(leerCasos().map((x) => x.caso?.id));
  const grupoDe = (c) => [base[c].base.salida, base[c].base.riesgo, base[c].base.conBuro ? "eq" : "sin"].join("|");
  // Lo que ya se mandó se conserva al principio y ocupa su cupo: se puede volver a preparar con una medición corregida.
  const mandados = fs.existsSync(CARPETA) ? fs.readdirSync(CARPETA).filter((f) => /^lote-.+\.json$/.test(f)).flatMap((f) => Object.keys(leer(f).meta)) : [];
  const elegidos = Object.entries(CUPOS).flatMap(([grupo, cupo]) => Object.keys(base)
    .filter((c) => !deOro.has(c) && !mandados.includes(c) && grupoDe(c) === grupo)
    .sort().slice(0, Math.max(0, cupo - mandados.filter((c) => grupoDe(c) === grupo).length)).map((id, i) => ({ id, grupo, orden: (i + 0.5) / cupo })));
  elegidos.sort((a, b) => a.orden - b.orden || a.grupo.localeCompare(b.grupo));
  const todos = [...mandados.map((id) => ({ id, grupo: grupoDe(id) })), ...elegidos].slice(0, 60);
  fs.mkdirSync(CARPETA, { recursive: true });
  fs.writeFileSync(archivo("seleccion.json"), JSON.stringify(todos, null, 1));
  console.log(`${todos.length} personas elegidas, ${mandados.length} ya mandadas.`);
}

// De a cinco: una por una, 40 personas tardaban varios minutos.
async function deACinco(lista, hacer) {
  const cola = [...lista.entries()], salidas = [];
  await Promise.all(Array.from({ length: 5 }, async () => { for (let x; (x = cola.shift());) salidas[x[0]] = await hacer(x[1]); }));
  return salidas;
}

async function conexion(ids) {
  const acceso = accesoASupabase();
  cargarEntorno(RAIZ);
  globalThis.Deno = { env: { get: (k) => process.env[k] } };
  const compartido = (a) => import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared", a)).href);
  const supabase = createClient(acceso.url, acceso.clave, { auth: { persistSession: false } });
  const { CONFIG_LLM } = await compartido("llm-scoring.ts");
  const v37 = await prepararV37({ compartido, supabase, acceso, config: { ...CONFIG_LLM, maxTokens: 16_000, cachearMarco: true } });
  const { ultimaConsultaDeEquifax } = await compartido("buro-de-la-institucion.ts");
  const { loadDisabledFields } = await compartido("runtime-config.ts");
  const ANTHROPIC = {
    "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01",
    ...(process.env.ANTHROPIC_WORKSPACE_ID ? { "anthropic-workspace-id": process.env.ANTHROPIC_WORKSPACE_ID } : {}),
  };
  const deshabilitados = await loadDisabledFields(supabase);
  const todas = consultar(`select id, cedula from clients where ${ids.map((id) => `id::text like '${id.slice(2)}%'`).join(" or ")}`);
  // `ahora` y el perfil quedan en el lote: al recoger se rearma lo mismo que se mandó.
  async function armar(id, perfilId, ahora) {
    const personas = todas.filter((x) => String(x.id).startsWith(id.slice(2)));
    if (personas.length !== 1) throw new Error(`${id}: la referencia no resuelve a una sola persona`);
    const q = supabase.from("client_profiles").select("id, standard_profile, estado_por_fuente, crudo_ruta");
    const { data, error } = await (perfilId ? q.eq("id", perfilId) : q.eq("client_id", personas[0].id).order("created_at", { ascending: false })).limit(1);
    if (error) throw new Error(motivo(error));
    const p = data[0];
    const buro = await ultimaConsultaDeEquifax(supabase, personas[0], ahora);
    return { perfilId: p.id, ...(await v37.armar({ perfil: p.standard_profile, estado: p.estado_por_fuente ?? {}, crudoRuta: p.crudo_ruta, perfilId: p.id, cedula: personas[0].cedula, buro }, deshabilitados, ahora)) };
  }
  return { supabase, armar, ANTHROPIC, version: v37.version };
}

async function enviar() {
  const lote = arg("lote", "1");
  if (fs.existsSync(archivo(`lote-${lote}.json`))) throw new Error(`El lote ${lote} ya se envió: usá recoger.`);
  const desde = Number(arg("desde", "0"));
  const elegidos = leer("seleccion.json").slice(desde, desde + Number(arg("cantidad", "40")));
  const { supabase, armar, ANTHROPIC, version } = await conexion(elegidos.map((s) => s.id));
  const ahora = new Date();
  const requests = [], meta = {};
  const armados = await deACinco(elegidos, (s) => armar(s.id, null, ahora));
  for (const [i, s] of elegidos.entries()) {
    requests.push({ custom_id: s.id, params: armados[i].pedido });
    meta[s.id] = { grupo: s.grupo, perfilId: armados[i].perfilId, base: armados[i].base.salida };
  }
  await exigirConfirmoCosto(supabase, requests.map((r) => r.params), { factor: 0.5 });
  const res = await fetch("https://api.anthropic.com/v1/messages/batches", { method: "POST", headers: ANTHROPIC, body: JSON.stringify({ requests }) });
  const texto = await res.text();
  if (!res.ok) throw new Error(`No se pudo crear el lote: HTTP ${res.status} ${texto.slice(0, 600)}`);
  const { id } = JSON.parse(texto);
  fs.writeFileSync(archivo(`lote-${lote}.json`), JSON.stringify({ batchId: id, ahora: ahora.toISOString(), marco: version, meta }, null, 1));
  console.log(`Lote ${lote} enviado: ${requests.length} pedidos.`);
}

async function recoger() {
  const estado = leer(`lote-${arg("lote", "1")}.json`);
  const { supabase, armar, ANTHROPIC } = await conexion(Object.keys(estado.meta));
  // Un lote suele tardar minutos: se espera acá, cada minuto, y no desde afuera.
  let lote;
  for (;;) {
    const r = await fetch(`https://api.anthropic.com/v1/messages/batches/${estado.batchId}`, { headers: ANTHROPIC });
    lote = await r.json();
    if (!r.ok) throw new Error(`No se pudo leer el lote: HTTP ${r.status}`);
    if (lote.processing_status === "ended") break;
    await new Promise((x) => setTimeout(x, 60_000));
  }
  const res = await fetch(lote.results_url, { headers: ANTHROPIC });
  if (!res.ok) throw new Error(`No se pudieron bajar los resultados: HTTP ${res.status}`);
  fs.mkdirSync(archivo("respuestas"), { recursive: true });
  const uso = { entrada: 0, escrita: 0, leida: 0, salida: 0 };
  let modelo = null;
  await deACinco((await res.text()).split("\n").filter(Boolean).map((x) => JSON.parse(x)), async (l) => {
    const m = estado.meta[l.custom_id];
    const data = l.result?.type === "succeeded" ? l.result.message : null;
    if (!data) { console.log(`${l.custom_id}: sin respuesta (${l.result?.type})`); return; }
    modelo = data.model;
    uso.entrada += data.usage.input_tokens; uso.salida += data.usage.output_tokens;
    uso.escrita += data.usage.cache_creation_input_tokens ?? 0; uso.leida += data.usage.cache_read_input_tokens ?? 0;
    const v = await armar(l.custom_id, m.perfilId, new Date(estado.ahora));
    const r = v.leer(data, data.model);
    fs.writeFileSync(archivo(`respuestas/${l.custom_id}.json`), JSON.stringify({ caso: l.custom_id, ...m, respuesta: r, base: v.base, posibles: v.posibles, mensaje: JSON.parse(v.pedido.messages[0].content) }, null, 1));
    console.log(`${l.custom_id}  ${m.grupo}  ${m.base} -> ${r.fallo ? `FALLO ${r.fallo}` : r.salida}, score ${r.score}${r.scoreFueraDeBanda === null ? "" : ` (dio ${r.scoreFueraDeBanda})`}${r.movimiento?.noVale ? `; propuso ${r.movimiento.propuso} y no vale: ${r.movimiento.noVale}` : ""}`);
  });
  const { data: p } = await supabase.from("llm_precios").select("usd_entrada, usd_salida").eq("modelo", "claude-sonnet-5-5").order("vigente_desde", { ascending: false }).limit(1).single();
  // Escribir en la caché cuesta 25% más y leerla, la décima parte.
  const usd = 0.5 * ((uso.entrada + uso.escrita * 1.25 + uso.leida * 0.1) * p.usd_entrada + uso.salida * p.usd_salida) / 1e6;
  console.log(`${modelo}. Tokens: ${JSON.stringify(uso)}. Costo real: USD ${usd.toFixed(2)}.`);
}

const pasos = { preparar, enviar, recoger };
if (!pasos[PASO]) throw new Error("Falta el paso: preparar, enviar o recoger");
await pasos[PASO]();
