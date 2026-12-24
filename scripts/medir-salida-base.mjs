// El seco de la salida base del estándar (paso 3 de docs/plan-marco-v37.md; docs/estandar-de-la-institucion.md, 7.1, etapas 1 y 2).
//
// Por persona real (sin las sintéticas), con su último perfil guardado y su crudo, el reloj en la fecha de su consulta y
// con el crédito de referencia del estándar (USD 5.000 a 36 meses con la Tasa máxima), calcula la salida base con las tres plantillas:
//   1. cuántas personas quedan en cada salida, por qué, en qué celda y con qué requisitos;
//   2. la recomendación que dio el modelo contra la salida base, y las casillas que importan (7.2);
//   3. a cuántas llegaría la Aprobación Directa si se encendiera, y qué criterio quita más;
//   4. los casos de oro reales contra lo que fijó el negocio, con lo que la IA puede mover;
//   5. las condiciones de 7.3. Sale con 1 si no se cumple una de las duras: un bloqueo que no niega, una Aprobación Directa a quien hoy es
//      negar, un Aprobado con Requisitos sin requisito o un Cambio de Condiciones sin oferta.
//
// `--con-buro`: el riesgo mira también la última consulta ya guardada de Equifax (no se paga nada). Es lo que correría en producción.
// SOLO LEE. No llama a Proveedor_Info_1, a Equifax ni al modelo, y no escribe en la base. Por consola, conteos y referencias c-xxxxxxxx.
//
// Uso: node scripts/medir-salida-base.mjs [--carpeta=research/...] [--limite=N] [--solo-analizadas] [--con-buro] [--veces=1] [--salida=archivo.json]
// `--veces`: prueba otro valor de `margenSinSustentoHastaVecesLoVerificado` (hasta cuántas veces lo verificado puede pagar al día).
// `--salida`: la salida base de cada persona con cada plantilla, por su referencia. Va a research/ o a una carpeta temporal, nunca a git.
//
// AVISO: este archivo no pasa por lint ni build. Después de tocarlo, correrlo con --limite=20 antes de confiar en los números.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { candidatosDelUltimoPerfil, leerCrudo } from "./_comun/crudo-del-ultimo-perfil.mjs";
import { cargarEntorno, raizPrincipal } from "./_comun/entorno.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, ...v] = a.replace(/^--/, "").split("=");
  return [k, v.length ? v.join("=") : true];
}));
const CARPETA = path.resolve(raizPrincipal(RAIZ), typeof args.carpeta === "string" ? args.carpeta : "research/proveedor-info-1-raw-2026-10-03");
const LIMITE = args.limite ? Number(args.limite) : Infinity;
const importar = (ruta) => import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared", ruta)).href);

const { derivarHechos } = await importar("hechos/indice.ts");
const { entradaDeRiesgoDesdeHechos } = await importar("riesgo/entrada.ts");
const { conElBuro } = await importar("riesgo/con-el-buro.ts");
const { configurarEstandar } = await importar("estandar/configurar-estandar.ts");
const { calcularSalidaBase, ESCALON } = await importar("estandar/salida-base.ts");
const { veredictosParaElModelo, salidasPosibles } = await importar("veredictos-del-modelo-v37.ts");
// llm-scoring.ts lee la clave del modelo al importarse: acá no hay ninguna, así que esto no puede llamarlo.
globalThis.Deno = { env: { get: () => undefined } };
const { armarPedidoV37, interpretarV37 } = await importar("analisis-v37.ts");
const { armarPedidoScoring } = await importar("llm-scoring.ts");
const { derivarLecturas } = await importar("hechos/senales/lecturas.ts");
const { derivarLaConsulta } = await importar("equifax-persistencia.ts");
const { leerCrudoDeLaConsulta } = await importar("crudo-equifax-migrado.ts");
const { ultimaConsultaDeEquifax } = await importar("buro-de-la-institucion.ts");
const { SALIDAS } = await importar("estandar/estandar.ts");
const { CORTE_IESS_CONOCIDO } = await importar("fuentes-ingreso.ts");
const { evaluarControlesBloqueo } = await importar("controles-bloqueo.ts");
const { datosDeCapacidad } = await importar("capacidad-de-pago.ts");
const { PRODUCTO_CONSUMO } = await importar("simulador-credito.ts");

const PLANTILLAS = ["base", "conservadora", "optimista"];
const ESTANDARES = Object.fromEntries(PLANTILLAS.map((plantilla) => {
  const r = configurarEstandar({ plantilla, cambios: args.veces ? { ingreso: { margenSinSustentoHastaVecesLoVerificado: Number(args.veces) } } : {} });
  if (!r.ok) throw new Error(r.errores.join("\n"));
  return [plantilla, r.estandar];
}));
const suma = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n; };
const pct = (a, b) => (b === 0 ? "0%" : `${Math.round((a / b) * 1000) / 10}%`.replace(".", ","));
const lista = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(" · ") || "ninguna";

cargarEntorno(RAIZ);
const cabeceras = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` };
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const AHORA = new Date();
async function pedir(ruta) {
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${ruta}`, { headers: cabeceras });
  const texto = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${texto.slice(0, 400)}`);
  return JSON.parse(texto);
}
// PostgREST corta en 1.000: se pagina.
async function paginar(tabla, select, orden, filtro = "") {
  const filas = [];
  for (let despues = null; ; ) {
    const p = await pedir(`${tabla}?select=${select}${filtro}&order=${orden}&limit=1000${despues ? `&${orden}=gt.${despues}` : ""}`);
    filas.push(...p);
    if (p.length < 1000) return filas;
    despues = p.at(-1)[orden];
  }
}

const sinteticas = new Set((await paginar("clients", "id", "id", "&es_sintetico=eq.true")).map((c) => c.id));
const ultimo = new Map();
for (const p of await paginar("client_profiles", "id,client_id,created_at,crudo_ruta", "id")) {
  if (sinteticas.has(p.client_id)) continue;
  const a = ultimo.get(p.client_id);
  if (!a || p.created_at > a.created_at) ultimo.set(p.client_id, p);
}
const recomendacionDe = new Map((await paginar("resumen_por_persona", "client_id,recomendacion", "client_id", "&es_sintetico=eq.false")).map((r) => [r.client_id, r.recomendacion ?? null]));
const personaDelPerfil = new Map([...ultimo.values()].map((p) => [p.id, p.client_id]));
const { candidatos: todos, cuenta } = candidatosDelUltimoPerfil(CARPETA, ultimo);
console.log(`Personas reales: ${ultimo.size}; sin crudo ${cuenta.sinCrudo}.`);
const candidatos = todos.filter((c) => !args["solo-analizadas"] || recomendacionDe.get(personaDelPerfil.get(c.perfilId))).slice(0, LIMITE);

const casosDeOro = new Map();
const deLosCasos = path.join(RAIZ, "scripts/banco-de-casos-de-oro/casos");
for (const a of fs.readdirSync(deLosCasos).filter((x) => /^c-[0-9a-f]{8}\.json$/.test(x))) {
  const c = JSON.parse(fs.readFileSync(path.join(deLosCasos, a), "utf8"));
  casosDeOro.set(c.id, c);
}

const T = Object.fromEntries(PLANTILLAS.map((p) => [p, {
  salidas: {}, completas: 0, salidasCompletas: {}, motivos: {}, celdas: {}, requisitos: {}, capacidad: {}, cruce: {}, depende: 0, directa: 0, quita: {}, unicoQueQuita: {}, sube: {}, paga: {}, montoDeLaOferta: [], plazoAlMaximo: 0,
}]));
const oro = [];
const porPersona = {};
const paraMirar = [];
const pesoDeLosVeredictos = [];
const fallos = [];
let sinCrudo = 0;
let medidas = 0;
let conReporte = 0;

// El pedido de la v37 armado entero, y las seis salidas como si las contestara el modelo: ninguna combinación pasa del margen ni sale
// sin lo que le toca (requisito u oferta). No llama al modelo.
const pesoDelPedido = { v36: [], v37: [] };
function probarElPedido({ cita, plantilla, s, v, perfil, hechos, hallazgos, buro, capturadoEl }) {
  const control = { bloqueado: hallazgos.some((h) => h.bloqueante), hallazgos };
  const ahora = new Date(capturadoEl);
  const largo = (x) => x.system[0].text.length + x.messages[0].content.length;
  const pedido = armarPedidoV37({ perfil, controlBloqueo: control, lecturas: derivarLecturas(hechos, { fechaDelAnalisis: capturadoEl }), buro, ahora, veredictos: v });
  if (plantilla === "base") {
    pesoDelPedido.v37.push(largo(pedido));
    pesoDelPedido.v36.push(largo(armarPedidoScoring(perfil, control, new Set(), undefined, buro, ahora)));
  }
  const mensaje = JSON.parse(pedido.messages[0].content);
  const puede = salidasPosibles(s);
  if (!puede.includes(s.salida)) fallos.push(`${cita}: la salida base no está entre las que puede contestar (${plantilla})`);
  if (control.bloqueado && puede.length !== 1) fallos.push(`${cita}: con un bloqueo la IA puede mover (${plantilla})`);
  for (const salida of SALIDAS) {
    const movimiento = { motivo: "prueba", dato: "salidaBase.salida", atenuante: s.margen.citaUnAtenuanteDe[0] ?? "ninguno", requisito: "sustento_de_ingreso" };
    const texto = JSON.stringify({ salida, movimiento, score: 999, reasoning: "x" });
    const r = interpretarV37({ content: [{ type: "text", text: texto }] }, "prueba", s, ESTANDARES[plantilla], mensaje);
    if (r.salida !== (puede.includes(salida) ? salida : s.salida)) fallos.push(`${cita}: contesta ${salida} y queda ${r.salida} (${plantilla}, base ${s.salida})`);
    if (r.score < s.bandaDelScore[0] || r.score > s.bandaDelScore[1]) fallos.push(`${cita}: score fuera de la banda (${plantilla})`);
    if (r.salida === "cambio_de_condiciones" && !r.oferta) fallos.push(`${cita}: la IA llega a Cambio de Condiciones sin oferta (${plantilla})`);
    if (r.salida === "condicionado" && r.requisitos.length === 0) fallos.push(`${cita}: la IA llega a Aprobado con Requisitos sin requisito (${plantilla})`);
  }
}

async function medir(c, fila) {
  const crudo = await leerCrudo(c, process.env.SUPABASE_URL, cabeceras);
  if (!crudo.raw || !crudo.capturadoEl) { sinCrudo++; return; }
  const { raw, cedula, capturadoEl } = crudo;
  const cita = `c-${fila.client_id.slice(0, 8)}`;
  const hechos = derivarHechos(raw, { cedula, consulta: c.perfilId, fechaDeLaConsulta: capturadoEl, corteIess: CORTE_IESS_CONOCIDO, persona: { nombre: null, fechaDeNacimiento: null } }, { estricto: true });
  const sinBuro = entradaDeRiesgoDesdeHechos(hechos);
  const { hallazgos } = evaluarControlesBloqueo(raw, cedula);
  const perfil = fila.standard_profile;
  const hoy = recomendacionDe.get(fila.client_id) ?? "sin_analisis";
  const buro = args["con-buro"] ? await ultimaConsultaDeEquifax(db, { id: fila.client_id, cedula }, AHORA) : null;
  if (buro) conReporte++;
  // Las estructuras guardadas antes de equifax-estructura-v4 no traen las operaciones: se rehacen en memoria desde el crudo.
  if (buro?.consultaId && buro.estructura.operacionesParaElRiesgo === undefined) {
    const { data, error } = await db.from("consultas_equifax").select("respuesta_cruda, crudo_ruta").eq("id", buro.consultaId).single();
    if (error) throw new Error(error.message);
    buro.estructura = derivarLaConsulta(await leerCrudoDeLaConsulta(db, data), { identificacion: cedula, created_at: buro.consultadoEl, ambiente: "produccion" }).estructura;
  }
  // Con el reporte, la capacidad usa las cuotas de Equifax, como el análisis. Hasta el 2026-12-24 sólo las leía el riesgo, y la salida medida no
  // coincidía con la del pedido en 8 de 17 personas con reporte.
  const estructuraEquifax = buro?.estructura ?? null;
  const datos = datosDeCapacidad(perfil, estructuraEquifax, new Date(capturadoEl), fila.estado_por_fuente ?? null);
  const r = {};
  for (const p of PLANTILLAS) {
    const ref = ESTANDARES[p].capacidad.creditoDeReferencia;
    const riesgo = conElBuro(sinBuro, buro, ESTANDARES[p]);
    const s = calcularSalidaBase({
      estandar: ESTANDARES[p], hallazgos, estadoPorFuente: fila.estado_por_fuente, diasDeLaConsulta: 0, riesgo,
      capacidad: { perfil, datos, estructuraEquifax, condiciones: { monto: ref.monto, plazoMeses: ref.plazoMeses, tasaNominalAnualPorcentaje: PRODUCTO_CONSUMO.tasaNominalMaximaPorcentaje } },
      esCreditoDeReferencia: true, diferenciasEntreFuentes: hechos.diferencias.map((d) => d.codigo),
    });
    r[p] = s;
    // Lo que leería la IA en la v37: sólo códigos y cifras. Una mayúscula, un espacio o diez dígitos serían un nombre o una identificación.
    const v = veredictosParaElModelo({
      salidaBase: s, condiciones: { monto: ref.monto, plazoMeses: ref.plazoMeses, tasaNominalAnualPorcentaje: PRODUCTO_CONSUMO.tasaNominalMaximaPorcentaje },
      esCreditoDeReferencia: true, cuotasEstimadas: datos.obligaciones.filter((o) => o.estimada).reduce((a, o) => a + o.montoMensual, 0),
    });
    if ((v === null) !== (s.salida === null)) fallos.push(`${cita}: veredictos sin salida, o al revés (${p})`);
    if (v && p === "base") pesoDeLosVeredictos.push(JSON.stringify(v).length);
    JSON.stringify(v, (k, x) => {
      if (typeof x === "string" && !/^(?:[a-z0-9_:]+|\d{4}-\d{2})$/.test(x) || /\d{10,}/.test(String(typeof x === "object" ? "" : x)) && typeof x === "string") fallos.push(`${cita}: un texto que no es un código en ${k} (${p})`);
      if (typeof x === "number" && !Number.isFinite(x)) fallos.push(`${cita}: un número que no es finito en ${k} (${p})`);
      return x;
    });
    if (v) probarElPedido({ cita, plantilla: p, s, v, perfil, hechos, hallazgos, buro, capturadoEl });
    const t = T[p];
    const salida = s.salida ?? "no_se_analiza";
    suma(t.salidas, salida);
    suma(t.motivos, `${salida}: ${s.motivo}`);
    suma(t.cruce[hoy] ??= {}, salida);
    if (s.salida !== null) {
      suma(t.celdas, s.celda);
      suma(t.capacidad, s.capacidadParaLaMatriz);
      if (s.dependeDeCuotasEstimadas) t.depende++;
      if (s.yaPagaMasQueLoVerificado) suma(t.paga, salida);
      for (const q of s.requisitos) suma(t.requisitos, q.codigo);
      if (s.margen.subeHasta) suma(t.sube, `${salida} -> ${s.margen.subeHasta}`);
      if (salida === "cambio_de_condiciones" && s.oferta) {
        t.montoDeLaOferta.push(s.oferta.monto);
        if (s.oferta.plazoMeses > ref.plazoMeses) t.plazoAlMaximo++;
      }
      // Con el crédito de referencia no hay Aprobación Directa: se cuenta a quién sólo le falta la solicitud.
      const faltan = s.aprobacionDirecta.criterios.filter((x) => !x.cumple && x.codigo !== "hay_una_solicitud").map((x) => x.codigo);
      if (s.salida === "aprobar" && ESTANDARES[p].aprobacionDirecta.habilitada) {
        if (faltan.length === 0) {
          t.directa++;
          if (hoy === "negar") fallos.push(`${cita}: hoy negar y cumple la Aprobación Directa (${p})`);
        }
        for (const f of faltan) suma(t.quita, f);
        if (faltan.length === 1) suma(t.unicoQueQuita, faltan[0]);
      }
      if (hallazgos.some((h) => h.bloqueante) && s.salida !== "negar") fallos.push(`${cita}: con un bloqueo y salida ${s.salida} (${p})`);
      if (s.salida === "condicionado" && s.requisitos.length === 0) fallos.push(`${cita}: Aprobado con Requisitos sin requisito (${p}, ${s.motivo})`);
      if (s.salida === "cambio_de_condiciones" && !s.oferta) fallos.push(`${cita}: Cambio de Condiciones sin oferta (${p}, ${s.motivo})`);
    }
    if (args.salida) (porPersona[cita] ??= { hoy })[p] = { salida, motivo: s.motivo, celda: s.celda, capacidad: s.capacidadParaLaMatriz, riesgo: s.riesgo.nivel, porQueElRiesgo: s.riesgo.motivos.map((m) => `${m.codigo}:${m.nivel}`), deHoy: s.riesgo.motivos.filter((m) => m.vigente).map((m) => m.codigo), atenuantesDelDeteriorado: s.riesgo.atenuantesDelDeteriorado?.filter((a) => a.estado === "se_cumple").map((a) => a.id + (a.alcanzaSolo ? "" : " (no alcanza)")) ?? null, demandas: riesgo.demandasDeCobro?.map((d) => d.anio) ?? null, conBuro: riesgo.conBuro, score: s.bandaDelScore, requisitos: s.requisitos.map((q) => q.codigo), oferta: s.oferta, sube: s.margen.subeHasta, baja: s.margen.bajaHasta, pagaDeMas: s.yaPagaMasQueLoVerificado };
  }
  medidas++;
  const b = r.base;
  const porQue = `${b.salida} (${b.motivo}; riesgo ${b.riesgo.nivel}, ${b.capacidadParaLaMatriz}, ${b.celda})`;
  if ((hoy === "negar" && b.salida && ESCALON[b.salida] >= 2) || (hoy === "aprobar" && b.salida && ESCALON[b.salida] <= 1)) paraMirar.push(`${cita}: hoy ${hoy}, base ${porQue}`);
  const caso = casosDeOro.get(cita);
  if (caso) oro.push({ cita, espera: caso.salida_version_mayor, r });
}

// De a 25: el perfil entero de la base y el crudo de cada uno (la carpeta o el depósito). Tres tandas a la vez: con una tardaba cuatro minutos.
const tandas = Array.from({ length: Math.ceil(candidatos.length / 25) }, (_, i) => candidatos.slice(i * 25, (i + 1) * 25));
async function medirTandas() {
  for (let lote; (lote = tandas.shift());) {
    const filas = new Map((await pedir(`client_profiles?select=id,client_id,created_at,standard_profile,estado_por_fuente&id=in.(${lote.map((c) => c.perfilId).join(",")})`)).map((f) => [f.id, f]));
    await Promise.all(lote.map((c) => medir(c, filas.get(c.perfilId))));
  }
}
await Promise.all([1, 2, 3].map(medirTandas));
if (args.salida) fs.writeFileSync(path.resolve(args.salida), JSON.stringify(porPersona));

console.log(`Medidas: ${medidas} (sin crudo que leer: ${sinCrudo}), ${args["con-buro"] ? `${conReporte} con reporte de Equifax en el riesgo` : "sin buró"}, con el crédito de referencia.`);
const mediana = (v) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? null;
for (const p of PLANTILLAS) {
  const t = T[p];
  const analizables = medidas - (t.salidas.no_se_analiza ?? 0);
  console.log(`\n=== Plantilla ${p} === (${analizables} se pueden analizar; ${t.salidas.no_se_analiza ?? 0} con una obligatoria sin respuesta)`);
  console.log("Salidas:", [...SALIDAS].map((s) => `${s} ${t.salidas[s] ?? 0} (${pct(t.salidas[s] ?? 0, analizables)})`).join(" · "));
  console.log("Por qué:", lista(t.motivos));
  console.log("Capacidad para la matriz:", lista(t.capacidad), "· el resultado depende de una cuota estimada:", t.depende);
  console.log("Celdas:", lista(t.celdas));
  console.log("Requisitos:", lista(t.requisitos));
  console.log(`Oferta en Cambio de Condiciones: mediana USD ${mediana(t.montoDeLaOferta) ?? "—"}; ${t.montoDeLaOferta.filter((m) => m < 2000).length} de menos de USD 2.000; ${t.plazoAlMaximo} sólo a un plazo más largo que el pedido.`);
  console.log("Pagan al día más que lo verificado, por salida:", lista(t.paga));
  console.log("La IA puede subir:", lista(t.sube));
  console.log(`Aprobación Directa si se encendiera (sólo les falta la solicitud): ${t.directa}. Qué la quita entre los Aprobar:`, lista(t.quita), "· el único que falta:", lista(t.unicoQueQuita));
  console.log("Lo que recomendó el modelo × salida base:");
  for (const h of ["aprobar", "revisar", "negar", "sin_analisis"]) {
    const f = t.cruce[h] ?? {};
    const n = Object.entries(f).filter(([k]) => k !== "no_se_analiza").reduce((a, [, x]) => a + x, 0);
    console.log(`  ${h} (${n} analizables): ${[...SALIDAS].filter((s) => f[s]).map((s) => `${s} ${f[s]} (${pct(f[s], n)})`).join(" · ")}${f.no_se_analiza ? ` · no se analiza ${f.no_se_analiza}` : ""}`);
  }
}

console.log("\n=== Casos de oro reales: la salida que fijó el negocio contra la base (Base / Conservadora / Optimista) ===");
let coinciden = 0;
let alcanzables = 0;
for (const g of oro.sort((a, b) => a.cita.localeCompare(b.cita))) {
  const b = g.r.base;
  const igual = b.salida === g.espera;
  // ¿La IA llega con su margen? Entre lo más bajo y lo más alto que puede.
  const e = ESCALON[g.espera];
  const llega = !igual && b.salida !== null && e >= ESCALON[b.margen.bajaHasta ?? b.salida] && e <= ESCALON[b.margen.subeHasta ?? b.salida];
  if (igual) coinciden++;
  if (llega) alcanzables++;
  console.log(`${g.cita}: espera ${g.espera} · ${PLANTILLAS.map((p) => g.r[p].salida ?? "no_se_analiza").join(" / ")} · ${igual ? "coincide" : llega ? "la IA llega con su margen" : "NO LLEGA"} · ${b.motivo}, riesgo ${PLANTILLAS.map((p) => g.r[p].riesgo.nivel).join("/")}, ${b.capacidadParaLaMatriz}, ${b.celda}${b.oferta ? `, oferta ${b.oferta.monto} a ${b.oferta.plazoMeses}` : ""}`);
}
console.log(`${oro.length} de ${casosDeOro.size} con crudo: ${coinciden} coinciden, a ${alcanzables} llega la IA, ${oro.length - coinciden - alcanzables} no.`);

console.log("\n=== Para mirar (Base): hoy negar y sale Aprobar, Cambio de Condiciones o Aprobado con Requisitos; hoy aprobar y sale Revisar o Negar ===");
for (const l of paraMirar.sort()) console.log(l);
console.log(`${paraMirar.length} casos.`);

if (fallos.length) {
  console.error(`\nCONDICIONES QUE NO SE CUMPLEN (${fallos.length}):`);
  for (const f of fallos.slice(0, 20)) console.error(" -", f);
  process.exit(1);
}
const media = (x) => Math.round(x.reduce((a, y) => a + y, 0) / Math.max(1, x.length));
console.log(`El pedido entero (marco y mensaje), media de caracteres: v36 ${media(pesoDelPedido.v36)}, v37 ${media(pesoDelPedido.v37)}.`);
console.log(`Lo que leería la IA de los veredictos (Base): ${pesoDeLosVeredictos.length} personas, media ${Math.round(pesoDeLosVeredictos.reduce((a, x) => a + x, 0) / Math.max(1, pesoDeLosVeredictos.length))} caracteres, máximo ${Math.max(0, ...pesoDeLosVeredictos)}.`);
console.log("\nCondiciones duras de 7.3: cumplidas.");
