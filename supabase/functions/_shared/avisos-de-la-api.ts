// El aviso firmado de que una evaluación terminó (api/openapi.yaml, webhook
// `evaluacion.terminada`; Standard Webhooks). Lleva el id y el estado, nada de la
// persona: el resultado se lee con la credencial de la institución. Las filas y los
// reclamos, en la 168; lo corre `procesar-evaluaciones`.

import { estadoDeLaApi, type FilaDeLaCola, idDeLaEvaluacion } from "./cola-de-evaluaciones.ts";
import { avisar } from "./notificador.ts";

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;

const PLAZO_MS = 10_000;
const MINUTO = 60_000;
const HORA = 60 * MINUTO;
/** A cuánto de que ocurrió va cada reintento, después del primer envío. */
export const REINTENTOS_MS = [MINUTO, 5 * MINUTO, 15 * MINUTO, HORA, 3 * HORA, 6 * HORA, 12 * HORA, 24 * HORA];

/** Cuándo va el próximo intento, o null si ya no quedan. El azar evita que mil avisos caídos vuelvan juntos. */
export function proximoIntento(ocurridoEl: Date, intentos: number, ahora: Date, azar: number = Math.random()): Date | null {
  const desde = REINTENTOS_MS[intentos - 1];
  if (desde === undefined) return null;
  return new Date(Math.max(ocurridoEl.getTime() + desde, ahora.getTime() + 30_000) + azar * Math.min(desde * 0.1, 5 * MINUTO));
}

const PRIVADAS_V4: [string, number][] = [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]];
const numeroV4 = (ip: string) => ip.split(".").reduce((n, x) => n * 256 + Number(x), 0);

/** Si una IP es pública. Ante la duda, no: de IPv6 sólo 2000::/3, sin los rangos que envuelven una IPv4. */
export function esIpPublica(ip: string): boolean {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    if (ip.split(".").some((x) => Number(x) > 255)) return false;
    return !PRIVADAS_V4.some(([red, bits]) => Math.floor(numeroV4(ip) / 2 ** (32 - bits)) === Math.floor(numeroV4(red) / 2 ** (32 - bits)));
  }
  return /^[23][0-9a-f]{3}:/i.test(ip) && !/^(2001:0{0,4}:|2001:db8:|2002:)/i.test(ip);
}

export type Resolver = (nombre: string, tipo: "A" | "AAAA") => Promise<string[]>;

/**
 * Si se le puede mandar: https, sin puerto ni usuario, un nombre y no una IP, y que
 * TODAS las IP a las que resuelve sean públicas. Entre esta consulta y el envío el
 * nombre podría cambiar de IP: por eso la dirección la registra sólo CrediScope.
 */
export async function sePuedeAvisar(direccion: string, resolver: Resolver): Promise<boolean> {
  let u: URL;
  try {
    u = new URL(direccion);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.port || u.username || u.password || !/\.[a-z][a-z0-9-]*$/i.test(u.hostname)) return false;
  const ips = (await Promise.all((["A", "AAAA"] as const).map((t) => resolver(u.hostname, t).catch(() => [])))).flat();
  return ips.length > 0 && ips.every(esIpPublica);
}

export async function firmar(secreto: string, id: string, marca: number, cuerpo: string): Promise<string> {
  const bytes = Uint8Array.from(atob(secreto.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  const clave = await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(`${id}.${marca}.${cuerpo}`)));
  return `v1,${btoa(String.fromCharCode(...firma))}`;
}

export interface DependenciasDeLosAvisos {
  // Cliente de servicio de supabase-js.
  // deno-lint-ignore no-explicit-any
  db: any;
  enviar?: typeof fetch;
  resolver?: Resolver;
  /** El aviso a nosotros, por el canal del vigía. */
  alEquipo?: typeof avisar;
  ahora?: () => Date;
}

export async function rondaDeAvisos({ db, enviar = fetch, resolver = (n, t) => Deno.resolveDns(n, t) as Promise<string[]>, alEquipo = avisar, ahora = () => new Date() }: DependenciasDeLosAvisos): Promise<{ reclamados: number; entregados: number }> {
  async function mandar(a: Fila): Promise<string> {
    const { data: s } = await db.from("solicitudes").select("*").eq("id", a.solicitud_id).maybeSingle();
    if (!s) return "sin_solicitud";
    if (!(await sePuedeAvisar(a.url, resolver))) return "direccion_no_permitida";
    const cuerpo = JSON.stringify({ tipo: "evaluacion.terminada", id: idDeLaEvaluacion(s.id), estado: estadoDeLaApi(s as FilaDeLaCola), referencia: s.referencia, ocurridoEl: new Date(a.ocurrido_el).toISOString() });
    const id = `msg_${String(a.id).replaceAll("-", "")}`;
    const marca = Math.floor(ahora().getTime() / 1000);
    try {
      const r = await enviar(a.url, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "CrediScope", "webhook-id": id, "webhook-timestamp": String(marca), "webhook-signature": await firmar(a.secreto, id, marca, cuerpo) },
        body: cuerpo,
        // Una redirección podría llevar a una dirección interna: cuenta como no entregado.
        redirect: "manual",
        signal: AbortSignal.timeout(PLAZO_MS),
      });
      // Lo que contesta no se lee: puede ser cualquier cosa y de cualquier tamaño.
      await r.body?.cancel().catch(() => {});
      return `http_${r.status}`;
    } catch (err) {
      return (err as Error)?.name === "TimeoutError" ? "sin_respuesta" : "sin_conexion";
    }
  }

  // Uno por credencial y por día: una dirección caída deja cientos de avisos sin entregar, y cientos de mensajes iguales no se leen.
  async function contarleAlEquipo(a: Fila, resultado: string): Promise<void> {
    const { data: s } = await db.from("solicitudes").select("api_cliente").eq("id", a.solicitud_id).maybeSingle();
    if (!s) return;
    const dia = new Date(ahora().getTime() - 5 * HORA).toISOString().slice(0, 10);
    await alEquipo(db, {
      tipo: "aviso_de_la_api_no_entregado",
      referencia: `${s.api_cliente}:${dia}`,
      titulo: "Una institución no está recibiendo los avisos de la API",
      cuerpo: `Credencial ${s.api_cliente}. Pasaron 24 horas de reintentos; el último dio ${resultado}. La institución puede leer el resultado consultando la evaluación. Conviene avisarle y revisar la dirección registrada.`,
    });
  }

  async function atender(a: Fila): Promise<boolean> {
    const resultado = await mandar(a).catch(() => "error_interno");
    const entregado = /^http_2\d\d$/.test(resultado);
    const hora = ahora();
    const proximo = entregado ? null : proximoIntento(new Date(a.ocurrido_el), a.intentos, hora);
    const { error } = await db
      .from("api_avisos")
      .update({
        ultimo_resultado: resultado,
        reclamado_hasta: null,
        estado: entregado ? "entregado" : proximo ? "pendiente" : "no_entregado",
        ...(entregado ? { entregado_el: hora.toISOString() } : {}),
        ...(proximo ? { proximo_intento_el: proximo.toISOString() } : {}),
      })
      .eq("id", a.id)
      // Si el reclamo venció y otro ya lo tomó, manda el otro.
      .eq("intentos", a.intentos);
    if (error) console.error("avisos-de-la-api: no se pudo anotar", error.code);
    if (!entregado && !proximo) {
      console.error("avisos-de-la-api: aviso no entregado en 24 horas", a.id, resultado);
      await contarleAlEquipo(a, resultado).catch((err) => console.error("avisos-de-la-api: no se pudo avisar al equipo", (err as Error)?.name));
    }
    return entregado;
  }

  const { data, error } = await db.rpc("reclamar_avisos_de_la_api", { p_max: 8 });
  if (error) {
    console.error("avisos-de-la-api: no se pudo reclamar", error.code);
    return { reclamados: 0, entregados: 0 };
  }
  const suertes = await Promise.all(((data ?? []) as Fila[]).map(atender));
  return { reclamados: suertes.length, entregados: suertes.filter(Boolean).length };
}
