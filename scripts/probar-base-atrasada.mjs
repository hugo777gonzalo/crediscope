// Comprueba, en una base de PRUEBA recién desplegada, que las funciones se niegan
// con 503 cuando el esquema está atrasado (exigirEsquema(), 116) y que vuelven a
// atender al ponerlo al día.
//
//   SUPABASE_YES=1 node scripts/probar-base-atrasada.mjs --cliente=<clave>
//
// Baja por un momento el número de esquema_version y lo repone siempre, también
// si algo falla. Sólo corre en una base sin personas y nunca en la plantilla.
// Va JUSTO después de desplegar: una función que ya vio la base al día no vuelve a
// preguntar mientras viva su instancia, y contestaría 200 sin que nada esté mal.
//
// No llama al vigía: con la base al día probaría el modelo, que se cobra. Las tres
// que llama no llegan a ninguna fuente: dos no tienen trabajo en cola y a la
// tercera le falta el responsable.
//
// AVISO: este archivo no pasa por lint ni build. No imprime secretos.

import { buscarBase, consultar, leerSecretos } from "./_comun/bases.mjs";
import { exigirConfirmacionParaEscribir } from "./_comun/consulta-sql.mjs";
import { abrirEjecucion } from "./_comun/ejecucion.mjs";
import { ESQUEMA_MINIMO } from "../supabase/functions/_shared/version-esquema.ts";

const morir = (mensaje) => {
  console.error(mensaje);
  process.exit(1);
};
const clave = process.argv.find((a) => a.startsWith("--cliente="))?.slice("--cliente=".length);
if (!clave) morir("Falta --cliente=<clave>.");
let base, plantilla;
try {
  base = buscarBase(clave);
  plantilla = buscarBase("plantilla");
} catch (e) {
  morir(e.message);
}
if (base.proyecto === plantilla.proyecto || base.url === plantilla.url) morir(`"${clave}" apunta a la base de la plantilla: esta prueba la dejaría sin atender. No se toca.`);
const secretos = leerSecretos(base.secretos);
const faltan = ["VIGIA_CLAVE", "GUIONES_CLAVE", "SUPABASE_SERVICE_ROLE_KEY", "VITE_SUPABASE_ANON_KEY"].filter((k) => !secretos[k]);
if (faltan.length) morir(`Faltan en ${base.secretos}: ${faltan.join(", ")}.`);
exigirConfirmacionParaEscribir("node scripts/probar-base-atrasada.mjs");

const [{ personas, version }] = consultar(base.proyecto, "select (select count(*)::int from public.clients) as personas, (select max(version) from public.esquema_version) as version");
if (personas > 0) morir(`"${clave}" ya tiene personas: es una base en uso.`);
if (version < ESQUEMA_MINIMO) morir(`"${clave}" ya está atrasada (en la ${version}; hace falta la ${ESQUEMA_MINIMO}).`);
await abrirEjecucion({ url: base.url, clave: secretos.SUPABASE_SERVICE_ROLE_KEY, guion: "probar-base-atrasada" });

// Se corre el número en vez de borrar la fila: la 163 queda en -9837 y, al volver, en 163. Si el guion se
// cortara a la mitad, un número negativo dice solo qué hay que reponer.
const CORRIMIENTO = 10_000;
const escribir = (sql) => consultar(base.proyecto, sql, { escribe: true });
const atrasar = () => escribir(`update public.esquema_version set version = version - ${CORRIMIENTO} where version >= ${ESQUEMA_MINIMO};`);
const reponer = () => escribir(`update public.esquema_version set version = version + ${CORRIMIENTO} where version < 0;`);

const LLAMADAS = {
  "procesar-lote": { "x-vigia-clave": secretos.VIGIA_CLAVE },
  "procesar-evaluaciones": { "x-vigia-clave": secretos.VIGIA_CLAVE },
  "structure-client": { "x-guiones-clave": secretos.GUIONES_CLAVE, apikey: secretos.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${secretos.VITE_SUPABASE_ANON_KEY}` },
};
const llamar = async () => Object.fromEntries(await Promise.all(Object.entries(LLAMADAS).map(async ([fn, cabeceras]) => {
  const r = await fetch(`${base.url}/functions/v1/${fn}`, { method: "POST", headers: { "content-type": "application/json", ...cabeceras }, body: "{}" });
  await r.body?.cancel();
  return [fn, r.status];
})));

let atrasada, alDia;
try {
  atrasar();
  atrasada = await llamar();
} finally {
  reponer();
}
const [{ ahora }] = consultar(base.proyecto, "select max(version) as ahora from public.esquema_version where version > 0");
if (ahora !== version) morir(`¡La versión quedó en ${ahora} y era ${version}! Reponerla antes de seguir.`);
alDia = await llamar();

let fallas = 0;
for (const fn of Object.keys(LLAMADAS)) {
  const ok = atrasada[fn] === 503 && alDia[fn] !== 503 && alDia[fn] !== 401 && alDia[fn] < 500;
  if (!ok) fallas++;
  console.log(`${ok ? "  OK   " : "  FALLA"} ${fn}: atrasada ${atrasada[fn]}, al día ${alDia[fn]}`);
}
if (fallas) console.log("Un 200 con la base atrasada puede ser una instancia que ya la había visto al día: desplegar de nuevo y repetir enseguida.");
process.exitCode = fallas ? 1 : 0;
