// Cuánto mueve cada regla del levantamiento (supabase/functions/_shared/reglas/): con la plantilla Base, se corre el valor de la regla
// un paso hacia lo más estricto y otro hacia lo más flexible (`prueba` de su ficha) y se cuenta a cuántas personas les cambia la salida.
// De ahí sale el nivel de impacto (negocio, 2026-12-24): alto desde el 5%, medio desde el 1%, bajo por debajo.
//
// Dos pasos, porque leer la cartera tarda y medir no:
//   node scripts/medir-impacto-de-las-reglas.mjs --depositar      lee cada persona una vez y guarda sus entradas en research/ (datos
//                                                                 personales: fuera de git). En partes a la vez.
//   node scripts/medir-impacto-de-las-reglas.mjs [--escribir]     mide con esas entradas, en varios hilos. --escribir deja los conteos
//                                                                 (sin personas) en _shared/reglas/impacto-medido.json.
//   --deposito=<carpeta de research/>   otro depósito, para medir una rama que cambia los hallazgos o los datos sin pisar el de todos.
//   --meses=1|3|6|12   sólo quienes se consultaron en esa ventana, hasta el último día con consultas.
//
// SOLO LEE la base. No llama al modelo, a Equifax ni a Proveedor_Info_1. Mide la salida de las reglas, antes de la IA: una regla que sólo
// actúa sobre la IA da 0 y se ve en «sólo detalle». Cada ficha dice con qué crédito se mide (`escenario`).
//
// La línea «Con la Base» tiene que dar lo mismo que medir-salida-base.mjs --con-buro: el 2026-12-24 no daba y faltaba Equifax en la capacidad.
//
// AVISO: este archivo no pasa por lint ni build. Después de tocarlo, correrlo sin --escribir antes de confiar en los números.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { carpetaDeResearch } from "./_comun/entorno.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COMPARTIDO = path.join(RAIZ, "supabase/functions/_shared");
const importar = (ruta) => import(pathToFileURL(path.join(COMPARTIDO, ruta)).href);
const CARPETA = carpetaDeResearch(RAIZ, workerData?.deposito ?? process.argv.find((a) => a.startsWith("--deposito="))?.split("=")[1] ?? "levantamiento-de-reglas");
const PARTES = 4;
const archivoDe = (n) => path.join(CARPETA, `entradas-${n}.jsonl`);

if (!isMainThread) await medirEnUnHilo();
else {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.length ? v.join("=") : true];
  }));
  if (args.parte !== undefined) await depositarUnaParte(Number(args.parte));
  else if (args.depositar) await depositar();
  else await medir(args);
}

// ---------------------------------------------------------------- leer la cartera una vez

async function depositar() {
  const codigos = await Promise.all(Array.from({ length: PARTES }, (_, n) =>
    new Promise((listo) => spawn(process.execPath, [fileURLToPath(import.meta.url), `--parte=${n}`, `--deposito=${path.basename(CARPETA)}`], { stdio: "inherit" }).on("exit", listo))));
  if (codigos.some((c) => c !== 0)) throw new Error("Una de las partes falló: el depósito quedó incompleto.");
}

async function depositarUnaParte(parte) {
  const { createClient } = await import("@supabase/supabase-js");
  const { candidatosDelUltimoPerfil, leerCrudo } = await import("./_comun/crudo-del-ultimo-perfil.mjs");
  const { cargarEntorno, raizPrincipal } = await import("./_comun/entorno.mjs");
  globalThis.Deno = { env: { get: () => undefined } };
  const { derivarHechos } = await importar("hechos/indice.ts");
  const { entradaDeRiesgoDesdeHechos } = await importar("riesgo/entrada.ts");
  const { evaluarControlesBloqueo } = await importar("controles-bloqueo.ts");
  const { datosDeCapacidad } = await importar("capacidad-de-pago.ts");
  const { CORTE_IESS_CONOCIDO } = await importar("fuentes-ingreso.ts");
  const { derivarLaConsulta } = await importar("equifax-persistencia.ts");
  const { EQUIFAX_ESTRUCTURA_VERSION } = await importar("equifax-estructura.ts");
  const { leerCrudoDeLaConsulta } = await importar("crudo-equifax-migrado.ts");
  const { ultimaConsultaDeEquifax } = await importar("buro-de-la-institucion.ts");

  cargarEntorno(RAIZ);
  const url = process.env.SUPABASE_URL;
  const cabeceras = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` };
  const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const pedir = async (ruta) => {
    const r = await fetch(`${url}/rest/v1/${ruta}`, { headers: cabeceras });
    const texto = await r.text();
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${texto.slice(0, 400)}`);
    return JSON.parse(texto);
  };
  const paginar = async (tabla, select, filtro = "") => {
    const filas = [];
    for (let despues = null; ; ) {
      const p = await pedir(`${tabla}?select=${select}${filtro}&order=id&limit=1000${despues ? `&id=gt.${despues}` : ""}`);
      filas.push(...p);
      if (p.length < 1000) return filas;
      despues = p.at(-1).id;
    }
  };

  const sinteticas = new Set((await paginar("clients", "id", "&es_sintetico=eq.true")).map((c) => c.id));
  const ultimo = new Map();
  for (const p of await paginar("client_profiles", "id,client_id,created_at,crudo_ruta")) {
    if (sinteticas.has(p.client_id)) continue;
    const a = ultimo.get(p.client_id);
    if (!a || p.created_at > a.created_at) ultimo.set(p.client_id, p);
  }
  const respaldo = path.join(raizPrincipal(RAIZ), "research/proveedor-info-1-raw-2026-10-03");
  const mias = candidatosDelUltimoPerfil(respaldo, ultimo).candidatos.sort((a, b) => a.perfilId.localeCompare(b.perfilId)).filter((_, n) => n % PARTES === parte);

  const lineas = [];
  let sinCrudo = 0;
  const uno = async (c, fila) => {
    const { raw, cedula, capturadoEl } = await leerCrudo(c, url, cabeceras);
    if (!raw || !capturadoEl) return void sinCrudo++;
    const hechos = derivarHechos(raw, { cedula, consulta: c.perfilId, fechaDeLaConsulta: capturadoEl, corteIess: CORTE_IESS_CONOCIDO, persona: { nombre: null, fechaDeNacimiento: null } }, { estricto: true });
    const buro = await ultimaConsultaDeEquifax(db, { id: fila.client_id, cedula }, new Date());
    // Una estructura guardada con otra versión no trae lo que hoy leen las reglas: se rehace en memoria desde su crudo.
    if (buro?.consultaId && buro.estructura.version !== EQUIFAX_ESTRUCTURA_VERSION) {
      const { data, error } = await db.from("consultas_equifax").select("respuesta_cruda, crudo_ruta").eq("id", buro.consultaId).single();
      if (error) throw new Error(error.message);
      buro.estructura = derivarLaConsulta(await leerCrudoDeLaConsulta(db, data), { identificacion: cedula, created_at: buro.consultadoEl, ambiente: "produccion" }).estructura;
    }
    lineas.push(JSON.stringify({
      consultadoEl: fila.created_at, estadoPorFuente: fila.estado_por_fuente, hallazgos: evaluarControlesBloqueo(raw, cedula).hallazgos,
      sinBuro: entradaDeRiesgoDesdeHechos(hechos), buro: buro && { estructura: buro.estructura, consultadoEl: buro.consultadoEl },
      perfil: fila.standard_profile,
      // Con las cuotas de Equifax y a la fecha del crudo, como el análisis: sin ellas, 104 de 419 personas con reporte daban otra salida.
      datos: datosDeCapacidad(fila.standard_profile, buro?.estructura ?? null, new Date(capturadoEl), fila.estado_por_fuente ?? null),
      diferencias: hechos.diferencias.map((d) => d.codigo),
    }));
  };
  for (let i = 0; i < mias.length; i += 25) {
    const lote = mias.slice(i, i + 25);
    const filas = new Map((await pedir(`client_profiles?select=id,client_id,created_at,standard_profile,estado_por_fuente&id=in.(${lote.map((c) => c.perfilId).join(",")})`)).map((f) => [f.id, f]));
    await Promise.all(lote.map((c) => uno(c, filas.get(c.perfilId))));
  }
  fs.writeFileSync(archivoDe(parte), lineas.join("\n"));
  console.log(`Parte ${parte + 1} de ${PARTES}: ${lineas.length} personas, ${sinCrudo} sin crudo.`);
}

// ---------------------------------------------------------------- medir

async function medir(args) {
  const { FICHAS } = await importar("reglas/indice.ts");
  const archivos = Array.from({ length: PARTES }, (_, n) => archivoDe(n));
  if (!archivos.every((a) => fs.existsSync(a))) throw new Error("Falta el depósito de la cartera: correr primero con --depositar.");
  // Menos hilos que procesadores: la computadora se sigue usando mientras mide.
  const hilos = Math.max(1, Math.min(8, Math.floor(os.cpus().length / 2)));
  const partes = await Promise.all(Array.from({ length: hilos }, (_, n) =>
    new Promise((listo, falla) => new Worker(fileURLToPath(import.meta.url), { workerData: { n, hilos, deposito: path.basename(CARPETA), meses: args.meses ? Number(args.meses) : null } }).on("message", listo).on("error", falla))));

  const suma = (campo) => partes.reduce((a, p) => a + p[campo], 0);
  const [medidas, analizables] = [suma("medidas"), suma("analizables")];
  const reglas = {};
  for (const f of FICHAS.filter((x) => x.prueba)) {
    const de = (sentido) => {
      if (!f.prueba[sentido]) return null;
      const r = { cambianDeSalida: 0, mejoran: 0, empeoran: 0, cambianSoloElDetalle: 0 };
      for (const p of partes) for (const k of Object.keys(r)) r[k] += p.reglas[f.id]?.[sentido]?.[k] ?? 0;
      return r;
    };
    reglas[f.id] = { masEstricto: de("masEstricto"), masFlexible: de("masFlexible") };
  }
  const plantillas = {};
  for (const p of partes) for (const [nombre, s] of Object.entries(p.plantillas)) for (const [k, n] of Object.entries(s)) (plantillas[nombre] ??= {})[k] = (plantillas[nombre][k] ?? 0) + n;
  const salida = { medidoEl: new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10), plantilla: "base", mesesDeLaVentana: args.meses ? Number(args.meses) : null, personas: medidas, analizables, plantillas, reglas };
  const salidas = {};
  for (const p of partes) for (const [k, n] of Object.entries(p.salidas)) salidas[k] = (salidas[k] ?? 0) + n;
  console.log(`${medidas} personas, ${analizables} analizables, ${hilos} hilos. Con la Base: ${JSON.stringify(salidas)}`);
  for (const [nombre, s] of Object.entries(plantillas)) console.log(`Pidiendo el crédito de referencia, ${nombre}: ${JSON.stringify(s)}`);
  for (const [id, r] of Object.entries(reglas).sort((a, b) => mayor(b[1]) - mayor(a[1]))) {
    const t = (x) => (x ? `${x.cambianDeSalida} (sube ${x.mejoran}, baja ${x.empeoran}; sólo detalle ${x.cambianSoloElDetalle})` : "—");
    console.log(`${id}: más estricto ${t(r.masEstricto)} · más flexible ${t(r.masFlexible)}`);
  }
  if (args.escribir) fs.writeFileSync(path.join(COMPARTIDO, "reglas/impacto-medido.json"), `${JSON.stringify(salida, null, 1)}\n`);
}
function mayor(r) {
  return Math.max(r.masEstricto?.cambianDeSalida ?? 0, r.masFlexible?.cambianDeSalida ?? 0);
}

async function medirEnUnHilo() {
  const { FICHAS } = await importar("reglas/indice.ts");
  const { configurarEstandar, plantillaCompleta } = await importar("estandar/configurar-estandar.ts");
  const { calcularSalidaBase, ESCALON } = await importar("estandar/salida-base.ts");
  const { conElBuro } = await importar("riesgo/con-el-buro.ts");
  const { PRODUCTO_CONSUMO } = await importar("simulador-credito.ts");
  const { FUENTES } = await importar("calidad-de-la-consulta.ts");
  const estandarCon = (id, cambios) => {
    const r = configurarEstandar({ plantilla: "base", cambios });
    if (!r.ok) throw new Error(`${id}: la prueba no pasa el validador: ${r.errores.join(" ")}`);
    return r.estandar;
  };
  const base = estandarCon("base", {});
  const PLANTILLAS = Object.fromEntries(["base", "conservadora", "optimista"].map((p) => [p, plantillaCompleta(p)]));
  const variantes = FICHAS.filter((f) => f.prueba).flatMap((f) => ["masEstricto", "masFlexible"].filter((s) => f.prueba[s]).map((s) => ({ id: f.id, sentido: s, escenario: f.prueba.escenario ?? "referencia", ...f.prueba[s], estandar: estandarCon(f.id, f.prueba[s].cambios ?? {}) })));

  let personas = Array.from({ length: PARTES }, (_, n) => fs.readFileSync(archivoDe(n), "utf8").split("\n").filter(Boolean)).flat();
  const { n, hilos, meses } = workerData;
  if (meses) {
    const fecha = (l) => /"consultadoEl":"([^"]+)"/.exec(l)[1];
    const hasta = new Date(personas.map(fecha).sort().at(-1));
    const desde = new Date(hasta);
    desde.setUTCMonth(desde.getUTCMonth() - meses);
    personas = personas.filter((l) => new Date(fecha(l)) > desde);
  }
  personas = personas.filter((_, i) => i % hilos === n);

  // Con una solicitud se enciende la Aprobación Directa: sin eso no se vería a cuántas llega cada una de sus reglas.
  const ESCENARIOS = {
    referencia: { ...base.capacidad.creditoDeReferencia, pedida: false },
    solicitud: { ...base.capacidad.creditoDeReferencia, pedida: true },
    monto_grande: { monto: 20000, plazoMeses: 60, pedida: false },
  };
  const comoSiContestaran = (estados, nivel) =>
    Object.fromEntries(Object.entries(estados ?? {}).map(([f, e]) => [f, FUENTES[f]?.nivel === nivel && e !== "ok" ? "ok_vacio" : e]));
  const conLaVariante = (p, v) => ({
    ...p,
    hallazgos: v.sinElHallazgo ? p.hallazgos.filter((h) => !v.sinElHallazgo.split("|").includes(h.code)) : p.hallazgos,
    estadoPorFuente: v.comoSiContestaran ? { ...Object.fromEntries(Object.keys(FUENTES).map((f) => [f, "ok_vacio"])), ...comoSiContestaran(p.estadoPorFuente, v.comoSiContestaran === "obligatorias" ? "obligatoria" : "secundaria_de_peso") } : p.estadoPorFuente,
  });
  const correr = (p, estandar, escenario) => {
    const ref = ESCENARIOS[escenario];
    return calcularSalidaBase({
      estandar, hallazgos: p.hallazgos, estadoPorFuente: p.estadoPorFuente, diasDeLaConsulta: 0, riesgo: conElBuro(p.sinBuro, p.buro, estandar),
      capacidad: { perfil: p.perfil, datos: p.datos, estructuraEquifax: p.buro?.estructura ?? null, condiciones: { monto: ref.monto, plazoMeses: ref.plazoMeses, tasaNominalAnualPorcentaje: PRODUCTO_CONSUMO.tasaNominalMaximaPorcentaje } },
      esCreditoDeReferencia: !ref.pedida, aprobacionDirectaEncendida: ref.pedida, diferenciasEntreFuentes: p.diferencias,
    });
  };
  // Lo que acompaña a la salida: el nivel de riesgo, el rango del score, los requisitos, la oferta y hasta dónde puede moverla la IA.
  const detalle = (s) => JSON.stringify([s.riesgo.nivel, s.bandaDelScore, s.requisitos.map((r) => [r.codigo, r.momento]), s.oferta, s.margen]);
  const r = { medidas: 0, analizables: 0, salidas: {}, plantillas: { base: {}, conservadora: {}, optimista: {} }, reglas: {} };
  for (const linea of personas) {
    const p = JSON.parse(linea);
    r.medidas++;
    const deBase = Object.fromEntries(Object.keys(ESCENARIOS).map((k) => [k, correr(p, base, k)]));
    const analizable = deBase.referencia.salida !== null;
    if (analizable) r.analizables++;
    if (analizable) r.salidas[deBase.referencia.salida] = (r.salidas[deBase.referencia.salida] ?? 0) + 1;
    // Las tres plantillas, con el crédito de referencia pedido: es lo que compara la pantalla Modelo de riesgo.
    if (analizable) for (const [nombre, e] of Object.entries(PLANTILLAS)) { const { salida } = correr(p, e, "solicitud"); r.plantillas[nombre][salida] = (r.plantillas[nombre][salida] ?? 0) + 1; }
    for (const v of variantes) {
      // A quien le falta una fuente obligatoria no tiene salida: sólo la cambia la regla de las fuentes obligatorias.
      if (!analizable && v.comoSiContestaran !== "obligatorias") continue;
      const s0 = deBase[v.escenario];
      const d0 = detalle(s0);
      const s = correr(conLaVariante(p, v), v.estandar, v.escenario);
      const c = ((r.reglas[v.id] ??= {})[v.sentido] ??= { cambianDeSalida: 0, mejoran: 0, empeoran: 0, cambianSoloElDetalle: 0 });
      if (s.salida !== s0.salida) {
        c.cambianDeSalida++;
        if (s0.salida === null) continue;
        if (ESCALON[s.salida] > ESCALON[s0.salida]) c.mejoran++;
        if (ESCALON[s.salida] < ESCALON[s0.salida]) c.empeoran++;
      } else if (detalle(s) !== d0) c.cambianSoloElDetalle++;
    }
  }
  parentPort.postMessage(r);
}
