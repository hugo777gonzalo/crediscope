// Recalcula GRUPOS ENTEROS del perfil guardado desde el crudo local, sin
// volver a consultar Proveedor_Info_1. Nació con estructura-v8 (2026-09-27), que
// corrigió cómo se leen el buró, las cooperativas, las demandas y las
// pensiones: esos cuatro grupos se derivan enteros del crudo.
//
// Mismas protecciones que recalcular-fuentes-ingreso.mjs:
//   - sólo el ÚLTIMO perfil de cada cliente, y sólo si el crudo es de ese
//     perfil (perfilId);
//   - se arma con el reloj en la fecha de captura (process.ts mide contra
//     hoy) y se compara con las claves ordenadas (jsonb las reordena);
//   - si el perfil rearmado difiere en algo fuera de los grupos pedidos
//     (salvo las edades, por la zona horaria, y las marcas de recálculos
//     anteriores), el crudo no reproduce ese perfil y la fila NO se toca.
// Del perfil guardado sólo se reemplazan los grupos pedidos; el resto
// queda byte a byte. structure_version pasa a la versión actual, y las
// columnas copiadas del perfil se reescriben con columnasDelPerfil(): un
// grupo nuevo puede cambiar el perfil laboral o un indicio.
//
// --ignorar=grupo: sus diferencias se toleran pero no se escriben, porque
// lo recalcula otro script. Nació con estructura-v9 y fuentes-v9, que
// cambiaron juntas: cada script exige que el resto del perfil coincida, y
// sin esto se bloqueaban entre sí. Se corre éste primero (con
// --ignorar=fuentesIngreso) y después recalcular-fuentes-ingreso.mjs.
//
// --bloqueo: recalcula también client_profiles.control_bloqueo (estructura-v9
// cambió quién queda bloqueado por delitos de seguridad ciudadana). Todo
// hallazgo que no sea ese tiene que salir idéntico al guardado; si no, la
// fila entera no se toca.
//
// El crudo se lee de la carpeta local y, para el último perfil que la
// carpeta no tiene, del depósito (_comun/crudo-del-ultimo-perfil.mjs).
//
// Uso:  node scripts/recalcular-grupos.mjs --grupos=a,b,c [--ignorar=d] [--bloqueo] [--forzar] [--seco] [--carpeta=research/proveedor-info-1-raw-2026-09-25]
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { abrirEjecucion } from "./_comun/ejecucion.mjs";
import { cargarEntorno, raizPrincipal } from "./_comun/entorno.mjs";
import { candidatosDelUltimoPerfil, leerCrudo } from "./_comun/crudo-del-ultimo-perfil.mjs";

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")), "..");
const SECO = process.argv.includes("--seco");
const BLOQUEO = process.argv.includes("--bloqueo");
// --forzar: rearma también los que ya están en la versión actual. Para una
// corrección dentro de la misma versión (estructura-v11: la limpieza de los
// tipos de demanda no veía un artículo entre paréntesis).
const FORZAR = process.argv.includes("--forzar");
const GRUPOS = (process.argv.find((a) => a.startsWith("--grupos="))?.slice(9) ?? "").split(",").filter(Boolean);
const IGNORAR = (process.argv.find((a) => a.startsWith("--ignorar="))?.slice(10) ?? "").split(",").filter(Boolean);
// Desde un worktree, research/ y .env.functions son los de la carpeta
// principal (_comun/entorno.mjs): el guion los buscaba en su propia carpeta y
// el recálculo de estructura-v15 fue el primero desde un worktree.
const PRINCIPAL = raizPrincipal(RAIZ);
// resolve y no join: con una ruta absoluta en --carpeta, join la pegaba detrás de
// la carpeta principal (ENOENT, 2026-11-18).
const CARPETA = path.resolve(PRINCIPAL,process.argv.find((a) => a.startsWith("--carpeta="))?.slice(10) ?? "research/proveedor-info-1-raw-2026-09-25");
if (GRUPOS.length === 0) throw new Error("Falta --grupos=grupo1,grupo2");

const { buildStandardProfile, PROCESS_VERSION } = await import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared/process.ts")).href);
const { evaluarControlesBloqueo } = await import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared/controles-bloqueo.ts")).href);
const { mantenerElBloqueo } = await import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared/bloqueo-de-lista-negra.ts")).href);
const { columnasDelPerfil } = await import(pathToFileURL(path.join(RAIZ, "supabase/functions/_shared/columnas-del-perfil.ts")).href);
// Los hallazgos que un cambio del bloqueo puede mover: el delito de seguridad
// ciudadana (estructura-v9) y, desde estructura-v20, el aviso de la demanda
// penal cuyo demandado no es la persona. Cualquier otro tiene que reproducirse
// igual.
// Desde estructura-v23 (PR 176), `providencia_certificacion`: la providencia de
// certificación pasó de bloqueo a advertencia, así que el hallazgo es nuevo y
// el viejo `listas_control_interno` ya no la cuenta. Sin sumarlo, 5 perfiles
// quedaron como «no reproducen» en el seco del 2026-11-18 (el bloqueo guardado
// no tenía ese hallazgo) y el desbloqueo que el cambio busca no se podía aplicar.
// Por la misma causa `lista_control` y `listas_control_interno` pueden dejar de
// existir (la persona sólo tenía providencias de certificación: 4 perfiles) o
// bajar su cuenta, que va en el mensaje.
const HALLAZGOS_QUE_CAMBIAN = new Set([
  "delito_seguridad_ciudadana",
  "posible_homonimo_en_demanda_penal",
  "providencia_certificacion",
  "lista_control",
  "listas_control_interno",
  // Desde estructura-v38: un OFAC que no es de la persona deja de ser `lista_control` y sale como uno de estos dos.
  "posible_coincidencia_ofac",
  "homonimo_en_lista_control",
]);

// Los secretos se leen del archivo y no se imprimen.
cargarEntorno(RAIZ);
const env = { SUPABASE_URL: process.env.SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY };
const cabeceras = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": "application/json" };
// Constancia de la corrida (ejecuciones_operativas, 117): sin ella no se toca la base.
const ejecucion = await abrirEjecucion({ url: env.SUPABASE_URL, clave: env.SUPABASE_SERVICE_ROLE_KEY, guion: "recalcular-grupos", seco: SECO });
// Un error de PostgREST es un objeto plano: se lee el cuerpo entero.
async function pedir(url, opciones = {}) {
  const r = await fetch(url, { ...opciones, headers: { ...cabeceras, ...opciones.headers } });
  const texto = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${texto.slice(0, 400)}`);
  return { cuerpo: texto ? JSON.parse(texto) : null, rango: r.headers.get("content-range") };
}

// El último perfil de cada cliente.
const ultimoPorCliente = new Map();
{
  // Por clave (id mayor al último leído) y hasta una página vacía: con
  // `count=exact` más `offset` la consulta pasó el límite de la base
  // (statement timeout, 2026-10-31) antes de traer nada.
  let despues = null;
  for (;;) {
    const { cuerpo } = await pedir(
      `${env.SUPABASE_URL}/rest/v1/client_profiles?select=id,client_id,created_at,crudo_ruta&order=id&limit=1000${despues ? `&id=gt.${despues}` : ""}`,
    );
    for (const p of cuerpo) {
      const a = ultimoPorCliente.get(p.client_id);
      if (!a || p.created_at > a.created_at) ultimoPorCliente.set(p.client_id, p);
    }
    if (cuerpo.length === 0) break;
    despues = cuerpo.at(-1).id;
  }
}
// --perfiles=3e9103d2,617a49ab: sólo esos perfiles (prefijo del id), para
// investigar uno que no se reproduce sin repetir los 15 minutos de la cartera.
const SOLO_PERFILES = (process.argv.find((a) => a.startsWith("--perfiles="))?.slice(11) ?? "").split(",").filter(Boolean);
const { candidatos: todosLosCandidatos, cuenta: deDonde } = candidatosDelUltimoPerfil(CARPETA, ultimoPorCliente);
const candidatos = SOLO_PERFILES.length ? todosLosCandidatos.filter((c) => SOLO_PERFILES.some((p) => c.perfilId.startsWith(p))) : todosLosCandidatos;
const clientePorPerfil = new Map([...ultimoPorCliente].map(([clienteId, p]) => [p.id, clienteId]));

function armarEnFecha(instante, fn) {
  const DateReal = globalThis.Date;
  const fijo = new DateReal(instante).getTime();
  class DateFijo extends DateReal {
    constructor(...args) { super(...(args.length ? args : [fijo])); }
    static now() { return fijo; }
  }
  globalThis.Date = DateFijo;
  try { return fn(); } finally { globalThis.Date = DateReal; }
}
const canonico = (v) =>
  JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : 1))) : x));
function rutasDistintas(a, b, ruta = "", salida = []) {
  if (canonico(a) === canonico(b)) return salida;
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) rutasDistintas(a[k], b[k], `${ruta}.${k}`, salida);
  } else salida.push(ruta);
  return salida;
}
// Lo que puede diferir sin que el crudo deje de ser de ese perfil: los
// grupos que se reemplazan, la fecha de consulta, las edades (el servidor
// las calcula en UTC) y las marcas de recálculos y correcciones anteriores.
const ESPERADAS = [
  ...GRUPOS.map((g) => `.${g}`),
  ...IGNORAR.map((g) => `.${g}`),
  ".consultadoEn", ".identidad.edad", ".identidad.edadConyuge", ".identidad.añosCasado",
  ".fuentesIngreso.detalle.recalculo", ".fuentesIngreso.correccion", ".laboral.correccionEmpleoActual",
];
const sinElQueCambia = (b) =>
  canonico((b?.hallazgos ?? []).filter((h) => !HALLAZGOS_QUE_CAMBIAN.has(h.code)));
const codigosBloqueantes = (b) => (b?.hallazgos ?? []).filter((h) => h.bloqueante).map((h) => h.code).sort().join("+") || "ninguno";
const porMotivoDeDesbloqueo = {};
const cambiosDeBloqueo = { desbloqueados: [], bloqueados: [], otroMotivo: 0, sinBloqueoGuardado: 0 };
const mesMenos = (m) => { const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 2; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };

const escrituras = [];
const noReproducen = [];
let conCambios = 0;
let conSinDato = 0;
let conOtroCambio = 0;
const camposQueCambian = {};
let yaEnVersion = 0;
for (let i = 0; i < candidatos.length; i += 50) {
  const lote = candidatos.slice(i, i + 50);
  const { cuerpo: filas } = await pedir(
    `${env.SUPABASE_URL}/rest/v1/client_profiles?id=in.(${lote.map((c) => c.perfilId).join(",")})&select=id,structure_version,standard_profile,control_bloqueo`,
  );
  const porId = new Map(filas.map((f) => [f.id, f]));
  for (const candidato of lote) {
    const { perfilId } = candidato;
    const fila = porId.get(perfilId);
    const guardado = fila?.standard_profile;
    if (!guardado) continue;
    if (fila.structure_version === PROCESS_VERSION && !FORZAR) { yaEnVersion++; continue; }
    const crudo = await leerCrudo(candidato, env.SUPABASE_URL, cabeceras);
    // Un crudo de otra consulta no reproduce este perfil.
    if (crudo.perfilId !== perfilId) { noReproducen.push(`p-${perfilId.slice(0, 8)}: el crudo es de otro perfil`); continue; }
    const { cedula, capturadoEl, raw } = crudo;
    const f = guardado.fuentesIngreso;
    const corte = f?.corteIessUsado ? (f.corteDesactualizado ? mesMenos(f.corteIessUsado) : f.corteIessUsado) : undefined;
    const nuevo = armarEnFecha(capturadoEl, () => buildStandardProfile(raw, cedula, corte).profile);
    const otras = rutasDistintas(guardado, nuevo).filter((r) => !ESPERADAS.some((e) => r === e || r.startsWith(`${e}.`)));
    if (otras.length) { noReproducen.push(`p-${perfilId.slice(0, 8)}: ${otras.slice(0, 3).join(", ")}`); continue; }
    // Las marcas de recálculos anteriores viven en el perfil guardado, no en el crudo: todos los perfiles de la cartera
    // llevan `fuentesIngreso.detalle.recalculo` (con qué versión y en qué segmento estaban; recalcular-fuentes-ingreso.mjs).
    // Reemplazar el grupo sin conservarlas las borraba en 3.766 de 3.766 (seco de estructura-v31, 2026-11-20).
    if (GRUPOS.includes("fuentesIngreso") && guardado.fuentesIngreso) {
      const g = guardado.fuentesIngreso;
      if (g.detalle?.recalculo && nuevo.fuentesIngreso?.detalle) nuevo.fuentesIngreso.detalle.recalculo = g.detalle.recalculo;
      if (g.correccion !== undefined) nuevo.fuentesIngreso.correccion = g.correccion;
    }
    const perfil = { ...guardado };
    for (const g of GRUPOS) perfil[g] = nuevo[g];
    // Qué cambia de verdad dentro de los grupos: «a escribir» cuenta también a
    // quien sólo sube de versión (3.766 de 3.766 en el seco de estructura-v19,
    // que cambiaba el empleo actual de unas decenas).
    const cambiadas = GRUPOS.flatMap((g) => rutasDistintas(guardado[g], nuevo[g], `.${g}`));
    if (cambiadas.length) {
      conCambios++;
      for (const r of new Set(cambiadas.map((x) => x.split(".").slice(0, 3).join(".")))) camposQueCambian[r] = (camposQueCambian[r] ?? 0) + 1;
      // estructura-v25: un campo que su fuente no contestó pasa a null y va en
      // camposSinDato. Lo que cambia fuera de eso se cuenta aparte.
      const porSinDato = (r) => {
        const [, g, campo] = r.split(".");
        // Un campo con punto de la marca («detalle.aportesPorMes») es de un objeto anidado (`detalle`, fuentesIngreso).
        return campo === "camposSinDato" || (nuevo[g]?.camposSinDato && Object.keys(nuevo[g].camposSinDato).some((k) => k === campo || k.startsWith(`${campo}.`)));
      };
      if (cambiadas.some(porSinDato)) conSinDato++;
      if (cambiadas.some((r) => !porSinDato(r))) conOtroCambio++;
    }
    const escritura = { id: perfilId, standard_profile: perfil };
    if (BLOQUEO) {
      const anterior = fila.control_bloqueo;
      const delCrudo = evaluarControlesBloqueo(raw, cedula);
      // Un bloqueo de lista negra mantenido de otra consulta no está en este crudo: sin esto, el recálculo lo daría por no reproducido.
      const bloqueo = (anterior?.hallazgos ?? []).some((h) => h.vistoEl) ? mantenerElBloqueo(delCrudo, anterior, fila.created_at) : delCrudo;
      if (!anterior) cambiosDeBloqueo.sinBloqueoGuardado++;
      else if (sinElQueCambia(anterior) !== sinElQueCambia(bloqueo)) {
        cambiosDeBloqueo.otroMotivo++;
        // Los códigos que sobran o faltan, para no tener que adivinar cuál es.
        const codigos = (b) => new Set((b?.hallazgos ?? []).filter((h) => !HALLAZGOS_QUE_CAMBIAN.has(h.code)).map((h) => `${h.code}${h.bloqueante ? "*" : ""}`));
        const ant = codigos(anterior), nue = codigos(bloqueo);
        const dif = [...ant].filter((c) => !nue.has(c)).map((c) => `-${c}`).concat([...nue].filter((c) => !ant.has(c)).map((c) => `+${c}`));
        noReproducen.push(`p-${perfilId.slice(0, 8)}: control_bloqueo difiere en otro hallazgo (${dif.join(" ") || "mismo código, distinto contenido"})`);
        continue;
      }
      if (anterior?.bloqueado && !bloqueo.bloqueado) {
        cambiosDeBloqueo.desbloqueados.push(cedula);
        const motivo = codigosBloqueantes(anterior);
        porMotivoDeDesbloqueo[motivo] = (porMotivoDeDesbloqueo[motivo] ?? 0) + 1;
      }
      // Quien cambia el motivo del bloqueo sin dejar de estar bloqueado, o el que
      // cambia en lista_control, se ve en el seco con su perfil (sin cédula).
      if (codigosBloqueantes(anterior) !== codigosBloqueantes(bloqueo) || anterior?.bloqueado !== bloqueo.bloqueado) {
        console.log(`  cambia el bloqueo de p-${perfilId.slice(0, 8)} (cliente c-${String(clientePorPerfil.get(perfilId) ?? "").slice(0, 8)}): ${anterior?.bloqueado ? "bloqueado" : "no bloqueado"} [${codigosBloqueantes(anterior)}] -> ${bloqueo.bloqueado ? "bloqueado" : "no bloqueado"} [${codigosBloqueantes(bloqueo)}]`);
      }
      if (anterior && !anterior.bloqueado && bloqueo.bloqueado) cambiosDeBloqueo.bloqueados.push(cedula);
      escritura.control_bloqueo = bloqueo;
    }
    escrituras.push(escritura);
  }
}
console.log(`candidatos: ${candidatos.length} (carpeta ${deDonde.enLaCarpeta}, depósito ${deDonde.delDeposito}, sin crudo ${deDonde.sinCrudo}) | a escribir: ${escrituras.length} | ya en ${PROCESS_VERSION}: ${yaEnVersion} | el crudo no reproduce el perfil: ${noReproducen.length}`);
if (noReproducen.length) console.log("no reproducen (no se tocan):", noReproducen.slice(0, 10));
console.log(`cambia algo de ${GRUPOS.join(", ")} en ${conCambios}; el resto sólo sube de versión.`);
console.log(`  de esos, con un campo sin dato (camposSinDato, estructura-v25): ${conSinDato}; con algún otro cambio: ${conOtroCambio}.`);
for (const [campo, n] of Object.entries(camposQueCambian).sort((a, b) => b[1] - a[1])) console.log(`  ${campo}: ${n}`);
if (BLOQUEO) {
  console.log(`bloqueo: se desbloquean ${cambiosDeBloqueo.desbloqueados.length} · se bloquean ${cambiosDeBloqueo.bloqueados.length} · difieren en otro hallazgo ${cambiosDeBloqueo.otroMotivo} · sin bloqueo guardado ${cambiosDeBloqueo.sinBloqueoGuardado}`);
  console.log("desbloqueos por hallazgo bloqueante anterior:", porMotivoDeDesbloqueo);
  // Las cédulas quedan en un archivo local (research/ está fuera del
  // repositorio): son las personas cuyos análisis guardados salieron con
  // un bloqueo que ya no aplica.
  const salida = path.join(PRINCIPAL, "research", `cambios-de-bloqueo-${PROCESS_VERSION}.json`);
  fs.writeFileSync(salida, JSON.stringify(cambiosDeBloqueo, null, 1));
  console.log(`detalle en ${path.relative(PRINCIPAL, salida)}`);
}
if (SECO) process.exit(0);

// 0 filas devueltas no es un error para PostgREST: se cuenta.
let escritas = 0, siguiente = 0;
const fallas = [];
async function trabajador() {
  while (siguiente < escrituras.length) {
    const e = escrituras[siguiente++];
    try {
      const { cuerpo } = await pedir(`${env.SUPABASE_URL}/rest/v1/client_profiles?id=eq.${e.id}&select=id`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          standard_profile: e.standard_profile,
          ...columnasDelPerfil(e.standard_profile),
          structure_version: PROCESS_VERSION,
          ...(e.control_bloqueo ? { control_bloqueo: e.control_bloqueo } : {}),
        }),
      });
      escritas += cuerpo.length;
    } catch (err) {
      fallas.push(`${e.id}: ${err.message}`);
    }
  }
}
await Promise.all(Array.from({ length: 6 }, trabajador));
ejecucion.sumarFilas(escritas);
ejecucion.anotar({ previstas: escrituras.length, fallas: fallas.length });
console.log(`escritas: ${escritas} de ${escrituras.length}${escritas === escrituras.length ? "" : "  <-- NO COINCIDE"}`);
if (fallas.length) console.log("fallas:", fallas.slice(0, 10));
