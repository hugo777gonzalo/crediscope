// Prueba en un Postgres en memoria las funciones de la base que guardan la Respuesta y el Seguimiento de una solicitud (169):
//
//   node scripts/probar-respuesta-y-seguimiento.mjs
//
// Lo que decide TypeScript lo prueba `deno test`; acá, lo que decide la base: quién puede pasar de qué a qué, qué queda en cada historial,
// que una evaluación de la API se cierre si la persona desiste, y que repetir un pedido no anote dos veces.
//
// Sin base alojada, sin red y sin datos de personas: corre en cada PR.
//
// AVISO: este archivo no pasa por lint ni build.

import fs from "node:fs";
import path from "node:path";
import { baseVacia, comoRol, enTransaccion } from "./_comun/base-simulada.mjs";
import { RAIZ, rellenar } from "./_comun/bases.mjs";

process.on("uncaughtException", (e) => {
  console.error(`La prueba se cortó: ${e.message}`);
  process.exit(1);
});

const MARCADORES = { PROYECTO_URL: "https://base-de-prueba.invalid", VIGIA_CLAVE: "clave-de-prueba" };
const leer = (...partes) => rellenar(fs.readFileSync(path.join(RAIZ, "supabase", ...partes), "utf8").replaceAll("\r\n", "\n"), MARCADORES);
const { version } = JSON.parse(fs.readFileSync(path.join(RAIZ, "supabase", "linea-base", "huellas.json"), "utf8"));

let fallas = 0;
const comprobar = (que, visto, esperado) => {
  const [a, b] = [JSON.stringify(visto), JSON.stringify(esperado)];
  if (a !== b) fallas++;
  console.log(`${a === b ? "  OK   " : "  FALLA"} ${que}${a === b ? "" : `\n          esperado ${b}\n          visto    ${a}`}`);
};

const db = await baseVacia();
await enTransaccion(db, leer("linea-base", "linea-base.sql"));
const siguen = fs.readdirSync(path.join(RAIZ, "supabase", "migrations")).filter((f) => /^\d+_.*\.sql$/.test(f) && Number.parseInt(f) > version);
for (const f of siguen.sort((a, b) => Number.parseInt(a) - Number.parseInt(b))) await enTransaccion(db, leer("migrations", f));

const filas = async (sql, valores) => (await db.query(sql, valores)).rows;
const error = async (hacer) => hacer().then(() => null, (e) => e.message);
const [{ id: analista }] = await filas("insert into auth.users (email, raw_user_meta_data) values ('analista@prueba.invalid', '{}') returning id");

async function solicitud(datos = {}) {
  const fila = { identificacion: "0000000001", creada_por: analista, modalidad: "basico", estado: "evaluada", origen: "pantalla", pasos: "[]", ...datos };
  const claves = Object.keys(fila);
  return (await filas(`insert into solicitudes (${claves.join(", ")}) values (${claves.map((_, i) => `$${i + 1}`).join(", ")}) returning *`, Object.values(fila)))[0];
}
const ver = async (id) => (await filas("select * from solicitudes where id = $1", [id]))[0];
const responder = (id, respuesta, condiciones = null, motivo = "Cumple la política.") => filas("select * from responder_solicitud($1, $2, $3, $4, $5)", [id, respuesta, condiciones, motivo, analista]);
const seguir = (id, seguimiento, motivo = null) => filas("select * from seguir_solicitud($1, $2, $3, $4)", [id, seguimiento, motivo, analista]);
const reabrir = (id, motivo = "Trajo otro documento.") => filas("select * from reabrir_solicitud($1, $2, $3)", [id, motivo, analista]);

console.log("== Responder");
{
  const s = await solicitud();
  comprobar("Con condiciones guarda cuáles, en la vigente y en el historial", (await responder(s.id, "aprobado_con_condiciones", { monto: 3000, plazoMeses: 24 })).map((f) => [f.decision, f.decision_condiciones.monto, f.decisiones.at(-1).condiciones.plazoMeses]), [["aprobado_con_condiciones", 3000, 24]]);
  comprobar("Una segunda respuesta no pisa la primera", (await responder(s.id, "rechazado")).length, 0);
  comprobar("Con condiciones pero sin decir cuáles, no", Boolean(await error(async () => responder((await solicitud()).id, "aprobado_con_condiciones", {}))), true);
  comprobar("Sin motivo, no", Boolean(await error(async () => responder((await solicitud()).id, "aprobado", null, "  "))), true);
  comprobar("Aprobada como se pidió no guarda condiciones", (await responder((await solicitud()).id, "aprobado", { monto: 1 }))[0].decision_condiciones, null);
  for (const estado of ["en_evaluacion", "fallida", "cancelada"]) comprobar(`Con la evaluación ${estado}, no`, (await responder((await solicitud({ estado })).id, "aprobado")).length, 0);
}

console.log("\n== Seguimiento");
{
  const s = await solicitud();
  comprobar("Aceptar antes de la respuesta, no", (await seguir(s.id, "acepta")).length, 0);
  await responder(s.id, "aprobado");
  comprobar("No acepta condiciones, sólo si se aprobó con condiciones", (await seguir(s.id, "no_acepta_condiciones")).length, 0);
  const [d] = await seguir(s.id, "desiste", " Consiguió otro crédito. ");
  comprobar("Desistir no borra la aprobación", [d.decision, d.seguimiento, d.seguimiento_motivo, d.estado, d.decisiones.length, d.seguimientos.length], ["aprobado", "desiste", "Consiguió otro crédito.", "evaluada", 1, 1]);
  comprobar("Se puede corregir y todo queda anotado", (await seguir(s.id, "acepta"))[0].seguimientos.map((x) => x.seguimiento), ["desiste", "acepta"]);

  const negada = await solicitud();
  await responder(negada.id, "rechazado");
  comprobar("De una negada no se desiste ni se acepta", [(await seguir(negada.id, "desiste")).length, (await seguir(negada.id, "acepta")).length], [0, 0]);
  comprobar("«Nueva solicitud» no se anota a mano", Boolean(await error(() => seguir(negada.id, "nueva_solicitud"))), true);

  const antes = await solicitud({ estado: "en_evaluacion" });
  // Un minuto atrás: creada y anotada en el mismo milisegundo, las dos marcas salían iguales y la prueba fallaba una de cada tres veces.
  [antes.actualizada_el] = (await filas("update solicitudes set actualizada_el = now() - interval '1 minute' where id = $1 returning actualizada_el", [antes.id])).map((f) => f.actualizada_el);
  const [sinResponder] = await seguir(antes.id, "desiste");
  comprobar("Desistir durante la evaluación la deja quieta y cambia la marca que mira quien toma un paso", [sinResponder.estado, sinResponder.actualizada_el > antes.actualizada_el], ["en_evaluacion", true]);
  const evaluada = await solicitud();
  await seguir(evaluada.id, "desiste");
  comprobar("Si desistió, no se responde sin reabrir", (await responder(evaluada.id, "aprobado")).length, 0);
}

console.log("\n== Una evaluación de la API");
{
  await db.query(`insert into api_clientes (client_id, nombre, claves_publicas, alcances, ips_permitidas, cuenta_id, aviso_url)
    values ('institucion-de-prueba', 'Prueba', '[{"kty": "EC"}]', '{evaluaciones:crear}', '{192.0.2.0/24}', $1, 'https://prueba.example.com/avisos')`, [analista]);
  const deLaApi = await solicitud({ origen: "api", estado: "en_evaluacion", referencia: "r-1", clave_idempotencia: "clave-uno", huella_del_pedido: `sha256:${"a".repeat(64)}`, plazo_hasta: new Date(Date.now() + 900_000), reclamada_hasta: new Date(Date.now() + 180_000), api_cliente: "institucion-de-prueba" });
  const [c] = await seguir(deLaApi.id, "desiste");
  comprobar("Si la persona desiste mientras corre, se cierra y suelta su lugar", [c.estado, c.seguimiento, Boolean(c.terminada_el), c.reclamada_hasta], ["cancelada", "desiste", true, null]);
  comprobar("Ya no la reclama el trabajador", (await filas("select * from reclamar_evaluaciones()")).length, 0);
  comprobar("La institución recibe el aviso de que terminó", (await filas("select 1 from api_avisos where solicitud_id = $1", [deLaApi.id])).length, 1);
  comprobar("Cerrada, no se reabre ni se vuelve a seguir", [(await reabrir(deLaApi.id)).length, (await seguir(deLaApi.id, "desiste")).length], [0, 0]);

  const s = await solicitud({ origen: "api", referencia: "r-2", clave_idempotencia: "clave-dos", huella_del_pedido: `sha256:${"b".repeat(64)}`, plazo_hasta: new Date() });
  const informar = async (decision, clave, informada = {}, huella = clave) =>
    (await filas("select informar_decision($1, $2, now(), null, $3, $4, $5, $6) as r", [s.id, decision, informada, clave, huella, analista]))[0].r;
  comprobar("Aprobada con condiciones entra con su palabra y sus condiciones", [await informar("aprobado_con_condiciones", "d-1", { condiciones: { monto: 4000 } }), (await ver(s.id)).decision, (await ver(s.id)).decision_condiciones], ["registrada", "aprobado_con_condiciones", { monto: 4000 }]);
  comprobar("`desistido` se guarda como Seguimiento y la aprobación queda", [await informar("desistido", "d-2"), (await ver(s.id)).decision, (await ver(s.id)).seguimiento], ["registrada", "aprobado_con_condiciones", "desiste"]);
  comprobar("Repetir con la misma clave no anota dos veces, tampoco la del Seguimiento", [await informar("desistido", "d-2"), await informar("desistido", "d-2", {}, "otra"), (await ver(s.id)).seguimientos.length], ["repetida", "clave_reutilizada", 1]);
  await informar("rechazado", "d-3");
  const f = await ver(s.id);
  comprobar("Una respuesta nueva abre un Seguimiento nuevo", [f.decision, f.decision_condiciones, f.seguimiento, f.decisiones.length, f.seguimientos.length], ["rechazado", null, null, 2, 1]);
  // La función publicada antes de ésta manda la aprobación con condiciones como `aprobado`, sin `condiciones`.
  comprobar("La función publicada antes sigue andando", [await informar("aprobado", "d-4", { decision: "aprobado_con_condiciones", montoAprobado: 6000 }), (await ver(s.id)).decision_condiciones], ["registrada", null]);
}

console.log("\n== Reabrir");
{
  const s = await solicitud();
  comprobar("Sin respuesta no hay nada que reabrir", (await reabrir(s.id)).length, 0);
  await responder(s.id, "rechazado", null, "Mucha deuda.");
  comprobar("Sin motivo, no", Boolean(await error(() => reabrir(s.id, " "))), true);
  const [r] = await reabrir(s.id);
  comprobar("Vuelve a Por decidir y la respuesta queda en el historial", [r.decision, r.decidida_el, r.decisiones.map((d) => d.decision)], [null, null, ["rechazado", "reabierta"]]);
  comprobar("Y se responde de nuevo", (await responder(s.id, "aprobado"))[0].decisiones.map((d) => d.decision), ["rechazado", "reabierta", "aprobado"]);
  const e = await solicitud({ estado: "en_evaluacion" });
  await seguir(e.id, "desiste");
  comprobar("Un desistimiento anotado por error se deshace y la evaluación puede seguir", (await reabrir(e.id)).map((f) => [f.estado, f.seguimiento, f.seguimientos.length]), [["en_evaluacion", null, 1]]);
}

console.log("\n== Nueva solicitud");
{
  const anterior = await solicitud();
  comprobar("Desde una sin respuesta no se crea ninguna", [Boolean(await error(() => solicitud({ viene_de: anterior.id, referencia: "no-queda" }))), (await filas("select 1 from solicitudes where referencia = 'no-queda'")).length], [true, 0]);
  await responder(anterior.id, "rechazado");
  comprobar("Ni a nombre de otra persona", Boolean(await error(() => solicitud({ viene_de: anterior.id, identificacion: "0000000002" }))), true);
  const nueva = await solicitud({ viene_de: anterior.id, estado: "en_evaluacion" });
  const a = await ver(anterior.id);
  comprobar("Quedan enlazadas y la anterior no pierde su respuesta", [a.decision, a.seguimiento, a.seguimientos.at(-1).solicitudId === nueva.id, nueva.viene_de === anterior.id], ["rechazado", "nueva_solicitud", true, true]);
}

console.log("\n== Lo de antes sigue andando hasta desplegar");
{
  const s = await solicitud({ estado: "en_evaluacion" });
  comprobar("decidir_solicitud() con `desistido`", (await filas("select * from decidir_solicitud($1, 'desistido', 'No sigue.', $2)", [s.id, analista])).map((f) => f.decision), ["desistido"]);
  comprobar("Y eso también se reabre", (await reabrir(s.id)).map((f) => f.decision), [null]);
}

console.log("\n== Cuánto vale una calificación");
{
  const leidas = await comoRol(db, "authenticated", { usuario: analista }, async () => (await filas("select clave from config_operativa")).map((f) => f.clave));
  comprobar("Un analista lee los días de validez y ningún otro parámetro", leidas, ["dias_validez_perfil"]);
  comprobar("Sin sesión no se lee", await comoRol(db, "authenticated", {}, async () => (await filas("select clave from config_operativa")).length), 0);
  const poner = (valor) => error(() => db.query("update config_operativa set valor = $1 where clave = 'dias_validez_perfil'", [valor]));
  const rechazados = [];
  for (const v of ["0", "31", "2.5", '"7"', "null"]) if (await poner(v)) rechazados.push(v);
  comprobar("Va de 1 a 30 días enteros", rechazados, ["0", "31", "2.5", '"7"', "null"]);
  comprobar("Y dentro de eso se cambia", await poner("15"), null);
}

console.log("\n== Permisos");
const abiertas = await filas(`select p.proname, r.rolname from pg_proc p, pg_roles r where p.pronamespace = 'public'::regnamespace
  and p.proname in ('responder_solicitud', 'seguir_solicitud', 'reabrir_solicitud', 'enlazar_solicitud', 'informar_decision') and r.rolname in ('anon', 'authenticated')
  and has_function_privilege(r.oid, p.oid, 'execute')`);
comprobar("Ni la clave pública ni una sesión las ejecutan: sólo el servidor", abiertas, []);

console.log(fallas ? `\n${fallas} comprobaciones fallaron.` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
