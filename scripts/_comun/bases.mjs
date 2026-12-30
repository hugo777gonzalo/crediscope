// Las bases del directorio (clientes/directorio.json) y cómo se consulta una,
// para los guiones que trabajan con una base elegida por su clave. El corredor
// (migrar-clientes.mjs) tiene la suya desde antes; hace lo mismo.
//
// Los secretos se leen del archivo de cada base y no se imprimen nunca.
//
// AVISO: este archivo no pasa por lint ni build.

import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { comandoDeConsulta } from "./consulta-sql.mjs";
import { basesDelDirectorio } from "./directorio.mjs";
import { raizPrincipal } from "./entorno.mjs";

export const RAIZ = path.resolve(import.meta.dirname, "..", "..");

export function buscarBase(clave) {
  const [base] = basesDelDirectorio(RAIZ, clave);
  if (!base) throw new Error(`No hay ninguna base "${clave}" en clientes/directorio.json ni en clientes/directorio.local.json (en git hay: ${basesDelDirectorio(RAIZ).map((c) => c.clave).join(", ")}).`);
  return base;
}

/** Un archivo KEY=valor, de esta carpeta o de la principal (un worktree no trae los secretos). {} si no está. */
export function leerSecretos(archivo) {
  const ruta = archivo && [path.join(RAIZ, archivo), path.join(raizPrincipal(RAIZ), archivo)].find((a) => fs.existsSync(a));
  if (!ruta) return {};
  return Object.fromEntries(fs.readFileSync(ruta, "utf8").split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]));
}

/** Corre SQL en una base y devuelve sus filas. Lee en una transacción de sólo lectura salvo `escribe`. */
export function consultar(proyecto, sql, { escribe = false, secretos = [] } = {}) {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "base-"));
  const archivo = path.join(carpeta, "consulta.sql");
  fs.writeFileSync(archivo, sql);
  try {
    // El catálogo entero pesa ~650 KB: el tope por omisión de execSync es 1 MB.
    const salida = execSync(comandoDeConsulta(archivo, { proyecto, escribe }), { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
    return salida.includes("{") ? JSON.parse(salida.slice(salida.indexOf("{"))).rows ?? [] : [];
  } catch (e) {
    let mensaje = String(e.stderr || e.message);
    for (const s of secretos) if (s) mensaje = mensaje.replaceAll(s, "***");
    throw new Error(mensaje.split("\n").filter(Boolean).slice(0, 4).join(" | "));
  } finally {
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
}

/** Rellena los marcadores <<...>>; corta si falta el valor de alguno. */
export function rellenar(sql, valores) {
  const faltan = new Set();
  const lleno = sql.replace(/<<([A-Z0-9_]+)>>/g, (m, n) => (valores[n] ? valores[n].replaceAll("'", "''") : (faltan.add(n), m)));
  if (faltan.size) throw new Error(`Faltan valores para ${[...faltan].join(", ")}.`);
  return lleno;
}
