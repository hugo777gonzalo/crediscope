// Arma la base de una institución nueva con la línea base (E15). El paso a paso
// del alta está en docs/alta-de-una-institucion.md.
//
//   node scripts/armar-base-nueva.mjs --cliente=<clave>               qué falta y qué haría (no escribe)
//   node scripts/armar-base-nueva.mjs --cliente=<clave> --aplicar     la arma (pide SUPABASE_YES=1 en ese shell)
//   node scripts/armar-base-nueva.mjs --cliente=<clave> --comparar    su esquema contra el de la plantilla, hoy
//
// Sólo toca una base VACÍA: nunca la plantilla, y ninguna que ya tenga una tabla,
// una tarea, un depósito o un usuario. Todo va en una transacción: o queda armada
// o queda como estaba. Las migraciones que siguen a la línea base las aplica el
// corredor (migrar-clientes.mjs --aplicar --cliente=<clave>).
//
// AVISO: este archivo no pasa por lint ni build. No imprime secretos.

import fs from "node:fs";
import path from "node:path";
import { buscarBase, consultar, leerSecretos, RAIZ, rellenar } from "./_comun/bases.mjs";
import { CONSULTA_DEL_CATALOGO, diferencias, diferenciasDeHuellas, huellas, leerHuellas, normalizar } from "./_comun/catalogo-del-esquema.mjs";
import { exigirConfirmacionParaEscribir } from "./_comun/consulta-sql.mjs";

const morir = (mensaje) => {
  console.error(mensaje);
  process.exit(1);
};
const clave = process.argv.find((a) => a.startsWith("--cliente="))?.slice("--cliente=".length);
const APLICAR = process.argv.includes("--aplicar");
if (!clave) morir("Falta --cliente=<clave> (la de clientes/directorio.json).");

let base, plantilla;
try {
  base = buscarBase(clave);
  plantilla = buscarBase("plantilla");
} catch (e) {
  morir(e.message);
}
// Por la referencia y la URL, no por el nombre: una entrada nueva copiada de la plantilla las trae iguales.
if (base.proyecto === plantilla.proyecto || base.url === plantilla.url) morir(`"${clave}" apunta a la base de la plantilla. No se toca.`);
if (base.url !== `https://${base.proyecto}.supabase.co`) morir(`La URL de "${clave}" no es la de su proyecto (${base.proyecto}): la agenda llamaría a las funciones de otra base.`);

const catalogoDe = (b) => normalizar(consultar(b.proyecto, CONSULTA_DEL_CATALOGO)[0].catalogo, { url: b.url });
const mostrar = (ds) => ds.forEach((d) => console.log(`  ${d.que.padEnd(9)} ${d.clase} ${d.nombre}${d.en ? ` (${d.en.join(", ")})` : ""}`));

if (process.argv.includes("--comparar")) {
  const ds = diferencias(catalogoDe(plantilla), catalogoDe(base));
  mostrar(ds);
  console.log(ds.length ? `${ds.length} diferencias con la plantilla. Ver antes si las dos están en la misma migración: node scripts/migrar-clientes.mjs` : `${clave}: el mismo esquema que la plantilla.`);
  process.exit(ds.length ? 1 : 0);
}

const carpeta = path.join(RAIZ, "supabase", "linea-base");
const guardadas = leerHuellas(fs.readFileSync(path.join(carpeta, "huellas.json"), "utf8"));
const secretos = leerSecretos(base.secretos);
// La misma clave en dos bases: quien tenga la de una dispara la agenda de la otra.
if (secretos.VIGIA_CLAVE && secretos.VIGIA_CLAVE === leerSecretos(plantilla.secretos).VIGIA_CLAVE) morir(`La VIGIA_CLAVE de ${base.secretos} es la de la plantilla: generar una nueva.`);
let sql;
try {
  sql = rellenar(fs.readFileSync(path.join(carpeta, "linea-base.sql"), "utf8").replaceAll("\r\n", "\n"), { PROYECTO_URL: base.url, VIGIA_CLAVE: secretos.VIGIA_CLAVE });
} catch (e) {
  morir(`${e.message} Va en ${base.secretos ?? "el archivo de secretos de la base (falta «secretos» en el directorio)"}.`);
}

// cron y vault pueden no existir todavía: query_to_xml sólo corre lo que se llega a evaluar.
const LO_QUE_HAY = `select
  (select count(*)::int from pg_class where relnamespace = 'public'::regnamespace) as relaciones,
  (select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace) as funciones,
  (select count(*)::int from auth.users) as usuarios,
  (select count(*)::int from storage.buckets) as depositos,
  case when to_regclass('cron.job') is null then 0 else (xpath('/row/n/text()', query_to_xml('select count(*) as n from cron.job', false, true, '')))[1]::text::int end as tareas,
  current_setting('server_version_num')::int / 10000 as postgres,
  (select count(*)::int from pg_available_extensions where name in ('pg_cron', 'pg_net', 'pgcrypto', 'uuid-ossp', 'supabase_vault')) as extensiones`;
let hay;
try {
  [hay] = consultar(base.proyecto, LO_QUE_HAY);
} catch (e) {
  morir(`No se pudo leer la base de "${clave}": ${e.message}`);
}
const { postgres, extensiones, ...ocupado } = hay;
const lleno = Object.entries(ocupado).filter(([, n]) => n > 0);
if (lleno.length) morir(`La base de "${clave}" no está vacía (${lleno.map(([k, n]) => `${n} ${k}`).join(", ")}). La línea base sólo se aplica a una vacía.`);
if (postgres !== 17) morir(`La base es Postgres ${postgres} y la plantilla es 17: la línea base no se probó ahí.`);
if (extensiones !== 5) morir("A la base le falta alguna de las extensiones que usa el producto (pg_cron, pg_net, pgcrypto, uuid-ossp, supabase_vault).");

console.log(`${clave}: vacía, Postgres ${postgres}. Línea base hasta la migración ${guardadas.version} (${Math.round(sql.length / 1024)} KB).`);
if (!APLICAR) {
  console.log("No se escribió nada. Para armarla: --aplicar.");
  process.exit(0);
}
exigirConfirmacionParaEscribir("node scripts/armar-base-nueva.mjs --aplicar");
try {
  consultar(base.proyecto, `begin;\n${sql}\n;\ncommit;\n`, { escribe: true, secretos: Object.values(secretos) });
} catch (e) {
  morir(`NO se armó (la transacción vuelve atrás): ${e.message}`);
}
// No se da por armada hasta leerla: es la misma comprobación de probar-linea-base.mjs, sobre la base de verdad.
const ds = diferenciasDeHuellas(guardadas.objetos, huellas(catalogoDe(base)));
mostrar(ds);
if (ds.length) morir(`Armada, pero con ${ds.length} diferencias contra la línea base: no seguir con el alta hasta explicarlas.`);
console.log(`Armada y comprobada: los ${Object.values(guardadas.objetos).reduce((n, x) => n + Object.keys(x).length, 0)} objetos de la línea base.\nSigue: node scripts/migrar-clientes.mjs --seco --cliente=${clave}`);
