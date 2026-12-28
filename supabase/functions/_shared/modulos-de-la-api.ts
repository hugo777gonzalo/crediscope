// Los módulos sueltos de la API: `/simulaciones`, `/capacidades-de-pago` y `/estimaciones-de-ingreso`. La puerta ya
// autenticó y leyó el cuerpo; acá se valida, se llama al módulo de siempre y se contesta con la forma de la
// especificación. Ninguno consulta a una fuente ni cobra.
//
// La clave de idempotencia se exige pero no se guarda: son cálculos, y repetir el pedido da lo mismo sin volver a
// consultar. `/estimaciones-de-ingreso` sí deja otra fila por repetición, con el mismo resultado.

import type { Actor } from "./autorizacion.ts";
import type { ErrorDeCampo } from "./datos-de-la-solicitud.ts";
import { estandarDeLaPlantilla, leerElEstandarVigente } from "./estandar/estandar-vigente.ts";
import { esIdentificacionSimulada } from "./identificacion.ts";
import { type FalloDeModulo, falloDeModulo, leerLaPersonaParaLaCapacidad, personaDelPedido, respuestaDeCapacidad } from "./modulo-capacidad.ts";
import { estimarElIngreso } from "./modulo-estimacion.ts";
import { type PedidoInvalido, validarPedidoDeCapacidad, validarPedidoDeEstimacion, validarPedidoDeSimulacion } from "./pedido-de-modulo-api.ts";
import type { CodigoDeProblema } from "./problema.ts";
import { estimacionSimulada, personaSimuladaParaLaCapacidad } from "./sandbox-pasos.ts";
import { simularCredito } from "./simulador-credito.ts";

export type RespuestaDeModulo = { ok: true; cuerpo: unknown } | { ok: false; codigo: CodigoDeProblema; detalle: string; errores?: ErrorDeCampo[] };

export interface ContextoDelModulo {
  // deno-lint-ignore no-explicit-any
  db: any;
  actor: Actor;
  sandbox: boolean;
  /** Una credencial de sandbox: ninguna identificación que no sea de prueba. */
  soloSandbox?: boolean;
}
export type ModuloDeLaApi = (cuerpo: unknown, ctx: ContextoDelModulo) => Promise<RespuestaDeModulo>;

const invalido = ({ codigo, detalle, errores }: PedidoInvalido): RespuestaDeModulo => ({ ok: false, codigo, detalle, errores });
const CODIGO_DEL_FALLO: Record<FalloDeModulo["status"], CodigoDeProblema> = { 404: "no-encontrada", 500: "error-interno", 503: "servicio-no-disponible" };
const fallo = (f: FalloDeModulo): RespuestaDeModulo => ({ ok: false, codigo: CODIGO_DEL_FALLO[f.status], detalle: f.error });
const NO_CONSULTADA = falloDeModulo(404, "La persona todavía no se consultó: primero hay que pedir su evaluación.");

const simulaciones: ModuloDeLaApi = (cuerpo) => {
  const v = validarPedidoDeSimulacion(cuerpo);
  if (!v.ok) return Promise.resolve(invalido(v));
  const r = simularCredito(v.pedido.condiciones);
  if (!r.ok) throw new Error("condiciones ya validadas que el simulador no acepta");
  const { tabla, ...resumen } = r.simulacion;
  return Promise.resolve({ ok: true, cuerpo: { simulacion: v.pedido.incluirTabla ? { ...resumen, tabla } : resumen } });
};

const SOLO_DE_PRUEBA = "Una credencial de sandbox acepta sólo las identificaciones de prueba de la especificación.";
const noEsDePrueba = (identificacion: string | null, ctx: ContextoDelModulo): RespuestaDeModulo | null =>
  ctx.soloSandbox && identificacion !== null && !esIdentificacionSimulada(identificacion)
    ? { ok: false, codigo: "identificacion-invalida", detalle: SOLO_DE_PRUEBA, errores: [{ campo: "/identificacion", motivo: SOLO_DE_PRUEBA }] }
    : null;

// La auditoría de una simulada: sin persona, como la de sus evaluaciones.
const auditarSimulada = ({ db, actor }: ContextoDelModulo, action: string) =>
  db.from("audit_log").insert({ actor: actor.id, action, client_id: null, meta: { origen: "api", sandbox: true } });

const capacidades: ModuloDeLaApi = async (cuerpo, ctx) => {
  const v = validarPedidoDeCapacidad(cuerpo, ctx);
  if (!v.ok) return invalido(v);
  const { identificacion, condiciones, parametros } = v.pedido;
  const rechazada = noEsDePrueba(identificacion, ctx);
  if (rechazada) return rechazada;
  let { ingresoDeclarado } = v.pedido;
  const simulada = esIdentificacionSimulada(identificacion);
  const estandar = simulada ? estandarDeLaPlantilla() : await leerElEstandarVigente(ctx.db);
  let persona;
  if (identificacion === null) {
    ({ persona, ingresoDeclarado } = personaDelPedido(v.pedido.datos, ingresoDeclarado));
  } else if (simulada) {
    persona = personaSimuladaParaLaCapacidad(identificacion, new Date());
    if (!persona) return fallo(NO_CONSULTADA);
    await auditarSimulada(ctx, "capacidad.evaluar");
  } else {
    const r = await leerLaPersonaParaLaCapacidad(ctx.db, { cedula: identificacion, estandar, actorId: ctx.actor.id, metaDeAuditoria: { origen: "api" } });
    if (!r.ok) return fallo(r);
    persona = r.persona;
  }
  const s = simularCredito(condiciones);
  if (!s.ok) throw new Error("condiciones ya validadas que el simulador no acepta");
  return { ok: true, cuerpo: respuestaDeCapacidad({ persona, condiciones, simulacion: s.simulacion, ingresoDeclarado, parametros, estandar }) };
};

const estimaciones: ModuloDeLaApi = async (cuerpo, ctx) => {
  const v = validarPedidoDeEstimacion(cuerpo, ctx);
  if (!v.ok) return invalido(v);
  const { identificacion, evaluacionId } = v.pedido;
  const rechazada = noEsDePrueba(identificacion, ctx);
  if (rechazada) return rechazada;
  if (evaluacionId) {
    // Sólo una evaluación de la API y de la misma persona; las de la pantalla no tienen un id que la institución conozca.
    const { data, error } = await ctx.db.from("solicitudes").select("id").eq("id", evaluacionId).eq("origen", "api").eq("identificacion", identificacion).maybeSingle();
    if (error) return fallo(falloDeModulo(500, "No se pudo leer la evaluación."));
    if (!data) return fallo(falloDeModulo(404, "La evaluación no existe o es de otra persona."));
  }
  if (esIdentificacionSimulada(identificacion)) {
    const respuesta = estimacionSimulada(identificacion, new Date());
    if (!respuesta) return fallo(NO_CONSULTADA);
    await auditarSimulada(ctx, "ingreso.estimar");
    return { ok: true, cuerpo: respuesta };
  }
  const r = await estimarElIngreso(ctx.db, { cedula: identificacion, solicitudId: evaluacionId, actorId: ctx.actor.id, conAdicional: false, metaDeAuditoria: { origen: "api" } });
  return r.ok ? { ok: true, cuerpo: r.respuesta } : fallo(r);
};

export const MODULOS_DE_LA_API: Readonly<Record<string, ModuloDeLaApi>> = {
  "/simulaciones": simulaciones,
  "/capacidades-de-pago": capacidades,
  "/estimaciones-de-ingreso": estimaciones,
};
