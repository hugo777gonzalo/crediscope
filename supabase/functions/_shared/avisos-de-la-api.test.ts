// El aviso firmado: la firma, a quién se le puede mandar, los reintentos y qué
// lleva. Nada sale a la red: `enviar` y `resolver` son de la prueba.
//
// deno test --no-lock --node-modules-dir=none --allow-env --allow-read=supabase/functions,api supabase/functions/

import { createHmac, randomBytes } from "node:crypto";
import { assert, assertEquals } from "jsr:@std/assert@1.0.19";
import { esIpPublica, proximoIntento, REINTENTOS_MS, rondaDeAvisos, sePuedeAvisar } from "./avisos-de-la-api.ts";
import { baseEnMemoria } from "./base-en-memoria-de-prueba.ts";
import { idDeLaEvaluacion } from "./cola-de-evaluaciones.ts";
import { cumpleLaEspecificacion } from "./especificacion-de-prueba.ts";

const PUBLICA = () => Promise.resolve(["8.8.8.8"]);
const DESTINO = "https://avisos.institucion.example/crediscope";

async function entorno(responder: (url: string, opciones: RequestInit) => Promise<Response>, resolver = PUBLICA) {
  let hora = Date.parse("2026-10-09T15:00:00Z");
  const db = baseEnMemoria(() => new Date(hora));
  const secreto = `whsec_${randomBytes(32).toString("base64")}`;
  const { data: s } = await db.from("solicitudes").insert({ origen: "api", estado: "evaluada", api_cliente: "cliente-de-prueba", identificacion: "0000000001", referencia: "SOL-1", pasos: [] }).select().single();
  const ahora = () => new Date(hora);
  await db.from("api_avisos").insert({ solicitud_id: s.id, url: DESTINO, secreto, estado: "pendiente", intentos: 0, ocurrido_el: ahora().toISOString(), proximo_intento_el: ahora().toISOString() });
  const envios: { url: string; opciones: RequestInit }[] = [];
  const enviar = ((url: string, opciones: RequestInit) => {
    envios.push({ url, opciones });
    return responder(url, opciones);
  }) as typeof fetch;
  const alEquipo: { tipo: string; referencia: string; titulo: string; cuerpo?: string }[] = [];
  const ronda = () => rondaDeAvisos({ db, enviar, resolver, ahora, alEquipo: (_db, a) => (alEquipo.push(a), Promise.resolve(true)) });
  return { alEquipo, db, s, secreto, envios, ronda, irA: (ms: number) => (hora = ms), ahora };
}

Deno.test("el aviso va firmado, cumple la especificación y no lleva nada de la persona", async () => {
  const e = await entorno(() => Promise.resolve(new Response(null, { status: 204 })));
  assertEquals(await e.ronda(), { reclamados: 1, entregados: 1 });
  const { url, opciones } = e.envios[0];
  const h = opciones.headers as Record<string, string>;
  const cuerpo = opciones.body as string;
  assertEquals([url, opciones.redirect], [DESTINO, "manual"]);
  cumpleLaEspecificacion("Aviso", JSON.parse(cuerpo));
  assertEquals(JSON.parse(cuerpo), { tipo: "evaluacion.terminada", id: idDeLaEvaluacion(e.s.id), estado: "completada", referencia: "SOL-1", ocurridoEl: "2026-10-09T15:00:00.000Z" });
  assert(!cuerpo.includes("0000000001"));
  // La cuenta la hace otra biblioteca, como la haría la institución.
  const firma = createHmac("sha256", atob(e.secreto.slice(6)).split("").reduce((b, c, i) => (b[i] = c.charCodeAt(0), b), new Uint8Array(32))).update(`${h["webhook-id"]}.${h["webhook-timestamp"]}.${cuerpo}`).digest("base64");
  assertEquals(h["webhook-signature"], `v1,${firma}`);
  assertEquals(h["webhook-timestamp"], String(Date.parse("2026-10-09T15:00:00Z") / 1000));
  assertEquals([e.db.filas("api_avisos")[0].estado, (await e.ronda()).reclamados], ["entregado", 0]);
});

Deno.test("si no contesta 2xx se reintenta con el mismo id durante 24 horas y después queda no entregado", async () => {
  const e = await entorno(() => Promise.resolve(new Response("cualquier cosa", { status: 500 })));
  const inicio = e.ahora().getTime();
  for (let i = 0; i <= REINTENTOS_MS.length; i++) {
    assertEquals((await e.ronda()).reclamados, 1, `intento ${i + 1}`);
    const a = e.db.filas("api_avisos")[0];
    assertEquals(a.ultimo_resultado, "http_500");
    if (i === REINTENTOS_MS.length) break;
    const proximo = Date.parse(a.proximo_intento_el);
    assert(proximo - inicio >= REINTENTOS_MS[i] && proximo - inicio <= REINTENTOS_MS[i] * 1.1 + 1, `intento ${i + 1}: ${proximo - inicio}`);
    assertEquals((await e.ronda()).reclamados, 0);
    e.irA(proximo);
  }
  assertEquals(e.db.filas("api_avisos")[0].estado, "no_entregado");
  // Al equipo se le dice una vez, al rendirse, sin nada de la persona.
  assertEquals(e.alEquipo.map((a) => [a.tipo, a.referencia]), [["aviso_de_la_api_no_entregado", "cliente-de-prueba:2026-10-10"]]);
  assert(!JSON.stringify(e.alEquipo).includes("0000000001") && !JSON.stringify(e.alEquipo).includes("SOL-1"));
  assertEquals(new Set(e.envios.map((x) => (x.opciones.headers as Record<string, string>)["webhook-id"])).size, 1);
});

Deno.test("una redirección, un corte y un plazo vencido cuentan como no entregado", async () => {
  const casos: [() => Promise<Response>, string][] = [
    [() => Promise.resolve(new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } })), "http_302"],
    [() => Promise.reject(new TypeError("x")), "sin_conexion"],
    [() => Promise.reject(new DOMException("x", "TimeoutError")), "sin_respuesta"],
  ];
  for (const [responder, resultado] of casos) {
    const e = await entorno(responder);
    assertEquals((await e.ronda()).entregados, 0);
    const a = e.db.filas("api_avisos")[0];
    assertEquals([a.estado, a.ultimo_resultado, e.envios.length], ["pendiente", resultado, 1]);
  }
});

Deno.test("no se le manda a una dirección que resuelve a la red interna", async () => {
  const e = await entorno(() => Promise.resolve(new Response(null, { status: 200 })), () => Promise.resolve(["8.8.8.8", "169.254.169.254"]));
  await e.ronda();
  assertEquals([e.envios.length, e.db.filas("api_avisos")[0].ultimo_resultado], [0, "direccion_no_permitida"]);

  assert(await sePuedeAvisar(DESTINO, PUBLICA));
  for (const mala of ["http://a.example/", "https://a.example:8443/", "https://u:c@a.example/", "https://127.0.0.1/", "https://[::1]/", "https://2130706433/", "https://localhost/", "basura"]) {
    assert(!(await sePuedeAvisar(mala, PUBLICA)), mala);
  }
  // Sin poder resolver el nombre, no se manda.
  assert(!(await sePuedeAvisar(DESTINO, () => Promise.reject(new Error("x")))));
});

Deno.test("qué IP son públicas", () => {
  for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "100.128.0.1", "2606:4700::1111"]) assert(esIpPublica(ip), ip);
  for (const ip of ["10.1.2.3", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.1.1", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "999.1.1.1", "::1", "::ffff:10.0.0.1", "fe80::1", "fd00::1", "2002:0a00:0001::", "2001:db8::1", "", "x"]) {
    assert(!esIpPublica(ip), ip);
  }
});

Deno.test("un intento atrasado no se programa en el pasado", () => {
  const ocurrido = new Date("2026-10-09T15:00:00Z");
  const tarde = new Date("2026-10-09T17:00:00Z");
  assertEquals(proximoIntento(ocurrido, 1, tarde, 0)?.toISOString(), "2026-10-09T17:00:30.000Z");
  assertEquals(proximoIntento(ocurrido, 9, tarde, 0), null);
});
