// La paridad de las entradas del modelo del adicional SIN buró con el código de producción: la edad, el sexo y el SRI de Proveedor_Info_1
// (`vectorDeNivel1`), armados desde el crudo de la cartera, contra lo que vio el entrenamiento (el bloque del SRI de Equifax o el catastro).
// Lo llama `adicional_produccion.py --solo=paridad` (docs/propuesta-adicional-del-dependiente.md, sección 10).
//
// Por qué existe: `adicional-v1-sin-buro` aprendió el SRI del bloque de Equifax (2026) y del catastro del SRI (2023 a 2025), y en producción lo recibe de
// Proveedor_Info_1. La investigación (12.30) lo dejó sin medir: «lo que no puede medir es su paridad con el de Equifax». Acá se mide para quien tiene su
// crudo en un respaldo de la cartera y su consulta de AWS: el mismo patrón de `paridad-del-sueldo.mjs`, que no se toca.
//
// Entrada: `--entrada=` (JSON de Python): { sal, personas: { <sha256(sal + cédula)>: { corte: "AAAA-MM", fecha: ISO } } }. Salida: `--salida=` (JSONL),
// una fila por persona con el vector del nivel 1 y los avisos. Ni la entrada ni la salida llevan la cédula. No consulta AWS, Proveedor_Info_1, Equifax
// ni el modelo de lenguaje, y no escribe en la base.
//
//   node scripts/predictor-ingresos/paridad-del-sri.mjs --entrada=<json> --salida=<jsonl>
//
// AVISO: este archivo no pasa por lint ni build ni por el control `guiones`. Antes de commitear: `node --check`.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { raizPrincipal } from "../_comun/entorno.mjs";
import { buildStandardProfile } from "../../supabase/functions/_shared/process.ts";
import { vectorDeNivel1 } from "../../supabase/functions/_shared/variables-de-ingreso.ts";

const RAIZ = path.resolve(import.meta.dirname, "..", "..");
const PRINCIPAL = raizPrincipal(RAIZ);
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const ENTRADA = arg("entrada");
const SALIDA = arg("salida");
if (!ENTRADA || !SALIDA) throw new Error("Uso: --entrada=<json> --salida=<jsonl>");

// El respaldo más reciente manda, como en `paridad-del-sueldo.mjs`.
const CARPETAS = ["proveedor-info-1-raw-2026-10-03", "proveedor-info-1-raw-2026-09-25", "proveedor-info-1-raw"].map((c) => path.join(PRINCIPAL, "research", c));

// El cambio de nombre del proveedor reescribió los perfiles, no el crudo (scripts/_comun/crudo-del-ultimo-perfil.mjs): la misma traducción.
const CLAVE_ANTERIOR = "pensionAlimenticia" + "Nova" + "data";
const conLaClaveActual = (raw) => (raw && CLAVE_ANTERIOR in raw
  ? Object.fromEntries(Object.entries(raw).map(([k, v]) => [k === CLAVE_ANTERIOR ? "pensionAlimenticiaProveedorInfo1" : k, v]))
  : raw);

// El reloj en la fecha de la consulta de AWS: la edad y la antigüedad del RUC dependen de hoy.
function enFecha(instante, fn) {
  const DateReal = globalThis.Date;
  const fijo = new DateReal(instante).getTime();
  class DateFijo extends DateReal {
    constructor(...a) { super(...(a.length ? a : [fijo])); }
    static now() { return fijo; }
  }
  globalThis.Date = DateFijo;
  try { return fn(); } finally { globalThis.Date = DateReal; }
}

const entrada = JSON.parse(fs.readFileSync(ENTRADA, "utf8"));
const huella = (cedula) => crypto.createHash("sha256").update(entrada.sal + cedula).digest("hex");
const filas = [];
const vistas = new Set();
const cuenta = { crudos_leidos: 0, sin_raw: 0, fallas: 0 };
for (const carpeta of CARPETAS) {
  if (!fs.existsSync(carpeta)) continue;
  for (const archivo of fs.readdirSync(carpeta).filter((x) => x.endsWith(".json"))) {
    const cedula = archivo.slice(0, -5);
    const h = huella(cedula);
    const p = entrada.personas[h];
    if (!p || vistas.has(h)) continue;
    vistas.add(h);
    cuenta.crudos_leidos++;
    const crudo = JSON.parse(fs.readFileSync(path.join(carpeta, archivo), "utf8"));
    const raw = conLaClaveActual(crudo.raw ?? crudo);
    if (!raw?.basesInternas) { cuenta.sin_raw++; filas.push({ huella: h, estado: "sin_bases_internas" }); continue; }
    try {
      const fila = enFecha(p.fecha, () => {
        const perfil = buildStandardProfile(raw, cedula, p.corte).profile;
        const v = vectorDeNivel1(perfil, { ahora: p.fecha });
        return { huella: h, estado: "con_vector", ...v.variables, sin_dato: v.sinDato, avisos: v.avisos.length, capturado_el: crudo.capturadoEl ?? null };
      });
      filas.push(fila);
    } catch (e) {
      cuenta.fallas++;
      filas.push({ huella: h, estado: "falla", motivo: String(e?.message ?? e).slice(0, 120) });
    }
  }
}
fs.writeFileSync(SALIDA, filas.map((f) => JSON.stringify(f)).join("\n") + "\n");
console.log(JSON.stringify({ personas_pedidas: Object.keys(entrada.personas).length, ...cuenta, filas: filas.length }));
