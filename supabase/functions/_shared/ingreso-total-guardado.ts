// Calcula y guarda el ingreso total estimado de una consulta (ingreso-total.ts hace la cuenta). Lo llaman las tres puertas que guardan un
// perfil (la consulta, el lote y el análisis), la consulta a Equifax y el guion que completa la cartera.
//
// NUNCA lanza: la estimación informa y no decide, así que un problema acá no puede costarle la consulta ni el análisis a nadie. El motivo va
// al registro de la función y el hueco se ve en la pantalla («todavía no tiene una estimación»).

import { buroDeLaPersonaParaElAnalisis, type ConsultaDelBuroParaElAnalisis, crudoDeLaConsultaDelBuro } from "./buro-de-la-institucion.ts";
import { leerCrudoGuardadoDelPerfil } from "./crudo-proveedor-info-1.ts";
import { fechaEnEcuador } from "./equifax-estructura.ts";
import { crearCargadorDeModelo, type FilaDeModelo, type ModeloVigente } from "./estimacion-de-ingreso.ts";
import { type ConfianzaDelIngreso, estimarElIngresoTotal, INGRESO_TOTAL_VERSION } from "./ingreso-total.ts";
import type { CrudoPorFuente } from "./variables-del-ingreso-total.ts";

// deno-lint-ignore no-explicit-any
type Base = any;

export interface IngresoTotalGuardado {
  total: number;
  desde: number;
  hasta: number;
  confianza: ConfianzaDelIngreso;
}

export interface PedidoDelIngresoTotal {
  clientId: string;
  clientProfileId: string;
  cedula: string;
  raw: unknown;
  capturadoEl: string;
  /** El corte del IESS con que se armó el perfil. */
  corteIess: string | null;
  /** La que ya leyó el análisis. Sin decirla se busca la última; `null` es «no tiene». */
  consultaDelBuro?: ConsultaDelBuroParaElAnalisis | null;
}

const COLUMNAS = "total, desde, hasta, confianza";

// Viven mientras viva la instancia: cada modelo se baja una vez.
const cargadores = new Map<number, (fila: FilaDeModelo) => Promise<ModeloVigente>>();
function cargar(db: Base, fila: FilaDeModelo): Promise<ModeloVigente> {
  if (!cargadores.has(fila.nivel)) {
    cargadores.set(fila.nivel, crearCargadorDeModelo(async (ruta) => {
      const { data, error } = await db.storage.from("modelos-de-ingreso").download(ruta);
      if (error || !data) throw new Error(`no se pudo bajar ${ruta}`);
      return new Uint8Array(await data.arrayBuffer());
    }));
  }
  return cargadores.get(fila.nivel)!(fila);
}

async function calcularYGuardar(db: Base, p: PedidoDelIngresoTotal): Promise<IngresoTotalGuardado | null> {
  const { data: filas, error } = await db.from("modelos_de_ingreso")
    .select("id, version, nivel, huella_sha256, ruta_archivo, poblacion, calibracion, tipo").eq("tipo", "total").eq("estado", "vigente");
  if (error) throw new Error(`no se pudo leer el modelo: ${error.message}`);
  const porNivel = new Map(((filas ?? []) as FilaDeModelo[]).map((f) => [f.nivel, f]));
  // Sin el modelo publicado no hay nada que calcular: publicarlo es lo que enciende la estimación, sin desplegar.
  if (!porNivel.has(1)) return null;

  let buro: ConsultaDelBuroParaElAnalisis | null = null;
  let respuestaCruda: unknown = null;
  if (porNivel.has(2)) {
    try {
      buro = p.consultaDelBuro === undefined ? await buroDeLaPersonaParaElAnalisis(db, { id: p.clientId, cedula: p.cedula }) : p.consultaDelBuro;
      if (buro) respuestaCruda = await crudoDeLaConsultaDelBuro(db, buro);
    } catch (e) {
      // Con Equifax acierta más, pero toda persona lleva una estimación: si no se puede leer, va la versión sin Equifax.
      console.error("ingreso total: no se pudo leer la consulta de Equifax, se estima sin ella:", e instanceof Error ? e.message : e);
      buro = null;
    }
  }
  const [sinEquifax, conEquifax] = await Promise.all([cargar(db, porNivel.get(1)!), buro ? cargar(db, porNivel.get(2)!) : null]);
  const { estimado, falta } = estimarElIngresoTotal({
    crudo: p.raw as CrudoPorFuente,
    identificacion: p.cedula,
    fecha: fechaEnEcuador(p.capturadoEl),
    corteIess: p.corteIess,
    modeloSinEquifax: sinEquifax.modelo,
    equifax: buro && conEquifax ? { respuestaCruda, consultadoEl: buro.consultadoEl, modelo: conEquifax.modelo } : null,
  });
  if (!estimado) {
    console.warn(`ingreso total: consulta incompleta (${falta!.join(", ")}), no se estima.`);
    return null;
  }

  const modeloId = estimado.conEquifax ? conEquifax!.id : sinEquifax.id;
  const consulta = estimado.conEquifax ? buro!.consultaId ?? buro!.crudoAws : null;
  // El análisis vuelve a pasar por acá con la misma consulta: la fila que ya está es la misma cuenta.
  const { data: previa, error: errorPrevia } = await db.from("ingresos_totales_estimados").select(`${COLUMNAS}, modelo_id, consulta_equifax, version`)
    .eq("client_profile_id", p.clientProfileId).order("creada_el", { ascending: false }).limit(1).maybeSingle();
  if (errorPrevia) throw new Error(`no se pudo leer la estimación anterior: ${errorPrevia.message}`);
  const respuesta = { total: estimado.total, desde: estimado.desde, hasta: estimado.hasta, confianza: estimado.confianza };
  if (previa && previa.modelo_id === modeloId && previa.consulta_equifax === consulta && previa.version === INGRESO_TOTAL_VERSION && previa.total === estimado.total) return respuesta;

  const { error: errorAlGuardar } = await db.from("ingresos_totales_estimados").insert({
    client_id: p.clientId, client_profile_id: p.clientProfileId, modelo_id: modeloId, consulta_equifax: consulta, version: INGRESO_TOTAL_VERSION,
    ...respuesta, camino: estimado.camino, variables: estimado.variables,
  });
  // Lo que no quedó guardado no se usa: un análisis no puede apoyarse en una cifra que después no se encuentra.
  if (errorAlGuardar) throw new Error(`no se pudo guardar: ${errorAlGuardar.message}`);
  return respuesta;
}

/** La última estimación guardada de un perfil: lo que lee un análisis que no la calcula (los lotes y las carpetas de la revisión). */
export async function leerElIngresoTotal(db: Base, clientProfileId: string): Promise<IngresoTotalGuardado | null> {
  const { data, error } = await db.from("ingresos_totales_estimados").select(COLUMNAS)
    .eq("client_profile_id", clientProfileId).order("creada_el", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(`No se pudo leer el ingreso total estimado: ${error.message}`);
  return data ?? null;
}

export async function estimarYGuardarElIngresoTotal(db: Base, p: PedidoDelIngresoTotal): Promise<IngresoTotalGuardado | null> {
  try {
    return await calcularYGuardar(db, p);
  } catch (e) {
    console.error("ingreso total:", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * Vuelve a estimar el último perfil de la persona, desde su crudo guardado, cuando entra una consulta nueva de Equifax: con ella acierta más
 * (59,5% contra 52,0% a ±25% en el segundo examen) y, sin esto, la pantalla seguía con la cifra vieja hasta el próximo análisis. No consulta
 * a ninguna fuente. Sin perfil o sin su crudo no hay qué estimar. Tampoco lanza: la consulta a Equifax ya se pagó.
 */
export async function reestimarElIngresoTotalConEquifax(db: Base, persona: { id: string; cedula: string }): Promise<IngresoTotalGuardado | null> {
  try {
    const { data: perfil, error } = await db.from("client_profiles")
      .select("id, crudo_ruta, corteIess:standard_profile->fuentesIngreso->>corteIessUsado")
      .eq("client_id", persona.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Error(`no se pudo leer el perfil: ${error.message}`);
    if (!perfil?.crudo_ruta) return null;
    const { raw, capturadoEl } = await leerCrudoGuardadoDelPerfil(db, perfil.crudo_ruta);
    return await calcularYGuardar(db, { clientId: persona.id, clientProfileId: perfil.id, cedula: persona.cedula, raw, capturadoEl, corteIess: perfil.corteIess ?? null });
  } catch (e) {
    console.error("ingreso total:", e instanceof Error ? e.message : e);
    return null;
  }
}
