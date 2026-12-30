// Las bases con las que trabajan los guiones: las del directorio
// (clientes/directorio.json, en git) y las locales
// (clientes/directorio.local.json, fuera de git).
//
// Una base local es una de PRUEBA, que se arma y se borra. Sin ese archivo no se
// le podían desplegar las funciones: --funciones pide un commit de main sin
// cambios, y la entrada de una prueba no se fusiona (2026-12-29, la prueba del alta).
//
// Una local se toca SÓLO nombrándola con --cliente=<clave>. Sin nombrarla no
// aparece: un --aplicar para todas las bases no puede alcanzar una prueba que
// quedó en el archivo, ni fallar porque su proyecto ya se borró.
//
// AVISO: este archivo no pasa por lint ni build. Lo prueba scripts/probar-directorio.mjs.

import fs from "node:fs";
import path from "node:path";
import { raizPrincipal } from "./entorno.mjs";

/** Las bases a trabajar: con clave, sólo ésa (también si es local); sin clave, las de git. */
export function elegirBases(deGit, locales, clave) {
  for (const l of locales) {
    if (!l.clave || !l.proyecto || l.url !== `https://${l.proyecto}.supabase.co`) throw new Error(`La base local "${l.clave ?? "sin clave"}" no trae clave, proyecto y la URL de ese proyecto.`);
    // Una local que pisara a una de git desviaría en silencio lo que se le manda a la de verdad.
    const igual = deGit.find((c) => c.clave === l.clave || c.proyecto === l.proyecto);
    if (igual) throw new Error(`La base local "${l.clave}" repite la clave o el proyecto de "${igual.clave}", que está en clientes/directorio.json.`);
  }
  if (!clave) return deGit;
  return [...deGit, ...locales.map((l) => ({ ...l, local: true }))].filter((c) => c.clave === clave);
}

/** Lee los dos archivos. El local, de esta carpeta o de la principal: un worktree no lo trae. */
export function basesDelDirectorio(raiz, clave) {
  const leer = (archivo) => JSON.parse(fs.readFileSync(archivo, "utf8")).clientes;
  const local = [raiz, raizPrincipal(raiz)].map((r) => path.join(r, "clientes", "directorio.local.json")).find((a) => fs.existsSync(a));
  // Sin clave no se lee: un archivo local roto no puede frenar una migración de verdad.
  return elegirBases(leer(path.join(raiz, "clientes", "directorio.json")), clave && local ? leer(local) : [], clave);
}
