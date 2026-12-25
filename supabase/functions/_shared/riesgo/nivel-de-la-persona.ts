// El nivel de riesgo de una persona ya consultada, para elegir la carga máxima con que se mide su capacidad de pago (60/50/40 en la Base;
// negocio, 2026-12-24). Hasta marco-v37 la capacidad se medía con 40% para todos y la recomendación habría dicho otra cosa que la pantalla.
//
// Sale del crudo guardado de la consulta y no del perfil: la mora con días, dólares y sector, las demandas y la estabilidad viven en la capa
// de hechos, que se deriva del crudo. No consulta a ninguna fuente ni llama al modelo. Es la misma cuenta que hace la salida base.

import { leerCrudoGuardadoDelPerfil } from "../crudo-proveedor-info-1.ts";
import { crudoDeLaConsultaDelBuro } from "../buro-de-la-institucion.ts";
import { derivarLaConsulta } from "../equifax-persistencia.ts";
import type { EstandarDeLaInstitucion, NivelDeRiesgo } from "../estandar/estandar.ts";
import { CORTE_IESS_CONOCIDO } from "../fuentes-ingreso.ts";
import { derivarHechos } from "../hechos/indice.ts";
import type { RespuestaProveedorInfo1 } from "../types.ts";
import { conElBuro } from "./con-el-buro.ts";
import { entradaDeRiesgoDesdeHechos } from "./entrada.ts";
import { calcularVeredictoDeRiesgo } from "./veredicto-de-riesgo.ts";

type Registro = Record<string, unknown>;

export interface ConsultaParaElNivel {
  raw: RespuestaProveedorInfo1;
  cedula: string;
  /** Cuándo se consultó (ISO): es el reloj de los hechos. */
  consultadaEl: string;
  corteIess: string;
}

export interface BuroParaElNivel {
  consultaId: string | null;
  crudoAws?: string | null;
  consultadoEl: string;
  estructura: Registro;
}

/** La cuenta, sin leer la base: la usa también el sandbox. */
export function nivelDeRiesgoDeLaConsulta(c: ConsultaParaElNivel, buro: { estructura: Registro; consultadoEl: string } | null, estandar: EstandarDeLaInstitucion): NivelDeRiesgo {
  const hechos = derivarHechos(c.raw, {
    cedula: c.cedula, consulta: "capacidad", fechaDeLaConsulta: c.consultadaEl, corteIess: c.corteIess, persona: { nombre: null, fechaDeNacimiento: null },
  });
  return calcularVeredictoDeRiesgo(conElBuro(entradaDeRiesgoDesdeHechos(hechos), buro, estandar), estandar).nivel;
}

/**
 * El nivel de la persona de ese perfil. null si el perfil no tiene su crudo guardado: rige la carga general, que nunca es mayor que la de
 * un nivel (validar-estandar.ts). Lanza si el crudo está y no se puede leer: medir con otra carga sin decirlo daría otro veredicto.
 */
export async function leerElNivelDeRiesgo(
  // deno-lint-ignore no-explicit-any
  db: any,
  perfil: { crudo_ruta?: string | null; standard_profile?: unknown },
  cedula: string,
  buro: BuroParaElNivel | null,
  estandar: EstandarDeLaInstitucion,
): Promise<NivelDeRiesgo | null> {
  if (!perfil.crudo_ruta) return null;
  const [crudo, estructura] = await Promise.all([leerCrudoGuardadoDelPerfil(db, perfil.crudo_ruta), buro ? conLasOperaciones(db, buro, cedula) : null]);
  return nivelDeRiesgoDeLaConsulta(
    { raw: crudo.raw, cedula, consultadaEl: crudo.capturadoEl, corteIess: corteDelPerfil(perfil.standard_profile) },
    buro && estructura ? { estructura, consultadoEl: buro.consultadoEl } : null,
    estandar,
  );
}

/** El corte del IESS con que se armó ese perfil: con uno más nuevo, un empleo vigente entonces parecería terminado. */
export function corteDelPerfil(perfil: unknown): string {
  const corte = ((perfil as Registro | null | undefined)?.fuentesIngreso as Registro | null | undefined)?.corteIessUsado;
  return typeof corte === "string" && corte ? corte : CORTE_IESS_CONOCIDO;
}

/** Una estructura anterior a equifax-estructura-v4 no trae las operaciones: se rehace desde su crudo, en memoria. */
export async function conLasOperaciones(db: unknown, buro: BuroParaElNivel, cedula: string): Promise<Registro> {
  if (buro.estructura.operacionesParaElRiesgo !== undefined) return buro.estructura;
  const crudo = await crudoDeLaConsultaDelBuro(db, { consultaId: buro.consultaId, crudoAws: buro.crudoAws ?? null });
  return derivarLaConsulta(crudo, { identificacion: cedula, created_at: buro.consultadoEl, ambiente: "produccion" }).estructura as unknown as Registro;
}
