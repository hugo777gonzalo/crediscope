// El acceso con credenciales de la institución: la aserción, la ficha, los alcances,
// las IP y el encierro del sandbox. Las claves se generan en cada corrida.
//
// deno test --no-lock --node-modules-dir=none --allow-env --allow-read=supabase/functions,api supabase/functions/

import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { ALCANCES, alcanceDeLaOperacion } from "./acceso-de-la-api.ts";
import { baseEnMemoria } from "./base-en-memoria-de-prueba.ts";
import { cumpleLaEspecificacion, especificacion } from "./especificacion-de-prueba.ts";
import { crearPuertaDeLaApi } from "./puerta-de-la-api.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;
const URL_DE_LA_FICHA = "https://prueba.local/functions/v1/api-v1/oauth/token";
const CUENTA = "11111111-1111-4111-8111-111111111111";
const IP = "203.0.113.7";
// Provincia 99, que no existe: no es de nadie.
const DE_NADIE = "9900000000";

const ec = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const rsa = await crypto.subtle.generateKey({ name: "RSA-PSS", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const publicaEc = await crypto.subtle.exportKey("jwk", ec.publicKey);
const publicaRsa = await crypto.subtle.exportKey("jwk", rsa.publicKey);

const b64 = (v: Uint8Array | string) => btoa(String.fromCharCode(...(typeof v === "string" ? new TextEncoder().encode(v) : v))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

async function asercion({ claims = {}, cabecera = {}, con = ec.privateKey }: { claims?: Fila; cabecera?: Fila; con?: CryptoKey } = {}): Promise<string> {
  const s = Math.floor(Date.now() / 1000);
  const conRsa = con.algorithm.name === "RSA-PSS";
  const firmado = `${b64(JSON.stringify({ alg: conRsa ? "PS256" : "ES256", ...cabecera }))}.${b64(JSON.stringify({ iss: "prueba", sub: "prueba", aud: URL_DE_LA_FICHA, iat: s, exp: s + 120, jti: crypto.randomUUID(), ...claims }))}`;
  const firma = await crypto.subtle.sign(conRsa ? { name: "RSA-PSS", saltLength: 32 } : { name: "ECDSA", hash: "SHA-256" }, con, new TextEncoder().encode(firmado));
  return `${firmado}.${b64(new Uint8Array(firma))}`;
}

function entorno({ cliente = {}, encendido = true, sandboxActivo = true }: { cliente?: Fila; encendido?: boolean; sandboxActivo?: boolean } = {}) {
  let hora = Date.now();
  const db = baseEnMemoria(() => new Date(hora));
  const fila = { client_id: "prueba", sandbox: true, activo: true, claves_publicas: [publicaEc], alcances: [...ALCANCES], ips_permitidas: [IP], cuenta_id: CUENTA, ...cliente };
  const listo = db.from("api_clientes").insert(fila);
  const puerta = crearPuertaDeLaApi({ db, identificar: () => Promise.resolve(null), despertar: () => Promise.resolve(null), sandboxActivo, ...(encendido ? { clientes: { urlDeLaFicha: URL_DE_LA_FICHA } } : {}) });
  const direccion = (ruta: string) => `https://prueba.local/functions/v1/api-v1${ruta}`;
  async function token(campos: Fila = {}, { ip = IP, cuerpo }: { ip?: string; cuerpo?: string } = {}) {
    await listo;
    const form = new URLSearchParams({ grant_type: "client_credentials", client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer", client_assertion: campos.client_assertion ?? await asercion(), ...campos });
    return await puerta(new Request(direccion("/oauth/token"), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "cf-connecting-ip": ip }, body: cuerpo ?? form.toString() }));
  }
  const ficha = async (campos: Fila = {}) => (await (await token(campos)).json()).access_token as string;
  const con = (f: string, metodo: string, ruta: string, cuerpo?: unknown, ip = IP) =>
    puerta(new Request(direccion(ruta), { method: metodo, headers: { Authorization: `Bearer ${f}`, "cf-connecting-ip": ip, "content-type": "application/json", "Idempotency-Key": crypto.randomUUID() }, ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }) }));
  return { db, puerta, token, ficha, con, adelantar: (ms: number) => (hora += ms) };
}

let n = 0;
const pedido = (identificacion: string) => ({
  persona: { tipoIdentificacion: "cedula", identificacion },
  autorizacion: { id: "a-1", otorgadaEl: "2026-10-09T10:02:00-05:00", canal: "firma_electronica", finalidad: "evaluacion_de_credito", huellaDelDocumento: `sha256:${"a".repeat(64)}` },
  modalidad: "basico",
  referencia: `acceso-${++n}`,
  operador: { id: "u-0001" },
});

Deno.test("con la aserción firmada se recibe una ficha, y la base guarda sólo su huella", async () => {
  for (const [clave, con] of [[publicaEc, ec.privateKey], [publicaRsa, rsa.privateKey]] as const) {
    const e = entorno({ cliente: { claves_publicas: [clave] } });
    const r = await e.token({ client_assertion: await asercion({ con }), scope: "evaluaciones:leer simulaciones:crear" });
    const cuerpo = await r.json();
    assertEquals(r.status, 200, JSON.stringify(cuerpo));
    cumpleLaEspecificacion("Ficha", cuerpo);
    assertEquals([cuerpo.expires_in, cuerpo.scope, r.headers.get("cache-control")], [600, "evaluaciones:leer simulaciones:crear", "no-store"]);
    const guardado = JSON.stringify([e.db.filas("api_fichas"), e.db.filas("audit_log")]);
    assert(!guardado.includes(cuerpo.access_token));
    assertEquals(e.db.filas("audit_log")[0].actor, CUENTA);
  }
});

Deno.test("una aserción que no vale contesta siempre lo mismo, sin decir por qué", async () => {
  const s = Math.floor(Date.now() / 1000);
  const otra = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const buena = await asercion();
  const [c, p, f] = buena.split(".");
  const casos: Record<string, string> = {
    "de otra clave": await asercion({ con: otra.privateKey }),
    "sin firma, alg none": `${b64(JSON.stringify({ alg: "none" }))}.${p}.`,
    "alg none con una firma": `${b64(JSON.stringify({ alg: "none" }))}.${p}.${f}`,
    "alg HS256": await asercion({ cabecera: { alg: "HS256" } }),
    "el cuerpo cambiado": `${c}.${b64(JSON.stringify({ iss: "prueba", sub: "prueba", aud: URL_DE_LA_FICHA, exp: s + 120, jti: "x" }))}.${f}`,
    "otra credencial": await asercion({ claims: { iss: "otra", sub: "otra" } }),
    "iss y sub distintos": await asercion({ claims: { sub: "otra" } }),
    "otra audiencia": await asercion({ claims: { aud: "https://otra.example/oauth/token" } }),
    "dos audiencias": await asercion({ claims: { aud: [URL_DE_LA_FICHA, "https://otra.example"] } }),
    "vencida": await asercion({ claims: { exp: s - 60 } }),
    "vence en una hora": await asercion({ claims: { exp: s + 3600 } }),
    "sin exp": await asercion({ claims: { exp: undefined } }),
    "sin jti": await asercion({ claims: { jti: undefined } }),
    "todavía no vale": await asercion({ claims: { nbf: s + 200 } }),
    "extensión crítica": await asercion({ cabecera: { crit: ["x"] } }),
    "no es un JWT": "hola",
  };
  const e = entorno();
  for (const [caso, client_assertion] of Object.entries(casos)) {
    const r = await e.token({ client_assertion });
    const cuerpo = await r.json();
    cumpleLaEspecificacion("ErrorOAuth", cuerpo);
    assertEquals([r.status, cuerpo], [401, { error: "invalid_client", error_description: "La aserción del cliente no es válida." }], caso);
  }
  assertEquals((await e.token({}, { ip: "198.51.100.1" })).status, 401, "otra IP");
  assertEquals((await e.token({}, { ip: "" })).status, 401, "sin IP");
  assertEquals((await entorno({ cliente: { activo: false } }).token()).status, 401, "inactiva");
  assertEquals(e.db.filas("api_fichas"), []);
  assertEquals((await e.token({ client_assertion: buena })).status, 200, "la buena sigue sirviendo");
});

Deno.test("una aserción sirve una sola vez", async () => {
  const e = entorno();
  const client_assertion = await asercion();
  assertEquals((await e.token({ client_assertion })).status, 200);
  assertEquals((await e.token({ client_assertion })).status, 401);
});

Deno.test("un pedido mal armado contesta con los códigos de OAuth", async () => {
  const e = entorno();
  const caso = async (r: Response) => [r.status, (await r.json()).error];
  assertEquals(await caso(await e.token({ grant_type: "password" })), [400, "unsupported_grant_type"]);
  assertEquals(await caso(await e.token({ client_secret: "x" })), [400, "invalid_request"]);
  assertEquals(await caso(await e.token({ client_assertion_type: "otro" })), [400, "invalid_request"]);
  assertEquals(await caso(await e.token({}, { cuerpo: "grant_type=client_credentials&grant_type=client_credentials" })), [400, "invalid_request"]);
  assertEquals(await caso(await entorno({ cliente: { alcances: ["evaluaciones:leer"] } }).token({ scope: "evaluaciones:crear" })), [400, "invalid_scope"]);
});

Deno.test("cada operación de la especificación pide el alcance que la especificación dice", () => {
  for (const [ruta, metodos] of Object.entries(especificacion.paths as Fila)) {
    for (const [metodo, op] of Object.entries(metodos as Fila)) {
      const alcance = op.security?.[0]?.oauth2?.[0] ?? null;
      assertEquals(alcanceDeLaOperacion(metodo.toUpperCase(), ruta.replace("{id}", "ev_01JABCD2EFGH3JKMN4PQRS5TVW")), alcance, `${metodo} ${ruta}`);
    }
  }
});

Deno.test("la ficha vale para sus alcances, desde sus IP, 10 minutos y mientras la credencial esté activa", async () => {
  const e = entorno();
  const f = await e.ficha({ scope: "simulaciones:crear" });
  const simulacion = { monto: 5000, plazoMeses: 24 };
  assertEquals((await e.con(f, "POST", "/simulaciones", simulacion)).status, 200);
  const sinAlcance = await e.con(f, "POST", "/evaluaciones", pedido("0000000001"));
  assertEquals([sinAlcance.status, (await sinAlcance.json()).codigo], [403, "sin-permiso"]);
  assert(sinAlcance.headers.get("WWW-Authenticate")?.includes("evaluaciones:crear"));
  assertEquals((await e.con(f, "POST", "/simulaciones", simulacion, "198.51.100.1")).status, 403);
  assertEquals((await e.con("csf_" + "a".repeat(43), "POST", "/simulaciones", simulacion)).status, 401);
  // Quitarle el alcance a la credencial vale para la ficha ya emitida.
  await e.db.from("api_clientes").update({ alcances: ["evaluaciones:leer"] }).eq("client_id", "prueba");
  assertEquals((await e.con(f, "POST", "/simulaciones", simulacion)).status, 403);
  await e.db.from("api_clientes").update({ alcances: [...ALCANCES], activo: false }).eq("client_id", "prueba");
  assertEquals((await e.con(f, "POST", "/simulaciones", simulacion)).status, 401);
  await e.db.from("api_clientes").update({ activo: true }).eq("client_id", "prueba");
  assertEquals((await e.con(f, "POST", "/simulaciones", simulacion)).status, 200);
  e.adelantar(601_000);
  assertEquals((await e.con(f, "POST", "/simulaciones", simulacion)).status, 401);
});

Deno.test("una credencial de sandbox no llega a una persona de verdad por ningún camino", async () => {
  const e = entorno();
  const f = await e.ficha();
  const ajena = { origen: "api", identificacion: DE_NADIE, referencia: "ajena", pasos: [], modalidad: "basico" };
  await e.db.from("solicitudes").insert(ajena);
  // Una cédula bien formada e inventada (provincia 01, dígito verificador 9).
  const BIEN_FORMADA = "0100000009";
  for (const [ruta, cuerpo] of [
    ["/evaluaciones", pedido(BIEN_FORMADA)],
    ["/capacidades-de-pago", { identificacion: BIEN_FORMADA, solicitud: { monto: 5000, plazoMeses: 24 } }],
    ["/estimaciones-de-ingreso", { identificacion: BIEN_FORMADA }],
  ] as const) {
    const r = await e.con(f, "POST", ruta, cuerpo);
    assertEquals([r.status, (await r.json()).codigo], [400, "identificacion-invalida"], ruta);
  }
  assertEquals(await (await e.con(f, "GET", "/evaluaciones?referencia=ajena")).json(), { evaluaciones: [] });
  assertEquals(e.db.filas("solicitudes").length, 1);

  const r = await e.con(f, "POST", "/evaluaciones", pedido("0000000001"));
  assertEquals(r.status, 202);
  const { id } = await r.json();
  assertEquals((await e.con(f, "GET", `/evaluaciones/${id}`)).status, 200);
  const nueva = e.db.filas("solicitudes")[1];
  assertEquals([nueva.api_cliente, nueva.creada_por], ["prueba", CUENTA]);
});

Deno.test("una credencial de producción no usa las identificaciones de prueba ni ve lo simulado", async () => {
  const e = entorno({ cliente: { sandbox: false } });
  const f = await e.ficha();
  await e.db.from("solicitudes").insert({ origen: "api", identificacion: "0000000001", referencia: "simulada", pasos: [], modalidad: "basico" });
  const r = await e.con(f, "POST", "/evaluaciones", pedido("0000000001"));
  assertEquals([r.status, (await r.json()).codigo], [400, "identificacion-invalida"]);
  assertEquals(await (await e.con(f, "GET", "/evaluaciones?referencia=simulada")).json(), { evaluaciones: [] });
});

Deno.test("con el interruptor apagado no hay fichas ni valen las que hubiera", async () => {
  const e = entorno({ encendido: false });
  assert((await e.token()).status >= 401);
  assertEquals((await e.con("csf_" + "a".repeat(43), "POST", "/simulaciones", { monto: 5000, plazoMeses: 24 })).status, 401);
  assertEquals(e.db.filas("api_fichas"), []);
  // Y con el sandbox apagado, una credencial de sandbox no pasa a consultar de verdad.
  const sinSandbox = entorno({ sandboxActivo: false });
  assertEquals((await sinSandbox.con(await sinSandbox.ficha(), "POST", "/evaluaciones", pedido("0000000001"))).status, 503);
});

Deno.test("cada pedido de una credencial cuenta, también las lecturas", async () => {
  const e = entorno();
  await e.db.from("config_operativa").insert({ clave: "api_tope_pedidos_por_minuto", valor: 2 });
  const f = await e.ficha();
  const leer = () => e.con(f, "GET", "/evaluaciones?referencia=ninguna");
  const estados = [(await leer()).status, (await leer()).status];
  const r = await leer();
  // Si la prueba cae justo en el cambio de minuto, la tercera entra en otra ventana.
  if (e.db.filas("api_consumo").length === 1) assertEquals([...estados, r.status, (await r.json()).codigo], [200, 200, 429, "limite-de-velocidad"]);
});
