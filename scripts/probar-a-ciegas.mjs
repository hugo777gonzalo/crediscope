// Prueba que la fase 1 de la revisión del análisis sea ciega (scripts/revision-del-analisis/a-ciegas.mjs) contra el mensaje que arma HOY
// el código, con las personas inventadas del sandbox. Sin base, sin red y sin modelo. Corre en el control `guiones` de cada PR.
//
// Por qué: marco-v37 sumó al mensaje lo que concluyen las reglas, las carpetas pasaron a armarse con él (PR 284), y el jefe de crédito
// habría dictaminado «a ciegas» con la salida a la vista. Nadie lo iba a notar: el dictamen habría salido, y habría coincidido.
//
// AVISO: este guion no pasa por lint ni build.
//
// Uso: node scripts/probar-a-ciegas.mjs

import path from "node:path";
import { pathToFileURL } from "node:url";
import { prepararV37 } from "./banco-de-casos-de-oro/pedido-v37.mjs";
import { crudoSinLaCartera, loQueRompeElCiego, separarLasReglas } from "./revision-del-analisis/a-ciegas.mjs";

globalThis.Deno ??= { env: { get: () => undefined } };
const compartido = (a) => import(pathToFileURL(path.resolve(import.meta.dirname, "..", "supabase/functions/_shared", a)).href);
const { proveedorInfo1Simulado } = await compartido("sandbox-simuladores.ts");
const { IDENTIFICACIONES_DEL_SANDBOX, casoDe } = await compartido("sandbox-casos.ts");
const { buildStandardProfile } = await compartido("process.ts");
const { CORTE_IESS_CONOCIDO } = await compartido("fuentes-ingreso.ts");
const { estadoPorFuente } = await compartido("calidad-de-la-consulta.ts");
const { CONFIG_LLM } = await compartido("llm-scoring.ts");

let fallas = 0;
function control(nombre, ok, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${nombre}${ok || !detalle ? "" : `\n      ${detalle}`}`);
}

const v37 = await prepararV37({ compartido, supabase: null, acceso: null, config: CONFIG_LLM });
let probados = 0;
for (const cedula of IDENTIFICACIONES_DEL_SANDBOX) {
  // Con la consulta incompleta el modelo no corre: no hay mensaje que separar.
  if (!["aprobada", "bloqueada"].includes(casoDe(cedula))) continue;
  const raw = proveedorInfo1Simulado(cedula);
  const perfil = buildStandardProfile(raw, cedula, CORTE_IESS_CONOCIDO).profile;
  const { pedido, base } = await v37.armar({ raw, perfil, estado: estadoPorFuente(raw), cedula, buro: null }, new Set(), new Date("2026-12-25T15:00:00Z"));
  const mensaje = JSON.parse(pedido.messages[0].content);
  const { aCiegas, reglas } = separarLasReglas(mensaje);
  const nombre = `${casoDe(cedula)}, ${v37.version}`;
  probados++;

  const rompe = loQueRompeElCiego(aCiegas);
  control(`${nombre}: la fase 1 es ciega`, rompe.length === 0, rompe.join("; "));
  control(`${nombre}: las reglas quedan enteras para la fase 2`, reglas?.salidaBase?.salida === base.salida && Boolean(reglas.riesgo?.nivel) && Boolean(reglas.capacidad?.veredicto));
  control(`${nombre}: el revisor puede hacer su cuenta`, ["credito", "cuotaNueva", "cuotasQueYaPaga"].every((k) => k in aCiegas.perfilDelModelo.capacidad) && "ingreso" in aCiegas.perfilDelModelo);
  // Una guarda que no corta también da verde.
  control(`${nombre}: sin separar, la guarda corta`, loQueRompeElCiego(mensaje).length > 0);
}
control("se probó al menos un caso", probados > 0);

control("un bloque que nadie clasificó corta", loQueRompeElCiego({ perfilDelModelo: { identidad: {}, dictamenNuevo: { x: 1 } } }).length === 1);
control("la respuesta del modelo corta", loQueRompeElCiego({ algo: [{ crediscope_score: 1 }] }).length === 1);
const deAntes = { perfilDelModelo: { identidad: { edad: 40 } }, hallazgosControlBloqueo: [] };
control("un mensaje anterior a marco-v37 pasa igual", separarLasReglas(deAntes).aCiegas === deAntes && separarLasReglas(deAntes).reglas === null);

const conCartera = { cedula: "x", raw: { general: 1, basesInternas: { status: "ok", data: { tiess: [1], personasIncumplimientos: [{ operacion: "1" }] } } } };
const partido = crudoSinLaCartera(conCartera);
control("el crudo de la fase 1 va sin la cartera y con los aportes", !JSON.stringify(partido.crudo).includes("personasIncumplimientos") && partido.crudo.raw.basesInternas.data.tiess.length === 1);
control("la cartera queda para la fase 3, y el crudo original no cambia", partido.cartera.length === 1 && conCartera.raw.basesInternas.data.personasIncumplimientos.length === 1);

console.log(fallas ? `\n${fallas} fallas.` : "\nTodo cuadra.");
process.exit(fallas ? 1 : 0);
