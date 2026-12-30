// Prueba de qué bases elige un guion (scripts/_comun/directorio.mjs), sin base y
// sin red. Si esto falla, una migración puede ir a una base que nadie nombró.
//
//   node scripts/probar-directorio.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { basesDelDirectorio, elegirBases } from "./_comun/directorio.mjs";

const base = (clave, proyecto = clave) => ({ clave, proyecto, url: `https://${proyecto}.supabase.co` });
const claves = (bs) => bs.map((b) => b.clave);
const git = [base("plantilla"), base("otra")];
const local = [base("prueba")];

assert.deepEqual(elegirBases(git, local, undefined), git, "sin nombrarla, una local no aparece");
assert.deepEqual(claves(elegirBases(git, local, "prueba")), ["prueba"], "nombrada, sólo ella");
assert.equal(elegirBases(git, local, "prueba")[0].local, true, "se sabe que es local");
assert.deepEqual(elegirBases(git, local, "otra"), [git[1]], "una de git, igual que antes");
assert.deepEqual(elegirBases(git, local, "nadie"), [], "una desconocida, ninguna");
assert.throws(() => elegirBases(git, [base("plantilla", "x")], "plantilla"), /repite/, "no pisa una clave de git");
assert.throws(() => elegirBases(git, [base("x", "plantilla")], "x"), /repite/, "no apunta a un proyecto de git");
assert.throws(() => elegirBases(git, [{ ...base("x"), url: git[0].url }], "x"), /URL/, "la URL es la de su proyecto");

// Con archivos de verdad.
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "directorio-"));
try {
  fs.mkdirSync(path.join(raiz, "clientes"));
  const escribir = (archivo, texto) => fs.writeFileSync(path.join(raiz, "clientes", archivo), texto);
  escribir("directorio.json", JSON.stringify({ clientes: git }));
  assert.deepEqual(basesDelDirectorio(raiz, "prueba"), [], "sin archivo local");
  escribir("directorio.local.json", JSON.stringify({ clientes: local }));
  assert.deepEqual(claves(basesDelDirectorio(raiz, "prueba")), ["prueba"]);
  assert.deepEqual(claves(basesDelDirectorio(raiz)), ["plantilla", "otra"]);
  escribir("directorio.local.json", "{ roto");
  assert.deepEqual(claves(basesDelDirectorio(raiz)), ["plantilla", "otra"], "un local roto no frena a las de git");
} finally {
  fs.rmSync(raiz, { recursive: true, force: true });
}
console.log("Directorio de bases: todo en orden.");
