// Escribe la línea base del esquema (E15): lo que arma la base de una
// institución nueva, leído de la plantilla con consultas de sólo lectura.
//
//   node scripts/generar-linea-base.mjs --comprobar   ¿la plantilla sigue siendo la línea base más sus migraciones?
//   node scripts/generar-linea-base.mjs               la vuelve a escribir
//
// Deja dos archivos en supabase/linea-base/:
//   linea-base.sql   el esquema, las filas del producto y la fila de esquema_version;
//   huellas.json     una huella por objeto, contra las que se comprueba una base armada.
//
// No hace falta repetirlo en cada migración: una base nueva se arma con la línea
// base y el corredor le aplica las que siguen. Conviene cuando sean muchas, o
// si una no se puede aplicar en una base vacía.
//
// Después de escribirla: node scripts/probar-linea-base.mjs.
//
// AVISO: este archivo no pasa por lint ni build. No escribe en ninguna base.

import fs from "node:fs";
import path from "node:path";
import { buscarBase, consultar, RAIZ } from "./_comun/bases.mjs";
import { CONSULTA_DEL_CATALOGO, diferenciasDeHuellas, escribirHuellas, huellas, leerHuellas, normalizar, sqlDelEsquema } from "./_comun/catalogo-del-esquema.mjs";
import { CONSULTA_DE_FILAS, paraUnaBaseNueva, revisarQueNoLleveDatos, sinClasificar, sqlDeLasFilas } from "./_comun/filas-del-producto.mjs";

const CARPETA = path.join(RAIZ, "supabase", "linea-base");
const COMPROBAR = process.argv.includes("--comprobar");

const plantilla = buscarBase("plantilla");
const catalogo = normalizar(consultar(plantilla.proyecto, CONSULTA_DEL_CATALOGO)[0].catalogo, { url: plantilla.url });
const { nuevas, viejas } = sinClasificar(catalogo.tablas.map((t) => t.nombre));
if (nuevas.length || viejas.length) {
  console.error("Falta poner al día scripts/_comun/filas-del-producto.mjs." +
    (nuevas.length ? `\n  Sin clasificar: ${nuevas.join(", ")}` : "") + (viejas.length ? `\n  Ya no existen: ${viejas.join(", ")}` : ""));
  process.exit(1);
}
const { version, ...crudas } = consultar(plantilla.proyecto, CONSULTA_DE_FILAS)[0].filas;

if (COMPROBAR) {
  const guardadas = leerHuellas(fs.readFileSync(path.join(CARPETA, "huellas.json"), "utf8"));
  const difieren = diferenciasDeHuellas(guardadas.objetos, huellas(catalogo));
  console.log(`Línea base en la ${guardadas.version}; plantilla en la ${version}. ${difieren.length} objetos distintos.`);
  for (const d of difieren) console.log(`  ${d.que.padEnd(9)} ${d.clase} ${d.nombre}`);
  // Con la misma versión no puede haber ninguno: alguien cambió la base por fuera del corredor.
  if (version === guardadas.version && difieren.length) process.exit(1);
  if (version !== guardadas.version) console.log("Es esperable si las migraciones que siguen los explican (armar-base-nueva.mjs --comparar compara dos bases vivas).");
  process.exit(0);
}

const sql = `-- Línea base del esquema de CrediScope: migraciones 001 a ${version}.
-- La escribe scripts/generar-linea-base.mjs leyendo el catálogo de la plantilla:
-- no se edita a mano. Se aplica SÓLO a una base vacía y SÓLO con
-- scripts/armar-base-nueva.mjs (docs/alta-de-una-institucion.md), en una
-- transacción: o entra entera o no entra nada. No abre la suya.
-- Lleva marcadores (<<PROYECTO_URL>>, <<VIGIA_CLAVE>>) que se rellenan fuera del
-- repositorio. No trae ninguna fila de personas ni de usuarios.

set local search_path = '';

${sqlDelEsquema(catalogo, { filas: sqlDeLasFilas(paraUnaBaseNueva(crudas), version) })}`;
revisarQueNoLleveDatos(sql);

fs.mkdirSync(CARPETA, { recursive: true });
fs.writeFileSync(path.join(CARPETA, "linea-base.sql"), sql);
fs.writeFileSync(path.join(CARPETA, "huellas.json"), escribirHuellas(version, huellas(catalogo)));
console.log(`Línea base en la ${version}: ${Math.round(sql.length / 1024)} KB, ${Object.entries(catalogo).filter(([, x]) => x.length).map(([k, x]) => `${x.length} ${k}`).join(", ")}.`);
