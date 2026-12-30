import { supabase, isSupabaseConfigured } from "./supabaseClient.js";
import { inicioDelDia, finDelDia, diaEcuador } from "./fechas.js";
import { traerTodas } from "./paginar.js";
import { errorDeFuncion } from "./errorDeFuncion.js";
import { PREFIJO_DE_LA_IDENTIFICACION_SIMULADA } from "../../supabase/functions/_shared/identificacion.ts";
import { requiereRevisionManual } from "../../supabase/functions/_shared/calidad-de-la-consulta.ts";
import { DIAS_DE_VALIDEZ_POR_DEFECTO } from "../../supabase/functions/_shared/respuesta-de-la-solicitud.ts";

// Base de las Edge Functions. Si Supabase está configurado, se calcula
// de VITE_SUPABASE_URL; si no, se puede fijar VITE_FUNCTIONS_URL a mano
// (por defecto, el puerto local de `supabase functions serve`) — así el
// explorador se puede probar contra funciones corriendo en local sin
// tocar las desplegadas.
const FUNCTIONS_URL =
  import.meta.env.VITE_FUNCTIONS_URL ||
  (isSupabaseConfigured ? `${import.meta.env.VITE_SUPABASE_URL}/functions/v1` : "http://localhost:54321/functions/v1");

// Llama a la Edge Function `analyze-client`, que corre los controles de
// bloqueo + el scoring por LLM, y persiste el resultado. El mismo
// endpoint sirve como API para sistemas externos (ver
// supabase/functions/analyze-client/index.ts). `profileId` (opcional):
// id de un client_profiles ya generado por structureClient — si viene,
// se reutiliza ese Perfil del Cliente en vez de volver a consultar
// Proveedor_Info_1 (ver "Análisis con IA").
export async function analyzeClient(cedula, { profileId } = {}) {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase no está configurado.");
  }
  const { data, error } = await supabase.functions.invoke("analyze-client", {
    body: { cedula, profileId },
  });
  if (error) throw await errorDeFuncion(error);
  return data;
}

// Llama a la Edge Function `structure-client`: ingesta -> estructura
// estandarizada -> persiste en client_profiles. NO pasa por el LLM.
// Usa las credenciales de Proveedor_Info_1 de las secrets de la función (el
// usuario no las escribe acá) — a diferencia de explore-proveedor-info-1, esto
// sí requiere sesión y sí persiste.
export async function structureClient(cedula) {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase no está configurado.");
  }
  const { data, error } = await supabase.functions.invoke("structure-client", {
    body: { cedula },
  });
  if (error) throw await errorDeFuncion(error);
  return data;
}

// ¿La falla de esta persona no se va? Con la misma regla que usan las funciones.
export function revisionManualDeLaPersona(clientId) {
  return requiereRevisionManual(supabase, clientId);
}

export async function getLatestProfile(cedula) {
  const { data: client, error: clientError } = await supabase
    .from("clients")
    .select("id, cedula")
    .eq("cedula", cedula)
    .maybeSingle();
  if (clientError) throw clientError;
  if (!client) return null;

  const { data: result, error: resultError } = await supabase
    .from("client_profiles")
    .select("*")
    .eq("client_id", client.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (resultError) throw resultError;
  return result;
}

// El ingreso total estimado de una consulta (160): la última, porque con Equifax se estima de nuevo.
export async function getIngresoTotalEstimado(perfilId) {
  const { data, error } = await supabase
    .from("ingresos_totales_estimados")
    .select("total, desde, hasta, confianza, consulta_equifax")
    .eq("client_profile_id", perfilId)
    .order("creada_el", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Perfil del Cliente por id (snapshot puntual, no "el más reciente") —
// incluye la cédula del cliente vía join para el header del visor.
export async function getPerfilPorId(id) {
  const { data, error } = await supabase.from("client_profiles").select("*, clients(cedula)").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

// Análisis con IA por id (snapshot puntual). Desde la 032 el análisis
// referencia el perfil con el que se hizo (client_profile_id); el visor
// de Historial todavía muestra solo el resultado, sin los segmentos.
export async function getAnalisisPorId(id) {
  const { data, error } = await supabase.from("analysis_results").select("*, clients(cedula), client_profiles(estado_por_fuente, control_bloqueo)").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

// Retroalimentación se reemplazó por el Laboratorio (2026-10-03): sus
// lecturas viven en src/lib/laboratorio.js.

// ---------- Configuración operativa (parametrización) ----------
// Tablas planas con RLS (cualquier autenticado lee/actualiza), sin pasar
// por una Edge Function — ver supabase/migrations/006_runtime_config.sql
// y supabase/functions/_shared/runtime-config.ts (quien las consume en
// tiempo de consulta).

// Se lee de la vista `fuentes_de_consulta` (migración 067), no de la tabla
// directo: la tabla trae `bloque`, la agrupación heredada de la primera
// integración, ya retirada del código en la 078. La relación real entre fuentes y
// grupos del Perfil del Cliente es muchos a muchos -- 16 de 52 fuentes
// alimentan más de un grupo -- y la vista ya trae ese mapa en
// `alimenta_grupos`. Los alias mantienen el nombre de campo que ya usaba
// toda la pantalla (`recurso`, `enabled`) para no tener que tocarla entera.
export async function getResourceConfig() {
  const { data, error } = await supabase
    .from("fuentes_de_consulta")
    // El order va con el nombre REAL de la columna de la vista (`fuente`),
    // no con el alias `recurso`: PostgREST resuelve `order` contra el
    // esquema, no contra la lista de select. Con el alias tira
    // "column fuentes_de_consulta.recurso does not exist" y la pantalla
    // entera queda en error.
    .select("recurso:fuente, enabled:habilitada, motivo, proveedor, ruta, la_lee_alguien, alimenta_grupos, cuantos_grupos")
    .order("fuente");
  if (error) throw error;
  return data;
}

export async function updateResourceConfig(recurso, { enabled, motivo }) {
  const { error } = await supabase
    .from("proveedor_info_1_resource_config")
    .update({ enabled, motivo: motivo || null, updated_at: new Date().toISOString() })
    .eq("recurso", recurso);
  if (error) throw error;
}

export async function getFieldConfig() {
  const { data, error } = await supabase.from("standard_profile_field_config").select("*").order("grupo").order("campo");
  if (error) throw error;
  return data;
}

export async function updateFieldConfig(grupo, campo, { enabled, motivo }) {
  const { error } = await supabase
    .from("standard_profile_field_config")
    .update({ enabled, motivo: motivo || null, updated_at: new Date().toISOString() })
    .eq("grupo", grupo)
    .eq("campo", campo);
  if (error) throw error;
}

// ---------- Configuración de Aval ----------
// Aval no tiene 52 endpoints apagables como Proveedor_Info_1 (una sola llamada
// atómica por persona), así que el análogo real de ConfigFuentes es un
// único on/off en `proveedores` (migración 067/076); el análogo de
// ConfigCampos es aval_field_config, mismo esquema que
// standard_profile_field_config -- ver 076_configuracion_de_aval.sql.

export async function getProveedor(clave) {
  const { data, error } = await supabase.from("proveedores").select("*").eq("clave", clave).single();
  if (error) throw error;
  return data;
}

// Se pide .select() y se cuenta a propósito: una actualización bloqueada
// por RLS devuelve 0 filas SIN error (ver CLAUDE.md). Sin este chequeo, la
// pantalla decía "guardado" y el valor no cambiaba -- que es exactamente
// lo que pasó cuando `proveedores` no tenía política de UPDATE (migración
// 077). El error explícito es lo que convierte ese silencio en un aviso.
export async function updateProveedor(clave, { activo, notas }) {
  const { data, error } = await supabase
    .from("proveedores")
    .update({ activo, notas })
    .eq("clave", clave)
    .select("clave");
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error(`No se pudo actualizar el proveedor ${clave}: la base no aceptó el cambio (permisos).`);
  }
}

// Última consulta de Aval guardada para esta cédula, tal como la deja
// consultar-aval (respuesta_cruda + perfil + estructura + columnas
// planas). null si nunca se consultó. No llama a Aval -- es una lectura
// simple, sin costo, igual que getLatestProfile con Proveedor_Info_1.
export async function getLatestAvalConsulta(cedula) {
  const { data, error } = await supabase
    .from("consultas_aval")
    .select("*")
    .eq("identificacion", cedula)
    .eq("tipo_identificacion", "C")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Llama a la Edge Function `consultar-aval`: reutiliza la consulta
// vigente si existe, o consulta de nuevo (con costo real) -- ver
// aval-vigencia.ts. La pantalla decide CUÁNDO ofrecer el botón; acá no
// hace falta pasar `forzar` porque el único caso en que esta pantalla
// llama a esto es cuando ya no hay nada vigente para reutilizar.
export async function consultarAval(cedula) {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase no está configurado.");
  }
  const { data, error } = await supabase.functions.invoke("consultar-aval", {
    body: { identificacion: cedula, tipoIdentificacion: "C" },
  });
  if (error) throw await errorDeFuncion(error);
  return data;
}

// La última consulta a Equifax de esta cédula: la estructura, no el crudo. El
// crudo pesa de 120 a 463 KB y trae los datos personales que la estructura
// deja afuera (nombre, direcciones, teléfonos, terceros). null si nunca se
// consultó. No llama a Equifax: cada consulta se cobra.
export async function getUltimaConsultaEquifax(cedula) {
  const { data, error } = await supabase
    .from("consultas_equifax")
    .select("id, client_id, created_at, ambiente, estructura, estructura_version")
    .eq("identificacion", cedula)
    .eq("tipo_identificacion", "C")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Bajo qué contrato se consulta a la persona: la función la exige y queda en
// la auditoría de cada consulta. La autorización de cada titular la garantiza
// la institución por contrato (CrediScope es su encargado), como en el lote
// del 2026-10-16; acá dice además que la pidió un analista desde la pantalla.
const BASE_LEGAL_EQUIFAX =
  "Contrato con la institución: autorización del titular garantizada por la IFI; consulta de buró Equifax para calificación crediticia, pedida desde la pantalla";

// Llama a la Edge Function `consultar-equifax`. SE COBRA, salvo que la persona
// tenga una consulta vigente (hasta el 17 de cada mes): entonces la función
// devuelve esa sin volver a pagar. Nunca pasa `forzar` (volver a pagar una
// vigente es sólo de admin y la pantalla no lo ofrece). Devuelve el resumen
// de la función (id, reutilizada, vigente_hasta, tablas_hechas), no el crudo.
export async function consultarEquifax(cedula) {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase no está configurado.");
  }
  const { data, error } = await supabase.functions.invoke("consultar-equifax", {
    body: { identificacion: cedula, baseLegal: BASE_LEGAL_EQUIFAX },
  });
  if (error) throw await errorDeFuncion(error);
  return data;
}

// Pasa a sus tablas la última consulta guardada de la persona, desde lo que
// contestó Equifax. NO consulta a Equifax ni se cobra, esté vigente o no: es para
// las migradas de AWS, que quedaron guardadas sin tablas (2026-11-05).
export async function ordenarConsultaEquifax(cedula) {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase no está configurado.");
  }
  const { data, error } = await supabase.functions.invoke("consultar-equifax", {
    body: { accion: "ordenar", identificacion: cedula },
  });
  if (error) throw await errorDeFuncion(error);
  return data;
}

// Las solicitudes de crédito (133). La función `evaluar-solicitud` crea la
// solicitud y la evalúa por pasos: `avanzar` corre uno por llamada (consultar
// Proveedor_Info_1 y el modelo juntos pasan los 150 s de una función). La pantalla
// llama hasta que no quede ninguno.
export async function evaluarSolicitud(cuerpo) {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase no está configurado.");
  }
  const { data, error } = await supabase.functions.invoke("evaluar-solicitud", { body: cuerpo });
  if (error) throw await errorDeFuncion(error);
  return data;
}

export async function getSolicitud(id) {
  const { data, error } = await supabase.from("solicitudes").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

// Lo que hace falta para decir en qué está una solicitud y qué se le contestó (`textoDeLaSolicitud()`): una lista que pida menos la nombra mal.
const PARA_NOMBRAR_LA_SOLICITUD = "id, identificacion, modalidad, monto, plazo_meses, estado, pasos, intentos, creada_el, decision, decision_motivo, decidida_el, decisiones, seguimiento";

export async function getSolicitudesRecientes({ limite = 8 } = {}) {
  const { data, error } = await supabase
    .from("solicitudes")
    .select(PARA_NOMBRAR_LA_SOLICITUD)
    // Una prueba del sandbox de la API no es una solicitud de nadie.
    .not("identificacion", "like", `${PREFIJO_DE_LA_IDENTIFICACION_SIMULADA}%`)
    .order("creada_el", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return data ?? [];
}

/**
 * Las que se guardaron sin analizar y esperan que alguien las empiece, de la más vieja a la más nueva: { filas, total }. El filtro es la regla
 * de `sinEmpezar()` dicha en la consulta: los pasos corren en orden, así que con el primero pendiente no empezó ninguno. Las de la API no
 * entran: las toma el trabajador.
 */
export async function getSolicitudesSinAnalizar({ limite = 20 } = {}) {
  const { data, count, error } = await supabase
    .from("solicitudes")
    .select(PARA_NOMBRAR_LA_SOLICITUD, { count: "exact" })
    .eq("estado", "en_evaluacion")
    .eq("origen", "pantalla")
    // La que desistió antes de empezar tampoco espera a nadie: hoy queda en el seguimiento, y hasta la 169 quedaba como decisión.
    .is("decision", null)
    .is("seguimiento", null)
    .eq("pasos->0->>estado", "pendiente")
    .order("creada_el", { ascending: true })
    .limit(limite);
  if (error) throw error;
  return { filas: data ?? [], total: count ?? 0 };
}

/** ¿Tiene algún análisis completo, con solicitud o sin ella? Uno que falló no cuenta: no hay nada que leer. */
export async function tieneAnalisisCompleto(clientId) {
  if (!clientId) return false;
  const { data, error } = await supabase.from("analysis_results").select("id").eq("client_id", clientId).is("fallo", null).is("fallo_tipo", null).limit(1);
  if (error) throw error;
  return data.length > 0;
}

// Los hechos de cada solicitud de una persona, para calcular su estado
// (_shared/estado-de-la-persona.ts, 134), y lo que las distingue en la pantalla
// de la persona. Sin el resultado entero: sólo la recomendación.
export async function getSolicitudesDeLaPersona(identificacion) {
  const { data, error } = await supabase
    .from("solicitudes")
    .select(`${PARA_NOMBRAR_LA_SOLICITUD}, evaluada_el, analysis_result_id, seguimientos, reemplaza_a, origen, recomendacion:resultado->analisis->>recomendacion, salida:resultado->analisis->>salida`)
    .eq("identificacion", identificacion)
    .order("creada_el", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

// Cuántas consultas a Equifax quedaron guardadas hoy (día de Ecuador). Es lo
// que se le muestra a quien está por pagar una: el tope diario de la función
// cuenta además los fallos que pudieron cobrarse, que esta lectura no ve.
export async function contarConsultasEquifaxDeHoy() {
  const { count, error } = await supabase
    .from("consultas_equifax")
    .select("id", { count: "exact", head: true })
    .gte("created_at", inicioDelDia(diaEcuador(new Date())));
  if (error) throw error;
  return count ?? 0;
}

// Lo que se le pagó (o pudo pagársele) a Equifax, para Costos › Equifax: las
// consultas guardadas (sólo la fecha y el ambiente, nunca la persona) y los
// fallos que pudieron cobrarse. El cálculo, en costoEquifax.js.
// Sin las migradas de AWS (`parametros.migrada_de`, migrar-equifax-aws.mjs): las
// pagó otro y Equifax autorizó reutilizarlas. Contadas, octubre decía $1.455,60
// por 3.639 consultas donde se pagaron 97 (QA del 2026-11-05).
export async function getConsumoEquifax() {
  const [consultas, dudosas] = await Promise.all([
    traerTodas((opciones) =>
      supabase
        .from("consultas_equifax")
        .select("id, created_at, ambiente", opciones)
        .is("parametros->migrada_de", null)
        .order("created_at")
        .order("id"),
    ),
    traerTodas((opciones) =>
      supabase
        .from("audit_log")
        .select("id, created_at", opciones)
        .eq("action", "equifax.consulta.fallo")
        .filter("meta->>puede_haber_cobrado", "eq", "true")
        .order("created_at")
        .order("id"),
    ),
  ]);
  return { consultas: consultas.filas, dudosas: dudosas.filas };
}

// Las operaciones de hoy de una consulta (de 9 a 43 en las 62 primeras).
export async function getOperacionesEquifax(consultaId) {
  const { data, error } = await supabase
    .from("equifax_operaciones")
    .select(
      "orden, sistema, institucion, rol, tipo_credito, fecha_corte, saldo_deuda_usd, por_vencer_usd, vencido_usd, no_devenga_intereses_usd, demanda_judicial_usd, cartera_castigada_usd, cuota_mensual_usd, dias_morosidad",
    )
    .eq("consulta_equifax_id", consultaId)
    .order("orden");
  if (error) throw error;
  return data ?? [];
}

// La historia mensual de una consulta, para la franja de 24 meses. Llegó a 963
// filas en una sola persona: cerca del corte de 1.000 de PostgREST, así que se
// pagina con traerTodas() en vez de confiar en que entra en una página.
export async function getHistoriaDePagosEquifax(consultaId) {
  const { filas } = await traerTodas((opciones) =>
    supabase
      .from("equifax_historia_mensual")
      .select("orden, fecha_corte, rol, dias_morosidad, vencido_usd", opciones)
      .eq("consulta_equifax_id", consultaId)
      .order("orden"),
  );
  return filas;
}

// Los cortes que trae la deuda por sistema (la evolución de 24 meses y la deuda histórica): fijan
// hasta dónde llega el reporte, que no es el último mes con operaciones. Sólo las fechas, nunca los
// montos: esa lista no se suma a la deuda (_shared/equifax-ventana.ts).
export async function getCortesDelReporteEquifax(consultaId) {
  const { filas } = await traerTodas((opciones) =>
    supabase
      .from("equifax_deuda_por_sistema_y_mes")
      .select("orden, fecha_corte", opciones)
      .eq("consulta_equifax_id", consultaId)
      .neq("origen", "resumen_actual")
      .order("orden"),
  );
  return filas.map((f) => f.fecha_corte);
}

// El buró de la institución (cuestionario, A2: uno solo por IFI): "equifax",
// "aval" o null si no tiene. Antes de la migración 129 la columna no existe y
// se sigue mostrando Aval, como hasta entonces: la página se publica en cuanto
// entra a main y la migración se aplica después.
export async function getBuroDeLaInstitucion() {
  const { data, error } = await supabase.from("proveedores").select("*").in("clave", ["aval", "equifax"]);
  if (error) throw error;
  const filas = data ?? [];
  if (!filas.some((p) => "es_buro" in p)) return "aval";
  return filas.find((p) => p.es_buro)?.clave ?? null;
}

export async function elegirBuro(clave) {
  const { error } = await supabase.rpc("elegir_buro", { p_clave: clave });
  if (error) throw error;
}

export async function getAvalFieldConfig() {
  const { data, error } = await supabase.from("aval_field_config").select("*").order("grupo").order("campo");
  if (error) throw error;
  return data;
}

export async function updateAvalFieldConfig(grupo, campo, { enabled, motivo }) {
  const { data, error } = await supabase
    .from("aval_field_config")
    .update({ enabled, motivo: motivo || null, updated_at: new Date().toISOString() })
    .eq("grupo", grupo)
    .eq("campo", campo)
    .select("campo"); // ver nota en updateProveedor: 0 filas por RLS no es un error
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error(`No se pudo actualizar el campo ${campo}: la base no aceptó el cambio (permisos).`);
  }
}

// Visibilidad de segmentos en "Perfil del Cliente" (nombre comercial de
// la Estructura Estandarizada) — separado de standard_profile_field_config:
// esto no afecta qué se calcula, solo qué se muestra en la UI del
// analista. modo: "con_datos" | "siempre" | "nunca".
export async function getSegmentConfig() {
  const { data, error } = await supabase.from("standard_profile_segment_config").select("*").order("grupo");
  if (error) throw error;
  return data;
}

export async function updateSegmentConfig(grupo, { modo, motivo }) {
  const { error } = await supabase
    .from("standard_profile_segment_config")
    .update({ modo, motivo: motivo || null, updated_at: new Date().toISOString() })
    .eq("grupo", grupo);
  if (error) throw error;
}

// Llama a la Edge Function `explore-proveedor-info-1` con credenciales de
// Proveedor_Info_1 que el usuario ingresa en el momento (no las secrets de
// servicio). No persiste nada — solo para inspeccionar la ingesta. Desde
// el 2026-10-09 exige la sesión de un admin: sin ella la función quedaba
// abierta a cualquiera. Ver supabase/functions/explore-proveedor-info-1/index.ts.
export async function exploreProveedorInfo1({ username, password, cedula }) {
  const { data: sesion } = await supabase.auth.getSession();
  const token = sesion?.session?.access_token;
  if (!token) throw new Error("La sesión venció: volvé a ingresar.");
  const res = await fetch(`${FUNCTIONS_URL}/explore-proveedor-info-1`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ username, password, cedula }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Error consultando Proveedor_Info_1 (HTTP ${res.status})`);
  }
  return data;
}

// ---------- Información de solicitudes (datos para análisis) ----------

// Las fechas llegan como "AAAA-MM-DD" desde los selectores y se
// convierten al instante exacto en que empieza y termina ese día EN
// ECUADOR. Sin esto, una solicitud de las 19:00 del día "hasta" queda
// fuera por caer al día siguiente en UTC.
//
// Antes se armaban con `new Date("...T00:00:00")`, que interpreta la
// hora del NAVEGADOR: acertaba mientras quien filtraba estuviera en
// Ecuador y dejaba de acertar desde cualquier otro país. Ahora el
// desfase es explícito (ver fechas.js).
function rangoAInstantes(desde, hasta) {
  return { inicio: inicioDelDia(desde), fin: finDelDia(hasta) };
}

function aplicarRango(query, desde, hasta) {
  const { inicio, fin } = rangoAInstantes(desde, hasta);
  let q = query;
  if (inicio) q = q.gte("created_at", inicio);
  if (fin) q = q.lte("created_at", fin);
  return q;
}

// Primera y última solicitud registradas, para que el selector de
// fechas arranque cubriendo todo en vez de un rango arbitrario.
export async function getRangoFechasSolicitudes() {
  const [{ data: primera, error: e1 }, { data: ultima, error: e2 }] = await Promise.all([
    supabase.from("analysis_results").select("created_at").order("created_at", { ascending: true }).limit(1).maybeSingle(),
    supabase.from("analysis_results").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  // En hora de Ecuador: si la primera solicitud fue a las 20:00, su
  // día en UTC es el siguiente y el selector arrancaría un día tarde,
  // dejando esa misma solicitud fuera del rango que dice cubrirla.
  return { desde: diaEcuador(primera?.created_at) || null, hasta: diaEcuador(ultima?.created_at) || null };
}

// Cuántas solicitudes caen en el rango. Se cuenta en el servidor
// (head: true no trae filas) para poder mostrar el total sin descargar
// los perfiles completos, que son ~10 KB cada uno.
export async function getConteoSolicitudes({ desde, hasta } = {}) {
  const { count, error } = await aplicarRango(
    supabase.from("analysis_results").select("id", { count: "exact", head: true }),
    desde,
    hasta
  );
  if (error) throw error;
  return count ?? 0;
}

// Una fila por solicitud con el perfil completo que la produjo, para
// exportar y trabajar afuera (ver src/lib/exportAnalitico.js). El
// resultado real del crédito viene de feedback_creditos cuando ya se
// cargó la cosecha correspondiente.
//
// El tope existe porque cada perfil son ~10 KB: sin él, esta consulta
// crece sin control a medida que se acumulan solicitudes. Pero es un tope
// que se dice: vuelve el total del rango junto con las filas, y la
// pantalla muestra "N de M". Antes pedía `limit(5000)` y PostgREST
// cortaba en 1.000 sin avisar -- el archivo habría salido con mil filas y
// el mismo aspecto de completo.
export const TOPE_DESCARGA_SOLICITUDES = 5000;

export async function getDatosAnaliticos({ desde, hasta, tope = TOPE_DESCARGA_SOLICITUDES } = {}) {
  // El orden va de la más nueva a la más vieja, para que el tope se quede
  // con lo reciente. En ese orden, una solicitud que entra durante la
  // descarga cae al principio y repite una fila en el borde de cada
  // página. Fijar el techo antes de empezar la deja afuera.
  const { data: ultima, error: errorUltima } = await aplicarRango(
    supabase.from("analysis_results").select("created_at"),
    desde,
    hasta
  )
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (errorUltima) throw errorUltima;
  if (!ultima) return { filas: [], total: 0 };

  return traerTodas(
    (opciones) =>
      aplicarRango(
        supabase
          .from("analysis_results")
          .select(
            "id, created_at, crediscope_score, recomendacion, rules_version, client_profile_vinculo, " +
              "clients(cedula), " +
              "client_profiles(standard_profile, structure_version), " +
              "criterio_versiones(numero), " +
              // El resultado real del crédito, del Laboratorio (sólo lo ve un
              // admin: para un analista la columna llega vacía).
              "lab_operaciones(numero_operacion, monto, producto, plazo_meses, fecha_desembolso, estado_operacion, dias_mora_max_12m, dias_mora_max_24m, lab_cargas(es_sintetica, estado))",
            opciones
          ),
        desde,
        hasta
      )
        .lte("created_at", ultima.created_at)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false }),
    { tope }
  );
}

// ---------- Fuentes de ingreso ----------

// El panorama de la cartera, contado en la base (migración 081).
//
// Antes se bajaban los perfiles con `limit(5000)` y se contaba en el
// navegador. PostgREST corta en 1.000 filas sin avisar, así que el
// panorama contaba ~840 clientes de 2.807 (medido el 2026-09-24): decía
// 290 dependientes privados donde había 950. Ahora llega el resultado, y
// alcanza para toda la cartera.
export async function getResumenCarteraIngresos() {
  const { data, error } = await supabase.rpc("resumen_fuentes_ingreso");
  if (error) throw error;
  return data;
}

export const CLIENTES_POR_PAGINA = 50;

// Detalle: acá sí hace falta el perfil completo (fuentes, señales, qué
// pedir).
//
// Antes esto traía hasta 300 filas de client_profiles, filtraba por
// segmento y deduplicaba en el navegador. Tenía dos fallas que la
// auditoría del 2026-09-16 midió:
//
//   · El límite era invisible. Con 814 independientes en la cartera la
//     pantalla mostraba 292 y rotulaba "292 cliente(s)". Faltaban 522 y
//     nada lo decía -- y al lado, el panorama decía 814. Dos pantallas
//     del mismo módulo con números distintos, y la que lista nombres
//     era la que mentía.
//
//   · Filtraba ANTES de quedarse con la última consulta. Alguien cuya
//     consulta vieja decía "independiente" y la nueva dice "sector
//     público" seguía apareciendo entre los independientes. Hoy hay 5
//     personas así.
//
// Las dos se arreglan con lo mismo: el filtrado y la deduplicación los
// hace la vista bandeja_solicitudes en la base, que ya trabaja sobre el
// último perfil de cada cliente. Acá solo se traen los perfiles
// completos de la página que se está mirando -- cincuenta, no
// trescientos.
// `indicio` (089): una clave de indicio de ingreso mayor, o "cualquiera"
// para los que tienen al menos uno. Se filtra en la base, sobre la columna
// indicios_ingreso de la bandeja.
export async function getPerfilesConFuentesIngreso({ segmento = null, estado = null, indicio = null, pagina = 0, porPagina = CLIENTES_POR_PAGINA } = {}) {
  // Sin las personas sintéticas de Aval (118): no existen y torcían la lista.
  let q = supabase
    .from("bandeja_solicitudes")
    .select("perfil_id, client_id, cedula, perfil_at", { count: "exact" })
    .not("fuente_segmento", "is", null)
    .eq("es_sintetico", false);
  if (segmento) q = q.eq("fuente_segmento", segmento);
  if (estado) q = q.eq("fuente_estado", estado);
  if (indicio === "cualquiera") q = q.not("indicios_ingreso", "is", null).neq("indicios_ingreso", "{}");
  else if (indicio) q = q.contains("indicios_ingreso", [indicio]);

  const desde = pagina * porPagina;
  const { data: cabeceras, error, count } = await q
    .order("perfil_at", { ascending: false })
    .range(desde, desde + porPagina - 1);
  if (error) throw error;

  const ids = (cabeceras || []).map((c) => c.perfil_id).filter(Boolean);
  if (ids.length === 0) return { filas: [], total: count ?? 0, pagina, porPagina };

  const { data: perfiles, error: errorPerfiles } = await supabase
    .from("client_profiles")
    .select("id, client_id, created_at, standard_profile, fuente_segmento, fuente_estado, clients(cedula)")
    .in("id", ids);
  if (errorPerfiles) throw errorPerfiles;

  // Se respeta el orden que trajo la vista: `in` no lo garantiza, y una
  // lista que se reordena sola entre páginas repite o saltea gente.
  const porId = new Map((perfiles || []).map((p) => [p.id, p]));
  const filas = ids.map((id) => porId.get(id)).filter(Boolean);

  return { filas, total: count ?? 0, pagina, porPagina };
}

// ---------- Consumo del LLM ----------
// El registro de llamadas es la única fuente del costo. Se lee entero y
// se agrupa en el navegador: cada pantalla de Costos necesita un corte
// distinto (por día, por corrida, rachas de fallas, la lista cruda) y
// traer uno por consulta sería una ida al servidor por pestaña.
//
// Entero de verdad: con `limit(5000)` llegaban 1.000 de 1.006 (medido el
// 2026-09-24) y Costos sumaba de menos sin decirlo. Hoy son ~420 bytes por
// llamada y ~34 llamadas por día. Si llega a decenas de miles, lo que
// corresponde es agregar en la base, como metricas_gerenciales() (070).
export async function getConsumoLlm({ desde = null, hasta = null } = {}) {
  const { filas } = await traerTodas((opciones) => {
    let q = supabase.from("llm_costos").select("*", opciones);
    // Con desfase explícito: un texto sin zona lo interpreta el servidor
    // en la suya (UTC), y el rango quedaba corrido cinco horas.
    if (desde) q = q.gte("created_at", inicioDelDia(desde));
    if (hasta) q = q.lte("created_at", finDelDia(hasta));
    // De la más vieja a la más nueva, para que una llamada que entra
    // mientras se lee caiga al final y no corra las páginas.
    return q.order("created_at").order("id");
  });
  // La cédula sale de la persona, no del registro de la llamada: hasta el
  // 2026-10-13 se copiaba en contexto y quedaba ahí aunque se suprimiera al
  // titular (suprimir_titular() sólo vacía client_id). De a 200: con más de
  // ~350 uuid la dirección del pedido pasa el largo que acepta PostgREST.
  const ids = [...new Set(filas.map((r) => r.client_id).filter(Boolean))];
  const cedulaDe = new Map();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from("clients").select("id, cedula").in("id", ids.slice(i, i + 200));
    if (error) throw error;
    for (const c of data) cedulaDe.set(c.id, c.cedula);
  }
  // Las pantallas esperan lo más reciente primero.
  return filas.reverse().map((r) => ({ ...r, cedula: cedulaDe.get(r.client_id) ?? null }));
}

export async function getTarifasLlm() {
  const { data, error } = await supabase
    .from("llm_precios")
    .select("*")
    .order("modelo")
    .order("vigente_desde", { ascending: false });
  if (error) throw error;
  return data || [];
}

// ---------- Vigía: estado del servicio e incidentes ----------
// Son dos lecturas chicas y siempre van juntas: el estado responde
// "¿funciona ahora?" y los incidentes, "¿cuánto estuvo sin funcionar?".
export async function getEstadoServicio() {
  const { data, error } = await supabase.from("servicio_estado").select("*").order("componente");
  if (error) throw error;
  return data || [];
}

export async function getIncidentes({ limite = 200 } = {}) {
  const { data, error } = await supabase
    .from("incidentes_con_duracion")
    .select("*")
    .order("inicio", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return data || [];
}

export async function getAvisos({ limite = 100 } = {}) {
  const { data, error } = await supabase
    .from("alertas")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return data || [];
}

export async function getConfigOperativa() {
  const { data, error } = await supabase.from("config_operativa").select("*").order("clave");
  if (error) throw error;
  return data || [];
}

export const CLAVE_DE_LA_VALIDEZ = "dias_validez_perfil";

/**
 * Cuántos días vale una calificación, como lo fijó la institución. Es el único parámetro de operación que lee quien analiza (169): sin eso la
 * pantalla tenía los 7 días escritos a mano.
 */
export async function getDiasDeValidez() {
  const { data, error } = await supabase.from("config_operativa").select("valor").eq("clave", CLAVE_DE_LA_VALIDEZ).maybeSingle();
  if (error) throw error;
  return Number(data?.valor) > 0 ? Number(data.valor) : DIAS_DE_VALIDEZ_POR_DEFECTO;
}

// La única escritura directa desde el navegador a un parámetro de
// operación. Se justifica porque no hay nada que derivar ni validar
// contra otra fuente: es un número que alguien decide. La clave no se
// puede inventar -- la política de la base solo permite actualizar
// filas que ya existen.
export async function guardarConfigOperativa(clave, valor) {
  // El .select() no es adorno: una actualización que la política de la
  // base rechaza NO devuelve error, devuelve cero filas. Sin esto la
  // pantalla diría "Guardado" y no habría guardado nada -- el peor de
  // los dos resultados posibles, porque nadie vuelve a mirar.
  const { data, error } = await supabase
    .from("config_operativa")
    .update({ valor, actualizado_at: new Date().toISOString() })
    .eq("clave", clave)
    .select("clave");
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error("No se guardó: la cuenta no tiene permiso para cambiar parámetros de operación.");
  }
}

export async function getGastoDelMes() {
  const { data, error } = await supabase.from("gasto_del_mes").select("*").maybeSingle();
  if (error) throw error;
  return data;
}

// ---------- Consultas por lote ----------

export async function getLotes({ limite = 50 } = {}) {
  const { data, error } = await supabase
    .from("lotes_resumen")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return data || [];
}

export async function getLote(id) {
  const { data, error } = await supabase.from("lotes_resumen").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

// Crea el lote y sus ítems. Se insertan en tandas porque una sola
// sentencia con miles de filas la rechaza el servidor por tamaño.
export async function crearLote({ nombre, archivo, items, totales, baseLegal }) {
  // Una sola llamada, una sola transacción (ver 073). Antes esto
  // insertaba el lote y después los ítems de a 500 desde acá: si una
  // tanda fallaba quedaba un lote con la mitad de sus cédulas y con los
  // totales del archivo completo guardados encima -- la pantalla decía
  // "4.800 válidas" sobre 2.300 ítems reales y el Excel salía
  // incompleto sin que nada avisara.
  const { data, error } = await supabase.rpc("crear_lote", {
    p_nombre: nombre,
    p_archivo: archivo,
    p_total_lineas: totales.lineas,
    p_total_validas: totales.validas,
    p_total_duplicadas: totales.duplicadas,
    p_total_descartadas: totales.descartadas,
    p_items: items.map((it) => ({
      ingresado: it.ingresado,
      fila: it.fila,
      cedula: it.cedula,
      tipo: it.tipo,
      estado: it.estado,
      motivo: it.motivo ?? "",
    })),
    p_base_legal: baseLegal,
  });
  if (error) throw error;
  return data;
}

// Arrancar es un cambio de estado: el trabajador del servidor toma de
// acá. La pantalla no consulta nada, así que cerrarla no detiene el
// lote.
export async function arrancarLote(id) {
  const { data, error } = await supabase
    .from("lotes")
    .update({ estado: "en_proceso", iniciado_at: new Date().toISOString() })
    .eq("id", id)
    .eq("estado", "preparado")
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("No se pudo arrancar: el lote ya no estaba en estado preparado.");
}

// Cancelar también descarta lo que quedó pendiente o tomado (ver 073).
// Antes solo marcaba el lote: los ítems en_curso quedaban así para
// siempre y el resumen reportaba pendientes de un lote que nadie iba a
// procesar. Devuelve cuántos se liberaron, para poder decirlo.
export async function cancelarLote(id) {
  const { data, error } = await supabase.rpc("cancelar_lote", { p_lote: id });
  if (error) throw error;
  return data ?? 0;
}

// Todos los ítems: la pantalla los cuenta por estado y el Excel arma con
// ellos su hoja de resumen. Con `limit(5000)` llegaban a lo sumo 1.000:
// un lote más grande se habría visto --y descargado-- con las primeras
// mil cédulas y los conteos de esas mil. Hoy el más grande tiene 373
// (2026-09-24), así que todavía no mordió.
export async function getItemsLote(id, { estado = null } = {}) {
  const { filas } = await traerTodas((opciones) => {
    let q = supabase
      .from("lote_items")
      .select("id, ingresado, fila_archivo, cedula, tipo_identificacion, estado, motivo, duracion_ms, procesado_at", opciones)
      .eq("lote_id", id);
    if (estado) q = q.eq("estado", estado);
    return q.order("fila_archivo").order("id");
  });
  return filas;
}

// Los perfiles de este lote, para las hojas del Excel.
//
// Se buscan por el vínculo del ítem y NO por lote_id. La diferencia
// importa desde que el lote reutiliza perfiles vigentes en vez de
// volver a consultar: esos perfiles pertenecen a otro lote o a una
// consulta individual, así que filtrar por lote_id los dejaría afuera y
// el Excel saldría sin esas personas -- justo las que el módulo evitó
// reconsultar.
// Los perfiles de este lote, de a tandas, para las hojas del Excel.
//
// Devuelve un iterador y no un arreglo: con 5.000 personas, tener los
// 5.000 perfiles completos en memoria a la vez son unos 50 MB de JSON
// --además del libro de Excel que se arma encima-- y eso tumba la
// pestaña. Quien consume esto se queda con las filas planas de cada
// tanda y suelta los perfiles; las filas pesan una fracción.
//
// Y ya no hay tope silencioso. Antes cortaba en 5.000 sin decirlo: un
// lote más grande bajaba incompleto y el archivo se veía igual de
// terminado.
//
// Se buscan por el vínculo del ítem y NO por lote_id. La diferencia
// importa desde que el lote reutiliza perfiles vigentes en vez de
// volver a consultar: esos perfiles pertenecen a otro lote o a una
// consulta individual, así que filtrar por lote_id los dejaría afuera y
// el Excel saldría sin esas personas -- justo las que el módulo evitó
// reconsultar.
export async function* perfilesDeLotePorTanda(id, { tanda = 200 } = {}) {
  const ids = [];
  const PAGINA_IDS = 1000;
  for (let desde = 0; ; desde += PAGINA_IDS) {
    const { data, error } = await supabase
      .from("lote_items")
      .select("client_profile_id")
      .eq("lote_id", id)
      .not("client_profile_id", "is", null)
      .range(desde, desde + PAGINA_IDS - 1);
    if (error) throw error;
    ids.push(...(data || []).map((i) => i.client_profile_id));
    if (!data || data.length < PAGINA_IDS) break;
  }
  if (ids.length === 0) return;

  // De a tandas también en la ida: una consulta con miles de
  // identificadores en la dirección la rechaza el servidor por largo.
  for (let i = 0; i < ids.length; i += tanda) {
    const { data, error } = await supabase
      .from("client_profiles")
      .select("id, created_at, standard_profile, structure_version, clients(cedula)")
      .in("id", ids.slice(i, i + tanda));
    if (error) throw error;
    yield { perfiles: data || [], hechos: Math.min(i + tanda, ids.length), total: ids.length };
  }
}

// Cuántas personas va a traer el Excel, sin traer ninguna. Sirve para
// avisar antes de empezar cuando el archivo va a ser grande.
export async function contarPerfilesDeLote(id) {
  const { count, error } = await supabase
    .from("lote_items")
    .select("client_profile_id", { count: "exact", head: true })
    .eq("lote_id", id)
    .not("client_profile_id", "is", null);
  if (error) throw error;
  return count ?? 0;
}

// ---------- La bandeja de solicitudes ----------
// Una fila por persona consultada, con su último Perfil del Cliente y
// su último Análisis con IA. El "quedarse con el último" lo resuelve la
// vista bandeja_solicitudes (063) en la base: traerse la cartera entera
// al navegador para descartar el 60% no escala, y a 2.681 perfiles con
// el JSON completo adentro ya se nota.
//
// Los filtros y el orden viajan al servidor por la misma razón. La
// paginación es por rango (`range`), que es lo que PostgREST entiende.

export const BANDEJA_POR_PAGINA = 50;

// Cada orden nombra una columna de la vista. Se declara acá y no se
// arma con texto libre desde la pantalla: una columna inventada en la
// URL se convertiría en un error de PostgREST en la cara del analista.
export const ORDENES_BANDEJA = {
  reciente: { columna: "ultima_actividad", asc: false, texto: "Más reciente" },
  antiguo: { columna: "ultima_actividad", asc: true, texto: "Más antiguo" },
  score_alto: { columna: "score", asc: false, texto: "Score más alto" },
  score_bajo: { columna: "score", asc: true, texto: "Score más bajo" },
  piso_alto: { columna: "fuente_piso_ingreso", asc: false, texto: "Mayor ingreso reportado al IESS" },
  piso_bajo: { columna: "fuente_piso_ingreso", asc: true, texto: "Menor ingreso reportado al IESS" },
};

// `desde`/`hasta` llegan como día suelto (2026-09-15) y se expanden al
// día completo en hora de Ecuador -- ver fechas.js. Sin eso, "hasta el
// 15" dejaba afuera todo lo del 15 después de medianoche.
function filtrosBandeja({ desde, hasta, busqueda, recomendacion, segmento, estado, origen }) {
  return {
    p_desde: desde ? inicioDelDia(desde) : null,
    p_hasta: hasta ? finDelDia(hasta) : null,
    p_busqueda: busqueda ? busqueda.trim() : null,
    p_recomendacion: recomendacion || null,
    p_segmento: segmento || null,
    p_estado: estado || null,
    p_origen: origen || null,
  };
}

// Las que hay que volver a consultar van al final en cualquier orden. En el QA
// del 2026-11-05 la bandeja abría con una consulta incompleta arriba de todo
// (un expediente vacío como primera vista). La vista no tiene una columna para
// ordenar por estado, así que se piden dos partes y se pagina sobre las dos.
const ESTADOS_AL_FINAL = ["consulta_incompleta", "consulta_fallida"];

export async function getBandejaSolicitudes(filtros = {}) {
  const { orden = "reciente", pagina = 0, porPagina = BANDEJA_POR_PAGINA } = filtros;
  const f = filtrosBandeja(filtros);
  const criterio = ORDENES_BANDEJA[orden] ?? ORDENES_BANDEJA.reciente;

  function consulta({ alFinal, soloContar = false }) {
    // Sin las personas sintéticas de Aval (118); se siguen abriendo por su
    // cédula desde el expediente.
    let q = supabase
      .from("bandeja_solicitudes")
      .select("*", { count: "exact", head: soloContar })
      .eq("es_sintetico", false);
    q = alFinal ? q.in("estado", ESTADOS_AL_FINAL) : q.not("estado", "in", `(${ESTADOS_AL_FINAL.join(",")})`);

    if (f.p_desde) q = q.gte("ultima_actividad", f.p_desde);
    if (f.p_hasta) q = q.lte("ultima_actividad", f.p_hasta);
    if (f.p_recomendacion) q = q.eq("recomendacion", f.p_recomendacion);
    if (f.p_segmento) q = q.eq("fuente_segmento", f.p_segmento);
    if (f.p_estado) q = q.eq("estado", f.p_estado);
    if (f.p_origen) q = q.eq("perfil_origen", f.p_origen);
    if (f.p_busqueda) {
      // Una sola caja para cédula y nombre: el analista tiene uno de los
      // dos y no tiene por qué decirnos cuál. Los dígitos se buscan por
      // el principio de la cédula, las letras por cualquier parte del
      // nombre.
      const esCedula = /^\d+$/.test(f.p_busqueda);
      q = esCedula ? q.like("cedula", `${f.p_busqueda}%`) : q.ilike("nombre", `%${f.p_busqueda}%`);
    }
    if (soloContar) return q;

    // nullsFirst: false deja abajo a los que todavía no tienen puntaje ni
    // ingreso reportado. Ordenar por "puntaje más alto" y encontrar arriba una fila
    // vacía es desconcertante.
    q = q.order(criterio.columna, { ascending: criterio.asc, nullsFirst: false });
    // Desempate estable: sin esto, dos filas con el mismo puntaje pueden
    // cambiar de orden entre páginas y la misma persona aparecer dos
    // veces o ninguna.
    if (criterio.columna !== "ultima_actividad") q = q.order("ultima_actividad", { ascending: false });
    return q.order("client_id", { ascending: true });
  }

  // Primero se cuentan las dos partes: pedir un tramo que empieza después de la
  // última fila es un error de PostgREST (416), no una lista vacía.
  const [primeras, ultimas] = await Promise.all([
    consulta({ alFinal: false, soloContar: true }),
    consulta({ alFinal: true, soloContar: true }),
  ]);
  if (primeras.error) throw primeras.error;
  if (ultimas.error) throw ultimas.error;
  const cuantasPrimeras = primeras.count ?? 0;
  const cuantasUltimas = ultimas.count ?? 0;

  const desdeFila = pagina * porPagina;
  const hastaFila = desdeFila + porPagina - 1;
  const pedidos = [];
  if (desdeFila < cuantasPrimeras) {
    pedidos.push(consulta({ alFinal: false }).range(desdeFila, Math.min(hastaFila, cuantasPrimeras - 1)));
  }
  if (hastaFila >= cuantasPrimeras && desdeFila - cuantasPrimeras < cuantasUltimas) {
    const desde = Math.max(0, desdeFila - cuantasPrimeras);
    pedidos.push(consulta({ alFinal: true }).range(desde, Math.min(hastaFila - cuantasPrimeras, cuantasUltimas - 1)));
  }
  const respuestas = await Promise.all(pedidos);
  const conError = respuestas.find((r) => r.error);
  if (conError) throw conError.error;
  const filas = await conMarcaDePosterior(respuestas.flatMap((r) => r.data || []));
  return { filas, total: cuantasPrimeras + cuantasUltimas, pagina, porPagina };
}

// La marca `consulta_posterior_incompleta` (151) vive en resumen_por_persona y
// la vista bandeja_solicitudes NO la trae (la vista lista sus columnas). Se
// pide aparte, sólo las filas con la marca encendida. Antes de aplicar la 151
// la columna no existe y PostgREST contesta con error: ahí no hay marca, y la
// pantalla sigue como estaba. Un fallo de esta lectura nunca tumba la bandeja.
export async function traerMarcasDeConsultaPosterior(clientIds) {
  const marcas = new Map();
  const ids = [...new Set((clientIds || []).filter(Boolean))];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase
      .from("resumen_por_persona")
      .select("client_id, perfil_at")
      .eq("consulta_posterior_incompleta", true)
      .in("client_id", ids.slice(i, i + 200));
    if (error) return marcas;
    for (const r of data || []) marcas.set(r.client_id, r.perfil_at);
  }
  return marcas;
}

async function conMarcaDePosterior(filas) {
  const marcas = await traerMarcasDeConsultaPosterior((filas || []).map((f) => f.client_id));
  return (filas || []).map((f) => ({ ...f, consulta_posterior_incompleta: marcas.has(f.client_id) }));
}

// Los totales de la franja superior. Van aparte de la lista porque la
// lista viene paginada: contar sus 50 filas daría el total de la página
// y no el de la búsqueda.
export async function getBandejaConteos(filtros = {}) {
  const { data, error } = await supabase.rpc("bandeja_conteos", filtrosBandeja(filtros));
  if (error) throw error;
  return data?.[0] ?? null;
}

// Los segmentos presentes en la cartera, para el desplegable. Salen de
// la cartera entera y no del resultado filtrado: si se derivaran del
// resultado, al elegir un segmento el desplegable se quedaría con esa
// única opción y no habría forma de volver (mismo criterio que
// FuentesClientes.jsx).
//
// De a páginas: es una fila por cliente, y en una sola consulta llegaban
// 1.000 de 2.807 (2026-09-24). El desplegable salía sin "diplomatico",
// que tiene una sola persona: un corte así se lleva primero a los
// segmentos chicos.
export async function getSegmentosDeLaCartera() {
  const { filas } = await traerTodas((opciones) =>
    supabase
      .from("bandeja_solicitudes")
      .select("fuente_segmento", opciones)
      .not("fuente_segmento", "is", null)
      .eq("es_sintetico", false)
      .order("client_id")
  );
  return [...new Set(filas.map((f) => f.fuente_segmento))].sort();
}

// ---------- Registro de lo que se ve y se exporta ----------
// Hasta el 2026-10-09 audit_log sólo anotaba las consultas: quién abrió
// el expediente de una persona o se llevó una planilla con miles de filas
// no quedaba en ningún lado (auditoría de seguridad de ese día). La
// función de la base firma con el usuario de la sesión (113).
//
// No frena a la pantalla: si el registro falla, se avisa en la consola y
// se sigue. Un expediente que no abre porque falló el registro sería un
// problema peor que una vista sin anotar.
export function registrarEvento(accion, clientId = null, meta = {}) {
  if (!isSupabaseConfigured) return;
  supabase
    .rpc("registrar_evento", { p_accion: accion, p_client_id: clientId, p_meta: meta })
    .then(({ error }) => {
      if (error) console.warn(`No se registró "${accion}":`, error.message);
    });
}

// Sólo un administrador, y sólo si el bloqueo viene de una consulta anterior: lo exige la base (164), que además deja la constancia.
export async function levantarBloqueoDeListaNegra(clientId, motivo) {
  const { data, error } = await supabase.rpc("levantar_bloqueo_de_lista_negra", { p_client_id: clientId, p_motivo: motivo });
  if (error) throw error;
  return data;
}

// ---------- El expediente ----------
// Todo lo que se sabe de una persona, en una sola llamada. Las cinco
// consultas van en paralelo: encadenarlas sumaría cinco viajes de ida y
// vuelta para dibujar una pantalla.
export async function getExpediente(cedula) {
  const { data: client, error: errorClient } = await supabase
    .from("clients")
    .select("id, cedula, created_at")
    .eq("cedula", cedula)
    .maybeSingle();
  if (errorClient) throw errorClient;
  if (!client) return null;
  registrarEvento("expediente.vista", client.id);

  const [perfiles, analisis, auditoria, cabecera, perfilCompleto] = await Promise.all([
    supabase
      .from("client_profiles")
      .select("id, created_at, structure_version, origen, lote_id, fuente_segmento, fuente_piso_ingreso, fuente_estado, fuente_corte, duracion_ms, estado_por_fuente")
      .eq("client_id", client.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("analysis_results")
      .select("id, created_at, crediscope_score, recomendacion, salida, veredicto_riesgo, indicador_riesgo, condiciones_medidas, fallo, fallo_tipo, veredicto_origen, client_profile_id")
      .eq("client_id", client.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("audit_log")
      .select("id, action, actor, meta, created_at")
      .eq("client_id", client.id)
      .order("created_at", { ascending: false })
      .limit(200),
    // La fila de la bandeja: ya trae resumido lo que la cabecera
    // necesita, sin volver a derivarlo acá.
    supabase.from("bandeja_solicitudes").select("*").eq("cedula", cedula).maybeSingle(),
    // El último perfil COMPLETO. Los dos primeros traen solo columnas
    // livianas para la cronología: pedir el standard_profile entero de las
    // veinte consultas de una persona serían megabytes para mostrar uno. El
    // análisis completo lo pide la pantalla: es el de la solicitud elegida.
    supabase
      .from("client_profiles")
      .select("*")
      .eq("client_id", client.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  for (const r of [perfiles, analisis, auditoria, cabecera, perfilCompleto]) {
    if (r.error) throw r.error;
  }

  return {
    client,
    cabecera: cabecera.data ? (await conMarcaDePosterior([cabecera.data]))[0] : cabecera.data,
    perfil: perfilCompleto.data,
    consultas: perfiles.data || [],
    analisisPrevios: analisis.data || [],
    auditoria: auditoria.data || [],
  };
}

// ---------- Reporte Gerencial ----------
// Los números los calcula la base (ver 070). Antes esto bajaba TODOS
// los client_profiles y analysis_results con el standard_profile
// completo adentro --unos 30 MB con 3.054 perfiles-- y agregaba en el
// navegador. El propio módulo lo avisaba: "si crece mucho, esto debería
// moverse a una vista". Creció.
export async function getMetricasGerenciales() {
  const { data, error } = await supabase.rpc("metricas_gerenciales");
  if (error) throw error;
  return data;
}

// Un eje del Explorador, agregado donde está el dato. Es lo que
// obligaba a traer el perfil entero: el analista elige cualquiera de
// los 124 campos y quiere el agregado de toda la cartera.
export async function agregarPorCampo(campo, tipo) {
  const { data, error } = await supabase.rpc("agregar_por_campo", { p_campo: campo, p_tipo: tipo });
  if (error) throw error;
  return data;
}
