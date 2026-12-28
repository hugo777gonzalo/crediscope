// Las credenciales de la API de una institución (166): alta, lista y baja.
//
//   node scripts/clientes-de-la-api.mjs --listar
//   node scripts/clientes-de-la-api.mjs --alta=<client-id> --nombre="<institución>" --clave=<publica.jwk.json> \
//        --alcances=evaluaciones:crear,evaluaciones:leer --ips=203.0.113.7/32 --cuenta=<uuid> [--produccion] --seco
//   node scripts/clientes-de-la-api.mjs --desactivar=<client-id>
//   node scripts/clientes-de-la-api.mjs --aviso=<client-id> --url=https://... --secreto-en=<archivo nuevo, fuera de git>
//   node scripts/clientes-de-la-api.mjs --aviso=<client-id> --sin-url
//
// La clave es la PÚBLICA de la institución, en formato JWK: ella genera el par y la privada no sale de sus
// sistemas. Un archivo con la parte privada se rechaza sin leerlo más.
//
// Nace de sandbox. --produccion deja que consulte a personas de verdad y que Plus le cobre a Equifax: sólo con el
// sí del negocio. `--cuenta` es la cuenta de CrediScope a cuyo nombre quedan sus consultas.
//
// Desactivar vale en el pedido siguiente, también para las fichas ya emitidas.
//
// --aviso registra a dónde se avisa que una evaluación terminó y genera el secreto con que se firma. El secreto se
// escribe sólo en el archivo pedido, para entregárselo a la institución por un canal seguro y borrarlo. Repetirlo lo
// reemplaza: los avisos siguientes van con el nuevo.
//
// AVISO: este archivo no pasa por lint ni build.

import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { abrirEjecucion } from "./_comun/ejecucion.mjs";
import { cargarEntorno } from "./_comun/entorno.mjs";

const opcion = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const bandera = (n) => process.argv.includes(`--${n}`);
const SECO = bandera("seco");
const morir = (m) => {
  console.error(m);
  process.exit(1);
};

/** La fila que se guarda, o el motivo por el que no se puede. La base repite estas reglas (166). */
export function filaDelCliente({ clientId, nombre, clave, alcances, ips, cuenta, produccion }) {
  if (!/^[a-z0-9][a-z0-9-]{2,63}$/.test(clientId ?? "")) return "El client-id lleva de 3 a 64 minúsculas, números o guiones.";
  if (!nombre?.trim()) return "Falta --nombre.";
  if (!clave || typeof clave !== "object" || Array.isArray(clave)) return "La clave no es un JWK.";
  if (["d", "p", "q", "dp", "dq", "qi", "k"].some((c) => c in clave)) return "Ese archivo trae la clave PRIVADA: no se usa. Pedile a la institución sólo la pública, y que genere un par nuevo.";
  const publica = clave.kty === "EC" && clave.crv === "P-256" ? { kty: "EC", crv: "P-256", x: clave.x, y: clave.y } : clave.kty === "RSA" ? { kty: "RSA", n: clave.n, e: clave.e } : null;
  if (!publica || Object.values(publica).some((v) => typeof v !== "string" || !v)) return "La clave tiene que ser EC P-256 (ES256) o RSA (PS256).";
  if (publica.kty === "RSA" && Buffer.from(publica.n, "base64url").length < 256) return "La clave RSA tiene que ser de 2.048 bits o más.";
  if (clave.kid) publica.kid = String(clave.kid);
  if (!alcances?.length || !ips?.length) return "Faltan --alcances o --ips.";
  if (!/^[0-9a-f-]{36}$/i.test(cuenta ?? "")) return "Falta --cuenta (el uuid de la cuenta de CrediScope que responde).";
  return { client_id: clientId, nombre: nombre.trim(), sandbox: !produccion, claves_publicas: [publica], alcances, ips_permitidas: ips, cuenta_id: cuenta };
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) await principal();

async function principal() {
  const alta = opcion("alta");
  const baja = opcion("desactivar");
  const aviso = opcion("aviso");
  if ([alta, baja, aviso, bandera("listar")].filter(Boolean).length !== 1) morir("Decí una sola cosa: --listar, --alta=<client-id>, --desactivar=<client-id> o --aviso=<client-id>.");
  const archivoDelSecreto = opcion("secreto-en");
  if (aviso && !bandera("sin-url")) {
    if (!opcion("url")?.startsWith("https://")) morir("Falta --url=https://... (o --sin-url para dejar de avisar).");
    if (!archivoDelSecreto) morir("Falta --secreto-en=<archivo>: el secreto no se muestra en pantalla.");
    if (fs.existsSync(archivoDelSecreto)) morir("Ese archivo ya existe: no se pisa.");
    const adentro = path.relative(path.resolve(import.meta.dirname, ".."), path.resolve(archivoDelSecreto));
    if (!adentro.startsWith("..") && !path.isAbsolute(adentro)) morir("El secreto no se guarda dentro del repositorio.");
  }
  const lista = (n) => opcion(n)?.split(",").map((x) => x.trim()).filter(Boolean);
  let fila = null;
  if (alta) {
    if (!opcion("clave")) morir("Falta --clave=<publica.jwk.json>.");
    fila = filaDelCliente({ clientId: alta, nombre: opcion("nombre"), clave: JSON.parse(fs.readFileSync(opcion("clave"), "utf8")), alcances: lista("alcances"), ips: lista("ips"), cuenta: opcion("cuenta"), produccion: bandera("produccion") });
    if (typeof fila === "string") morir(fila);
    console.log(`${fila.client_id} (${fila.sandbox ? "sandbox" : "PRODUCCIÓN: consulta a personas y puede cobrar Equifax"}): ${fila.alcances.join(", ")} desde ${fila.ips_permitidas.join(", ")}`);
    if (SECO) return console.log("En seco: no se guardó nada.");
  }

  cargarEntorno(path.resolve(import.meta.dirname, ".."));
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !clave) morir("Faltan la dirección de la base o la clave de servicio en .env.functions.");
  const pedir = async (ruta, opciones = {}) => {
    const r = await fetch(`${url}/rest/v1/api_clientes${ruta}`, { ...opciones, headers: { apikey: clave, Authorization: `Bearer ${clave}`, "content-type": "application/json", Prefer: "return=representation" } });
    const cuerpo = await r.json().catch(() => null);
    if (!r.ok) morir(`La base contestó ${r.status}: ${cuerpo?.message ?? "sin detalle"}`);
    return cuerpo;
  };
  if (bandera("listar")) {
    for (const c of await pedir("?select=client_id,nombre,sandbox,activo,alcances,ips_permitidas&order=creado_el")) console.log(`${c.client_id} · ${c.nombre} · ${c.sandbox ? "sandbox" : "producción"} · ${c.activo ? "activa" : "inactiva"} · ${c.alcances.join(", ")} · ${c.ips_permitidas.join(", ")}`);
    return;
  }
  if (SECO) return console.log("En seco: no cambió nada.");
  const ejecucion = await abrirEjecucion({ url, clave, guion: "clientes-de-la-api" });
  if (aviso) {
    const secreto = bandera("sin-url") ? null : `whsec_${randomBytes(32).toString("base64")}`;
    // Primero el archivo: un secreto registrado que nadie tiene obliga a empezar de nuevo.
    if (secreto) fs.writeFileSync(archivoDelSecreto, secreto + "\n", { flag: "wx", mode: 0o600 });
    const r = await fetch(`${url}/rest/v1/rpc/registrar_aviso_de_la_api`, { method: "POST", headers: { apikey: clave, Authorization: `Bearer ${clave}`, "content-type": "application/json" }, body: JSON.stringify({ p_client_id: aviso, p_url: opcion("url") ?? null, p_secreto: secreto }) });
    if (!r.ok) {
      if (secreto) fs.rmSync(archivoDelSecreto);
      morir(`La base contestó ${r.status}: ${(await r.json().catch(() => null))?.message ?? "sin detalle"}`);
    }
    ejecucion.sumarFilas(1);
    return console.log(secreto ? `Aviso registrado. El secreto quedó en ${archivoDelSecreto}: entregalo por un canal seguro y borralo.` : "Se dejó de avisar.");
  }
  const filas = alta ? await pedir("", { method: "POST", body: JSON.stringify(fila) }) : await pedir(`?client_id=eq.${encodeURIComponent(baja)}`, { method: "PATCH", body: JSON.stringify({ activo: false }) });
  if (filas.length !== 1) morir("No se encontró esa credencial: no cambió nada.");
  ejecucion.sumarFilas(1);
  console.log(alta ? "Credencial creada." : "Credencial desactivada.");
}
