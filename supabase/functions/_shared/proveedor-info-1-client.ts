// Cliente de la web interna Proveedor_Info_1 (novascoring). Confirmado contra
// producción (2026-09), incluyendo un HAR capturado de la interfaz web
// real (55 llamadas distintas para una sola cédula):
//
//   1. Login: POST {BASE}/auth/realms/{ESPACIO}/protocol/openid-connect/token
//      (form-urlencoded: username, password, client_id=login-data-services,
//      grant_type=password) -> { access_token, expires_in, ... }.
//      El token duraba 15 min y desde el acceso nuevo (2026-12-08) dura 10 h:
//      no vale la pena manejar refresh_token, se pide uno nuevo por
//      invocación (con cache en memoria del proceso mientras viva).
//
//   2. Datos: GET {BASE}/data-services/{ESPACIO}/<recurso>/<cedula>
//      (algunos bajo {BASE}/api/consultas/{ESPACIO}/<recurso>/<cedula>)
//      con `Authorization: Bearer <token>`. TODOS los recursos comparten
//      el mismo sobre: { estado: { codigo, mensaje }, <campoArray>: [...] }.
//      "Sin datos" se señala con estado.codigo !== "OK" en un HTTP 200,
//      no necesariamente con un 404 — hay que leer el body igual.
//
// Las 52 fuentes se consultan planas, sin agrupar. Hasta la migración
// 078 pasaban por nueve "bloques" de negocio (Información general,
// Sociodemográfica, Trabajo, Aportes IESS, Vehículos, Función Judicial,
// Fiscalía, Bancos, Cooperativas) que eran un accidente de la primera
// integración: los aportes al IESS llegaban adentro del bloque
// `bancos`, así que "falló bancos" no decía "no sé si esta persona
// aporta". Cuando una taxonomía necesita una nota al pie, la taxonomía
// está mal. La relación real fuente -> grupo del perfil es muchos a
// muchos y vive en la tabla `fuente_grupo` desde la 067.
//
// "general" (pn_inf_basica) es la única con forma rica ya tipada en
// types.ts; el resto comparte el sobre genérico ProveedorInfo1Envelope.
//
// BIESS se descartó (no corresponde a ningún dato real de Proveedor_Info_1,
// confirmado por el usuario).
//
// pn_vehiculos SÍ se consulta directo por cédula
// (`pn_vehiculos/general/{cedula}`) — la primera prueba asumió
// incorrectamente que hacía falta la placa; un HAR real lo corrigió.
//
// pn_supa (+ su variante del proveedor) es PENSIÓN ALIMENTICIA (child support),
// no tránsito vehicular — se movió de "vehiculos" a "funcion_judicial".
//
// nova_bases_internas es un recurso "bundle": trae `tiess` (histórico
// laboral con SALARIO real, más completo que pn_trabajo_historicos) y
// `tcredQuirografarios`/`tcredHipotecarios` (créditos afiliados
// IESS/BIESS) además de listas de control adicionales (tpeps, tofac,
// tofac2, tconsepvinculados, tconsephomonimos, tprovidencias). Se pide
// una sola vez y process.ts y controles-bloqueo.ts leen de ahí las
// partes que les corresponden — no hace falta pedirlo de nuevo.

import type { ProveedorInfo1Envelope, RespuestaProveedorInfo1, ResultadoFuente } from "./types.ts";
import { impedirLaSalidaDeUnaSimulada } from "./identificacion.ts";
import { conLosAportesDelMecanizado } from "./aportes-del-mecanizado.ts";

// Sin la barra final: las rutas se arman con "/" y una doble barra la
// rechaza el proveedor. La dirección nueva se entregó con barra.
const PROVEEDOR_INFO_1_BASE_URL = (Deno.env.get("PROVEEDOR_INFO_1_BASE_URL") ?? "").replace(/\/+$/, "");
// El espacio del proveedor: el realm del login y el segmento de todas las
// rutas. Vive en un secreto, como la ruta de la pensión, para que el
// repositorio público no nombre la cuenta. Hasta el 2026-12-08 estaba fijo en
// el código; con el acceso nuevo el proveedor lo cambió, y sin cambiarlo acá
// las 52 fuentes y el login daban 401.
const PROVEEDOR_INFO_1_ESPACIO = Deno.env.get("PROVEEDOR_INFO_1_ESPACIO") ?? "";
// La ruta de la variante de pn_supa del proveedor vive en un secreto, no en el repositorio.
const PROVEEDOR_INFO_1_RUTA_PENSION =
  Deno.env.get("PROVEEDOR_INFO_1_RUTA_PENSION") ?? `data-services/${PROVEEDOR_INFO_1_ESPACIO}/pn_supa`;
const URL_DEL_TOKEN = `${PROVEEDOR_INFO_1_BASE_URL}/auth/realms/${PROVEEDOR_INFO_1_ESPACIO}/protocol/openid-connect/token`;
const PROVEEDOR_INFO_1_USERNAME = Deno.env.get("PROVEEDOR_INFO_1_USERNAME") ?? "";
const PROVEEDOR_INFO_1_PASSWORD = Deno.env.get("PROVEEDOR_INFO_1_PASSWORD") ?? "";
const PROVEEDOR_INFO_1_CLIENT_ID = "login-data-services";

export interface ProveedorInfo1Credentials {
  username: string;
  password: string;
}

// Cuánto se espera a cada fuente. Medido el 2026-10-09: en el uso normal
// desde la pantalla una consulta entera (las 52 a la vez) tardó como mucho
// 57 s; la cola larga aparece sólo en las reconsultas masivas, cuando
// Proveedor_Info_1 se pone lenta (el 2026-09-15, 525 de 1.915 pasaron de 100 s).
// Sin tope, una fuente colgada arrastraba la consulta al corte de 150 s de
// Supabase y se perdía todo, incluido lo que sí había contestado. Con
// 120 s queda margen para el token, armar el perfil y guardarlo, y lo que
// hoy termina sigue terminando: sólo se corta lo que igual iba a morir.
export const PLAZO_POR_FUENTE_MS = 120_000;
const PLAZO_TOKEN_MS = 20_000;

// Cache en memoria SOLO para las credenciales de servicio (env vars) —
// usadas por analyze-client en cada corrida automática. Credenciales
// explícitas (ver explore-proveedor-info-1, donde el usuario tipea las suyas en
// el explorador web) nunca se cachean, para no mezclar tokens entre
// personas distintas que usen el explorador.
let cachedToken: { value: string; expiresAt: number } | null = null;

// El pedido de token en curso, compartido. Hasta el 2026-10-09 cada una
// de las 52 fuentes pedía su propio token: con la instancia recién
// levantada o el token vencido eran 52 inicios de sesión simultáneos con
// usuario y contraseña, que el proveedor puede leer como un ataque y
// responder bloqueando la cuenta (auditoría externa, E5). Ahora la
// consulta pide uno solo, y las consultas que llegan mientras tanto
// esperan ese mismo pedido.
let tokenEnCurso: Promise<string> | null = null;

// Qué falta configurar, o null. Sin el espacio el login iría a un realm vacío
// y contestaría un 404 que se leería como una falla del proveedor. Con
// credenciales propias (el explorador) sólo hacen falta la dirección y el espacio.
function faltaConfiguracion(conCredencialesPropias: boolean): string | null {
  const faltan = [
    !PROVEEDOR_INFO_1_BASE_URL && "PROVEEDOR_INFO_1_BASE_URL",
    !PROVEEDOR_INFO_1_ESPACIO && "PROVEEDOR_INFO_1_ESPACIO",
    !conCredencialesPropias && !PROVEEDOR_INFO_1_USERNAME && "PROVEEDOR_INFO_1_USERNAME",
    !conCredencialesPropias && !PROVEEDOR_INFO_1_PASSWORD && "PROVEEDOR_INFO_1_PASSWORD",
  ].filter(Boolean);
  return faltan.length ? `Proveedor_Info_1 no configurado (faltan ${faltan.join(" / ")})` : null;
}

async function pedirToken(credentials?: ProveedorInfo1Credentials): Promise<{ value: string; expiresAt: number }> {
  const username = credentials?.username || PROVEEDOR_INFO_1_USERNAME;
  const password = credentials?.password || PROVEEDOR_INFO_1_PASSWORD;
  const res = await fetch(URL_DEL_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      username,
      password,
      client_id: PROVEEDOR_INFO_1_CLIENT_ID,
      grant_type: "password",
    }),
    signal: AbortSignal.timeout(PLAZO_TOKEN_MS),
  });
  if (!res.ok) {
    throw new Error(`No se pudo autenticar con Proveedor_Info_1 (HTTP ${res.status})`);
  }
  const data = await res.json();
  return { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
}

async function getAccessToken(credentials?: ProveedorInfo1Credentials): Promise<string> {
  if (credentials) return (await pedirToken(credentials)).value;
  if (cachedToken && cachedToken.expiresAt > Date.now() + 5_000) {
    return cachedToken.value;
  }
  if (!tokenEnCurso) {
    tokenEnCurso = pedirToken()
      .then((token) => {
        cachedToken = token;
        return token.value;
      })
      .finally(() => {
        tokenEnCurso = null;
      });
  }
  return await tokenEnCurso;
}

// Prueba de vida de la fuente de datos, para el vigía.
//
// Pide un token con las credenciales de servicio, sin consultar a
// ninguna persona: verifica red, credenciales y que el proveedor esté
// en pie, sin tocar datos de nadie ni dejar rastro en la auditoría de
// consultas. Salta el cache a propósito -- un token guardado en memoria
// diría que todo está bien aunque el proveedor esté caído.
export async function probarFuenteDeDatos(): Promise<{ ok: boolean; error?: string; duracionMs: number }> {
  const inicio = Date.now();
  const faltante = faltaConfiguracion(false);
  if (faltante) return { ok: false, error: faltante, duracionMs: 0 };
  try {
    const res = await fetch(URL_DEL_TOKEN, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        username: PROVEEDOR_INFO_1_USERNAME,
        password: PROVEEDOR_INFO_1_PASSWORD,
        client_id: PROVEEDOR_INFO_1_CLIENT_ID,
        grant_type: "password",
      }),
      // Sin tope, un proveedor colgado dejaba al vigía esperando hasta el
      // corte de la plataforma, y la caída no se registraba.
      signal: AbortSignal.timeout(PLAZO_TOKEN_MS),
    });
    const duracionMs = Date.now() - inicio;
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status} ${res.statusText}`, duracionMs };
    }
    const data = await res.json();
    if (!data?.access_token) return { ok: false, error: "respuesta sin token de acceso", duracionMs };
    return { ok: true, duracionMs };
  } catch (err) {
    return { ok: false, error: String(err), duracionMs: Date.now() - inicio };
  }
}

function isEstadoOk(body: unknown): boolean {
  const estado = (body as { estado?: { codigo?: string } } | undefined)?.estado;
  return !estado || estado.codigo === "OK";
}

type EstadoDeLaFuente = { codigo?: string; mensaje?: string };

// La fuente contestó HTTP 200 pero su extractor falló: el RPA que lee el SRI, el de impedimentos y
// el de SERCOP quedaron apagados desde diciembre de 2026 (el proveedor lo confirmó el 2026-12-12).
// Hasta entonces esa respuesta quedaba como `faltante`, que para renta, impedimento y SERCOP es
// «no hay» (`FUENTES`): una persona con renta salía sin renta. 254 de 2.567 respuestas de renta y
// 116 de SERCOP ya venían así en octubre, con «ERROR EN LA EXTRACCION DE DATOS».
// Sólo estas dos formas se conocen como falla: el resto de los códigos no se sabe si es «no hay»
// (E014 es la cédula inválida), así que siguen como estaban.
export function esFallaDeLaFuente(estado: EstadoDeLaFuente | undefined): boolean {
  return estado?.codigo === "E005" || /ERROR EN LA EXTRACCION DE DATOS/i.test(estado?.mensaje ?? "");
}

// El motivo viaja con el resultado. Un código «ERROR» deja el mensaje solo (de ahí lee
// `personaNoExiste`); cualquier otro lleva el código delante, para separar después el «no hay» de
// la falla (regla de `faltante` en docs/pendientes.md): hasta el 2026-12-12 sólo se guardaba el de «ERROR».
function mensajeDelEstado(body: unknown): string | undefined {
  const estado = (body as { estado?: EstadoDeLaFuente } | undefined)?.estado;
  if (!estado) return undefined;
  if (estado.codigo === "ERROR") return estado.mensaje;
  const mensaje = [estado.codigo, estado.mensaje].filter(Boolean).join(": ");
  return mensaje || undefined;
}

// La fuente responde HTTP 200 incluso cuando la persona no existe: lo
// dice adentro del cuerpo, en estado.mensaje. Hasta ahora eso se
// trataba igual que "esta persona no tiene datos en esta fuente", y el
// resultado era un Perfil del Cliente completo y en blanco: nada
// avisaba que esa cédula no corresponde a nadie.
//
// Se mira la fuente de identidad y no cualquiera: que alguien no tenga
// vehículos es normal; que no exista en el registro de personas no.
export function personaNoExiste(general: { status: string; errorMessage?: string }): string | null {
  const m = general?.errorMessage ?? "";
  return /no existe/i.test(m) ? m : null;
}

// path puede incluir sub-segmentos fijos antes de la cédula, ej.
// "pn_credito/hipotecario" -> GET .../pn_credito/hipotecario/{cedula}
async function fetchResource<T = ProveedorInfo1Envelope>(
  path: string,
  cedula: string,
  token: string,
  plazoMs: number
): Promise<ResultadoFuente<T>> {
  const inicio = Date.now();
  // Cuánto tardó cada fuente, que hasta el 2026-10-09 no se medía: sólo
  // había el total de la consulta, y sin el detalle no se sabe qué fuente
  // arrastra a las demás.
  const medido = (r: ResultadoFuente<T>): ResultadoFuente<T> => ({ ...r, duracionMs: Date.now() - inicio });
  try {
    const res = await fetch(`${PROVEEDOR_INFO_1_BASE_URL}/${path}/${encodeURIComponent(cedula)}`, {
      headers: { Authorization: `Bearer ${token}` },
      // Cubre también la lectura del cuerpo: una respuesta que empieza y se
      // queda a medias corta igual.
      signal: AbortSignal.timeout(plazoMs),
    });
    if (res.status === 404) {
      return medido({ status: "faltante", data: null });
    }
    if (res.status === 204) {
      return medido({ status: "faltante", data: null });
    }
    if (!res.ok) {
      return medido({ status: "error", data: null, errorMessage: `Proveedor_Info_1 respondió HTTP ${res.status}` });
    }
    const body = await res.json();
    if (!isEstadoOk(body)) {
      // La fuente no pudo mirar: no es «no hay» (ver esFallaDeLaFuente).
      if (esFallaDeLaFuente((body as { estado?: EstadoDeLaFuente } | undefined)?.estado)) {
        return medido({ status: "error", data: null, errorMessage: mensajeDelEstado(body) });
      }
      // El motivo viaja aunque el bloque quede como faltante: es lo que
      // permite distinguir después "sin datos" de "no existe".
      return medido({ status: "faltante", data: null, errorMessage: mensajeDelEstado(body) });
    }
    return medido({ status: "ok", data: body as T });
  } catch (err) {
    // "error" y no "faltante": la fuente no contestó, no dijo que no hay
    // (calidad-de-la-consulta.ts). Se marca aparte para que quien llama
    // sepa que fue el plazo y no una falla del proveedor.
    if (err instanceof DOMException && err.name === "TimeoutError") {
      return medido({
        status: "error",
        data: null,
        errorMessage: `no contestó en ${Math.round(plazoMs / 1000)} s`,
        tiempoAgotado: true,
      });
    }
    return medido({ status: "error", data: null, errorMessage: String(err) });
  }
}

// Las 52 fuentes, confirmadas contra producción. La clave corta es la
// que usa process.ts para leer cada resultado y la misma que guarda
// proveedor_info_1_resource_config.recurso, así que apagar una fuente desde la
// pantalla de configuración y leerla acá hablan del mismo nombre.
//
// El valor es la ruta real bajo PROVEEDOR_INFO_1_BASE_URL (sin la cédula
// final); puede incluir sub-segmentos fijos, ej. "pn_credito/hipotecario".
// La columna `ruta` de proveedor_info_1_resource_config (067) es sólo de
// consulta: nadie la lee, y conserva el espacio anterior.
const ds = (recurso: string) => `data-services/${PROVEEDOR_INFO_1_ESPACIO}/${recurso}`;
const api = (recurso: string) => `api/consultas/${PROVEEDOR_INFO_1_ESPACIO}/${recurso}`;

export const RUTAS_POR_FUENTE: Record<string, string> = {
  general: ds("pn_inf_basica"),
  direcciones: ds("pn_direcciones"),
  telefonos: ds("pn_telefonos"),
  correo: ds("pn_direccion_correoe"),
  padres: ds("pn_padres"),
  hijos: ds("pn_hijos"),
  titulos: ds("pn_titulos"),
  bienesInmueble: ds("pn_bienes_inmueble"),
  vacunados: api("vacunados/get_inf_byIden"),
  empleados: ds("pn_empleados"),
  trabajoHistoricos: ds("pn_trabajo_historicos"),
  trabajoHistoricosMecanizado: ds("pn_trabajo_historicos/mecanizado"),
  cumplimientoPatronal: ds("pn_cumplimiento_patronal"),
  administraciones: ds("pn_administraciones"),
  contribuyente: api("contribuyente/get_contribuyente_inf"),
  sriImpuestoRenta: ds("pn_sri_impuestos_renta"),
  establecimientoActEconomica: api("establecimiento_act_economica/get_establecimiento_inf"),
  afiliacionIess: ds("pn_afiliacion_iess"),
  afiliacionIsspol: ds("pn_afiliacion_isspol"),
  afiliacionIssfacCertMedico: ds("pn_afiliacion_issfac/cert_medico"),
  afiliacionIssfacFuerzaArmada: ds("pn_afiliacion_issfac/fuerza_armada"),
  afiliacionSiisspol: ds("pn_afiliacion_siisspol"),
  afiliacionSalud: ds("pn_afiliacion_salud"),
  pensionista: ds("pn_pensionista"),
  jubilados: ds("pn_jubilados"),
  vehiculos: ds("pn_vehiculos/general"),
  licenciaConducir: ds("pn_licencia_conducir"),
  siniestros: ds("pn_siniestros"),
  polizas: ds("pn_polizas"),
  demandas: ds("pn_demandas"),
  demandasOfendido: ds("pn_demandas_ofendido"),
  impedimentoCargosPublicos: ds("pn_impedimento_cargos_publicos"),
  pensionAlimenticia: ds("pn_supa"),
  pensionAlimenticiaProveedorInfo1: PROVEEDOR_INFO_1_RUTA_PENSION,
  denuncias: ds("pn_denuncias"),
  antecedentesPenales: ds("pn_antecedentes_penales"),
  sercop: ds("pn_sercop"),
  creditoHipotecario: ds("pn_credito/hipotecario"),
  creditoQuirografario: ds("pn_credito/quirografario"),
  deudasAnt: ds("pn_deudas_ant"),
  deudasAmt: ds("pn_deudas_amt"),
  deudasEmov: ds("pn_deudas_emov"),
  deudasFirmes: ds("pn_deudas_firmes"),
  deudores: ds("pn_deudores"),
  buroCreditoDiners: api("central_riesgo/get_inf_diners"),
  buroCreditoSuper: api("central_riesgo/get_inf_super"),
  listasControl: ds("pn_listas_control"),
  listaNegra: ds("pn_lista_negra"),
  inversiones: ds("pn_inversiones"),
  retails: ds("pn_retails"),
  basesInternas: ds("nova_bases_internas"),
  buroCreditoCoop: api("central_riesgo/get_inf_coop"),
};

// Todas las fuentes se piden a la vez, como antes: los nueve bloques ya
// eran un Promise.all de Promise.all, así que la concurrencia real
// contra Proveedor_Info_1 no cambia al aplanar -- siguen siendo 52 pedidos
// simultáneos. Lo que se va es la agregación intermedia, que tiraba el
// estado de cada fuente para dejar una sola palabra por bloque.
//
// No se limita la concurrencia de una consulta (la auditoría externa lo
// proponía): medido el 2026-10-09, una consulta suelta termina en menos de
// un minuto, y ponerlas en fila la haría más lenta. Lo que satura a
// Proveedor_Info_1 son las reconsultas masivas, y eso se regula con la
// concurrencia del lote, no acá.
//
// plazoMs: cuánto se espera a cada fuente (PLAZO_POR_FUENTE_MS si no se
// dice). El trabajador de lotes pasa uno menor cuando le queda poco tiempo.
export async function consultarTodasLasFuentes(
  cedula: string,
  credentials?: ProveedorInfo1Credentials,
  disabledResources: Set<string> = new Set(),
  plazoMs: number = PLAZO_POR_FUENTE_MS
): Promise<RespuestaProveedorInfo1> {
  impedirLaSalidaDeUnaSimulada(cedula, "Proveedor_Info_1");
  const fuentes = Object.entries(RUTAS_POR_FUENTE);

  // Un token para toda la consulta. Si no se puede obtener, cada fuente
  // queda en error con ese motivo, igual que cuando lo pedía cada una: así
  // la consulta entera se reconoce como "no contestó" (503) y se reintenta.
  let token: string | null = null;
  let sinToken: string | null = faltaConfiguracion(Boolean(credentials));
  if (!sinToken) {
    try {
      token = await getAccessToken(credentials);
    } catch (err) {
      sinToken = err instanceof Error ? err.message : String(err);
    }
  }

  const resultados = await Promise.all(
    fuentes.map(([fuente, ruta]) =>
      disabledResources.has(fuente)
        ? Promise.resolve<ResultadoFuente<ProveedorInfo1Envelope>>({ status: "deshabilitado", data: null })
        : token === null
          ? Promise.resolve<ResultadoFuente<ProveedorInfo1Envelope>>({ status: "error", data: null, errorMessage: sinToken ?? "sin token" })
          : fetchResource<ProveedorInfo1Envelope>(ruta, cedula, token, plazoMs)
    )
  );

  const respuesta = {} as RespuestaProveedorInfo1;
  fuentes.forEach(([fuente], i) => {
    respuesta[fuente] = resultados[i];
  });
  // `nova_bases_internas` da 500 desde el 2026-12-08: los aportes se arman con el historial mecanizado.
  return conLosAportesDelMecanizado(respuesta, cedula);
}

// Cuánto tardó cada fuente, en milisegundos, para guardar con el perfil
// (client_profiles.duracion_por_fuente_ms, 119). Las apagadas no aparecen.
export function duracionesPorFuente(raw: RespuestaProveedorInfo1): Record<string, number> {
  const salida: Record<string, number> = {};
  for (const [fuente, resultado] of Object.entries(raw)) {
    if (typeof resultado?.duracionMs === "number") salida[fuente] = resultado.duracionMs;
  }
  return salida;
}

// Las fuentes que se cortaron por el plazo y no por una falla del
// proveedor. El trabajador de lotes las usa para reintentar en vez de
// guardar un perfil incompleto por culpa de su propio reloj.
export function fuentesQueAgotaronElPlazo(raw: RespuestaProveedorInfo1): string[] {
  return Object.entries(raw)
    .filter(([, resultado]) => resultado?.tiempoAgotado === true)
    .map(([fuente]) => fuente);
}
