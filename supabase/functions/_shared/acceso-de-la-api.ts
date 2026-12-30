// Con qué entra una institución a la API: `POST /oauth/token` (credenciales de
// cliente con `private_key_jwt`, RFC 6749 4.4 y RFC 7523) y la ficha de 10 minutos
// que devuelve. Decisión D2; las tablas, en la 166.
//
// La institución firma una aserción con su clave privada y acá se verifica con la
// pública: de este lado no hay ningún secreto suyo. La ficha es un número al azar
// y la base guarda sólo su huella: no hay una clave de firma que cuidar, no existe
// la ficha «sin firma» ni la de otra audiencia, y desactivar la credencial vale en
// el pedido siguiente.
//
// Por qué no se explica qué falló: que la credencial no exista, que la firma no
// valga o que la IP no esté permitida contestan lo mismo. El motivo queda en el
// registro de la función, sin la aserción.

import { VERSION_DE_LA_API } from "./evaluacion-de-la-api.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;

export const ALCANCES = ["evaluaciones:crear", "evaluaciones:leer", "decisiones:escribir", "simulaciones:crear", "capacidades:crear", "estimaciones:crear"] as const;
export type Alcance = typeof ALCANCES[number];

export const VIDA_DE_LA_FICHA_S = 600;
const VIDA_MAXIMA_DE_LA_ASERCION_S = 300;
// El reloj de la institución puede ir algo corrido.
const TOLERANCIA_DEL_RELOJ_S = 30;
const TAMANO_MAXIMO = 8 * 1024;
const TIPO_DE_ASERCION = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer";
export const PREFIJO_DE_LA_FICHA = "csf_";

/** Quién llama a la API: una credencial de la institución. */
export interface ClienteDeLaApi {
  clientId: string;
  cuentaId: string;
  sandbox: boolean;
  alcances: string[];
}

async function sha256(texto: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const aBase64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

function deBase64url(texto: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(texto)) return null;
  try {
    return Uint8Array.from(atob(texto.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function objetoDeBase64url(texto: string): Fila | null {
  const bytes = deBase64url(texto);
  if (!bytes) return null;
  try {
    const v = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * La IP de quien llama. `cf-connecting-ip` la pone Cloudflare, que está delante de
 * las funciones de Supabase, y pisa la que mande el cliente. `x-forwarded-for` no
 * sirve: su primer valor lo puede escribir cualquiera. Sin ella no hay IP permitida.
 */
export const ipDelPedido = (req: Request): string => (req.headers.get("cf-connecting-ip") ?? "").trim();

// El algoritmo lo dice la CLAVE registrada y no la aserción: así «alg: none», o
// firmar con HMAC usando la clave pública como secreto, no son ni una opción.
function algoritmoDe(jwk: Fila) {
  if (jwk?.kty === "EC" && jwk.crv === "P-256") return { alg: "ES256", importar: { name: "ECDSA", namedCurve: "P-256" }, verificar: { name: "ECDSA", hash: "SHA-256" } };
  if (jwk?.kty === "RSA" && (deBase64url(String(jwk.n ?? ""))?.length ?? 0) >= 256) return { alg: "PS256", importar: { name: "RSA-PSS", hash: "SHA-256" }, verificar: { name: "RSA-PSS", saltLength: 32 } };
  return null;
}

async function firmaValida(jwk: Fila, alg: unknown, firmado: string, firma: Uint8Array<ArrayBuffer>): Promise<boolean> {
  const a = algoritmoDe(jwk);
  if (!a || a.alg !== alg) return false;
  try {
    // Sólo lo que hace a la clave: un `use` o un `key_ops` raro del registro no la invalida.
    const limpia = jwk.kty === "EC" ? { kty: "EC", crv: jwk.crv, x: jwk.x, y: jwk.y } : { kty: "RSA", n: jwk.n, e: jwk.e };
    const clave = await crypto.subtle.importKey("jwk", limpia, a.importar, false, ["verify"]);
    return await crypto.subtle.verify(a.verificar, clave, firma, new TextEncoder().encode(firmado));
  } catch {
    return false;
  }
}

export interface AsercionLeida {
  clientId: string;
  alg: unknown;
  kid: unknown;
  jti: string;
  venceEl: Date;
  firmado: string;
  firma: Uint8Array<ArrayBuffer>;
}

/** Todo lo que se puede revisar sin la clave. Devuelve el motivo del rechazo, que no sale de acá. */
export function leerAsercion(texto: string, audiencia: string, ahora: Date): AsercionLeida | string {
  const partes = texto.split(".");
  if (partes.length !== 3) return "forma";
  const cabecera = objetoDeBase64url(partes[0]);
  const c = objetoDeBase64url(partes[1]);
  const firma = deBase64url(partes[2]);
  if (!cabecera || !c || !firma) return "forma";
  // Una extensión crítica que no se entiende obliga a rechazar (RFC 7515, 4.1.11).
  if (cabecera.crit !== undefined) return "extension critica";
  if (typeof c.iss !== "string" || c.iss !== c.sub || c.iss.length > 64) return "emisor";
  const audiencias = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (audiencias.length !== 1 || audiencias[0] !== audiencia) return "audiencia";
  const s = ahora.getTime() / 1000;
  if (typeof c.exp !== "number" || !Number.isFinite(c.exp) || c.exp <= s - TOLERANCIA_DEL_RELOJ_S) return "vencida";
  if (c.exp > s + VIDA_MAXIMA_DE_LA_ASERCION_S + TOLERANCIA_DEL_RELOJ_S) return "vence demasiado tarde";
  for (const desde of [c.nbf, c.iat]) if (desde !== undefined && !(typeof desde === "number" && desde <= s + TOLERANCIA_DEL_RELOJ_S)) return "todavia no vale";
  if (typeof c.jti !== "string" || c.jti.length < 1 || c.jti.length > 255) return "jti";
  return { clientId: c.iss, alg: cabecera.alg, kid: cabecera.kid, jti: c.jti, venceEl: new Date((c.exp + TOLERANCIA_DEL_RELOJ_S) * 1000), firmado: `${partes[0]}.${partes[1]}`, firma };
}

type CodigoOAuth = "invalid_request" | "invalid_client" | "unsupported_grant_type" | "invalid_scope";

// deno-lint-ignore no-explicit-any
export async function pedirFicha(req: Request, { db, audiencia, base, ahora = new Date() }: { db: any; audiencia: string; base: Record<string, string>; ahora?: Date }): Promise<Response> {
  const cabeceras = { ...base, "content-type": "application/json" };
  const rechazo = (error: CodigoOAuth, descripcion: string) => new Response(JSON.stringify({ error, error_description: descripcion }), { status: error === "invalid_client" ? 401 : 400, headers: cabeceras });
  const sinCliente = (motivo: string) => {
    console.warn("oauth/token: rechazada", motivo);
    return rechazo("invalid_client", "La aserción del cliente no es válida.");
  };

  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/x-www-form-urlencoded")) return rechazo("invalid_request", "El cuerpo va como application/x-www-form-urlencoded.");
  const texto = await req.text();
  if (texto.length > TAMANO_MAXIMO) return rechazo("invalid_request", "El cuerpo es demasiado grande.");
  const form = new URLSearchParams(texto);
  const claves = [...form.keys()];
  // Un parámetro repetido no se resuelve eligiendo uno (RFC 6749, 3.2).
  if (new Set(claves).size !== claves.length) return rechazo("invalid_request", "Hay un parámetro repetido.");
  if (claves.some((k) => !["grant_type", "client_assertion_type", "client_assertion", "scope"].includes(k))) return rechazo("invalid_request", "Hay un parámetro que no existe en la especificación de la API.");
  if (!form.get("grant_type")) return rechazo("invalid_request", "Falta grant_type.");
  if (form.get("grant_type") !== "client_credentials") return rechazo("unsupported_grant_type", "Sólo se acepta client_credentials.");
  const asercion = form.get("client_assertion") ?? "";
  if (form.get("client_assertion_type") !== TIPO_DE_ASERCION || asercion === "" || asercion.length > 4096) return rechazo("invalid_request", "Falta la aserción del cliente o su tipo no es el de la especificación.");

  const leida = leerAsercion(asercion, audiencia, ahora);
  if (typeof leida === "string") return sinCliente(leida);
  const { data, error } = await db.rpc("cliente_de_la_api", { p_client_id: leida.clientId, p_ip: ipDelPedido(req) });
  if (error) throw new Error("no se pudo leer la credencial");
  const cliente = data?.[0] as Fila | undefined;
  if (!cliente) return sinCliente("credencial desconocida o inactiva");
  const candidatas = (cliente.claves_publicas as Fila[]).filter((k) => leida.kid === undefined || k.kid === undefined || k.kid === leida.kid);
  let firmada = false;
  for (const k of candidatas) firmada ||= await firmaValida(k, leida.alg, leida.firmado, leida.firma);
  if (!firmada) return sinCliente("firma");
  if (!cliente.ip_permitida) return sinCliente("ip no permitida");

  const pedidos = form.get("scope")?.split(" ").filter(Boolean) ?? [];
  const alcances = pedidos.length > 0 ? [...new Set(pedidos)] : (cliente.alcances as string[]);
  if (alcances.some((a) => !cliente.alcances.includes(a))) return rechazo("invalid_scope", "El alcance pedido no está habilitado para este cliente.");

  const ficha = PREFIJO_DE_LA_FICHA + aBase64url(crypto.getRandomValues(new Uint8Array(32)));
  const { data: emitida, error: errorAlEmitir } = await db.rpc("emitir_ficha_de_la_api", {
    p_client_id: cliente.client_id,
    p_asercion: await sha256(leida.jti),
    p_asercion_vence: leida.venceEl.toISOString(),
    p_ficha: await sha256(ficha),
    p_alcances: alcances,
    p_ficha_vence: new Date(ahora.getTime() + VIDA_DE_LA_FICHA_S * 1000).toISOString(),
  });
  if (errorAlEmitir) throw new Error("no se pudo emitir la ficha");
  if (emitida !== true) return sinCliente("asercion ya usada");
  await db.from("audit_log").insert({ actor: cliente.cuenta_id, action: "api.ficha", client_id: null, meta: { api_cliente: cliente.client_id, alcances, version: VERSION_DE_LA_API } });
  return new Response(JSON.stringify({ access_token: ficha, token_type: "Bearer", expires_in: VIDA_DE_LA_FICHA_S, scope: alcances.join(" ") }), { status: 200, headers: cabeceras });
}

/** La credencial de una ficha. Null: no existe, venció o la credencial está inactiva. */
export async function clienteDeLaFicha(
  req: Request,
  // deno-lint-ignore no-explicit-any
  db: any,
): Promise<{ cliente: ClienteDeLaApi; ipPermitida: boolean } | null> {
  const ficha = /^Bearer (csf_[A-Za-z0-9_-]{43})$/i.exec(req.headers.get("Authorization") ?? "")?.[1];
  if (!ficha) return null;
  const { data, error } = await db.rpc("ficha_de_la_api", { p_ficha: await sha256(ficha), p_ip: ipDelPedido(req) });
  if (error) throw new Error("no se pudo leer la ficha");
  const f = data?.[0] as Fila | undefined;
  if (!f) return null;
  return { cliente: { clientId: f.client_id, cuentaId: f.cuenta_id, sandbox: f.sandbox, alcances: f.alcances }, ipPermitida: f.ip_permitida === true };
}

/** Qué alcance pide cada operación (`security` de cada una en api/openapi.yaml). */
export function alcanceDeLaOperacion(metodo: string, ruta: string): Alcance | null {
  if (ruta === "/evaluaciones") return metodo === "POST" ? "evaluaciones:crear" : metodo === "GET" ? "evaluaciones:leer" : null;
  if (metodo === "GET" && /^\/evaluaciones\/[^/]+$/.test(ruta)) return "evaluaciones:leer";
  if (metodo !== "POST") return null;
  if (/^\/evaluaciones\/[^/]+\/cancelacion$/.test(ruta)) return "evaluaciones:crear";
  if (/^\/evaluaciones\/[^/]+\/decision$/.test(ruta)) return "decisiones:escribir";
  if (ruta === "/simulaciones") return "simulaciones:crear";
  if (ruta === "/capacidades-de-pago") return "capacidades:crear";
  if (ruta === "/estimaciones-de-ingreso") return "estimaciones:crear";
  return null;
}
