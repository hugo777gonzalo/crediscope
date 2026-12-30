// Qué filas de la plantilla necesita el producto para funcionar en una base
// nueva, y por qué cada una de las demás tablas arranca vacía.
//
// TODA tabla de `public` está en una de las dos listas: una tabla nueva que no
// esté en ninguna corta la generación de la línea base. Es a propósito: la
// plantilla tiene personas reales, y «me olvidé de clasificarla» no puede
// terminar en una fila copiada a la base de otra institución ni en el
// repositorio, que es público.
//
// AVISO: este archivo no pasa por lint ni build; lo prueba probar-linea-base.mjs.

import { id, texto } from "./catalogo-del-esquema.mjs";

// `columnas`: las únicas que se copian (nunca «todas menos»: una columna nueva
// no viaja sin que alguien la mire). Quién la escribió y cuándo no viaja nunca.
// `cambiar`: lo que en una institución nueva no puede heredar el valor de acá.
export const CON_FILAS = {
  scoring_rules_versions: { columnas: ["version", "description", "weights"], orden: "version" },
  criterio_versiones: { columnas: ["numero", "ajustes", "huella", "motivo"], orden: "numero", donde: "creada_por is null" },
  fuentes_ingreso_versiones: { columnas: ["version", "descripcion", "vigente_desde"], orden: "version" },
  llm_precios: { columnas: ["modelo", "vigente_desde", "usd_entrada", "usd_salida", "usd_cache_escritura", "usd_cache_lectura", "fuente"], orden: "modelo" },
  // La columna `ruta` lleva el espacio de la cuenta del proveedor: no va al repositorio y nadie la lee.
  proveedor_info_1_resource_config: { columnas: ["recurso", "bloque", "enabled", "proveedor", "la_lee_alguien", "estado_del_recurso"], orden: "recurso" },
  fuente_grupo: { columnas: ["fuente", "grupo"], orden: "fuente, grupo" },
  standard_profile_field_config: { columnas: ["grupo", "campo", "enabled"], orden: "grupo, campo" },
  standard_profile_segment_config: { columnas: ["grupo", "modo"], orden: "grupo" },
  aval_field_config: { columnas: ["grupo", "campo", "enabled"], orden: "grupo, campo" },
  // Un buró cobra cada consulta: nace apagado y lo enciende la institución a propósito.
  proveedores: { columnas: ["clave", "nombre", "activo", "notas", "es_buro"], orden: "clave", cambiar: (f) => ({ ...f, activo: f.clave === "proveedor_info_1" }) },
  // El presupuesto es de cada institución. En cero significa «sin definir» y no avisa (su propia descripción).
  config_operativa: { columnas: ["clave", "valor", "descripcion"], orden: "clave", cambiar: (f) => (f.clave === "presupuesto_llm_mensual_usd" ? { ...f, valor: 0 } : f) },
  // Sólo qué componentes mira el vigía: su estado lo mide él en la primera corrida.
  servicio_estado: { columnas: ["componente"], orden: "componente", cambiar: (f) => ({ ...f, estado: "desconocido" }) },
  lab_tablas_calificacion: { columnas: ["version", "sistema", "categoria", "dias_desde", "dias_hasta", "fuente"], orden: "version, sistema, dias_desde", donde: "creada_por is null" },
  lab_catalogo_variables: { columnas: ["id", "ruta", "nombre", "grupo", "tipo", "uso", "en_perfil_del_modelo", "activa"], orden: "id" },
  // created_at sí viaja: la pantalla del Laboratorio las ordena por esa fecha.
  lab_definiciones_default: {
    columnas: ["nombre", "dias_mora_minimo", "calificacion_peor_que", "cuenta_castigo", "cuenta_reestructuracion", "cuenta_judicial", "sistemas", "retail_monto_minimo", "created_at",
      "dias_mora_mas_de", "calificaciones_impago", "retail_deuda_mas_de", "dias_observacion", "calificaciones_observacion", "tabla_calificacion_version"],
    orden: "created_at", donde: "creada_por is null",
  },
};

const PERSONAS = "datos de personas";
const OPERACION = "lo escribe la operación de cada base";
const LABORATORIO = "trabajo del Laboratorio de esta base";
export const VACIAS = {
  clients: PERSONAS, client_profiles: PERSONAS, analysis_results: PERSONAS, resumen_por_persona: PERSONAS, solicitudes: PERSONAS, consultas_aval: PERSONAS,
  consultas_equifax: PERSONAS, equifax_analisis_credito: PERSONAS, equifax_codeudor_garante: PERSONAS, equifax_consultas_recibidas: PERSONAS, equifax_creditos: PERSONAS,
  equifax_deuda_por_sistema_y_mes: PERSONAS, equifax_historia_mensual: PERSONAS, equifax_indicadores_por_periodo: PERSONAS, equifax_operaciones: PERSONAS,
  equifax_resumen: PERSONAS, equifax_scores: PERSONAS, equifax_tarjetas: PERSONAS, equifax_vencimientos: PERSONAS, estimaciones_de_ingreso: PERSONAS, ingresos_totales_estimados: PERSONAS,
  lote_items: PERSONAS, lab_solicitudes: PERSONAS, lab_operaciones: PERSONAS, lab_eventos: PERSONAS, lab_reconsultas: PERSONAS, lab_simulacion_verdad: PERSONAS,
  lab_corte_operaciones: PERSONAS, lab_corte_solicitudes: PERSONAS, lab_decisiones_institucion: PERSONAS,
  profiles: "usuarios: se dan de alta por invitación",
  audit_log: OPERACION, lotes: OPERACION, llm_llamadas: OPERACION, ingestion_runs: OPERACION, incidentes: OPERACION, alertas: OPERACION, consultas_por_dia: OPERACION,
  consultas_por_dia_y_fuente: OPERACION, ejecuciones_operativas: OPERACION, despliegues: OPERACION,
  lab_cargas: LABORATORIO, lab_cortes: LABORATORIO, lab_resultados: LABORATORIO, lab_propuestas: LABORATORIO, lab_proyectos: LABORATORIO, lab_instituciones: LABORATORIO, lab_variables_candidatas: LABORATORIO,
  modelos_de_ingreso: "va con su archivo de Storage: scripts/publicar-modelo-de-ingreso.mjs --cliente=<clave>",
  api_avisos: PERSONAS,
  api_consumo: OPERACION, api_fichas: OPERACION, api_aserciones: OPERACION,
  api_clientes: "las credenciales de la API son de cada institución: se dan de alta con ella",
  estandares_de_institucion: "el estándar lo define cada institución; sin fila rige la Base",
  esquema_version: "la escribe la línea base con su propio número",
};

/** Las tablas de la base que nadie clasificó, y las clasificadas que ya no existen. */
export function sinClasificar(tablas) {
  const conocidas = new Set([...Object.keys(CON_FILAS), ...Object.keys(VACIAS)]);
  return { nuevas: tablas.filter((t) => !conocidas.has(t)), viejas: [...conocidas].filter((t) => !tablas.includes(t)) };
}

/** Una consulta con las filas de CON_FILAS y la versión de esquema de la que salen. */
export const CONSULTA_DE_FILAS = `select jsonb_build_object(
  'version', (select max(version) from public.esquema_version),
${Object.entries(CON_FILAS).map(([t, d]) =>
  `  '${t}', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (select ${d.columnas.map(id).join(", ")} from public.${id(t)}${d.donde ? ` where ${d.donde}` : ""} order by ${d.orden}) x)`).join(",\n")}
) as filas;`;

/** Las filas tal como nacen en una institución nueva. */
export const paraUnaBaseNueva = (filas) =>
  Object.fromEntries(Object.entries(CON_FILAS).map(([t, d]) => [t, filas[t].map((f) => (d.cambiar ? d.cambiar(f) : f))]));

/**
 * Corta si lo que se va a escribir en el repositorio tiene forma de dato de una
 * persona, de una cuenta o de un secreto. Es la segunda barrera: la primera es
 * que sólo se leen las columnas de CON_FILAS.
 */
export function revisarQueNoLleveDatos(sql) {
  const hallazgos = [
    [/\b\d{10}(?:001)?\b/, "un número de 10 o 13 dígitos (cédula o RUC)"],
    [/[\w.+-]+@[\w-]+\.[a-z]{2,}/i, "un correo"],
    [/https?:\/\/[a-z0-9]{20}\.supabase\.co/, "la URL de una base (va el marcador <<PROYECTO_URL>>)"],
    [/eyJ[\w-]{10,}\.|sb_secret_|sk-ant-|-----BEGIN/, "algo con forma de clave"],
  ].filter(([re]) => re.test(sql)).map(([re, que]) => `${que}: …${sql.slice(Math.max(0, sql.search(re) - 60), sql.search(re))}`);
  if (hallazgos.length) throw new Error(`La línea base no se escribe, trae ${hallazgos.join("; ")}`);
}

/** El SQL de las filas, con una fila por línea para que un cambio se lea en el PR. */
export function sqlDeLasFilas(filas, version) {
  const partes = Object.entries(filas).filter(([, xs]) => xs.length).map(([t, xs]) => {
    const columnas = Object.keys(xs[0]).map(id).join(", ");
    return `insert into public.${id(t)} (${columnas})\nselect ${columnas} from jsonb_populate_recordset(null::public.${id(t)}, ${texto(`[\n${xs.map((x) => JSON.stringify(x)).join(",\n")}\n]`)}::jsonb);`;
  });
  const numero = Math.max(0, ...filas.criterio_versiones.map((f) => f.numero));
  return [
    `-- ${"-".repeat(60)}\n-- Filas del producto (scripts/_comun/filas-del-producto.mjs dice cuáles y por qué)\n-- ${"-".repeat(60)}`,
    ...partes,
    // El próximo criterio que guarde la institución sigue la numeración.
    numero ? `select setval('public.criterio_version_numero_seq', ${numero});` : "",
    `insert into public.esquema_version (version, archivo, aplicada_por) values (${version}, 'línea base: 001 a ${version} (supabase/linea-base/linea-base.sql)', 'linea-base');`,
  ].filter(Boolean).join("\n\n");
}
