// La puerta de la API de CrediScope para instituciones (api/openapi.yaml): lo que
// atiende la función `api-v1`, que es sólo su envoltura. Vive acá para poder
// probar `POST` y `GET` de punta a punta, con el trabajador y el sandbox, sin
// levantar un servidor.
//
// Este es el núcleo de la Fase 1: recibir una evaluación, dejarla en la cola y
// leer su estado y su resultado.
//
//   POST /evaluaciones            pedir la evaluación de una persona (202, o 200
//                                 con `Prefer: wait=N` si termina a tiempo)
//   GET  /evaluaciones/{id}       el estado y, al terminar, el resultado
//   GET  /evaluaciones?referencia= las evaluaciones de la institución con esa referencia
//   POST /evaluaciones/{id}/cancelacion  antes de que se consulten las fuentes
//   POST /evaluaciones/{id}/decision     qué decidió la institución
//   POST /simulaciones, /capacidades-de-pago y /estimaciones-de-ingreso
//                                 los módulos sueltos (modulos-de-la-api.ts)
//   GET  /salud                   el estado del servicio, sin ficha
//
// La evaluación la hace avanzar el trabajador (`procesar-evaluaciones`), no esta
// función: acá se valida, se guarda y se contesta enseguida. Los módulos son los
// de la pantalla; la modalidad (`basico`, `pro`, `plus`) decide qué pasos corren,
// y una modalidad nueva es una entrada más en modalidades.ts.
//
// QUIÉN LLAMA. La sesión de un administrador de CrediScope o, con el interruptor
// API_CLIENTES=activo, la ficha de una credencial de la institución
// (acceso-de-la-api.ts), que puede sólo lo que dicen sus alcances y desde sus IP. El
// interruptor nace apagado: la API está cerrada para terceros. Las consultas de una
// credencial quedan a nombre de la cuenta que responde por ella.
//
// EL SANDBOX. Con el interruptor encendido (API_SANDBOX=activo) se aceptan las
// identificaciones de prueba de la especificación, que corren con los simuladores
// (sandbox-pasos.ts); apagado, son `identificacion-invalida`. No abre la puerta a
// nadie más. Una credencial de sandbox acepta SÓLO estas identificaciones y ve sólo
// sus evaluaciones: si no, con una de prueba se consultaría a una persona de verdad.
// Una de producción, al revés, no acepta ninguna.
//
// Al terminar, el aviso firmado lo manda el trabajador (avisos-de-la-api.ts).

import { cabecerasSinCors } from "./cors.ts";
import { exigirEsquema } from "./version-esquema.ts";
import type { Actor } from "./autorizacion.ts";
import { type CodigoDeProblema, nuevoIdDePedido, respuestaDeProblema } from "./problema.ts";
import { huellaDelPedido, validarPedidoDeLaApi } from "./pedido-de-evaluacion-api.ts";
import { armarEvaluacion, esperaDeLaEvaluacion, VERSION_DE_LA_API } from "./evaluacion-de-la-api.ts";
import { conElPlazoAplicado, esEstadoFinal, estadoDeLaApi, type FilaDeLaCola, idDeLaEvaluacion, plazoDeLaEvaluacion, uuidDeLaEvaluacion } from "./cola-de-evaluaciones.ts";
import { buroDeLaBase } from "./buro-de-la-institucion.ts";
import { MODALIDADES_VERSION, pasosIniciales, type RegistroDePaso } from "./modalidades.ts";
import { esIdentificacionSimulada } from "./identificacion.ts";
import { datosDeLaEvaluacionSimulada } from "./sandbox-pasos.ts";
import { MODULOS_DE_LA_API } from "./modulos-de-la-api.ts";
import { validarDecisionInformada } from "./decision-de-la-api.ts";
import { type OtraSolicitud, otrasSolicitudes } from "./respuesta-de-la-solicitud.ts";
import { alcanceDeLaOperacion, clienteDeLaFicha, type ClienteDeLaApi, pedirFicha, PREFIJO_DE_LA_FICHA } from "./acceso-de-la-api.ts";
import { consumirTopes, esperaEstimada, noLlegaAlPlazo } from "./topes-de-la-api.ts";
import { rutaDeLaApi } from "./ruta-de-la-api.ts";

// deno-lint-ignore no-explicit-any
declare const EdgeRuntime: { waitUntil(promesa: Promise<unknown>): void } | undefined;

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;

const TAMANO_MAXIMO_DEL_CUERPO = 64 * 1024;
const ESPERA_MAXIMA_S = 90;
const SONDEO_MS = 2_000;
// Cuántas evaluaciones de la institución pueden estar en curso a la vez. Es un
// valor de la institución, no de la plataforma: vive en config_operativa.
const TOPE_EN_CURSO_POR_DEFECTO = 50;
// Los demás topes, si la configuración no trae uno (los de la 167).
const TOPE_POR_MINUTO = 60;
const TOPE_POR_DIA = 2_000;
const TOPE_DE_PEDIDOS_POR_MINUTO = 600;

export interface DependenciasDeLaPuerta {
  // Cliente de servicio de supabase-js.
  // deno-lint-ignore no-explicit-any
  db: any;
  /** Quién llama, según el encabezado Authorization. */
  identificar: (autorizacion: string | null) => Promise<Actor | null>;
  despertar: () => Promise<unknown>;
  /** El interruptor del sandbox. Sin decir nada, apagado. */
  sandboxActivo?: boolean;
  /**
   * El acceso con credenciales de la institución (`API_CLIENTES=activo`): la dirección de
   * `/oauth/token`, que es la audiencia de la aserción. Sin decir nada, apagado.
   */
  clientes?: { urlDeLaFicha: string } | null;
}

export function crearPuertaDeLaApi({ db, identificar, despertar, sandboxActivo: sandboxEncendido = false, clientes = null }: DependenciasDeLaPuerta): (req: Request) => Promise<Response> {
  async function configNumero(clave: string, porDefecto: number): Promise<number> {
    const { data } = await db.from("config_operativa").select("valor").eq("clave", clave).maybeSingle();
    const n = Number(data?.valor);
    return Number.isFinite(n) && n > 0 ? n : porDefecto;
  }

  // Las demás solicitudes de la persona, de la API o de la pantalla: la base es de una sola institución. Si no se pudieron leer se corta:
  // entregar el resultado sin el aviso se leería como que no hay ninguna.
  async function otrasDeLaPersona(s: Fila): Promise<OtraSolicitud[]> {
    const { data, error } = await db
      .from("solicitudes")
      .select("id, origen, creada_el, modalidad, monto, plazo_meses, estado, pasos, intentos, fallo_codigo, decision, decisiones, seguimiento, reemplaza_a, recomendacion:resultado->analisis->>recomendacion")
      .eq("identificacion", s.identificacion)
      .order("creada_el", { ascending: false })
      .limit(100);
    if (error) throw new Error("no se pudieron leer las otras solicitudes");
    return otrasSolicitudes(data, s.id);
  }

  // La evaluación completa a partir de su fila: el análisis y el perfil se leen
  // sólo si la evaluación terminó (en curso no hay resultado que armar).
  async function cargarEvaluacion(guardada: Fila): Promise<Fila> {
    // Si el plazo pasó hace rato y el trabajador no la cerró (no corre, o la clave de
    // la agenda está mal), no se entrega «en proceso» para siempre. Sólo la vista.
    const s = conElPlazoAplicado(guardada as unknown as FilaDeLaCola) as unknown as Fila;
    const fila = s as unknown as FilaDeLaCola;
    // Una simulada no dejó nada en las tablas de las personas: sale de sus simuladores.
    const otras = estadoDeLaApi(fila) === "completada" ? await otrasDeLaPersona(s) : [];
    if (esIdentificacionSimulada(s.identificacion)) return armarEvaluacion({ ...datosDeLaEvaluacionSimulada(s), otras });
    let analisis: Fila | null = null;
    let perfil: Fila | null = null;
    if (esEstadoFinal(estadoDeLaApi(fila))) {
      if (s.analysis_result_id) {
        const { data } = await db.from("analysis_results").select("*").eq("id", s.analysis_result_id).maybeSingle();
        analisis = data ?? null;
      }
      if (s.client_profile_id) {
        // No se trae el perfil entero: de él sólo hacen falta qué temas se consultaron y la versión de las fuentes de ingreso.
        const { data } = await db
          .from("client_profiles")
          .select("created_at, structure_version, control_bloqueo, estado_por_fuente, metaConsulta:standard_profile->metaConsulta, fuentesVersion:standard_profile->fuentesIngreso->version")
          .eq("id", s.client_profile_id)
          .maybeSingle();
        if (data) {
          perfil = {
            created_at: data.created_at,
            structure_version: data.structure_version,
            control_bloqueo: data.control_bloqueo,
            estado_por_fuente: data.estado_por_fuente,
            standard_profile: { metaConsulta: data.metaConsulta, fuentesIngreso: { version: data.fuentesVersion } },
          };
        }
      }
    }
    return armarEvaluacion({ solicitud: s, analisis, perfil, conBuro: Boolean(s.consulta_equifax_id), otras });
  }

  return async (req: Request): Promise<Response> => {
    const idPedido = nuevoIdDePedido();
    const base = { ...cabecerasSinCors(), "x-request-id": idPedido };
    const problema = (codigo: CodigoDeProblema, detalle?: string, errores?: Parameters<typeof respuestaDeProblema>[4], extra: Record<string, string> = {}) =>
      respuestaDeProblema(codigo, idPedido, { ...base, ...extra }, detalle, errores);
    const json = (cuerpo: unknown, status: number, extra: Record<string, string> = {}) =>
      new Response(JSON.stringify(cuerpo), { status, headers: { ...base, "content-type": "application/json", ...extra } });

    // El corredor de despliegue confirma el sello preguntando con OPTIONS.
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: base });

    const pathname = new URL(req.url).pathname;
    const ruta = rutaDeLaApi(pathname);
    // Donde está la API en esta dirección (`/functions/v1/api-v1` en Supabase; vacío con un
    // dominio propio): los Location se arman contra eso y no contra un `/v1` que, con la
    // dirección de las funciones de hoy, apuntaría a una ruta que no existe.
    const prefijo = pathname.includes("/api-v1") ? pathname.slice(0, pathname.indexOf("/api-v1") + "/api-v1".length) : "";
    const direccionDe = (uuid: string) => `${prefijo}/evaluaciones/${idDeLaEvaluacion(uuid)}`;

    // El estado del servicio no pide ficha ni devuelve datos de personas.
    if (req.method === "GET" && ruta === "/salud") {
      const sinEsquema = await exigirEsquema(db, base);
      return sinEsquema
        ? json({ estado: "no_disponible", version: VERSION_DE_LA_API }, 503, { "Retry-After": "60" })
        : json({ estado: "operativo", version: VERSION_DE_LA_API }, 200);
    }

    // Quién llama, ANTES de mirar qué pide (CLAUDE.md, regla 6): el portón de
    // Supabase deja pasar la clave pública, que va en la página.
    let actor: Actor | null = null;
    let credencial: ClienteDeLaApi | null = null;
    const autorizacion = req.headers.get("Authorization");
    try {
      if (clientes && ruta === "/oauth/token" && req.method === "POST") {
        const sinEsquema = await exigirEsquema(db, base);
        return sinEsquema ? problema("servicio-no-disponible", "El servicio no está listo.", undefined, { "Retry-After": "60" }) : await pedirFicha(req, { db, audiencia: clientes.urlDeLaFicha, base });
      }
      if (clientes && autorizacion?.slice(7).startsWith(PREFIJO_DE_LA_FICHA)) {
        const ficha = await clienteDeLaFicha(req, db);
        if (ficha && !ficha.ipPermitida) return problema("sin-permiso", "El pedido no sale de una IP permitida para esta credencial.");
        credencial = ficha?.cliente ?? null;
        actor = credencial ? { id: credencial.cuentaId, rol: "admin" } : null;
      } else {
        actor = await identificar(autorizacion);
      }
    } catch (err) {
      console.error("api-v1: acceso", (err as Error)?.name);
      return problema("error-interno", "Algo falló de nuestro lado. Citá el idPedido al pedir soporte.");
    }
    if (!actor) return problema("no-autenticado", "Falta la ficha de acceso o no es válida.", undefined, { "WWW-Authenticate": 'Bearer error="invalid_token"' });
    // Plus puede consultar el buró y eso se cobra: sin una credencial con su alcance,
    // sólo un administrador usa la API.
    if (actor.rol !== "admin") return problema("sin-permiso", "Sin una credencial de la institución, la API la usa sólo un administrador de CrediScope.");
    if (credencial) {
      const alcance = alcanceDeLaOperacion(req.method, ruta);
      if (alcance && !credencial.alcances.includes(alcance)) {
        return problema("sin-permiso", `La ficha no tiene el alcance ${alcance}.`, undefined, { "WWW-Authenticate": `Bearer error="insufficient_scope", scope="${alcance}"` });
      }
    }
    // Una credencial de producción no usa las identificaciones de prueba; una de sandbox, sólo ésas.
    const soloSandbox = credencial?.sandbox === true;
    const sandboxActivo = sandboxEncendido && (!credencial || soloSandbox);
    if (soloSandbox && !sandboxEncendido) return problema("servicio-no-disponible", "El sandbox no está disponible.", undefined, { "Retry-After": "3600" });
    // Una credencial ve sólo las evaluaciones de su lado: las simuladas o las de verdad.
    const deSuLado = (s: Fila) => !credencial || esIdentificacionSimulada(s.identificacion) === soloSandbox;
    const SOLO_DE_PRUEBA = "Una credencial de sandbox acepta sólo las identificaciones de prueba de la especificación.";

    const sinEsquema = await exigirEsquema(db, base);
    // El mensaje de la guarda habla de migraciones: no sale de acá.
    if (sinEsquema) return problema("servicio-no-disponible", "El servicio no está listo para recibir evaluaciones.", undefined, { "Retry-After": "60" });

    try {
      // Todo pedido de una credencial cuenta, también una lectura: preguntar sin
      // parar por el estado también gasta la base.
      if (credencial) {
        const pedidos = await consumirTopes(db, credencial.clientId, [{ nombre: "pedidos", tope: await configNumero("api_tope_pedidos_por_minuto", TOPE_DE_PEDIDOS_POR_MINUTO), segundos: 60 }]);
        if (pedidos.rechazo) return problema(pedidos.rechazo.codigo, pedidos.rechazo.detalle, undefined, pedidos.encabezados);
      }
      if (ruta === "/evaluaciones" && req.method === "POST") return await crear(req, actor);
      if (ruta === "/evaluaciones" && req.method === "GET") return await buscar(new URL(req.url).searchParams.get("referencia"));
      const m = /^\/evaluaciones\/([^/]+)$/.exec(ruta);
      if (m && req.method === "GET") return await leer(m[1]);
      const accion = /^\/evaluaciones\/([^/]+)\/(cancelacion|decision)$/.exec(ruta);
      if (accion && req.method === "POST") return accion[2] === "decision" ? await decidir(req, actor, accion[1]) : await cancelar(req, actor, accion[1]);
      // hasOwn: «/constructor» no es un módulo.
      if (req.method === "POST" && Object.hasOwn(MODULOS_DE_LA_API, ruta)) return await atenderModulo(req, actor, ruta);
      return problema("no-encontrada", "Esa operación no existe o todavía no está disponible en esta versión de la API.");
    } catch (err) {
      // Sin el mensaje: el de la base o el de un tercero puede traer datos.
      console.error("api-v1:", (err as Error)?.name);
      return problema("error-interno", "Algo falló de nuestro lado. Citá el idPedido al pedir soporte.");
    }

    // ------------------------------------------------------------------

    async function respuestaDeLaEvaluacion(s: Fila, extra: Record<string, string> = {}, estadoHttpFinal = 200): Promise<Response> {
      const evaluacion = await cargarEvaluacion(s);
      const enCurso = !esEstadoFinal(evaluacion.estado);
      return json(evaluacion, enCurso ? 200 : estadoHttpFinal, {
        "Content-Location": direccionDe(s.id),
        ...(enCurso ? { "Retry-After": String(esperaDeLaEvaluacion(s)) } : {}),
        ...extra,
      });
    }

    function aceptada(s: Fila, adelante: number, extra: Record<string, string> = {}): Response {
      const id = idDeLaEvaluacion(s.id);
      const espera = esperaEstimada(s.modalidad, adelante);
      return json(
        { id, estado: estadoDeLaApi(s as unknown as FilaDeLaCola), referencia: s.referencia, recibidaEl: new Date(s.creada_el).toISOString(), esperaEstimadaSegundos: espera },
        202,
        { Location: direccionDe(s.id), "Retry-After": String(esperaDeLaEvaluacion(s)), ...extra },
      );
    }

    // Un id mal formado y uno que no existe responden igual: no se revela nada.
    async function buscarPorId(idPublico: string): Promise<Fila | null> {
      const uuid = uuidDeLaEvaluacion(idPublico);
      if (!uuid) return null;
      const { data } = await db.from("solicitudes").select("*").eq("id", uuid).eq("origen", "api").maybeSingle();
      return data && deSuLado(data) ? data : null;
    }

    async function leer(idPublico: string): Promise<Response> {
      const s = await buscarPorId(idPublico);
      return s ? await respuestaDeLaEvaluacion(s) : problema("no-encontrada");
    }

    // Repetir la cancelación contesta lo mismo: el estado hace de clave de idempotencia.
    async function cancelar(req: Request, actor: Actor, idPublico: string): Promise<Response> {
      const clave = leerLaClave(req);
      if (clave instanceof Response) return clave;
      const cancelada = (s: Fila, extra: Record<string, string> = {}) =>
        json({ id: idDeLaEvaluacion(s.id), estado: "cancelada", referencia: s.referencia, recibidaEl: new Date(s.creada_el).toISOString() }, 202, extra);
      const s = await buscarPorId(idPublico);
      if (!s) return problema("no-encontrada");
      if (s.estado === "cancelada") return cancelada(s, { "Idempotent-Replayed": "true" });
      const terminada = () => problema("estado-no-permite", "La evaluación ya terminó.");
      if (esEstadoFinal(estadoDeLaApi(conElPlazoAplicado(s as unknown as FilaDeLaCola)))) return terminada();
      // Se puede mientras no terminó, aunque un paso esté corriendo (negocio, 2026-12-29).
      // Cambia `actualizada_el`, que es lo que el trabajador compara antes de tomar un paso
      // y al anotarlo: los que faltan no se corren, y el que estaba en curso no la revive.
      const ahora = new Date().toISOString();
      const { data, error } = await db
        .from("solicitudes")
        .update({ estado: "cancelada", terminada_el: ahora, reclamada_hasta: null, proximo_intento_el: null, actualizada_el: ahora })
        .eq("id", s.id)
        .eq("estado", "en_evaluacion")
        .select("*");
      if (error) throw new Error("no se pudo cancelar");
      if (!data?.[0]) {
        // Entre leer y cancelar terminó, o la canceló otro pedido.
        const actual = await buscarPorId(idPublico);
        return actual?.estado === "cancelada" ? cancelada(actual, { "Idempotent-Replayed": "true" }) : terminada();
      }
      // Los pasos que ya se habían hecho o estaban corriendo: esa consulta quedó hecha.
      const empezados = ((data[0].pasos ?? []) as Array<{ paso: string; estado: string }>).filter((x) => x.estado !== "pendiente").map((x) => x.paso);
      await db.from("audit_log").insert({ actor: actor.id, action: "solicitud.cancelar", client_id: s.client_id ?? null, meta: { solicitud_id: s.id, origen: "api", pasos_empezados: empezados } });
      return cancelada(data[0]);
    }

    async function decidir(req: Request, actor: Actor, idPublico: string): Promise<Response> {
      const pedido = await leerElPedido(req);
      if (pedido instanceof Response) return pedido;
      const s = await buscarPorId(idPublico);
      if (!s) return problema("no-encontrada");
      const validado = validarDecisionInformada(pedido.cuerpo);
      if (!validado.ok) return problema(validado.codigo, validado.detalle, validado.errores);
      const d = validado.pedido;
      const { data: suerte, error } = await db.rpc("informar_decision", {
        p_id: s.id,
        p_decision: d.decision,
        p_decidida_el: d.decididaEl,
        p_motivo: d.motivo,
        p_informada: d.informada,
        p_clave: pedido.claveDeIdempotencia,
        p_huella: await huellaDelPedido(pedido.cuerpo),
        p_actor: actor.id,
      });
      if (error) throw new Error("no se pudo registrar la decisión");
      if (suerte === "no_encontrada") return problema("no-encontrada");
      if (suerte === "clave_reutilizada") return problema("clave-reutilizada", "Esa clave de idempotencia ya se usó con una decisión distinta.");
      if (suerte === "estado_no_permite") return problema("estado-no-permite", "La decisión se informa sobre una evaluación completada.");
      if (suerte !== "registrada" && suerte !== "repetida") throw new Error("respuesta desconocida");
      if (suerte === "registrada") {
        // Ni el motivo ni quién decidió: son texto de la institución, y la auditoría no se borra con la supresión.
        await db.from("audit_log").insert({
          actor: actor.id,
          action: d.decision === "desistido" ? "solicitud.seguimiento" : "solicitud.responder",
          client_id: s.client_id ?? null,
          meta: { solicitud_id: s.id, origen: "api", ...(d.decision === "desistido" ? { seguimiento: "desiste", anterior: s.seguimiento ?? null } : { respuesta: d.decision, anterior: s.decision ?? null }) },
        });
      }
      return new Response(null, { status: 204, headers: { ...base, ...(suerte === "repetida" ? { "Idempotent-Replayed": "true" } : {}) } });
    }

    async function buscar(referencia: string | null): Promise<Response> {
      if (!referencia || referencia.length > 64 || !/^[A-Za-z0-9._/-]+$/.test(referencia)) {
        return problema("cuerpo-invalido", "Falta la referencia o no tiene el formato de la especificación.", [{ campo: "referencia", motivo: "La referencia tiene de 1 a 64 caracteres: letras, números y . _ / -" }]);
      }
      const { data: filas } = await db.from("solicitudes").select("*").eq("origen", "api").eq("referencia", referencia).order("creada_el", { ascending: false }).limit(20);
      const evaluaciones = await Promise.all((filas ?? []).filter(deSuLado).map(cargarEvaluacion));
      return json({ evaluaciones }, 200);
    }

    function leerLaClave(req: Request): Response | string {
      const clave = req.headers.get("Idempotency-Key") ?? "";
      if (clave.length >= 8 && clave.length <= 255) return clave;
      return problema("falta-clave-de-idempotencia", "Todo POST lleva el encabezado Idempotency-Key (de 8 a 255 caracteres, por ejemplo un UUID).");
    }

    // Lo que todo POST con cuerpo cumple antes de mirar qué pide: la clave, el tipo, el tamaño y que sea JSON.
    async function leerElPedido(req: Request): Promise<Response | { claveDeIdempotencia: string; cuerpo: unknown }> {
      const claveDeIdempotencia = leerLaClave(req);
      if (claveDeIdempotencia instanceof Response) return claveDeIdempotencia;
      if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
        return problema("tipo-no-soportado", "El cuerpo va como application/json.");
      }
      const texto = await req.text();
      if (new TextEncoder().encode(texto).length > TAMANO_MAXIMO_DEL_CUERPO) return problema("cuerpo-demasiado-grande", "El cuerpo pasa de 64 KB.");
      let cuerpo: unknown;
      try {
        cuerpo = JSON.parse(texto);
      } catch {
        return problema("cuerpo-invalido", "El cuerpo no es JSON.");
      }
      return { claveDeIdempotencia, cuerpo };
    }

    async function atenderModulo(req: Request, actor: Actor, ruta: string): Promise<Response> {
      const pedido = await leerElPedido(req);
      if (pedido instanceof Response) return pedido;
      const r = await MODULOS_DE_LA_API[ruta](pedido.cuerpo, { db, actor, sandbox: sandboxActivo, soloSandbox });
      if (r.ok) return json(r.cuerpo, 200);
      return problema(r.codigo, r.detalle, r.errores, r.codigo === "servicio-no-disponible" ? { "Retry-After": "60" } : {});
    }

    async function crear(req: Request, actor: Actor): Promise<Response> {
      const pedido = await leerElPedido(req);
      if (pedido instanceof Response) return pedido;
      const { claveDeIdempotencia, cuerpo } = pedido;

      const validado = validarPedidoDeLaApi(cuerpo, new Date(), { sandbox: sandboxActivo });
      if (!validado.ok) return problema(validado.codigo, validado.detalle, validado.errores);
      const { modalidad, condiciones, ingresoDeclarado, datos, identificacion, recibirPerfil: _recibirPerfil } = validado.pedido;
      const simulada = esIdentificacionSimulada(identificacion);
      if (soloSandbox && !simulada) return problema("identificacion-invalida", SOLO_DE_PRUEBA, [{ campo: "/persona/identificacion", motivo: SOLO_DE_PRUEBA }]);

      // Repetir un pedido con la misma clave devuelve la misma evaluación y no
      // vuelve a consultar ni a cobrar; con otro cuerpo es un error de la
      // institución.
      const huella = await huellaDelPedido(cuerpo);
      const previa = await buscarPorClave(claveDeIdempotencia);
      if (previa) return previa.huella_del_pedido === huella ? await repetida(previa) : problema("clave-reutilizada", "Esa clave de idempotencia ya se usó con un pedido distinto.");

      // Una simulada no consulta a ningún buró: su respuesta no depende de cuál tenga la base.
      if (modalidad === "plus" && !simulada && (await buroDeLaBase(db)) !== "equifax") {
        return problema("cuerpo-invalido", "La modalidad plus usa Equifax y el buró de esta institución no es Equifax.", [{ campo: "/modalidad", motivo: "El buró de la institución no es Equifax." }]);
      }

      // Reemplazar es pedir de nuevo el análisis de la misma persona: reutiliza su
      // perfil y no vuelve a consultar las fuentes. Un id que no existe y el de otra
      // persona se rechazan igual, para no confirmar que existe.
      let pasos: RegistroDePaso[] = pasosIniciales(modalidad);
      let heredado: Fila = {};
      let resultado: Fila = { version: MODALIDADES_VERSION };
      if (datos.reemplazaA) {
        const { data: anterior } = await db.from("solicitudes").select("identificacion, client_id, client_profile_id, resultado").eq("id", datos.reemplazaA).eq("origen", "api").maybeSingle();
        if (!anterior || anterior.identificacion !== identificacion) {
          return problema("cuerpo-invalido", "reemplazaA no es una evaluación de la misma persona.", [{ campo: "/reemplazaA", motivo: "Tiene que ser una evaluación de la misma persona." }]);
        }
        if (anterior.client_profile_id) {
          heredado = { client_id: anterior.client_id, client_profile_id: anterior.client_profile_id };
          pasos = pasos.map((p) => (p.paso === "perfil" ? { paso: "perfil", estado: "hecho", el: new Date().toISOString(), detalle: "Se reutilizó el perfil de la evaluación que ésta reemplaza." } : p));
          // La fecha y los días de validez son los del perfil que se reutiliza: volver a analizar no lo hace más nuevo.
          const { perfilDel, diasDeValidez } = anterior.resultado?.perfil ?? {};
          resultado = { ...resultado, perfil: { perfilId: anterior.client_profile_id, ...(perfilDel ? { perfilDel } : {}), ...(diasDeValidez ? { diasDeValidez } : {}), reutilizado: true } };
        }
      }

      // Tope de evaluaciones en curso de la institución.
      const { count } = await db.from("solicitudes").select("id", { count: "exact", head: true }).eq("origen", "api").eq("estado", "en_evaluacion");
      const enCurso = count ?? 0;
      if (enCurso >= (await configNumero("api_tope_en_curso", TOPE_EN_CURSO_POR_DEFECTO))) {
        return problema("limite-de-velocidad", "Hay demasiadas evaluaciones en curso. Reintentá en unos minutos.", undefined, { "Retry-After": "30" });
      }
      // Las interactivas pasan primero: una nueva espera sólo a las otras interactivas.
      let adelante = enCurso;
      if (datos.prioridad !== "diferida") {
        const { count: interactivas } = await db.from("solicitudes").select("id", { count: "exact", head: true }).eq("origen", "api").eq("estado", "en_evaluacion").eq("prioridad", "interactiva");
        adelante = interactivas ?? enCurso;
      }
      const tarde = noLlegaAlPlazo(modalidad, datos.prioridad, adelante);
      if (tarde) return problema("capacidad-agotada", tarde.detalle, undefined, { "Retry-After": String(tarde.reintentarEn) });

      // Lo último antes de guardar: un pedido mal hecho, repetido o rechazado no gasta el tope.
      const [porMinuto, porDia] = await Promise.all([configNumero("api_tope_por_minuto", TOPE_POR_MINUTO), configNumero("api_tope_por_dia", TOPE_POR_DIA)]);
      const topes = await consumirTopes(db, credencial?.clientId ?? `cuenta:${actor.id}`, [{ nombre: "por-minuto", tope: porMinuto, segundos: 60 }, { nombre: "por-dia", tope: porDia, segundos: 86_400 }]);
      if (topes.rechazo) return problema(topes.rechazo.codigo, topes.rechazo.detalle, undefined, topes.encabezados);

      const { data: cliente } = await db.from("clients").select("id").eq("cedula", identificacion).maybeSingle();
      const ahora = new Date();
      const sc = (cuerpo as Fila).solicitudDeCredito as Fila | undefined;
      const { data: creada, error } = await db
        .from("solicitudes")
        .insert({
          origen: "api",
          identificacion,
          client_id: heredado.client_id ?? cliente?.id ?? null,
          client_profile_id: heredado.client_profile_id ?? null,
          creada_por: actor.id,
          api_cliente: credencial?.clientId ?? null,
          modalidad,
          producto: sc?.producto ?? "consumo",
          // Pro y Plus guardan las condiciones ya validadas; Básico, lo que llegó.
          monto: condiciones?.monto ?? sc?.monto ?? null,
          plazo_meses: condiciones?.plazoMeses ?? sc?.plazoMeses ?? null,
          tasa_nominal_anual: condiciones?.tasaNominalAnualPorcentaje ?? sc?.tasaNominalAnualPorcentaje ?? null,
          sistema: condiciones?.sistema ?? sc?.sistema ?? null,
          desgravamen: condiciones?.desgravamen ?? sc?.desgravamen ?? null,
          ingreso_declarado: ingresoDeclarado,
          destino: sc?.destino ?? null,
          garantia: sc?.garantia ?? null,
          autorizacion_id: datos.autorizacion?.id ?? null,
          autorizacion_otorgada_el: datos.autorizacion?.otorgadaEl ?? null,
          autorizacion_vigente_hasta: datos.autorizacion?.vigenteHasta ?? null,
          autorizacion_canal: datos.autorizacion?.canal ?? null,
          autorizacion_finalidad: datos.autorizacion?.finalidad ?? null,
          autorizacion_huella: datos.autorizacion?.huellaDelDocumento ?? null,
          referencia: datos.referencia,
          operador_id: datos.operador?.id ?? null,
          operador_agencia: datos.operador?.agencia ?? null,
          prioridad: datos.prioridad ?? "interactiva",
          reemplaza_a: datos.reemplazaA,
          clave_idempotencia: claveDeIdempotencia,
          huella_del_pedido: huella,
          plazo_hasta: plazoDeLaEvaluacion(datos.prioridad, ahora).toISOString(),
          pasos,
          resultado,
        })
        .select("*")
        .single();

      if (error?.code === "23505") {
        // Dos pedidos iguales a la vez: gana el primero y el segundo recibe la misma evaluación.
        const carrera = await buscarPorClave(claveDeIdempotencia);
        if (carrera) return carrera.huella_del_pedido === huella ? await repetida(carrera) : problema("clave-reutilizada", "Esa clave de idempotencia ya se usó con un pedido distinto.");
        // La referencia es única en la base (una base por institución).
        return problema("referencia-reutilizada", "Ya existe una evaluación con esa referencia. Para pedir de nuevo el análisis de la misma, usá reemplazaA.");
      }
      if (error || !creada) throw new Error("no se pudo guardar la evaluación");

      await db.from("audit_log").insert({
        actor: actor.id,
        action: "solicitud.crear",
        client_id: creada.client_id ?? null,
        // Sin la referencia, el operador ni la autorización: son texto de la institución,
        // que puede poner ahí una cédula, y la auditoría no se borra con la supresión.
        // «¿Quién vio mis datos y con qué permiso?» se contesta con la fila, por su id.
        meta: { solicitud_id: creada.id, origen: "api", modalidad, ...(credencial ? { api_cliente: credencial.clientId } : {}), ...(simulada ? { sandbox: true } : {}) },
      });
      // Sin esperar su respuesta: la agenda de la base lo despierta en el peor caso, y la
      // institución no tiene por qué esperar hasta 10 segundos por un aviso interno.
      const aviso = despertar();
      if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(aviso);

      // `Prefer: wait=N`: esperar hasta N segundos a que termine.
      const espera = /(?:^|[\s,;])wait=(\d{1,3})(?:$|[\s,;])/.exec(req.headers.get("Prefer") ?? "");
      const segundos = espera ? Math.min(Number(espera[1]), ESPERA_MAXIMA_S) : 0;
      if (segundos > 0) {
        const limite = Date.now() + segundos * 1000;
        while (Date.now() < limite) {
          await new Promise((r) => setTimeout(r, Math.min(SONDEO_MS, Math.max(0, limite - Date.now()))));
          const { data: actual } = await db.from("solicitudes").select("*").eq("id", creada.id).maybeSingle();
          if (actual && esEstadoFinal(estadoDeLaApi(actual as unknown as FilaDeLaCola))) {
            return await respuestaDeLaEvaluacion(actual, { Location: direccionDe(actual.id), "Preference-Applied": `wait=${segundos}`, ...topes.encabezados });
          }
        }
      }
      return aceptada(creada, adelante, topes.encabezados);
    }

    async function buscarPorClave(clave: string): Promise<Fila | null> {
      const { data } = await db.from("solicitudes").select("*").eq("clave_idempotencia", clave).maybeSingle();
      return data ?? null;
    }

    // El mismo pedido otra vez: lo que corresponde a la evaluación hoy, marcado.
    async function repetida(s: Fila): Promise<Response> {
      const marca = { "Idempotent-Replayed": "true" };
      if (esEstadoFinal(estadoDeLaApi(s as unknown as FilaDeLaCola))) return await respuestaDeLaEvaluacion(s, { Location: direccionDe(s.id), ...marca });
      return aceptada(s, 0, marca);
    }
  };
}
