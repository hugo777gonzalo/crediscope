// A quién alcanza el Ingreso Estimado Máximo y de dónde sale, por tipo de persona (negocio, 2026-12-23: el predictor es para toda la
// población, dependientes e independientes). Por cada persona real, con su último perfil y sin buró:
//   1. qué evidencia hay: el sueldo neto del IESS, lo que prueban las cuotas al día, la renta o el aporte propio, y el predictor
//      (ingreso-v1 a quien no es dependiente; el adicional, todavía candidato, al dependiente con RUC activo);
//   2. el mayor de todos con el predictor y sin él, y cuál lo da;
//   3. a quién se le estima y no tiene sueldo, cuántos alcanzan el crédito de referencia (USD 5.000 a 36 meses) si se acepta una parte
//      de su mínimo al 90% (hoy, 0%);
//   4. cuántas tienen los datos que el modelo de hoy no usa (profesión, nivel de educación, cargo, cuota, vehículos).
// El adicional se mira con el mínimo y con el valor central: el central es el de quien SÍ tiene un adicional comprobado (el modelo se
// entrenó con ellos), así que sumado a todos es un techo.
//
// SOLO LEE: no llama a las fuentes, a Equifax ni al modelo de lenguaje, y no guarda estimaciones. Por consola, sólo conteos y medianas.
// Uso: node scripts/medir-alcance-del-predictor.mjs [--limite=N]
// AVISO: no pasa por lint ni build. Después de tocarlo, correrlo con --limite=200 antes de confiar en los números.

import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cargarEntorno } from "./_comun/entorno.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIMITE = Number(process.argv.find((a) => a.startsWith("--limite="))?.slice(9) ?? Infinity);
const modulo = (archivo) => import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared", archivo)).href);
const { datosDeCapacidad, evaluarEscalera } = await modulo("capacidad-de-pago.ts");
const { armarIngresoDelPerfil } = await modulo("escalera-del-ingreso.ts");
const { armarEstimacion, crearCargadorDeModelo, decidirEstimacion } = await modulo("estimacion-de-ingreso.ts");

const { PRODUCTO_CONSUMO } = await modulo("simulador-credito.ts");

cargarEntorno(RAIZ);
const U = process.env.SUPABASE_URL;
const H = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` };
async function pedir(ruta) {
  const r = await fetch(`${U}/rest/v1/${ruta}`, { headers: H });
  const texto = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${texto.slice(0, 400)}`);
  return JSON.parse(texto);
}
async function todas(tabla, select, filtro = "") {
  const filas = [];
  for (let despues = null; ; despues = filas.at(-1).id) {
    const p = await pedir(`${tabla}?select=${select}${filtro}&order=id&limit=1000${despues ? `&id=gt.${despues}` : ""}`);
    filas.push(...p);
    if (p.length < 1000) return filas;
  }
}
const bajar = async (ruta) => {
  const r = await fetch(`${U}/storage/v1/object/modelos-de-ingreso/${ruta}`, { headers: H });
  if (!r.ok) throw new Error(`El depósito contestó ${r.status} al bajar el modelo`);
  return new Uint8Array(await r.arrayBuffer());
};
const publicados = await pedir("modelos_de_ingreso?select=id,version,nivel,tipo,estado,huella_sha256,ruta_archivo,poblacion,calibracion");
const cargar = (version) => {
  const f = publicados.find((x) => x.version === version);
  if (!f) throw new Error(`No está publicado ${version}.`);
  return crearCargadorDeModelo(bajar)(f);
};
const delIngreso = await cargar("ingreso-v1");
const delAdicional = await cargar("adicional-v1-sin-buro");

const sinteticas = new Set((await todas("clients", "id", "&es_sintetico=eq.true")).map((c) => c.id));
const ultimo = new Map();
for (const p of await todas("client_profiles", "id,client_id,created_at")) {
  if (!sinteticas.has(p.client_id) && !(ultimo.get(p.client_id)?.created_at >= p.created_at)) ultimo.set(p.client_id, p);
}
const elegidos = [...ultimo.values()].slice(0, LIMITE);

const mediana = (v) => (v.length ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] : null);
const suma = (o, k) => { o[k] = (o[k] ?? 0) + 1; };
const monto = (n) => (n === null ? "—" : Math.round(n).toLocaleString("es-EC"));
const CREDITO = { monto: 5000, plazoMeses: 36, tasaNominalAnualPorcentaje: PRODUCTO_CONSUMO.tasaNominalMaximaPorcentaje };
const veredictos = Object.fromEntries([0, 0.5, 0.75, 1].map((f) => [f, {}]));
const grupos = {};
const errores = {};

function grupoDe(d, rucActivo) {
  if (d.motivo === "consulta_incompleta") return "consulta incompleta";
  if (d.motivo === "ingreso_verificado") return rucActivo ? "dependiente con RUC activo" : "dependiente sin RUC activo";
  if (d.motivo === "jubilado") return "jubilado";
  if (d.nivel === 1) return "independiente, informal o sin sueldo";
  return "sin datos para estimar";
}

for (let i = 0; i < elegidos.length; i += 50) {
  const ids = elegidos.slice(i, i + 50).map((p) => p.id).join(",");
  for (const f of await pedir(`client_profiles?select=id,created_at,standard_profile,estado_por_fuente&id=in.(${ids})`)) {
    const perfil = f.standard_profile;
    try {
      const d = decidirEstimacion(perfil, f.estado_por_fuente, { conAdicional: true });
      const g = (grupos[grupoDe(d, perfil.laboral?.tieneRucActivo === true)] ??= { n: 0, fuente: {}, sin: [], con: [], sinNada: 0, sinNadaConPredictor: 0, sube: 0, conCentral: [], datos: {} });
      g.n++;
      const datos = datosDeCapacidad(perfil, null, new Date(f.created_at));
      const ingreso = armarIngresoDelPerfil(perfil, datos, {});
      const evidencia = {};
      for (const p of ingreso.peldanos) {
        if (p.estado !== "con_monto" || p.numero > 3) continue;
        if (p.numero === 1) evidencia["sueldo del IESS"] = p.ingresoNeto;
        else for (const c of p.componentes) evidencia[c.clave] = Math.max(evidencia[c.clave] ?? 0, c.montoMensual);
      }
      let predictor = null;
      let techo = null;
      const pedido = { id: "00000000-0000-4000-8000-000000000000", perfil, decision: d, consultadoEl: f.created_at, ahora: new Date(f.created_at) };
      if (d.adicional?.estima) {
        const a = armarEstimacion({ ...pedido, vigente: delAdicional }).respuesta.adicional;
        predictor = d.verificado.ingresoNeto + a.minimoCertificado.monto;
        techo = d.verificado.ingresoNeto + a.valorCentral;
      } else if (d.nivel === 1) {
        predictor = armarEstimacion({ ...pedido, vigente: delIngreso }).respuesta.estimado.valorCentral;
        techo = predictor;
        const respuesta = armarEstimacion({ ...pedido, vigente: delIngreso }).respuesta;
        const conEl = armarIngresoDelPerfil(perfil, datos, { estimacion: respuesta });
        for (const fr of Object.keys(veredictos)) suma(veredictos[fr], evaluarEscalera({ datos, ingreso: conEl, condiciones: CREDITO, fracciones: { minimo_certificado: Number(fr) } }).veredicto);
      }
      const sin = Math.max(0, ...Object.values(evidencia).filter((x) => x > 0));
      if (predictor !== null) evidencia.predictor = predictor;
      const con = Math.max(0, ...Object.values(evidencia).filter((x) => x > 0));
      if (sin > 0) g.sin.push(sin); else g.sinNada++;
      if (con > 0) {
        g.con.push(con);
        g.conCentral.push(Math.max(con, techo ?? 0));
        suma(g.fuente, Object.entries(evidencia).reduce((a, x) => (x[1] > a[1] ? x : a))[0]);
      } else g.sinNadaConPredictor++;
      if (con > sin) g.sube++;
      const id = perfil.identidad ?? {};
      const lab = perfil.laboral ?? {};
      const tiene = {
        profesion: (id.profesiones ?? []).length > 0, "nivel de educación": Boolean(id.nivelEducacion), "título registrado": (id.titulosRegistrados ?? 0) > 0,
        cargo: Boolean(lab.cargoVigente || (lab.empleosActuales ?? []).some((e) => e?.cargo)), "cuota de deudas": datos.obligaciones.some((o) => o.montoMensual > 0),
        vehículos: (perfil.patrimonio?.numeroVehiculos ?? 0) > 0,
      };
      for (const [k, v] of Object.entries(tiene)) if (v) suma(g.datos, k);
    } catch (e) { suma(errores, String(e?.message ?? e).slice(0, 120)); }
  }
}

console.log(`Personas reales: ${elegidos.length}. Modelos: ${delIngreso.modelo.version} y ${delAdicional.modelo.version} (${publicados.find((x) => x.version === "adicional-v1-sin-buro").estado}).`);
for (const [nombre, g] of Object.entries(grupos).sort((a, b) => b[1].n - a[1].n)) {
  console.log(`\n${nombre}: ${g.n}`);
  console.log(`  máximo sin el predictor: mediana ${monto(mediana(g.sin))}; sin ningún monto ${g.sinNada}`);
  console.log(`  máximo con el predictor: mediana ${monto(mediana(g.con))}; sin ningún monto ${g.sinNadaConPredictor}; lo sube en ${g.sube}`);
  console.log(`  con el valor central del adicional (techo): mediana ${monto(mediana(g.conCentral))}`);
  console.log(`  de dónde sale: ${Object.entries(g.fuente).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(" · ")}`);
  console.log(`  con el dato: ${Object.entries(g.datos).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(" · ")}`);
}
console.log("\nSin sueldo y con estimación, el veredicto del crédito de referencia según la parte del mínimo que se acepta:");
for (const [fr, v] of Object.entries(veredictos)) console.log(`  ${Number(fr) * 100}%: ${Object.entries(v).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(" · ")}`);
if (Object.keys(errores).length) { console.log("\nErrores:", errores); process.exitCode = 1; }
