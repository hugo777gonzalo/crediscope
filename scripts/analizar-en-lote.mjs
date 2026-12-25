// Analiza muchos clientes con la API de lotes de Anthropic (Message Batches).
//
// Nació el 2026-10-03 para el Laboratorio de Inteligencia de Negocio
// (docs/laboratorio-de-riesgo.md), que necesita cientos de puntajes y no
// tenía más de 62. Por qué un lote y no 300 llamadas a analyze-client:
//   - la API de lotes cobra la mitad;
//   - el marco se cachea (cachearMarco): los pedidos salen juntos y el marco
//     se lee a una décima parte del precio. En análisis sueltos no conviene;
//   - no corre dentro de Supabase, así que no lo corta a los 150 s: el tope
//     de salida sube a 16.000 tokens (con 10.000 ya se cortaron análisis).
//
// El pedido lo arma prepararAnalisisV37() (_comun/analisis-del-perfil.mjs) y la fila de
// analysis_results filaDelAnalisis(): los mismos que usa analyze-client. Un análisis en lote
// queda igual que uno de la pantalla, atado a su perfil y con lo que leyó el
// modelo. Reutiliza perfiles guardados: no reconsulta Proveedor_Info_1. Con
// CONFIG_LLM.buroDeLaInstitucion encendido (marco-v33) lee la última consulta
// del buró de la institución anterior a la fecha del lote, vigente o no, igual
// que analyze-client (buro-de-la-institucion.ts); nunca consulta a Equifax.
//
// Lo que un lote no puede hacer: cuando el modelo propone un movimiento que no vale, la pantalla
// le vuelve a preguntar, y eso sería otra llamada que nadie autorizó. Esos no se guardan
// (su texto explicaría una salida que no quedó): van a por-repetir.json.
//
// Las repeticiones (--ruido) miden cuánto cambia el modelo con el mismo
// perfil. Sólo la primera de cada perfil se guarda como análisis; las demás
// quedan en la carpeta y en llm_llamadas como prueba.
//
// Uso, en tres pasos (cada uno se puede repetir sin duplicar nada):
//   node scripts/analizar-en-lote.mjs preparar --cantidad=200 --ruido=20x5 [--semilla=1] [--carpeta=research/lote-analisis-AAAA-MM-DD]
//   node scripts/analizar-en-lote.mjs enviar --carpeta=... --responsable=<uuid> [--confirmo-costo]
//   node scripts/analizar-en-lote.mjs recoger --carpeta=...
// "enviar" sin --confirmo-costo arma el lote, dice cuánto costaría y no manda nada.

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { cargarEntorno } from "./_comun/entorno.mjs";
import { armadorDeAnalisis } from "./_comun/analisis-del-perfil.mjs";
import { abrirEjecucion } from "./_comun/ejecucion.mjs";
import { CONFIRMO_COSTO, exigirConfirmoCosto } from "./_comun/costo-del-modelo.mjs";

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")), "..");
const arg = (nombre, porDefecto) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3) ?? porDefecto;
const PASO = process.argv[2];
const HOY = new Date().toISOString().slice(0, 10);
const CARPETA = path.resolve(RAIZ, arg("carpeta", `research/lote-analisis-${HOY}`));
const archivo = (nombre) => path.join(CARPETA, nombre);
const leer = (nombre) => JSON.parse(fs.readFileSync(archivo(nombre), "utf8"));
const escribir = (nombre, datos) => fs.writeFileSync(archivo(nombre), JSON.stringify(datos, null, 1));

// Los secretos se leen del archivo y no se imprimen.
cargarEntorno(RAIZ);
const env = process.env;
globalThis.Deno = { env: { get: (k) => env[k] } };

const compartido = (a) => import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared", a)).href);
const { huellaDelPedido, CONFIG_LLM, MODELO } = await compartido("llm-scoring.ts");
const { columnasDeLaV37, interpretarV37 } = await compartido("analisis-v37.ts");
const { MARCO_V37_VERSION } = await compartido("marco-interpretativo-v37.ts");
const { registrarLlamadaLlm } = await compartido("llm-log.ts");
const { elPerfilSePuedeAnalizar, elPerfilSirve } = await compartido("calidad-de-la-consulta.ts");
const { filaDelAnalisis } = await compartido("fila-del-analisis.ts");

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
// Constancia de la corrida (ejecuciones_operativas, 117): sin ella no se toca la base.
await abrirEjecucion({ url: env.SUPABASE_URL, clave: env.SUPABASE_SERVICE_ROLE_KEY, guion: "analizar-en-lote", seco: !(PASO === "recoger" || (PASO === "enviar" && CONFIRMO_COSTO)) });
const ANTHROPIC = {
  "content-type": "application/json",
  "x-api-key": env.ANTHROPIC_API_KEY,
  "anthropic-version": "2023-06-01",
  ...(env.ANTHROPIC_WORKSPACE_ID ? { "anthropic-workspace-id": env.ANTHROPIC_WORKSPACE_ID } : {}),
};
const CONFIG_LOTE = { ...CONFIG_LLM, maxTokens: 16_000, cachearMarco: true };
const MARCO_DEL_LOTE = MARCO_V37_VERSION;

// Un error de PostgREST es un objeto plano: String(err) lo aplasta.
const motivo = (e) => [e?.message, e?.details, e?.hint, e?.code].filter(Boolean).join(" · ") || String(e);

// Sorteo reproducible: con la misma semilla sale la misma muestra.
function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const barajar = (xs, r) => {
  const c = [...xs];
  for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  return c;
};

// De a páginas y hasta el conteo de la primera, con orden total: PostgREST
// corta en 1.000 sin avisar (ver src/lib/paginar.js).
async function traerTodas(construir) {
  const filas = [];
  let total = null;
  for (let desde = 0; total === null || desde < total; desde += 1000) {
    const { data, error, count } = await construir().range(desde, desde + 999);
    if (error) throw new Error(motivo(error));
    if (total === null) total = count ?? 0;
    filas.push(...data);
    if (!data.length) break;
  }
  if (filas.length < total) throw new Error(`Se leyeron ${filas.length} de ${total} filas`);
  return filas;
}

// ------------------------------------------------------------- preparar
async function preparar() {
  const cantidad = Number(arg("cantidad", "200"));
  const [nRuido, nVeces] = arg("ruido", "20x5").split("x").map(Number);
  const r = azar(Number(arg("semilla", "1")));

  const perfiles = await traerTodas(() => supabase.from("client_profiles")
    .select("id, client_id, created_at, fuente_segmento, fuentes_ok, ejes_ok, estado_por_fuente", { count: "exact" })
    .order("created_at", { ascending: true }).order("id", { ascending: true }));
  const ultimo = new Map();
  for (const p of perfiles) ultimo.set(p.client_id, p); // ordenados: queda el más reciente
  // Las 240 cédulas sintéticas de prueba de Aval están en la cartera y
  // Proveedor_Info_1 no las conoce (docs/pendientes.md): no son clientes.
  const sinteticas = new Set(fs.readFileSync(path.resolve(RAIZ, arg("excluir", "research/aval-pool-240.txt")), "utf8").match(/\d{10}/g) ?? []);
  const { data: idsSinteticos, error: eSint } = await supabase.from("clients").select("id").in("cedula", [...sinteticas].slice(0, 300));
  if (eSint) throw new Error(motivo(eSint));
  const excluidos = new Set(idsSinteticos.map((c) => c.id));
  const candidatos = [...ultimo.values()].filter((p) => elPerfilSirve(p) && elPerfilSePuedeAnalizar(p.estado_por_fuente) && !excluidos.has(p.client_id));
  console.log(`Excluidas ${excluidos.size} personas sintéticas de ${sinteticas.size} en la lista`);

  // Por segmento, proporcional y con un mínimo de 5 donde alcance: los
  // segmentos chicos (militares, jubilados) son justo donde el marco cambió.
  const porSegmento = new Map();
  for (const p of candidatos) {
    const s = p.fuente_segmento ?? "(sin segmento)";
    if (!porSegmento.has(s)) porSegmento.set(s, []);
    porSegmento.get(s).push(p);
  }
  const cupo = new Map([...porSegmento].map(([s, ps]) => [s, Math.min(ps.length, Math.max(5, Math.round((ps.length / candidatos.length) * cantidad)))]));
  let elegidos = [...porSegmento].flatMap(([s, ps]) => barajar(ps, r).slice(0, cupo.get(s)));
  elegidos = barajar(elegidos, r).slice(0, cantidad);

  const cedulaDe = new Map();
  for (let i = 0; i < elegidos.length; i += 100) {
    const { data: clientes, error } = await supabase.from("clients").select("id, cedula").in("id", elegidos.slice(i, i + 100).map((p) => p.client_id));
    if (error) throw new Error(motivo(error));
    for (const c of clientes) cedulaDe.set(c.id, c.cedula);
  }

  // Las repeticiones, repartidas entre segmentos.
  const conRuido = new Set(barajar(elegidos, r).slice(0, nRuido).map((p) => p.id));
  const seleccion = elegidos.map((p) => ({
    perfilId: p.id, clientId: p.client_id, cedula: cedulaDe.get(p.client_id), segmento: p.fuente_segmento,
    repeticiones: conRuido.has(p.id) ? nVeces : 1,
  }));

  fs.mkdirSync(CARPETA, { recursive: true });
  escribir("seleccion.json", seleccion);
  const pedidos = seleccion.reduce((a, s) => a + s.repeticiones, 0);
  const resumen = Object.fromEntries([...new Set(seleccion.map((s) => s.segmento))].map((s) => [s, seleccion.filter((x) => x.segmento === s).length]));
  console.log(`${candidatos.length} clientes con un perfil que sirve; elegidos ${seleccion.length}, ${pedidos} pedidos (${nRuido} perfiles x ${nVeces})`);
  console.table(resumen);
  console.log(`Carpeta: ${path.relative(RAIZ, CARPETA)}`);
}

// --------------------------------------------------------------- enviar
async function enviar() {
  if (fs.existsSync(archivo("estado.json"))) {
    console.log(`Este lote ya se envió: ${leer("estado.json").batchId}. Usá "recoger".`);
    return;
  }
  const responsable = arg("responsable", null);
  if (!/^[0-9a-f-]{36}$/.test(responsable ?? "")) throw new Error("Falta --responsable=<uuid>: quién ordena el lote (auditoría)");
  const seleccion = leer("seleccion.json");
  const { preparar: prepararPedido, estandar } = await armadorDeAnalisis(supabase, compartido, { config: CONFIG_LOTE });

  const datos = new Map();
  for (let i = 0; i < seleccion.length; i += 100) {
    const ids = seleccion.slice(i, i + 100).map((s) => s.perfilId);
    const { data, error } = await supabase.from("client_profiles").select("id, standard_profile, control_bloqueo, estado_por_fuente, crudo_ruta").in("id", ids);
    if (error) throw new Error(motivo(error));
    for (const d of data) datos.set(d.id, d);
  }

  const requests = [];
  const meta = {};
  let yaAnalizados = 0;
  let incompletos = 0;
  const sinArmar = [];
  const armarUno = async (s) => {
    const d = datos.get(s.perfilId);
    if (!d) { console.log(`${s.cedula}: el perfil ya no existe, se salta`); return; }
    // Una selección puede ser de antes de que cambiara la lista de obligatorias.
    if (!elPerfilSePuedeAnalizar(d.estado_por_fuente)) { incompletos++; return; }
    const control = d.control_bloqueo ?? { bloqueado: false, hallazgos: [] };
    let armado;
    try { armado = await prepararPedido(d, { id: s.clientId, cedula: s.cedula }); } catch (e) { sinArmar.push(`${s.cedula}: ${motivo(e)}`); return; }
    const { pedido: params, base, condiciones, buro } = armado;
    // El mismo pedido que un análisis que ya existe da el mismo resultado
    // (huellaDelPedido, auditoría externa E1): no se paga dos veces. Salvo
    // que el perfil esté para medir el ruido, que es repetir a propósito.
    const huellaPedido = await huellaDelPedido(params);
    if (s.repeticiones === 1) {
      const { data: igual } = await supabase.from("analysis_results").select("id")
        .eq("client_id", s.clientId).eq("huella_pedido", huellaPedido).eq("estandar_huella", estandar.huella).is("fallo", null).limit(1).maybeSingle();
      if (igual) { yaAnalizados++; return; }
    }
    for (let rep = 1; rep <= s.repeticiones; rep++) {
      const customId = `${s.perfilId}_${rep}`;
      requests.push({ custom_id: customId, params });
      meta[customId] = { ...s, repeticion: rep };
    }
    // Lo que leyó el modelo y el control de bloqueo, una vez por perfil:
    // los necesita filaDelAnalisis al recoger.
    meta[s.perfilId] = { mensajeAlModelo: JSON.parse(params.messages[0].content), controlBloqueo: control, huellaPedido, base, condiciones, consultaBuro: buro ? (buro.consultaId ?? buro.crudoAws) : null };
  };
  // De a seis: cada persona baja su consulta completa del depósito.
  const cola = [...seleccion];
  await Promise.all(Array.from({ length: 6 }, async () => { for (let s = cola.shift(); s; s = cola.shift()) await armarUno(s); }));
  if (sinArmar.length) console.log(`${sinArmar.length} no se pudieron armar y no se mandan:\n  ${sinArmar.join("\n  ")}`);
  if (incompletos) console.log(`${incompletos} tienen la consulta incompleta: no se mandan.`);
  if (yaAnalizados) console.log(`${yaAnalizados} ya tenían un análisis con este mismo pedido: no se mandan.`);
  if (requests.length === 0) {
    console.log("No queda nada que mandar.");
    return;
  }
  // La API de lotes cobra la mitad.
  await exigirConfirmoCosto(supabase, requests.map((r) => r.params), { factor: 0.5 });

  const res = await fetch("https://api.anthropic.com/v1/messages/batches", {
    method: "POST", headers: ANTHROPIC, body: JSON.stringify({ requests }),
  });
  const texto = await res.text();
  if (!res.ok) throw new Error(`No se pudo crear el lote: HTTP ${res.status} ${texto.slice(0, 600)}`);
  const lote = JSON.parse(texto);
  escribir("meta.json", meta);
  escribir("estado.json", {
    batchId: lote.id, enviadoEl: new Date().toISOString(), pedidos: requests.length,
    marco: MARCO_DEL_LOTE, modelo: CONFIG_LOTE.modelo ?? MODELO, config: CONFIG_LOTE,
    // Con el que se armó: si la institución lo cambia antes de recoger, las respuestas se leen igual con éste.
    estandar,
    responsable,
  });
  const conConsulta = Object.values(meta).filter((x) => x.consultaBuro).length;
  console.log(`Lote ${lote.id} enviado: ${requests.length} pedidos (${MARCO_DEL_LOTE}, ${CONFIG_LOTE.modelo ?? MODELO}, ${conConsulta} con el buró de la institución). Estado: ${lote.processing_status}`);
}

// -------------------------------------------------------------- recoger
async function recoger() {
  const estado = leer("estado.json");
  if (estado.marco !== MARCO_DEL_LOTE) throw new Error(`El lote se armó con ${estado.marco} y el código dice ${MARCO_DEL_LOTE}`);
  const meta = leer("meta.json");

  const r = await fetch(`https://api.anthropic.com/v1/messages/batches/${estado.batchId}`, { headers: ANTHROPIC });
  const lote = await r.json();
  if (!r.ok) throw new Error(`No se pudo leer el lote: HTTP ${r.status} ${JSON.stringify(lote).slice(0, 400)}`);
  if (lote.processing_status !== "ended") {
    console.log(`Lote ${estado.batchId}: ${lote.processing_status}`, lote.request_counts);
    return;
  }

  const res = await fetch(lote.results_url, { headers: ANTHROPIC });
  if (!res.ok) throw new Error(`No se pudieron bajar los resultados: HTTP ${res.status}`);
  const lineas = (await res.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l));

  const hechos = new Set(fs.existsSync(archivo("procesados.json")) ? leer("procesados.json") : []);
  fs.mkdirSync(archivo("respuestas"), { recursive: true });
  const cuenta = { guardados: 0, porRepetir: 0, repeticiones: 0, fallidos: 0, yaHechos: 0 };

  for (const linea of lineas) {
    const customId = linea.custom_id;
    if (hechos.has(customId)) { cuenta.yaHechos++; continue; }
    const m = meta[customId];
    const { mensajeAlModelo, controlBloqueo, huellaPedido, consultaBuro, base, condiciones } = meta[m.perfilId];
    const data = linea.result?.type === "succeeded" ? linea.result.message : null;
    const modelo = data?.model ?? estado.modelo;
    const resultado = data ? { ...interpretarV37(data, modelo, base, estado.estandar.estandar, mensajeAlModelo), mensajeAlModelo, huellaPedido } : null;
    const fallo = data ? resultado.fallo ?? null : `lote: ${linea.result?.type} ${JSON.stringify(linea.result?.error ?? {}).slice(0, 300)}`;
    fs.writeFileSync(archivo(`respuestas/${customId}.json`), JSON.stringify({ ...m, respuesta: data, resultado, fallo }, null, 1));

    let analysisId = null;
    // Sólo la primera repetición es el análisis del cliente. Una que no
    // trajo respuesta no se guarda: queda para volver a correrla.
    const noVale = resultado?.movimiento?.noVale ?? null;
    if (m.repeticion === 1 && noVale) {
      cuenta.porRepetir++;
      const lista = fs.existsSync(archivo("por-repetir.json")) ? leer("por-repetir.json") : [];
      if (!lista.some((x) => x.perfilId === m.perfilId)) escribir("por-repetir.json", [...lista, { perfilId: m.perfilId, clientId: m.clientId, noVale }]);
    } else if (m.repeticion === 1 && data) {
      const { data: existente } = await supabase.from("analysis_results").select("id")
        .eq("client_profile_id", m.perfilId).eq("llm_request_id", data.id).maybeSingle();
      if (existente) {
        analysisId = existente.id;
      } else {
        const { data: run, error: e1 } = await supabase.from("ingestion_runs")
          .insert({ client_id: m.clientId, status: "en_progreso", requested_by: estado.responsable }).select("id").single();
        if (e1) throw new Error(motivo(e1));
        const fila = { ...filaDelAnalisis({
          runId: run.id, clientId: m.clientId, clientProfileId: m.perfilId, marcoVersion: estado.marco,
          llmResult: resultado, controlBloqueo,
          duracionIngestaMs: null, duracionLlmMs: null,
        }), ...columnasDeLaV37(resultado, base, estado.estandar, condiciones) };
        const { data: guardado, error: e2 } = await supabase.from("analysis_results").insert(fila).select("id").single();
        if (e2) throw new Error(`${m.cedula}: ${motivo(e2)}`);
        analysisId = guardado.id;
        await supabase.from("ingestion_runs").update({ status: "completado", completed_at: new Date().toISOString() }).eq("id", run.id);
        await supabase.from("audit_log").insert({
          actor: estado.responsable, action: "client.analyze", client_id: m.clientId,
          meta: { ingestion_run_id: run.id, crediscope_score: fila.crediscope_score, recomendacion: fila.recomendacion,
            control_bloqueado: controlBloqueo.bloqueado === true, lote_anthropic: estado.batchId },
        });
        cuenta.guardados++;
      }
    } else if (data) {
      cuenta.repeticiones++;
    }
    if (!data) cuenta.fallidos++;

    await registrarLlamadaLlm(supabase, {
      funcion: "analisis-en-lote",
      modelo,
      exito: !fallo,
      error: fallo,
      stopReason: data?.stop_reason ?? null,
      uso: data?.usage ?? null,
      requestId: data?.id ?? null,
      clientId: m.clientId,
      analysisResultId: analysisId,
      contexto: { marco: estado.marco, lote: estado.batchId, repeticion: m.repeticion, ...(consultaBuro ? { consultaBuro } : {}) },
      esPrueba: m.repeticion > 1,
      actor: estado.responsable,
      razonamiento: estado.config.razonamiento,
      maxTokens: estado.config.maxTokens,
      tarifa: "lote",
    });
    hechos.add(customId);
    escribir("procesados.json", [...hechos]);
  }
  console.log(`Lote ${estado.batchId}:`, cuenta);
  resumir();
}

// --------------------------------------------------------------- resumen
// Lo que importa leer antes de usar los puntajes: cuántos salieron, cuánto
// costó, si la caché se leyó, y cuánto cambia el mismo perfil entre corridas.
function resumir() {
  const rs = fs.readdirSync(archivo("respuestas")).map((f) => JSON.parse(fs.readFileSync(archivo(`respuestas/${f}`), "utf8")));
  const ok = rs.filter((x) => !x.fallo);
  const suma = (k) => rs.reduce((a, x) => a + (x.respuesta?.usage?.[k] ?? 0), 0);
  console.log(`Respuestas: ${rs.length}, completas ${ok.length}, con fallo ${rs.length - ok.length}`);
  console.log(`Tokens: entrada ${suma("input_tokens")}, caché leída ${suma("cache_read_input_tokens")}, caché escrita ${suma("cache_creation_input_tokens")}, salida ${suma("output_tokens")}`);
  const recs = {};
  for (const x of ok.filter((x) => x.repeticion === 1)) recs[x.resultado.salida] = (recs[x.resultado.salida] ?? 0) + 1;
  console.log("Salidas (primera corrida):", recs);
  const porPerfil = new Map();
  for (const x of ok) {
    if (!porPerfil.has(x.perfilId)) porPerfil.set(x.perfilId, []);
    porPerfil.get(x.perfilId).push(x.resultado);
  }
  const repetidos = [...porPerfil.values()].filter((v) => v.length > 1);
  if (repetidos.length) {
    const rangos = repetidos.map((v) => Math.max(...v.map((y) => y.score)) - Math.min(...v.map((y) => y.score)));
    const cambian = repetidos.filter((v) => new Set(v.map((y) => y.recomendacion)).size > 1).length;
    rangos.sort((a, b) => a - b);
    console.log(`Ruido en ${repetidos.length} perfiles repetidos: rango de score mediana ${rangos[Math.floor(rangos.length / 2)]}, máximo ${rangos.at(-1)}; cambian de recomendación ${cambian}`);
  }
}

if (PASO === "preparar") await preparar();
else if (PASO === "enviar") await enviar();
else if (PASO === "recoger") await recoger();
else console.log("Paso: preparar | enviar | recoger (ver la cabecera del archivo)");
