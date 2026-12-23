// La medición en seco de la tarjeta Diners sin buró (capacidad-v8 y estructura-v37).
//
// Hoy la deuda de Diners, sin Equifax, entra a la capacidad de pago dentro del saldo de bancos con el factor por tramo de
// saldo (2,5% a 6,5%). La decisión del negocio del 2026-12-08 (opción A de docs/propuesta-adicional-del-dependiente.md,
// 11.4) la cuenta como una tarjeta: el 9% del saldo. El perfil guardado no separa Diners (estructura-v37 sí), así que la
// medición rearma el grupo `comportamientoBancario` desde el crudo de cada persona, igual que recalcular-grupos.mjs, y mide
// su capacidad dos veces: con el perfil guardado, sin la parte de Diners, y con el rearmado. Desde capacidad-v9 las dos se
// miden con la escalera del ingreso (plantilla Base); la medición del 2026-12-09, con capacidad-v7 y v8, está en el PR #243.
//
// Por cada persona real (sin las sintéticas de Aval), con su ÚLTIMO perfil, SIN buró (el escenario de la evaluación Básico
// y Pro; con una consulta vigente de Equifax la cuota sale de Equifax y este cambio no se aplica):
//   1. cuántas tienen deuda de Diners y de qué tamaño;
//   2. cuántas cambian de veredicto contra la capacidad de hoy, con las transiciones, y cuánto sube la cuota estimada;
//   3. cuántas de las que cambian ya tienen una consulta vigente de Equifax (a esas el cambio no les llega).
// El crédito es el de la solicitud más reciente de la persona que trae monto, plazo, tasa e Ingreso declarado y, para todos
// los demás, el de referencia del estándar (USD 5.000 a 36 meses) con la Tasa máxima del producto, como medir-escalera.mjs.
//
// Un perfil cuyo crudo no reproduce los totales guardados (bancos y Diners) no se mide: se cuenta aparte.
//
// SOLO LEE. No llama a Proveedor_Info_1, a Equifax ni al modelo, y no escribe en la base. El crudo se lee de la carpeta local
// de research/ y, para lo que no tiene, del depósito. Por consola sólo conteos: ningún dato de una persona.
//
// Uso: node scripts/medir-diners-sin-buro.mjs [--limite=N] [--carpeta=research/proveedor-info-1-raw-2026-09-25]
//
// AVISO: este archivo no pasa por lint ni build. Después de tocarlo, correrlo con --limite=50 antes de confiar en los números.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cargarEntorno, raizPrincipal } from "./_comun/entorno.mjs";
import { candidatosDelUltimoPerfil, leerCrudo } from "./_comun/crudo-del-ultimo-perfil.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIMITE = Number(process.argv.find((a) => a.startsWith("--limite="))?.slice(9) ?? Infinity);
const CARPETA = path.resolve(raizPrincipal(RAIZ), process.argv.find((a) => a.startsWith("--carpeta="))?.slice(10) ?? "research/proveedor-info-1-raw-2026-09-25");
const modulo = (archivo) => import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared", archivo)).href);
const { buildStandardProfile } = await modulo("process.ts");
const { datosDeCapacidad, CAPACIDAD_VERSION } = await modulo("capacidad-de-pago.ts");
const { capacidadVigente } = await modulo("capacidad-vigente.ts");
const { plantillaCompleta } = await modulo("estandar/configurar-estandar.ts");
const ESTANDAR = plantillaCompleta("base");
const { PRODUCTO_CONSUMO, simularCredito } = await modulo("simulador-credito.ts");

cargarEntorno(RAIZ);
const U = process.env.SUPABASE_URL;
const K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: K, Authorization: `Bearer ${K}` };
async function pedir(ruta) {
  const r = await fetch(`${U}/rest/v1/${ruta}`, { headers: H });
  const texto = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${texto.slice(0, 400)}`);
  return JSON.parse(texto);
}
// PostgREST corta en 1.000: se pagina por id.
async function todas(tabla, select, filtro = "", clave = "id") {
  const filas = [];
  let despues = null;
  for (;;) {
    const p = await pedir(`${tabla}?select=${select}${filtro}&order=${clave}&limit=1000${despues ? `&${clave}=gt.${despues}` : ""}`);
    filas.push(...p);
    if (p.length < 1000) return filas;
    despues = p.at(-1)[clave];
  }
}

const miles = (n) => Math.round(n).toLocaleString("es-EC");
const pct = (a, b) => (b === 0 ? "0%" : `${Math.round((a / b) * 1000) / 10}%`.replace(".", ","));
const percentil = (v, p) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const suma = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n; };

// El reloj de la consulta: process.ts mide contra hoy, y el perfil rearmado tiene que ser el de aquel día.
function armarEnFecha(instante, fn) {
  const DateReal = globalThis.Date;
  const fijo = new DateReal(instante).getTime();
  class DateFijo extends DateReal {
    constructor(...args) { super(...(args.length ? args : [fijo])); }
    static now() { return fijo; }
  }
  globalThis.Date = DateFijo;
  try { return fn(); } finally { globalThis.Date = DateReal; }
}
const mesMenos = (m) => { const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 2; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };

// ---- las personas y su último perfil ----
const sinteticas = new Set((await todas("clients", "id", "&es_sintetico=eq.true")).map((c) => c.id));
const ultimoPorCliente = new Map();
for (const p of await todas("client_profiles", "id,client_id,created_at,crudo_ruta")) {
  if (sinteticas.has(p.client_id)) continue;
  const a = ultimoPorCliente.get(p.client_id);
  if (!a || p.created_at > a.created_at) ultimoPorCliente.set(p.client_id, p);
}
const clientePorPerfil = new Map([...ultimoPorCliente].map(([clienteId, p]) => [p.id, clienteId]));
// La solicitud más reciente de cada persona con Ingreso declarado y condiciones (para medir con lo que pidió).
const solicitudPorPersona = new Map();
for (const s of await todas("solicitudes", "id,identificacion,client_id,creada_el,monto,plazo_meses,tasa_nominal_anual,ingreso_declarado", "&ingreso_declarado=not.is.null&client_id=not.is.null&monto=not.is.null")) {
  if (!String(s.identificacion ?? "").startsWith("00")) {
    const a = solicitudPorPersona.get(s.client_id);
    if (!a || s.creada_el > a.creada_el) solicitudPorPersona.set(s.client_id, s);
  }
}
// Quién tiene hoy una consulta vigente de Equifax (el resumen guarda de cuál salieron las marcas de Monitoreo, 132).
const conBuroVigente = new Set((await todas("resumen_por_persona", "client_id,consulta_buro_id", "&consulta_buro_id=not.is.null", "client_id")).map((r) => r.client_id));

if (!fs.existsSync(CARPETA)) console.log(`(No está la carpeta ${path.basename(CARPETA)}: se lee sólo del depósito.)`);
const { candidatos: todos, cuenta: deDonde } = candidatosDelUltimoPerfil(fs.existsSync(CARPETA) ? CARPETA : fs.mkdtempSync(path.join(process.env.TEMP ?? ".", "vacia-")), ultimoPorCliente);
const candidatos = todos.slice(0, LIMITE);
console.log(`Personas reales: ${miles(ultimoPorCliente.size)}; con crudo del último perfil: ${miles(todos.length)} (carpeta ${miles(deDonde.enLaCarpeta)}, depósito ${miles(deDonde.delDeposito)}, sin crudo ${miles(deDonde.sinCrudo)}); medidas: ${miles(candidatos.length)}. Capacidad nueva: ${CAPACIDAD_VERSION}.`);

const REFERENCIA = { monto: 5000, plazoMeses: 36, tasaNominalAnualPorcentaje: PRODUCTO_CONSUMO.tasaNominalMaximaPorcentaje };
const TOTALES = ["numeroOperacionesBuroCredito", "saldoTotalVigente", "deudaEnAtraso", "saldoEnMoraBuroCredito"];

let medidas = 0;
let noReproducen = 0;
let sinCrudoLegible = 0;
let conDiners = 0;
let conDinersYBuro = 0;
let soloDiners = 0;
const veredictos = {};
const transiciones = {};
const cambianConBuro = { cambian: 0 };
const saldosDiners = [];
const cuotaAntes = [];
const cuotaDespues = [];
const subeDeLaObligacion = [];
let cambian = 0;

for (let i = 0; i < candidatos.length; i += 50) {
  const lote = candidatos.slice(i, i + 50);
  const perfiles = await pedir(`client_profiles?select=id,client_id,created_at,standard_profile,estado_por_fuente&id=in.(${lote.map((c) => c.perfilId).join(",")})`);
  const porId = new Map(perfiles.map((f) => [f.id, f]));
  for (const candidato of lote) {
    const fila = porId.get(candidato.perfilId);
    const guardado = fila?.standard_profile;
    if (!guardado) continue;
    let crudo;
    try { crudo = await leerCrudo(candidato, U, H); } catch { sinCrudoLegible++; continue; }
    if (crudo.perfilId !== candidato.perfilId) { noReproducen++; continue; }
    const f = guardado.fuentesIngreso;
    const corte = f?.corteIessUsado ? (f.corteDesactualizado ? mesMenos(f.corteIessUsado) : f.corteIessUsado) : undefined;
    const nuevo = armarEnFecha(crudo.capturadoEl, () => buildStandardProfile(crudo.raw, crudo.cedula, corte).profile);
    // El crudo tiene que reproducir los totales que el perfil guardado ya trae: si no, la parte de Diners no es de este perfil.
    const bg = guardado.comportamientoBancario ?? {};
    const bn = nuevo.comportamientoBancario ?? {};
    if (TOTALES.some((c) => (bg[c] ?? null) !== (bn[c] ?? null)) || typeof bn.deudaEnDiners !== "number") { noReproducen++; continue; }

    const conLaParteDeDiners = { ...guardado, comportamientoBancario: { ...bg, deudaEnDiners: bn.deudaEnDiners } };
    const sol = solicitudPorPersona.get(fila.client_id);
    const condiciones = sol ? { monto: Number(sol.monto), plazoMeses: sol.plazo_meses, tasaNominalAnualPorcentaje: Number(sol.tasa_nominal_anual) } : REFERENCIA;
    const declarado = sol && sol.ingreso_declarado !== null ? Number(sol.ingreso_declarado) : null;
    const cuota = simularCredito(condiciones);
    if (!cuota.ok) continue;
    const hoyDelPerfil = new Date(fila.created_at);
    const medir = (perfil) => {
      const datos = datosDeCapacidad(perfil, null, hoyDelPerfil, fila.estado_por_fuente ?? null);
      return { datos, c: capacidadVigente({ perfil, datos, condiciones, ingresoDeclarado: declarado, estandar: ESTANDAR }) };
    };
    // «Antes» es el perfil guardado, que no separa Diners: todo su saldo de bancos va con el factor por tramo.
    const antes = medir({ ...guardado, comportamientoBancario: { ...bg, deudaEnDiners: null } });
    const despues = medir(conLaParteDeDiners);
    medidas++;
    suma(veredictos, antes.c.veredicto);

    if (bn.deudaEnDiners > 0) {
      conDiners++;
      const buro = conBuroVigente.has(fila.client_id);
      if (buro) conDinersYBuro++;
      saldosDiners.push(bn.deudaEnDiners);
      if (Math.abs(bn.deudaEnDiners - ((bn.saldoTotalVigente ?? 0) + (bn.deudaEnAtraso ?? 0))) < 0.005) soloDiners++;
      const total = (d) => d.datos.obligaciones.reduce((s, o) => s + (o.montoMensual ?? 0), 0);
      const dif = Math.round((total(despues) - total(antes)) * 100) / 100;
      subeDeLaObligacion.push(dif);
      const cuotaDiners = despues.datos.obligaciones.find((o) => o.concepto.startsWith("Tarjeta Diners"))?.montoMensual;
      if (cuotaDiners !== undefined) { cuotaDespues.push(cuotaDiners); cuotaAntes.push(cuotaDiners - dif); }
      if (antes.c.veredicto !== despues.c.veredicto) {
        cambian++;
        suma(transiciones, `${antes.c.veredicto} -> ${despues.c.veredicto}`);
        if (buro) cambianConBuro.cambian++;
      }
    }
  }
  process.stdout.write(`\r${miles(Math.min(i + 50, candidatos.length))} de ${miles(candidatos.length)}`);
}
console.log("\n");
console.log(`Medidas (el crudo reproduce los totales de bancos): ${miles(medidas)}; no reproducen: ${miles(noReproducen)}; crudo ilegible: ${miles(sinCrudoLegible)}.`);
console.log(`Veredictos de hoy (${miles(medidas)}): ${Object.entries(veredictos).map(([k, v]) => `${k} ${miles(v)}`).join(", ")}.`);
console.log(`\nCon deuda de Diners: ${miles(conDiners)} de ${miles(medidas)} (${pct(conDiners, medidas)}); con una consulta vigente de Equifax, a las que el cambio no llega: ${miles(conDinersYBuro)}.`);
console.log(`  Diners es toda su deuda de bancos: ${miles(soloDiners)}.`);
console.log(`  Saldo de Diners: p25 ${miles(percentil(saldosDiners, 0.25) ?? 0)}, mediana ${miles(percentil(saldosDiners, 0.5) ?? 0)}, p75 ${miles(percentil(saldosDiners, 0.75) ?? 0)}, máximo ${miles(percentil(saldosDiners, 1) ?? 0)}.`);
console.log(`  Cuota estimada de Diners por mes: antes (factor por tramo) mediana ${miles(percentil(cuotaAntes, 0.5) ?? 0)}, ahora (9%) mediana ${miles(percentil(cuotaDespues, 0.5) ?? 0)}; sube en la mediana ${miles(percentil(subeDeLaObligacion, 0.5) ?? 0)} por mes (p25 ${miles(percentil(subeDeLaObligacion, 0.25) ?? 0)}, p75 ${miles(percentil(subeDeLaObligacion, 0.75) ?? 0)}).`);
console.log(`\nCambian de veredicto: ${miles(cambian)} de ${miles(conDiners)} con deuda de Diners (${pct(cambian, conDiners)}) y de ${miles(medidas)} medidas (${pct(cambian, medidas)}); de ellas con consulta vigente de Equifax: ${miles(cambianConBuro.cambian)}.`);
for (const [t, n] of Object.entries(transiciones).sort((a, b) => b[1] - a[1])) console.log(`  ${t}: ${miles(n)}`);
