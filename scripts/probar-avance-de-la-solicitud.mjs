// Prueba cómo la pantalla hace avanzar una solicitud (src/lib/avanceDeLaSolicitud.js), sin navegador, sin base y con un reloj inventado.
//
// El 2026-12-30 un análisis de 56 segundos terminó y la pantalla siguió en «En curso»: el paso lo tenía otro pedido y se dejó de mirar a
// las 8 vueltas.
//
// Uso: node scripts/probar-avance-de-la-solicitud.mjs

import path from "node:path";
import { pathToFileURL } from "node:url";

const RAIZ = path.resolve(import.meta.dirname, "..");
const { avanzarHastaTerminar, PACIENCIA_MS } = await import(pathToFileURL(path.join(RAIZ, "src/lib/avanceDeLaSolicitud.js")).href);
const { PASO_CAIDO_MS } = await import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared/modalidades.ts")).href);

let fallas = 0;
function igual(nombre, obtenido, esperado) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${nombre}${ok ? "" : `: salió ${JSON.stringify(obtenido)}, se esperaba ${JSON.stringify(esperado)}`}`);
}

const fila = (analisis, estado = "en_evaluacion") => ({ id: "s", estado, pasos: [{ paso: "perfil", estado: "hecho" }, { paso: "analisis", estado: analisis }] });

// Corre con un reloj que sólo avanza al esperar o al pedir. `responde(t)` es lo que contesta el servidor en el segundo t.
async function correr(responde, { cierraEn = Infinity } = {}) {
  let t = 0;
  const vistas = [];
  const fin = await avanzarHastaTerminar(fila("pendiente"), {
    pedirPaso: async () => {
      const { fila: f, tarda = 0.4 } = responde(t);
      t += tarda;
      return f;
    },
    alCambiar: (f) => vistas.push(f),
    sigue: () => t < cierraEn,
    esperar: async (ms) => { t += ms / 1000; },
    ahora: () => t * 1000,
  });
  return { fin, ultima: vistas.at(-1), vistas, t };
}

const normal = await correr(() => ({ fila: fila("hecho", "evaluada"), tarda: 56 }));
igual("el pedido corre el paso y vuelve con el resultado", [normal.ultima.estado, normal.fin.agotada], ["evaluada", false]);
igual("mientras corre, el paso se ve en curso", normal.vistas[0].pasos[1].estado, "en_curso");

const deOtro = await correr((t) => ({ fila: t < 56 ? fila("en_curso") : fila("hecho", "evaluada") }));
igual("el paso lo corre otro pedido y tarda 56 segundos: se ve el resultado", [deOtro.ultima.estado, deOtro.fin.agotada], ["evaluada", false]);

const caido = await correr((t) => ({ fila: t * 1000 <= PASO_CAIDO_MS ? fila("en_curso") : fila("hecho", "evaluada"), tarda: t * 1000 <= PASO_CAIDO_MS ? 0.4 : 130 }));
igual("el que lo tenía se cayó: alcanza a retomarlo", [caido.ultima.estado, caido.fin.agotada], ["evaluada", false]);

const colgado = await correr(() => ({ fila: fila("en_curso") }));
igual("un paso que no termina nunca: deja de mirar y lo dice", [colgado.ultima.estado, colgado.fin.agotada], ["en_evaluacion", true]);
igual("y no antes de la paciencia", colgado.t * 1000 >= PACIENCIA_MS, true);

const cerrada = await correr(() => ({ fila: fila("en_curso") }), { cierraEn: 20 });
igual("si se cierra la pantalla no sigue pidiendo", [cerrada.t < 30, cerrada.fin.agotada], [true, false]);

const fallo = await correr(() => ({ fila: fila("fallido", "fallida") }));
igual("un paso que falla corta", [fallo.ultima.estado, fallo.fin.agotada], ["fallida", false]);

if (fallas) {
  console.error(`${fallas} fallas`);
  process.exit(1);
}
