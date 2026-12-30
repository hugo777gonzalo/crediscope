// Arma una base vacía con la línea base y comprueba que sale la plantilla:
//
//   node scripts/probar-linea-base.mjs
//
// 1. La vuelta entera: el catálogo de la base armada, leído con la misma consulta
//    que leyó la plantilla, tiene las mismas huellas.
// 2. Las migraciones posteriores a la línea base se aplican en una base vacía. Una
//    que sólo anda sobre los datos de la plantilla dejaría sin alta a la próxima
//    institución, y nadie se enteraría hasta ese día.
// 3. Lo que se ve desde afuera: permisos por rol, RLS, disparadores y qué filas hay.
// 4. Las escrituras que hace la pantalla, como analista y como admin, y que
//    `authenticated` no tenga más permisos que los de sus políticas (170).
// 5. Que el control ve los errores: una base alterada tiene que dar diferencias.
//
// Sin base alojada, sin red y sin datos de personas: corre en cada PR. Lo que una
// base simulada no puede probar está en scripts/_comun/base-simulada.mjs.
//
// AVISO: este archivo no pasa por lint ni build.

import fs from "node:fs";
import path from "node:path";
import { baseVacia, comoRol, enTransaccion, SIMULADAS } from "./_comun/base-simulada.mjs";
import { RAIZ, rellenar } from "./_comun/bases.mjs";
import { CONSULTA_DEL_CATALOGO, diferenciasDeHuellas, huellas, normalizar } from "./_comun/catalogo-del-esquema.mjs";
import { escriturasDeLaPantalla } from "./_comun/escrituras-de-la-pantalla.mjs";
import { CONSULTA_DE_PERMISOS } from "./_comun/permisos-de-authenticated.mjs";
import { CON_FILAS, VACIAS, revisarQueNoLleveDatos, sinClasificar } from "./_comun/filas-del-producto.mjs";
import { SOLO_DEL_SERVIDOR } from "./_comun/tablas-del-servidor.mjs";

const CARPETA = path.join(RAIZ, "supabase", "linea-base");
const URL_DE_PRUEBA = "https://base-de-prueba.invalid";
const MARCADORES = { PROYECTO_URL: URL_DE_PRUEBA, VIGIA_CLAVE: "clave-de-prueba" };
const original = fs.readFileSync(path.join(CARPETA, "linea-base.sql"), "utf8").replaceAll("\r\n", "\n");
const guardadas = JSON.parse(fs.readFileSync(path.join(CARPETA, "huellas.json"), "utf8"));
const lineaBase = rellenar(original, MARCADORES);

// Un error de PGlite se imprime con el paquete minificado entero: sólo el mensaje.
process.on("uncaughtException", (e) => {
  console.error(`La prueba se cortó: ${e.message}`);
  process.exit(1);
});

let fallas = 0;
const comprobar = (que, ok, detalle = "") => {
  if (!ok) fallas++;
  console.log(`${ok ? "  OK   " : "  FALLA"} ${que}${detalle && !ok ? `\n          ${detalle}` : ""}`);
};
const falla = async (hacer) => hacer().then(() => null, (e) => e.message);
const uno = async (db, sql, valores) => Object.values((await db.query(sql, valores)).rows[0] ?? {})[0];
const catalogoDe = async (db) => normalizar((await db.query(CONSULTA_DEL_CATALOGO)).rows[0].catalogo, { url: URL_DE_PRUEBA });
const comparables = (h) => ({ ...h, extensiones: Object.fromEntries(Object.entries(h.extensiones).filter(([e]) => !SIMULADAS.includes(e))) });
const nombrar = (ds) => ds.slice(0, 12).map((d) => `${d.que} ${d.clase} ${d.nombre}`).join("\n          ");

console.log("== La línea base");
comprobar("No lleva cédulas, correos, claves ni la URL de una base", !(await falla(async () => revisarQueNoLleveDatos(original))));
const db = await baseVacia();
const alArmar = await falla(() => enTransaccion(db, lineaBase));
comprobar("Arma una base vacía", !alArmar, alArmar ?? "");
if (alArmar) process.exit(1);

const catalogo = await catalogoDe(db);
const difieren = diferenciasDeHuellas(comparables(guardadas.objetos), comparables(huellas(catalogo)));
comprobar(`Sale el mismo esquema que la plantilla (${Object.values(guardadas.objetos).reduce((n, x) => n + Object.keys(x).length, 0)} objetos)`, difieren.length === 0, nombrar(difieren));
comprobar("Queda en su versión de esquema", (await uno(db, "select version_del_esquema()")) === guardadas.version);
const dosVeces = await falla(() => enTransaccion(db, lineaBase));
comprobar("Sobre una base ya armada falla y no cambia nada", !!dosVeces && diferenciasDeHuellas(huellas(catalogo), huellas(await catalogoDe(db))).length === 0);

console.log("\n== Las filas");
const { nuevas, viejas } = sinClasificar(catalogo.tablas.map((t) => t.nombre));
comprobar("Toda tabla dice si nace con filas o vacía", nuevas.length + viejas.length === 0, [...nuevas, ...viejas].join(", "));
const contar = async (tablas) => (await db.query(tablas.map((t) => `select '${t}' as t, count(*)::int as n from public.${t}`).join(" union all "))).rows;
const conAlgo = (await contar(Object.keys(VACIAS).filter((t) => t !== "esquema_version"))).filter((f) => f.n > 0);
comprobar("Ninguna fila de personas, de usuarios ni de la operación (tampoco en audit_log)", conAlgo.length === 0, conAlgo.map((f) => `${f.t}: ${f.n}`).join(", "));
const sinNada = (await contar(Object.keys(CON_FILAS))).filter((f) => f.n === 0);
comprobar("Están las filas que el producto necesita", sinNada.length === 0, sinNada.map((f) => f.t).join(", "));
comprobar("Los burós nacen apagados", (await uno(db, "select count(*)::int from proveedores where activo and clave <> 'proveedor_info_1'")) === 0);
comprobar("La ruta de la cuenta del proveedor no viaja", (await uno(db, "select count(ruta)::int from proveedor_info_1_resource_config")) === 0);
const versiones = (await db.query("select version from scoring_rules_versions")).rows.map((f) => f.version);
const marcos = fs.readdirSync(path.join(RAIZ, "supabase", "functions", "_shared")).filter((a) => /^marco-interpretativo.*(?<!\.test)\.ts$/.test(a)).flatMap((a) =>
  [...fs.readFileSync(path.join(RAIZ, "supabase", "functions", "_shared", a), "utf8").matchAll(/^export const MARCO\w*VERSION\w*\s*=\s*"(marco-v\d+)"/gm)].map((m) => m[1]));

console.log("\n== Las migraciones que siguen");
const siguen = fs.readdirSync(path.join(RAIZ, "supabase", "migrations")).filter((f) => /^\d+_.*\.sql$/.test(f) && Number.parseInt(f) > guardadas.version).sort((a, b) => Number.parseInt(a) - Number.parseInt(b));
for (const archivo of siguen) {
  const e = await falla(() => enTransaccion(db, rellenar(fs.readFileSync(path.join(RAIZ, "supabase", "migrations", archivo), "utf8"), MARCADORES)));
  comprobar(`${archivo} se aplica en una base vacía`, !e, `${e}\n          La próxima institución no se podría armar: que la migración no dependa de datos de la plantilla.`);
}
if (!siguen.length) console.log("  (ninguna)");
for (const m of await db.query("select version from scoring_rules_versions").then((r) => r.rows)) if (!versiones.includes(m.version)) versiones.push(m.version);
comprobar(`Está la fila del marco que escribe el código (${marcos.join(", ")})`, marcos.length > 0 && marcos.every((m) => versiones.includes(m)));

console.log("\n== Desde afuera");
const relaciones = [...catalogo.tablas, ...catalogo.vistas].map((t) => t.nombre);
const puede = (rol, permiso) => db.query(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v') and has_table_privilege('${rol}', oid, '${permiso}')`).then((r) => r.rows.map((f) => f.relname));
comprobar("anon no lee ninguna tabla ni vista", (await puede("anon", "select")).length === 0);
comprobar("anon no ejecuta ninguna función", (await uno(db, "select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute')")) === 0);
// Lo que dejaría afuera una base armada con las 001 a 144 solas desde el 2026-10-30 (146).
for (const rol of ["authenticated", "service_role"]) {
  const leidas = await puede(rol, "select");
  // Las que sólo usa el servidor tienen que estar cerradas: que authenticated las lea también es una falla.
  const cerradas = rol === "authenticated" ? SOLO_DEL_SERVIDOR : [];
  const mal = relaciones.filter((r) => leidas.includes(r) === cerradas.includes(r));
  comprobar(`${rol} tiene permiso de lectura en todas${cerradas.length ? ", menos las que sólo usa el servidor" : ""}`, mal.length === 0, mal.join(", "));
}
await db.exec("create table public.nueva_de_prueba (id int)");
comprobar("Una tabla que se cree después nace abierta a la API y cerrada a anon", (await puede("authenticated", "select")).includes("nueva_de_prueba") && (await puede("service_role", "insert")).includes("nueva_de_prueba") && !(await puede("anon", "select")).includes("nueva_de_prueba"));
await db.exec("drop table public.nueva_de_prueba");

const alta = async (nombre) => uno(db, "insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id", [`${nombre}@prueba.invalid`]);
const analista = await alta("analista"), admin = await alta("admin");
comprobar("Un usuario nuevo recibe su perfil de analista", (await uno(db, "select rol from profiles where id = $1", [analista])) === "analista");
await db.query("update profiles set rol = 'admin' where id = $1", [admin]);
const cambiar = (usuario) => comoRol(db, "authenticated", { usuario }, async () => {
  const n = (await db.query("update config_operativa set valor = '5' where clave = 'dias_validez_perfil' returning clave")).rows.length;
  await db.exec("reset role");
  return { n, historial: await uno(db, "select count(*)::int from audit_log where action = 'configuracion.cambio'") };
});
const antes = await uno(db, "select count(*)::int from audit_log where action = 'configuracion.cambio'");
const delAnalista = await cambiar(analista), delAdmin = await cambiar(admin);
comprobar("La RLS no deja a un analista cambiar la configuración", delAnalista.n === 0 && delAnalista.historial === antes);
comprobar("Un admin la cambia y queda en audit_log", delAdmin.n === 1 && delAdmin.historial === antes + 1, JSON.stringify(delAdmin));
// Una cédula con el dígito verificador bien puesto y provincia 30 (exterior), armada acá para no escribirla.
const base = "300000000";
const suma = [...base].reduce((s, d, i) => { const x = d * (i % 2 ? 1 : 2); return s + (x > 9 ? x - 9 : x); }, 0);
const cedula = `${base}${(10 - (suma % 10)) % 10}`;
comprobar("Las funciones dan de alta a una persona y se arma su resumen", (await comoRol(db, "service_role", {}, async () => {
  const persona = await uno(db, "insert into clients (cedula) values ($1) returning id", [cedula]);
  return uno(db, "select count(*)::int from resumen_por_persona where client_id = $1", [persona]);
})) === 1);
comprobar("La agenda lee la clave de Vault y apunta a su propia base", (await uno(db, "select count(*)::int from cron.job where command like '%net.http_post%' and command like '%vault.decrypted_secrets%' and command like $1", [`%${URL_DE_PRUEBA}/%`])) === catalogo.tareas.filter((t) => t.comando.includes("net.http_post")).length);

console.log("\n== Lo que escribe la pantalla");
const escribir = (usuario) => comoRol(db, "authenticated", { usuario }, () => escriturasDeLaPantalla(db, { usuario, cedula }));
const detallar = (rs) => rs.map((r) => `${r.que}: ${r.error ?? `${r.filas} filas`}`).join("\n          ");
const comoAdmin = await escribir(admin), comoAnalista = await escribir(analista);
const noPudo = comoAdmin.filter((r) => r.filas === 0);
comprobar(`Un admin hace las ${comoAdmin.length} escrituras`, noPudo.length === 0, detallar(noPudo));
// El único que registra es registrar_evento(): lo demás es de la administración.
const dePaso = comoAnalista.filter((r) => r.filas > 0 && r.que !== "registrar_evento()");
comprobar("Un analista sólo registra su actividad", dePaso.length === 0 && comoAnalista.some((r) => r.que === "registrar_evento()" && r.filas === 1), detallar(dePaso));
// Lo frena la RLS o la función, no un permiso que falte: la pantalla sabe leer esas respuestas.
const sinPermiso = comoAnalista.filter((r) => /permission denied/.test(r.error ?? ""));
comprobar("Al analista no lo frena un permiso de tabla", sinPermiso.length === 0, detallar(sinPermiso));

console.log("\n== Los permisos de authenticated");
const permisos = async () => (await db.query(CONSULTA_DE_PERMISOS)).rows;
const deMas = (await permisos()).filter((f) => f.k === "authenticated_sobra"), deMenos = (await permisos()).filter((f) => f.k === "authenticated_falta");
comprobar("No tiene ninguno que sus políticas no usen", deMas.length === 0, `${deMas.map((f) => f.v).join("\n          ")}\n          Una tabla nueva que la pantalla sólo lee revoca lo que sobra al crearse (como la 141).`);
comprobar("Toda política tiene su permiso", deMenos.length === 0, deMenos.map((f) => f.v).join(", "));
for (const [que, sql] of [
  ["El control ve una escritura sin política", "grant update on public.clients to authenticated"],
  ["El control ve un TRUNCATE", "grant truncate on public.lab_eventos to authenticated"],
  ["El control ve una vista que se puede escribir", "grant insert on public.bandeja_solicitudes to authenticated"],
  ["El control ve una columna que se puede escribir", "grant update (rol) on public.profiles to authenticated"],
  ["El control ve un permiso por omisión de más", "alter default privileges for role postgres in schema public grant truncate on tables to authenticated"],
  ["El control ve una política sin su permiso", "revoke update on public.lotes from authenticated"],
]) {
  await db.exec(`begin; ${sql}`);
  const vistas = (await permisos()).length;
  await db.exec("rollback");
  comprobar(que, vistas === deMas.length + deMenos.length + 1, `${vistas} filas`);
}

console.log("\n== El control ve una base alterada");
for (const [que, sql] of [
  ["una política menos", "drop policy config_operativa_write_admin on public.config_operativa"],
  ["un permiso de más para anon", "grant select on public.clients to anon"],
  ["una vista sin security_invoker", "alter view public.bandeja_solicitudes reset (security_invoker)"],
  ["una tabla sin RLS", "alter table public.clients disable row level security"],
  ["una columna de más", "alter table public.clients add column otra text"],
  ["una tarea apagada", "update cron.job set active = false where jobname = 'vigia-crediscope'"],
]) {
  const otra = await catalogoDe(db);
  await db.exec("begin");
  const e = await falla(() => db.exec(sql));
  const visto = e ? 0 : diferenciasDeHuellas(huellas(otra), huellas(await catalogoDe(db))).length;
  await db.exec("rollback");
  comprobar(que, visto > 0, e ?? "no lo vio");
}

console.log(fallas ? `\n${fallas} comprobaciones fallaron.` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
