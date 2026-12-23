// La medición en seco del adicional del dependiente con RUC activo (sesión 3 de la sección 9.2 de
// docs/propuesta-adicional-del-dependiente.md; negocio, 2026-11-29).
//
// Por cada persona real (sin las sintéticas de Aval) con su ÚLTIMO perfil guardado, si es un dependiente con el sueldo
// verificado y RUC activo (`decidirEstimacion(..., { conAdicional: true })`):
//   1. cuántas son y a cuántas se les estima el adicional, sin buró y, si tienen una consulta de Equifax, con buró;
//   2. el mínimo calibrado del adicional (mediana y p10/p90) y cuánto es contra el sueldo neto;
//   3. el veredicto de la escalera SIN el adicional (como hoy) contra el veredicto con el 4 compuesto, con la fracción de cada
//      plantilla: Conservadora 50%, Base 75% y Optimista 100%. Con 0% no tiene que cambiar nada (la prueba de que el 4 sólo
//      suma lo que el estándar acepta);
//   4. cuántas pasan de no alcanzar (o justo) a alcanzar, quién sostiene el cálculo y cuánto sube el monto máximo al plazo.
//
// El diseño de producción es con buró cuando la persona tiene una consulta de Equifax y sin buró cuando no (9.1). Se informan
// los dos por separado y la mezcla. Las otras fracciones son las de siempre (FRACCIONES_ACEPTADAS): sólo se mueve la del
// adicional, para que el cambio sea sólo suyo.
//
// Los modelos se leen de `modelos_de_ingreso` por versión (los candidatos que publicó publicar-modelo-de-ingreso.mjs, 156) y se
// bajan del depósito privado, con su huella.
//
// El crédito es el de la solicitud más reciente que trae monto, plazo, tasa e Ingreso declarado y, para el resto, el de
// referencia del estándar (USD 5.000 a 36 meses) con la Tasa máxima del producto, como en `medir-escalera.mjs`.
//
// SOLO LEE. No llama a Proveedor_Info_1, a Equifax ni al modelo de lenguaje, y no escribe en la base. Por consola sólo
// conteos y cifras agregadas: ningún dato de una persona.
//
// Uso: node scripts/medir-adicional-del-dependiente.mjs [--limite=N]
//
// AVISO: este archivo no pasa por lint ni build. Después de tocarlo, correrlo con --limite=200 antes de confiar en los números.

import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { cargarEntorno } from "./_comun/entorno.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIMITE = Number(process.argv.find((a) => a.startsWith("--limite="))?.slice(9) ?? Infinity);
const modulo = (archivo) => import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared", archivo)).href);
const { datosDeCapacidad, elBuroTraeDetalle, evaluarEscalera } = await modulo("capacidad-de-pago.ts");
const { armarIngresoDelPerfil } = await modulo("escalera-del-ingreso.ts");
const { armarEstimacion, crearCargadorDeModelo, decidirEstimacion } = await modulo("estimacion-de-ingreso.ts");
const { PRODUCTO_CONSUMO } = await modulo("simulador-credito.ts");
const { leerCrudoDeLaConsulta } = await modulo("crudo-equifax-migrado.ts");

cargarEntorno(RAIZ);
const U = process.env.SUPABASE_URL;
const K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: K, Authorization: `Bearer ${K}` };
const db = createClient(U, K, { auth: { persistSession: false } });
async function pedir(ruta) {
  const r = await fetch(`${U}/rest/v1/${ruta}`, { headers: H });
  const texto = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${texto.slice(0, 400)}`);
  return JSON.parse(texto);
}
// PostgREST corta en 1.000: se pagina por id.
async function todas(tabla, select, filtro = "") {
  const filas = [];
  let despues = null;
  for (;;) {
    const p = await pedir(`${tabla}?select=${select}${filtro}&order=id&limit=1000${despues ? `&id=gt.${despues}` : ""}`);
    filas.push(...p);
    if (p.length < 1000) return filas;
    despues = p.at(-1).id;
  }
}

const miles = (n) => Math.round(n).toLocaleString("es-EC");
const pct = (a, b) => (b === 0 ? "0%" : `${(Math.round((a / b) * 1000) / 10).toFixed(1)}%`.replace(".", ","));
const dec = (x) => (x === null ? "—" : x.toFixed(2).replace(".", ","));
const cuantil = (v, p) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const suma = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n; };

// ---- los modelos del adicional ----
const cargarSinBuro = crearCargadorDeModelo(bajarModelo);
const cargarConBuro = crearCargadorDeModelo(bajarModelo);
async function bajarModelo(ruta) {
  const r = await fetch(`${U}/storage/v1/object/modelos-de-ingreso/${ruta}`, { headers: H });
  if (!r.ok) throw new Error(`El depósito contestó ${r.status} al bajar el modelo`);
  return new Uint8Array(await r.arrayBuffer());
}
const filasDeModelo = await pedir("modelos_de_ingreso?select=id,version,nivel,tipo,estado,huella_sha256,ruta_archivo,poblacion,calibracion&tipo=eq.adicional");
const fila = (version) => {
  const f = filasDeModelo.find((x) => x.version === version);
  if (!f) throw new Error(`No está publicado ${version} (publicar-modelo-de-ingreso.mjs).`);
  return f;
};
const modelos = { sin_buro: await cargarSinBuro(fila("adicional-v1-sin-buro")), con_buro: await cargarConBuro(fila("adicional-v1")) };
console.log(`Modelos: ${Object.values(modelos).map((m) => `${m.modelo.version} (nivel ${m.modelo.nivel}, ${filasDeModelo.find((x) => x.id === m.id).estado})`).join(" y ")}.`);

// ---- las personas, su último perfil y su última consulta de Equifax ----
const sinteticas = new Set((await todas("clients", "id", "&es_sintetico=eq.true")).map((c) => c.id));
const ultimo = new Map();
for (const p of await todas("client_profiles", "id,client_id,created_at")) {
  if (sinteticas.has(p.client_id)) continue;
  const a = ultimo.get(p.client_id);
  if (!a || p.created_at > a.created_at) ultimo.set(p.client_id, p);
}
const consultaPorPersona = new Map();
for (const c of await todas("consultas_equifax", "id,client_id,created_at", "&ambiente=eq.produccion&http_equifax=eq.200&client_id=not.is.null")) {
  const a = consultaPorPersona.get(c.client_id);
  if (!a || c.created_at > a.created_at) consultaPorPersona.set(c.client_id, c);
}
const solicitudPorPersona = new Map();
for (const s of await todas("solicitudes", "id,identificacion,client_id,creada_el,monto,plazo_meses,tasa_nominal_anual,ingreso_declarado", "&ingreso_declarado=not.is.null&client_id=not.is.null&monto=not.is.null")) {
  if (!String(s.identificacion ?? "").startsWith("00")) {
    const a = solicitudPorPersona.get(s.client_id);
    if (!a || s.creada_el > a.creada_el) solicitudPorPersona.set(s.client_id, s);
  }
}
const elegidos = [...ultimo.values()].slice(0, LIMITE);
console.log(`Personas reales: ${miles(ultimo.size)} (medidas: ${miles(elegidos.length)}); con una consulta de Equifax: ${miles([...consultaPorPersona.keys()].filter((c) => ultimo.has(c)).length)}.`);

const REFERENCIA = { monto: 5000, plazoMeses: 36, tasaNominalAnualPorcentaje: PRODUCTO_CONSUMO.tasaNominalMaximaPorcentaje };
const FRACCIONES = [0, 0.5, 0.75, 1];
const ALCANZA = new Set(["alcanza", "extendida"]);
const ID = "00000000-0000-4000-8000-000000000000";

// ---- la corrida ----
const nuevoGrupo = () => ({ personas: 0, minimos: [], razones: [], sueldos: [], porFraccion: Object.fromEntries(FRACCIONES.map((f) => [f, { transiciones: {}, cambian: 0, aAlcanza: 0, sostiene4: 0, mejoras: [], mejorasRelativas: [] }])) });
const grupos = { sin_buro: nuevoGrupo(), con_buro: nuevoGrupo(), con_buro_y_sus_cuotas: nuevoGrupo(), produccion: nuevoGrupo() };
const cuotasDeEquifax = { estimadasSinBuro: [], deEquifax: [] };
const r = { dependientesConRuc: 0, estimaNo: {}, sinBuroFallo: 0, conBuroFallo: 0, crudoFallo: 0, base: {}, baseConCuotasDeEquifax: {}, fallaron: 0 };
// Por qué no alcanza sin el adicional: la carga de las deudas sobre el sueldo y cuánto ingreso le falta (ingresoNecesario - sueldo).
const sinAlcanzar = { personas: 0, cargaDeDeudas: [], cuotas: [], faltan: [], faltanSobreElSueldo: [], conCreditoDeReferencia: 0, informadasSobreElSueldo: [], parteEstimada: [], porOrigen: {} };
const errores = {};

function medirGrupo(g, base, ingresoBase, conAdicional, perfil, datos, condiciones, sueldo) {
  const a = conAdicional.adicional;
  g.personas++;
  g.minimos.push(a.minimoCertificado.monto);
  g.sueldos.push(sueldo);
  g.razones.push(a.minimoCertificado.monto / sueldo);
  const ingreso = armarIngresoDelPerfil(perfil, datos, { ingresoDeclarado: base.declarado, estimacion: conAdicional });
  for (const f of FRACCIONES) {
    const x = g.porFraccion[f];
    const res = evaluarEscalera({ datos, ingreso, condiciones, fracciones: { adicional_del_dependiente: f } });
    suma(x.transiciones, `${base.r.veredicto} -> ${res.veredicto}`);
    if (res.veredicto !== base.r.veredicto) x.cambian++;
    if (!ALCANZA.has(base.r.veredicto) && ALCANZA.has(res.veredicto)) x.aAlcanza++;
    if (res.ingreso.sostieneElCalculo?.numero === 4) x.sostiene4++;
    const antes = base.r.ingreso.oferta?.montoMaximoAlPlazo ?? 0;
    const despues = res.ingreso.oferta?.montoMaximoAlPlazo ?? 0;
    if (despues > antes) {
      x.mejoras.push(despues - antes);
      if (antes > 0) x.mejorasRelativas.push((despues - antes) / antes);
    }
  }
  void ingresoBase;
}

for (let i = 0; i < elegidos.length; i += 50) {
  const lote = elegidos.slice(i, i + 50);
  const perfiles = await pedir(`client_profiles?select=id,client_id,created_at,standard_profile,estado_por_fuente&id=in.(${lote.map((p) => p.id).join(",")})`);
  for (const filaPerfil of perfiles) {
    const perfil = filaPerfil.standard_profile;
    try {
      const sinBuro = decidirEstimacion(perfil, filaPerfil.estado_por_fuente, { conAdicional: true });
      if (!sinBuro.adicional) continue;
      r.dependientesConRuc++;
      if (sinBuro.adicional.estima === false) { suma(r.estimaNo, sinBuro.adicional.motivo); continue; }

      const sol = solicitudPorPersona.get(filaPerfil.client_id);
      const condiciones = sol ? { monto: Number(sol.monto), plazoMeses: sol.plazo_meses, tasaNominalAnualPorcentaje: Number(sol.tasa_nominal_anual) } : REFERENCIA;
      const declarado = sol && sol.ingreso_declarado !== null ? Number(sol.ingreso_declarado) : null;
      // El reloj es el de la consulta, como el resto de los guiones de medición.
      const datos = datosDeCapacidad(perfil, null, new Date(filaPerfil.created_at));
      const ingresoBase = armarIngresoDelPerfil(perfil, datos, { ingresoDeclarado: declarado });
      const base = { declarado, r: evaluarEscalera({ datos, ingreso: ingresoBase, condiciones }) };
      suma(r.base, base.r.veredicto);
      const sueldo = sinBuro.verificado.ingresoNeto;
      if (!ALCANZA.has(base.r.veredicto)) {
        sinAlcanzar.personas++;
        if (!sol) sinAlcanzar.conCreditoDeReferencia++;
        sinAlcanzar.cargaDeDeudas.push(base.r.obligacionesActuales / sueldo);
        sinAlcanzar.cuotas.push(base.r.cuotaNueva);
        // Cuánto de lo que ya paga lo informa la fuente y cuánto estimamos nosotros (el factor sobre el saldo o la anualidad).
        const informadas = datos.obligaciones.filter((o) => !o.estimada).reduce((a, o) => a + o.montoMensual, 0);
        const estimadas = datos.obligaciones.filter((o) => o.estimada).reduce((a, o) => a + o.montoMensual, 0);
        sinAlcanzar.informadasSobreElSueldo.push(informadas / sueldo);
        if (informadas + estimadas > 0) sinAlcanzar.parteEstimada.push(estimadas / (informadas + estimadas));
        for (const o of datos.obligaciones) suma(sinAlcanzar.porOrigen, `${o.origen}${o.estimada ? ` (estimada, ${o.metodoDeEstimacion ?? "?"})` : ""}`, o.montoMensual);
        if (base.r.ingreso.ingresoNecesario !== null) {
          sinAlcanzar.faltan.push(base.r.ingreso.ingresoNecesario - sueldo);
          sinAlcanzar.faltanSobreElSueldo.push((base.r.ingreso.ingresoNecesario - sueldo) / sueldo);
        }
      }
      const pedido = { id: ID, perfil, consultadoEl: filaPerfil.created_at, ahora: new Date(filaPerfil.created_at) };

      let respuestaSin = null;
      try {
        respuestaSin = armarEstimacion({ ...pedido, decision: sinBuro, vigente: modelos.sin_buro }).respuesta;
        medirGrupo(grupos.sin_buro, base, ingresoBase, respuestaSin, perfil, datos, condiciones, sueldo);
      } catch (e) {
        r.sinBuroFallo++;
        suma(errores, `sin buró: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
      }

      let respuestaCon = null;
      const consulta = consultaPorPersona.get(filaPerfil.client_id);
      if (consulta) {
        try {
          const [c] = await pedir(`consultas_equifax?select=respuesta_cruda,crudo_ruta,created_at,estructura&id=eq.${consulta.id}`);
          const crudo = await leerCrudoDeLaConsulta(db, c).catch((e) => { r.crudoFallo++; throw e; });
          const conBuro = decidirEstimacion(perfil, filaPerfil.estado_por_fuente, { conAdicional: true, conConsultaDeEquifax: true });
          respuestaCon = armarEstimacion({ ...pedido, decision: conBuro, vigente: modelos.con_buro, equifax: { respuestaCruda: crudo, consultadoEl: c.created_at } }).respuesta;
          medirGrupo(grupos.con_buro, base, ingresoBase, respuestaCon, perfil, datos, condiciones, sueldo);
          // Con buró, las cuotas de lo que ya paga salen de Equifax (datosDeCapacidad con la estructura), no del saldo de Proveedor_Info_1.
          if (c.estructura && elBuroTraeDetalle(c.estructura)) {
            const datosCon = datosDeCapacidad(perfil, c.estructura, new Date(filaPerfil.created_at));
            const ingresoCon = armarIngresoDelPerfil(perfil, datosCon, { ingresoDeclarado: declarado });
            const baseCon = { declarado, r: evaluarEscalera({ datos: datosCon, ingreso: ingresoCon, condiciones }) };
            suma(r.baseConCuotasDeEquifax, baseCon.r.veredicto);
            cuotasDeEquifax.estimadasSinBuro.push(base.r.obligacionesActuales);
            cuotasDeEquifax.deEquifax.push(baseCon.r.obligacionesActuales);
            medirGrupo(grupos.con_buro_y_sus_cuotas, baseCon, ingresoCon, respuestaCon, perfil, datosCon, condiciones, sueldo);
          }
        } catch (e) {
          r.conBuroFallo++;
          suma(errores, `con buró: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
        }
      }
      // Producción: con buró si hay consulta (y se pudo leer), si no sin buró.
      const deProduccion = respuestaCon ?? respuestaSin;
      if (deProduccion) medirGrupo(grupos.produccion, base, ingresoBase, deProduccion, perfil, datos, condiciones, sueldo);
    } catch (e) {
      r.fallaron++;
      suma(errores, `la persona: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
    }
  }
}

// ---- el informe ----
console.log(`\n1. Dependientes con sueldo verificado y RUC activo: ${miles(r.dependientesConRuc)}`);
console.log(`   No se estima: ${Object.entries(r.estimaNo).map(([k, v]) => `${k} ${miles(v)}`).join(", ") || "ninguno"}; no se pudieron medir: ${miles(r.fallaron)}`);
console.log(`   Sin buró: ${miles(grupos.sin_buro.personas)} (fallaron ${miles(r.sinBuroFallo)}); con buró: ${miles(grupos.con_buro.personas)} (fallaron ${miles(r.conBuroFallo)}, crudo ilegible ${miles(r.crudoFallo)}); producción: ${miles(grupos.produccion.personas)}`);
for (const [k, v] of Object.entries(errores).sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log(`     ${k}: ${miles(v)}`);
console.log(`   Veredicto de hoy (la escalera sin el adicional): ${Object.entries(r.base).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${miles(v)}`).join(", ")}`);

const z = sinAlcanzar;
console.log(`   Sin alcanzar hoy: ${miles(z.personas)} (con el crédito de referencia: ${miles(z.conCreditoDeReferencia)}); cuota nueva mediana USD ${miles(cuantil(z.cuotas, 0.5) ?? 0)}; deudas actuales sobre el sueldo, mediana ${dec(cuantil(z.cargaDeDeudas, 0.5))} (p25 ${dec(cuantil(z.cargaDeDeudas, 0.25))}, p75 ${dec(cuantil(z.cargaDeDeudas, 0.75))})`);
console.log(`   Sin lo estimado por nosotros, lo que informa la fuente sobre el sueldo: mediana ${dec(cuantil(z.informadasSobreElSueldo, 0.5))}; parte estimada de lo que paga: mediana ${dec(cuantil(z.parteEstimada, 0.5))}`);
console.log(`   Lo que pagan, por origen (USD al mes, todos juntos): ${Object.entries(z.porOrigen).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${miles(v)}`).join("; ")}`);
console.log(`   Ingreso que les falta para alcanzar: mediana USD ${miles(cuantil(z.faltan, 0.5) ?? 0)} (p25 ${miles(cuantil(z.faltan, 0.25) ?? 0)}, p75 ${miles(cuantil(z.faltan, 0.75) ?? 0)}); sobre el sueldo, mediana ${dec(cuantil(z.faltanSobreElSueldo, 0.5))}`);

if (cuotasDeEquifax.deEquifax.length) {
  console.log(`   Con buró y las cuotas de Equifax (${miles(cuotasDeEquifax.deEquifax.length)} personas): veredicto ${Object.entries(r.baseConCuotasDeEquifax).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${miles(v)}`).join(", ")}; lo que ya paga, mediana USD ${miles(cuantil(cuotasDeEquifax.deEquifax, 0.5))} con Equifax contra USD ${miles(cuantil(cuotasDeEquifax.estimadasSinBuro, 0.5))} sin buró, en las mismas personas`);
}

const NOMBRE = { 0: "0% (control)", 0.5: "50% Conservadora", 0.75: "75% Base", 1: "100% Optimista" };
for (const [clave, titulo] of [["produccion", "Producción (con buró si hay consulta; si no, sin buró)"], ["sin_buro", "Sin buró, a todos"], ["con_buro", "Con buró, quienes tienen consulta (lo que ya pagan, sin buró)"], ["con_buro_y_sus_cuotas", "Con buró, quienes tienen consulta, con las cuotas de Equifax"]]) {
  const g = grupos[clave];
  if (g.personas === 0) continue;
  console.log(`\n2. ${titulo}: ${miles(g.personas)} personas`);
  console.log(`   Mínimo del adicional: mediana USD ${miles(cuantil(g.minimos, 0.5))} (p10 ${miles(cuantil(g.minimos, 0.1))}, p90 ${miles(cuantil(g.minimos, 0.9))}); sueldo neto mediano USD ${miles(cuantil(g.sueldos, 0.5))}; adicional sobre el sueldo, mediana ${dec(cuantil(g.razones, 0.5))}`);
  for (const f of FRACCIONES) {
    const x = g.porFraccion[f];
    console.log(`   ${NOMBRE[f]}: cambian ${miles(x.cambian)} (${pct(x.cambian, g.personas)}); pasan a alcanzar ${miles(x.aAlcanza)} (${pct(x.aAlcanza, g.personas)}); sostiene el 4 ${miles(x.sostiene4)}; sube el monto máximo en ${miles(x.mejoras.length)} (mediana USD ${miles(cuantil(x.mejoras, 0.5) ?? 0)}, relativa ${pct(cuantil(x.mejorasRelativas, 0.5) ?? 0, 1)})`);
    const trans = Object.entries(x.transiciones).filter(([k]) => k.split(" -> ")[0] !== k.split(" -> ")[1]).sort((a, b) => b[1] - a[1]);
    if (trans.length) console.log(`     ${trans.map(([k, v]) => `${k} ${miles(v)}`).join("; ")}`);
  }
}
