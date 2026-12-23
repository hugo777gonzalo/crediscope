// Frena un guion que le manda muchos pedidos al modelo hasta que el negocio
// autorice el gasto.
//
// Por qué existe: en octubre de 2026 se corrieron dos pruebas masivas sin una
// autorización para ese gasto, una comparación de 56 llamadas y un lote de
// 244. La regla ya estaba escrita y no alcanzó: elegir opciones de un diseño
// se leyó como permiso. Ahora el guion no manda nada sin --confirmo-costo, y
// esa bandera es la que .claude/settings.json obliga a aprobar a mano, también
// en modo automático. Un guion nuevo que llame al modelo pasa por acá.
//
// Uso, justo antes de la primera llamada:
//   await exigirConfirmoCosto(supabase, pedidos, { factor: 0.5 });
// donde `pedidos` son los cuerpos que arma armarPedidoScoring() y `factor`, el
// descuento de la API de lotes. Sin la bandera dice el costo estimado y sale
// con 2, sin haber llamado al modelo.

const CARACTERES_POR_TOKEN = 3.2; // castellano y JSON, como correr-banco-de-casos.mjs
const ANALISIS_PARA_EL_PROMEDIO = 20;

export const CONFIRMO_COSTO = process.argv.includes("--confirmo-costo");

const largo = (x) => (typeof x === "string" ? x : JSON.stringify(x ?? "")).length;
const enteros = (n) => Math.round(n).toLocaleString("es-EC");
const dolares = (n) => n.toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Los tokens de entrada de un pedido, aproximados por su largo. */
export const tokensDeEntrada = (pedido) =>
  Math.ceil((largo(pedido.system) + pedido.messages.reduce((a, m) => a + largo(m.content), 0)) / CARACTERES_POR_TOKEN);

/** Suma los pedidos por modelo. `salidaDe(modelo)` es el promedio medido, o null si no hay análisis. */
export function sumarPorModelo(pedidos, salidaDe) {
  const porModelo = new Map();
  for (const p of pedidos) {
    const m = porModelo.get(p.model) ?? { pedidos: 0, entrada: 0, salida: 0 };
    m.pedidos += 1;
    m.entrada += tokensDeEntrada(p);
    m.salida += salidaDe(p.model) ?? p.max_tokens; // sin nada medido, el tope: cota alta
    porModelo.set(p.model, m);
  }
  return porModelo;
}

async function precioDe(db, modelo) {
  const { data } = await db.from("llm_precios").select("usd_entrada, usd_salida").eq("modelo", modelo)
    .order("vigente_desde", { ascending: false }).limit(1).maybeSingle();
  return data ?? null;
}

async function salidaPromedio(db, modelo) {
  const { data } = await db.from("analysis_results").select("llm_usage").like("llm_model", `${modelo}%`).is("fallo", null)
    .order("created_at", { ascending: false }).limit(ANALISIS_PARA_EL_PROMEDIO);
  const salidas = (data ?? []).map((a) => a.llm_usage?.output_tokens).filter(Number.isFinite);
  return salidas.length ? Math.round(salidas.reduce((a, b) => a + b, 0) / salidas.length) : null;
}

export async function exigirConfirmoCosto(db, pedidos, { factor = 1 } = {}) {
  if (pedidos.length === 0) return;
  const modelos = [...new Set(pedidos.map((p) => p.model))];
  const salidas = new Map();
  for (const m of modelos) salidas.set(m, await salidaPromedio(db, m));

  let total = 0;
  for (const [modelo, m] of sumarPorModelo(pedidos, (x) => salidas.get(x))) {
    const precio = await precioDe(db, modelo);
    const usd = precio ? factor * (m.entrada * precio.usd_entrada + m.salida * precio.usd_salida) / 1e6 : null;
    if (usd === null) total = null;
    else if (total !== null) total += usd;
    console.log(`${modelo}: ${enteros(m.pedidos)} pedidos, ${enteros(m.entrada)} tokens de entrada y ${enteros(m.salida)} de salida estimados`
      + `${usd === null ? ", sin precio en llm_precios" : `, aprox. USD ${dolares(usd)}`}.`);
  }
  console.log(`Costo estimado de la corrida: ${total === null ? "no medido (falta un precio)" : `aprox. USD ${dolares(total)}`}, sin contar el ahorro del marco en caché.`);

  if (CONFIRMO_COSTO) return;
  console.log("No se llamó al modelo. Es una prueba masiva: necesita la autorización del negocio para este costo. Con su sí, repetir con --confirmo-costo.");
  process.exit(2);
}
