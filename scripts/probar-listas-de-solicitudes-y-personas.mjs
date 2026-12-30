// Prueba en un Postgres en memoria las listas de la bandeja de solicitudes y de Personas (171):
//
//   node scripts/probar-listas-de-solicitudes-y-personas.mjs
//
// En qué está una solicitud, hasta cuándo vale su calificación y el estado de calificación de una persona están escritos dos veces: en
// TypeScript, que es lo que muestra el Expediente y lo que entrega la API, y en SQL, para poder filtrar, ordenar y contar en la base. Acá se
// arman todas las combinaciones y las dos tienen que decir lo mismo: si no, la bandeja diría una cosa y el Expediente otra.
//
// Sin base alojada, sin red y sin datos de personas: corre en cada PR.
//
// AVISO: este archivo no pasa por lint ni build.

import fs from "node:fs";
import path from "node:path";
import { baseVacia, enTransaccion } from "./_comun/base-simulada.mjs";
import { RAIZ, rellenar } from "./_comun/bases.mjs";
import { estadoDeCalificacion, hechosDeLaFila } from "../supabase/functions/_shared/estado-de-la-persona.ts";
import { estadoDeLaSolicitud, seguimientoDe, textoDeLaSolicitud, vigenteHasta } from "../supabase/functions/_shared/respuesta-de-la-solicitud.ts";

process.on("uncaughtException", (e) => {
  console.error(`La prueba se cortó: ${e.message}`);
  process.exit(1);
});

const MARCADORES = { PROYECTO_URL: "https://base-de-prueba.invalid", VIGIA_CLAVE: "clave-de-prueba" };
const leer = (...partes) => rellenar(fs.readFileSync(path.join(RAIZ, "supabase", ...partes), "utf8").replaceAll("\r\n", "\n"), MARCADORES);
const { version } = JSON.parse(fs.readFileSync(path.join(RAIZ, "supabase", "linea-base", "huellas.json"), "utf8"));

let fallas = 0;
const comprobar = (que, visto, esperado) => {
  const [a, b] = [JSON.stringify(visto), JSON.stringify(esperado)];
  if (a !== b) fallas++;
  console.log(`${a === b ? "  OK   " : "  FALLA"} ${que}${a === b ? "" : `\n          esperado ${b}\n          visto    ${a}`}`);
};
/** Muchos casos en un renglón: dice cuántos se compararon y muestra los primeros que no coinciden. */
const comparar = (que, casos) => {
  const distintos = casos.filter((c) => JSON.stringify(c.sql) !== JSON.stringify(c.ts));
  comprobar(`${que} (${casos.length} casos)`, distintos.slice(0, 3), []);
  if (!casos.length) comprobar(`${que}: hay casos`, 0, "alguno");
};

const db = await baseVacia();
await enTransaccion(db, leer("linea-base", "linea-base.sql"));
const siguen = fs.readdirSync(path.join(RAIZ, "supabase", "migrations")).filter((f) => /^\d+_.*\.sql$/.test(f) && Number.parseInt(f) > version);
for (const f of siguen.sort((a, b) => Number.parseInt(a) - Number.parseInt(b))) await enTransaccion(db, leer("migrations", f));

// Las cédulas de acá empiezan con 98 y 99, que no son de ninguna provincia: no pueden ser de nadie, y la base no las aceptaría.
await db.query("alter table clients drop constraint clients_cedula_bien_formada");

const filas = async (sql, valores) => (await db.query(sql, valores)).rows;
// Como las recibe la pantalla: fechas en texto, números en número.
const comoLlega = async (sql, valores) => (await filas(`select to_jsonb(t) as f from (${sql}) t`, valores)).map((x) => x.f);
const [{ id: analista }] = await filas("insert into auth.users (email, raw_user_meta_data) values ('analista@prueba.invalid', '{}') returning id");
await db.query("update profiles set rol = 'analista' where id = $1", [analista]);

let orden = 0;
const DESDE = Date.parse("2026-12-01T15:00:00Z");
async function solicitud(datos = {}) {
  orden++;
  const fila = {
    identificacion: "9900000001", creada_por: analista, creada_el: new Date(DESDE + orden * 60_000).toISOString(), modalidad: "basico",
    estado: "evaluada", origen: "pantalla", pasos: [], ...datos,
  };
  const claves = Object.keys(fila);
  const valor = (v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v);
  return (await filas(`insert into solicitudes (${claves.join(", ")}) values (${claves.map((_, i) => `$${i + 1}`).join(", ")}) returning id`, claves.map((c) => valor(fila[c]))))[0].id;
}
async function persona(cedula, datos = {}) {
  const [{ id }] = await filas("insert into clients (cedula) values ($1) returning id", [cedula]);
  const ahora = new Date(DESDE).toISOString();
  const fila = { client_id: id, cedula, es_sintetico: false, estado: "sin_analisis", ingreso_at: ahora, ultima_actividad: ahora, consultas: 0, ...datos };
  await db.query("delete from resumen_por_persona where client_id = $1", [id]);
  const claves = Object.keys(fila);
  await db.query(`insert into resumen_por_persona (${claves.join(", ")}) values (${claves.map((_, i) => `$${i + 1}`).join(", ")})`, Object.values(fila));
  return id;
}

const paso = (estado, detalle) => ({ paso: "perfil", estado, ...(detalle === undefined ? {} : { detalle }) });
const PASOS = [
  [],
  [paso("pendiente"), paso("pendiente")],
  [paso("pendiente", null), paso("pendiente", "")],
  [paso("pendiente", "La fuente no contestó."), paso("pendiente")],
  [paso("hecho"), paso("pendiente")],
  [paso("en_curso"), paso("pendiente")],
  [{ paso: "perfil" }],
];
const respondida = (decision, el = "2026-12-20T15:00:00Z") => ({ decision, decision_motivo: "Cumple.", decidida_el: el, decisiones: [{ decision, motivo: "Cumple.", decididaEl: el }] });
const RESPUESTAS = [
  {},
  respondida("aprobado"),
  respondida("aprobado_con_condiciones"),
  respondida("rechazado"),
  { decisiones: [{ decision: "rechazado", decididaEl: "2026-12-20T15:00:00Z" }, { decision: "reabierta" }] },
  { decision: "desistido", decision_motivo: "No sigue.", decidida_el: "2026-12-20T15:00:00Z" },
];

console.log("== En qué está una solicitud: la base dice lo mismo que el Expediente");
{
  // Cada una es de una persona distinta, para que «otras» no mezcle.
  let n = 0;
  for (const estado of ["en_evaluacion", "evaluada", "fallida", "cancelada"]) {
    for (const pasos of PASOS) {
      for (const respuesta of RESPUESTAS) {
        for (const seguimiento of [null, "en_decision", "acepta", "desiste", "no_acepta_condiciones", "nueva_solicitud"]) {
          for (const intentos of estado === "en_evaluacion" ? [0, 1] : [0]) {
            await solicitud({ identificacion: String(9_800_000_000 + ++n), estado, pasos, intentos, seguimiento, ...respuesta });
          }
        }
      }
    }
  }
  const [guardadas, vistas] = [await comoLlega("select * from solicitudes"), await comoLlega("select * from solicitudes_en_lista")];
  const porId = new Map(vistas.map((v) => [v.id, v]));
  comparar("Estado", guardadas.map((g) => ({ caso: [g.estado, g.pasos, g.intentos, g.decision, g.seguimiento], sql: porId.get(g.id)?.en_que_esta, ts: estadoDeLaSolicitud(g) })));
  comparar("Seguimiento", guardadas.map((g) => ({ caso: [g.decision, g.seguimiento], sql: porId.get(g.id)?.seguimiento, ts: seguimientoDe(g) })));
  comparar("Lo que se lee con la fila de la lista", guardadas.map((g) => ({ sql: textoDeLaSolicitud(porId.get(g.id)), ts: textoDeLaSolicitud(g) })));
  comprobar("Aparecen las cinco", [...new Set(vistas.map((v) => v.en_que_esta))].sort(), ["anulada", "en_analisis", "ingresada", "por_decidir", "respondida"]);
  await db.query("delete from solicitudes");
}

console.log("\n== Hasta cuándo vale una calificación");
{
  const casos = [];
  const BUROS = [null, "2026-12-17T23:59:00-05:00", "2026-12-18T00:00:00-05:00", "2026-12-18T04:00:00Z", "2026-12-31T23:00:00-05:00", "2027-01-31T12:00:00Z", "2028-02-29T12:00:00Z"];
  for (const perfilDel of ["2026-12-10T14:23:11.123Z", "2026-12-31T23:30:00-05:00", "2027-01-15T10:00:00Z"]) {
    for (const diasDeValidez of [undefined, null, 0, 1, 7, 30]) for (const consultadoEl of BUROS) casos.push({ perfil: { perfilDel, diasDeValidez }, ...(consultadoEl ? { buro: { consultadoEl } } : {}) });
  }
  casos.push({}, { perfil: {} }, { perfil: { negadaPorControl: true } });
  const vistos = [];
  for (const c of casos) {
    const [{ v }] = await filas("select calificacion_vigente_hasta($1::jsonb) as v", [JSON.stringify(c)]);
    vistos.push({ caso: c, sql: v?.toISOString() ?? null, ts: vigenteHasta(c) });
  }
  comparar("Vence", vistos);
  comprobar("Sin resultado, no vence", (await filas("select calificacion_vigente_hasta(null) as v"))[0].v, null);
}

console.log("\n== El estado de calificación de una persona");
{
  // Todas las parejas de solicitudes, en los dos órdenes: la última abierta manda, y si no hay, la última respondida.
  const CLASES = {
    ingresada: { estado: "en_evaluacion", pasos: PASOS[1] },
    enAnalisis: { estado: "en_evaluacion", pasos: PASOS[4] },
    porDecidir: { estado: "evaluada" },
    aprobada: respondida("aprobado", "2026-12-21T15:00:00Z"),
    negada: respondida("rechazado", "2026-12-22T15:00:00Z"),
    reabierta: RESPUESTAS[4],
    aprobadaYDesiste: { ...respondida("aprobado", "2026-12-23T15:00:00Z"), seguimiento: "desiste" },
    noSeCompleto: { estado: "fallida", pasos: PASOS[4] },
    desiste: { estado: "evaluada", seguimiento: "desiste" },
    cancelada: { estado: "cancelada" },
  };
  let n = 0;
  for (const tieneAnalisis of [false, true]) {
    for (const a of [null, ...Object.keys(CLASES)]) {
      for (const b of [null, ...Object.keys(CLASES)]) {
        const cedula = String(9_910_000_000 + ++n);
        const quien = await persona(cedula, { analisis_ok_id: tieneAnalisis ? "00000000-0000-4000-8000-000000000001" : null });
        for (const clase of [a, b].filter(Boolean)) await solicitud({ identificacion: cedula, client_id: quien, ...CLASES[clase] });
      }
    }
  }
  const solicitudes = Map.groupBy(await comoLlega("select * from solicitudes"), (s) => s.identificacion);
  const personas = await comoLlega("select l.*, r.analisis_ok_id from personas_en_lista l join resumen_por_persona r using (client_id)");
  const tsDe = (p) => estadoDeCalificacion((solicitudes.get(p.cedula) ?? []).map(hechosDeLaFila), { tieneAnalisis: Boolean(p.analisis_ok_id) });
  comparar("Estado", personas.map((p) => ({ caso: (solicitudes.get(p.cedula) ?? []).map((s) => [s.estado, s.decision, s.seguimiento]), sql: p.estado_de_calificacion, ts: tsDe(p).estado })));
  comparar("Respuesta", personas.map((p) => ({ sql: p.respuesta, ts: tsDe(p).respuesta })));
  comprobar("Aparecen los cuatro", [...new Set(personas.map((p) => p.estado_de_calificacion))].sort(), ["analizado", "calificado", "en_analisis", "sin_analizar"]);

  const lista = await comoLlega("select * from solicitudes_en_lista");
  // El enlace de la fila abre la lista de esa cédula: el número es el de las filas que se ven, menos ésta.
  const enLaLista = Map.groupBy(lista, (l) => l.identificacion);
  comparar("Las otras de la misma persona", lista.map((l) => ({ caso: l.identificacion, sql: l.otras, ts: enLaLista.get(l.identificacion).length - 1 })));
  await db.query("delete from solicitudes");
}

console.log("\n== Qué entra en la bandeja");
{
  const quien = await persona("9900000001", { nombre: "PEREZ SOSA ANA MARIA", tiene_bloqueante: true });
  const vieja = await solicitud({ client_id: quien });
  const nueva = await solicitud({ client_id: quien, reemplaza_a: vieja, resultado: { analisis: { recomendacion: "revisar", salida: "condicionado", score: 640, requisitos: [{ codigo: "a" }] } } });
  const deAntes = await solicitud({ client_id: quien, resultado: { analisis: { recomendacion: "aprobar", score: "701" } }, origen: "pantalla" });
  const sinPersona = await solicitud({ identificacion: "9900000002", estado: "en_evaluacion", pasos: PASOS[1] });
  await solicitud({ identificacion: "0012345678" });
  const lista = await comoLlega("select * from solicitudes_en_lista order by creada_el");
  comprobar("Ni las pruebas de la API ni la que se volvió a evaluar", lista.map((l) => l.id), [nueva, deAntes, sinPersona]);
  comprobar("Con lo que se filtra: la salida, y en un análisis anterior la recomendación", lista.map((l) => [l.recomendada, l.score]), [["condicionado", 640], ["aprobar", 701], [null, null]]);
  comprobar("La que se volvió a evaluar no cuenta como otra", lista.map((l) => l.otras), [1, 1, 0]);
  comprobar("El nombre y el aviso de control salen de la persona, y sin consultarla no hay", lista.map((l) => [l.nombre, l.tiene_bloqueante]), [["PEREZ SOSA ANA MARIA", true], ["PEREZ SOSA ANA MARIA", true], [null, false]]);
  await solicitud({ identificacion: "9900000003", estado: "en_evaluacion", pasos: PASOS[1] });
  await persona("9900000003", { nombre: "LEMA CUJI LUIS" });
  comprobar("Una Ingresada de alguien ya conocido lleva su nombre", (await filas("select nombre from solicitudes_en_lista where identificacion = '9900000003'"))[0].nombre, "LEMA CUJI LUIS");
  comprobar("La cuenta de solicitudes de la persona es la de la bandeja", (await filas("select solicitudes from personas_en_lista where cedula = '9900000001'"))[0].solicitudes, 2);
}

console.log("\n== Los números de arriba, con sus filtros");
{
  const cuentas = async (funcion, argumentos = {}) => {
    const claves = Object.keys(argumentos);
    const r = await filas(`select * from ${funcion}(${claves.map((c, i) => `${c} => $${i + 1}`).join(", ")})`, Object.values(argumentos));
    return Object.fromEntries(r.map((x) => [Object.values(x)[0], Number(x.cuantas)]).sort());
  };
  comprobar("Todas", await cuentas("solicitudes_por_estado"), { ingresada: 2, por_decidir: 2 });
  comprobar("Por el principio de la cédula", await cuentas("solicitudes_por_estado", { p_busqueda: "9900000001" }), { por_decidir: 2 });
  comprobar("Por cualquier parte del nombre", await cuentas("solicitudes_por_estado", { p_busqueda: "cuji" }), { ingresada: 1 });
  comprobar("Por recomendación", await cuentas("solicitudes_por_estado", { p_recomendada: "condicionado" }), { por_decidir: 1 });
  comprobar("Por fechas", await cuentas("solicitudes_por_estado", { p_desde: "2027-01-01T05:00:00Z" }), {});

  await db.query("delete from resumen_por_persona where cedula like '991%'");
  await persona("9920000001", { estado: "sin_consulta" });
  await persona("9920000002", { estado: "consulta_incompleta", fuente_segmento: "jubilado" });
  await persona("9920000003", { estado: "revision_manual" });
  await persona("9920000004", { estado: "analizado", analisis_ok_id: "00000000-0000-4000-8000-000000000001", es_sintetico: true });
  const suma = async (a) => Object.values(await cuentas("personas_por_estado", a)).reduce((x, y) => x + y, 0);
  comprobar("Personas: las sintéticas no cuentan", await suma({}), 5);
  comprobar("Consultadas, nunca consultadas, para volver a consultar y en revisión manual", [await suma({ p_consulta: "consultadas" }), await suma({ p_consulta: "nunca" }), await suma({ p_consulta: "volver" }), await suma({ p_consulta: "manual" })], [4, 1, 1, 1]);
  comprobar("Con solicitudes, con más de una y sin ninguna", [await suma({ p_solicitudes: "con" }), await suma({ p_solicitudes: "varias" }), await suma({ p_solicitudes: "sin" })], [2, 1, 3]);
  comprobar("Por segmento", await suma({ p_segmento: "jubilado" }), 1);
}

console.log("\n== Quién las puede leer");
{
  const como = async (rol, usuario, sql) => {
    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ role: rol, sub: usuario })]);
    await db.exec(`set role ${rol}`);
    try {
      return (await db.query(sql)).rows.length;
    } catch {
      return "sin permiso";
    } finally {
      await db.exec("reset role");
    }
  };
  const [{ id: ajeno }] = await filas("insert into auth.users (email, raw_user_meta_data) values ('otro@prueba.invalid', '{}') returning id");
  await db.query("delete from profiles where id = $1", [ajeno]);
  for (const de of ["solicitudes_en_lista", "personas_en_lista", "solicitudes_por_estado()", "personas_por_estado()"]) {
    comprobar(`${de}: el anónimo no`, await como("anon", ajeno, `select * from ${de}`), "sin permiso");
    comprobar(`${de}: el analista sí`, (await como("authenticated", analista, `select * from ${de}`)) > 0, true);
  }
  comprobar("Una cuenta sin rol no ve ninguna solicitud", await como("authenticated", ajeno, "select * from solicitudes_en_lista"), 0);
  comprobar("Y nadie escribe por la lista", await como("authenticated", analista, "delete from solicitudes_en_lista returning id"), "sin permiso");
}

console.log(fallas ? `\n${fallas} no coinciden.` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
