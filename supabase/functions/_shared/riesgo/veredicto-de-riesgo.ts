// El veredicto de riesgo (E10; docs/estandar-de-la-institucion.md, sección 2): el nivel de la persona, la banda de su score,
// lo que lo causa y, si hay mal comportamiento, los atenuantes y agravantes y hasta dónde puede subir la IA.
//
// Lo calcula el código desde las señales duras; la IA no lo cambia: lo recibe, con las señales que lo causaron, y trabaja dentro
// de su banda. Manda la peor señal. Función pura sobre `EntradaDeRiesgo` (armada desde la capa de hechos por
// `entradaDeRiesgoDesdeHechos()`) y el estándar de la institución.
//
// NO ESTÁ CONECTADO: ni el análisis, ni el perfil del modelo, ni la pantalla lo leen. Se conecta con la versión mayor del marco.

import type { EstandarDeLaInstitucion, NivelDeRiesgo, Salida } from "../estandar/estandar.ts";
import { exigirEstandarValido } from "../estandar/validar-estandar.ts";
import { type EstadoDeUnFactor, evaluarAgravantes, evaluarAtenuantes, type FactorEvaluado, type PermisoParaSubir, puedeSubirLaIA, techoDeLaIA } from "./atenuantes.ts";
import type { EntradaDeRiesgo } from "./entrada.ts";
import { type AtrasosRepetidos, atrasosRepetidos, demandaDeCobro, historialDeLaPersona, type HistorialDeLaPersona, historiaRegularizada, mayorCastigoUsd, type ResultadoDeLaDemanda } from "./historial.ts";
import { esMoraDeMontoChico, moraVigente, type MoraVigenteDeLaPersona, salidaPorLaMora, type SalidaPorLaMora, type Tramo } from "./mora-vigente.ts";
import { type SenalDeRiesgo, senalesDeRiesgo } from "./senales.ts";
import type { Agravante, Atenuante, AtenuanteDelDeteriorado } from "../estandar/estandar.ts";

export const RIESGO_VERSION = "riesgo-v9";

const GRAVEDAD: Record<NivelDeRiesgo, number> = { bajo: 0, con_observaciones: 1, deteriorado: 2, mal_comportamiento: 3 };
const NIVEL_DEL_TRAMO: Record<Tramo, NivelDeRiesgo> = { no_cuenta: "bajo", aceptar: "con_observaciones", revisar: "deteriorado", negar: "mal_comportamiento" };

export interface MotivoDelNivel {
  /** Qué lo causa: un código estable. */
  codigo:
    | "mora_vigente" | "atraso_regularizado" | "atraso_corto" | "historial" | "atrasos_repetidos" | "demanda_de_cobro" | "castigo_o_cobro_judicial" | "lista_de_mal_pagador" | "pension_alimenticia_sobre_la_tolerancia"
    | "impedimento_para_cargos_publicos" | "multas_de_transito";
  nivel: NivelDeRiesgo;
  /** El mal comportamiento es de hoy (vigente) o de antes (histórico). Sólo con nivel mal_comportamiento. */
  vigente: boolean;
  detalle: string | null;
  derivaDe: string[];
}

export type ProblemaDePagoDeHoy = "mora_vigente" | "castigo_o_cobro_judicial" | "lista_de_mal_pagador" | "pension_alimenticia_sobre_la_tolerancia" | "demanda_de_cobro" | "mora_con_la_institucion";
const SON_PROBLEMAS_DE_PAGO: string[] = ["mora_vigente", "castigo_o_cobro_judicial", "lista_de_mal_pagador", "pension_alimenticia_sobre_la_tolerancia"] satisfies ProblemaDePagoDeHoy[];

export interface VeredictoDeRiesgo {
  version: typeof RIESGO_VERSION;
  nivel: NivelDeRiesgo;
  /** La banda del score del nivel (2.2). */
  banda: [number, number];
  /** Sin historial de crédito no hay señales en contra: el nivel es Bajo, pero el score no pasa de este tope. */
  scoreMaximo: number | null;
  sinHistorialDeCredito: boolean;
  motivos: MotivoDelNivel[];
  mora: MoraVigenteDeLaPersona;
  /** Lo que la mora vigente deja llegar (R3). */
  salidaPorLaMora: SalidaPorLaMora;
  historial: HistorialDeLaPersona;
  atrasosRepetidos: AtrasosRepetidos | null;
  demandaDeCobro: ResultadoDeLaDemanda;
  senales: SenalDeRiesgo[];
  /** Mal comportamiento de hoy: la base es Negar y la IA sube como mucho hasta el tope (decisión 9). */
  malComportamientoVigente: boolean;
  /** Un atraso ya regularizado que antes negaba (negocio, 2026-12-29): no pasa de Revisar. Vacío: ninguno. */
  atrasoRegularizado: Array<"calificacion_del_banco" | "historial" | "atrasos_repetidos">;
  malComportamientoHistorico: boolean;
  /** Sólo con mal comportamiento. */
  atenuantes: Array<FactorEvaluado<Atenuante>> | null;
  agravantes: Array<FactorEvaluado<Agravante>> | null;
  /**
   * Sólo con riesgo deteriorado: los cuatro atenuantes que fijó el negocio (2026-12-24). Con un problema de pago de hoy y ninguno
   * que alcance solo, la IA recomienda Negar. No mueven el nivel ni la salida base.
   */
  atenuantesDelDeteriorado: Array<{ id: AtenuanteDelDeteriorado; estado: EstadoDeUnFactor; valor: number | boolean | null; alcanzaSolo: boolean }> | null;
  /** Sólo con riesgo deteriorado: qué problemas de pago son de hoy y qué los compensa. Con alguno y sin nada que lo compense, la regla niega. */
  /** `porMontoChico`: la mora de hoy existe, pero por su monto no está entre las causas (negocio, 2026-12-29). */
  problemaDePagoDeHoy: { causas: ProblemaDePagoDeHoy[]; loCompensan: AtenuanteDelDeteriorado[]; porMontoChico: boolean } | null;
  ia: { permiso: PermisoParaSubir; techo: Salida | null } | null;
  /** Lo que no se pudo medir: la fuente no contestó. Nunca se cuenta como «no hay». */
  sinMedir: string[];
  /** El nivel miró el reporte de Equifax de la persona. */
  conBuro: boolean;
}

export interface OpcionesDelVeredicto {
  /** El veredicto «alcanza» de la capacidad, para el tramo Revisar (R3): null si no se midió. */
  capacidadAlcanza?: boolean | null;
}

export function calcularVeredictoDeRiesgo(entrada: EntradaDeRiesgo, estandar: EstandarDeLaInstitucion, opciones: OpcionesDelVeredicto = {}): VeredictoDeRiesgo {
  const e = exigirEstandarValido(estandar);
  const s = e.riesgo.senales;
  const motivos: MotivoDelNivel[] = [];
  const sinMedir: string[] = [];
  const agregar = (m: MotivoDelNivel) => {
    if (m.nivel !== "bajo") motivos.push(m);
  };

  // ---- la mora vigente (R2 y R3) ----
  const mora = moraVigente(entrada, e);
  const porLaMora = salidaPorLaMora(mora.tramo, opciones.capacidadAlcanza ?? null, e);
  const atrasoRegularizado: VeredictoDeRiesgo["atrasoRegularizado"] = mora.regularizada?.evitaNegar ? ["calificacion_del_banco"] : [];
  if (porLaMora.nivel && mora.regularizada?.mandaEnElTramo) agregar({ codigo: "atraso_regularizado", nivel: porLaMora.nivel, vigente: false, detalle: mora.mandaElSector, derivaDe: mora.regularizada.operaciones });
  else if (porLaMora.nivel) agregar({ codigo: "mora_vigente", nivel: porLaMora.nivel, vigente: true, detalle: mora.mandaElSector, derivaDe: mora.mandaElSector ? mora.sectores[mora.mandaElSector].operaciones : [] });
  else if (Object.values(mora.sectores).some((x) => x.atrasoCorto)) {
    agregar({ codigo: "atraso_corto", nivel: e.riesgo.moraVigente.atrasoCortoNivel, vigente: true, detalle: null, derivaDe: entrada.operaciones.filter((o) => (o.diasDeMora ?? 0) > 0).map((o) => o.clave) });
  }
  for (const sec of Object.values(mora.sectores)) sinMedir.push(...sec.sinMedir.map((x) => `${sec.sector}:${x}`));

  // ---- las señales duras de «mal comportamiento vigente» (2.3) ----
  if (mora.castigoOCobroJudicial) agregar({ codigo: "castigo_o_cobro_judicial", nivel: s.operacionCastigadaOEnCobroJudicial, vigente: true, detalle: null, derivaDe: entrada.operaciones.filter((o) => (o.saldoCastigado ?? 0) > 0 || (o.saldoEnDemanda ?? 0) > 0).map((o) => o.clave) });
  if (entrada.listaDeMalPagador === true) agregar({ codigo: "lista_de_mal_pagador", nivel: s.listaDeMalPagador, vigente: true, detalle: null, derivaDe: ["cum.lista_negra.existe"] });
  else if (entrada.listaDeMalPagador === null) sinMedir.push("lista_de_mal_pagador");

  // ---- el historial (R4) y la demanda de cobro (R1) ----
  const historial = historialDeLaPersona(entrada, e, mora);
  const regularizada = e.riesgo.atrasoRegularizado === "revisar" && historiaRegularizada(entrada, e, mora);
  // El retail del proveedor no dice si después se pagó: sólo lo que muestra el reporte.
  const sinNegarPorElHistorial = regularizada && historial.tramo === "negar" && historial.mandaElEvento?.tipo === "mora_con_buro";
  if (sinNegarPorElHistorial) atrasoRegularizado.push("historial");
  const nivelDelHistorial = sinNegarPorElHistorial ? "deteriorado" : NIVEL_DEL_TRAMO[historial.tramo];
  if (historial.tramo !== "no_cuenta") agregar({ codigo: "historial", nivel: nivelDelHistorial, vigente: false, detalle: historial.efecto, derivaDe: historial.mandaElEvento?.operaciones ?? [] });
  // Es un mínimo: se agrega sólo si dice algo peor que lo que el historial ya limita.
  const repetidos = atrasosRepetidos(entrada, e);
  const porRepetidos: NivelDeRiesgo = repetidos?.prolongados ? (regularizada ? "deteriorado" : "mal_comportamiento") : "con_observaciones";
  if (repetidos?.prolongados && regularizada) atrasoRegularizado.push("atrasos_repetidos");
  if (repetidos && GRAVEDAD[porRepetidos] > GRAVEDAD[nivelDelHistorial]) agregar({ codigo: "atrasos_repetidos", nivel: porRepetidos, vigente: false, detalle: null, derivaDe: [] });
  sinMedir.push(...historial.superado.sinMedir);
  const demanda = demandaDeCobro(entrada, e, historial.superado.superado);
  if (demanda.nivel) agregar({ codigo: "demanda_de_cobro", nivel: demanda.nivel, vigente: false, detalle: demanda.reincidente ? "reincidente" : null, derivaDe: ["jud.cobro.detalle"] });
  sinMedir.push(...demanda.sinMedir);

  // ---- las demás señales ----
  const p = entrada.pensionAlimenticia;
  if (p.enMora === true && p.deudaUsd !== null && p.deudaUsd > s.pensionAlimenticiaEnMora.toleranciaUsd) {
    // R6: por encima de la tolerancia, Revisar (deteriorado); hasta ella, un agravante menor.
    agregar({ codigo: "pension_alimenticia_sobre_la_tolerancia", nivel: s.pensionAlimenticiaEnMora.porEncima === "negar" ? "mal_comportamiento" : "deteriorado", vigente: s.pensionAlimenticiaEnMora.porEncima === "negar", detalle: null, derivaDe: ["jud.pension.deuda"] });
  } else if (p.enMora === true && p.deudaUsd === null) sinMedir.push("pension_alimenticia_sin_monto");
  if (entrada.impedimentoParaCargosPublicos === true) agregar({ codigo: "impedimento_para_cargos_publicos", nivel: s.impedimentoParaCargosPublicos, vigente: false, detalle: null, derivaDe: ["cum.impedimento.existe"] });
  // Un RUC suspendido no cuenta (negocio, 2026-12-24): cerrar un negocio no muestra que pague mal, y el ingreso que se pierde ya se ve en la
  // capacidad. La regla anterior buscaba un estado que no existe; arreglada, ponía Con observaciones a 419 personas de la cartera.
  if (entrada.multasDeTransitoEnSalariosBasicos === null) sinMedir.push("multas_de_transito");
  else if (entrada.multasDeTransitoEnSalariosBasicos > s.multasDeTransito.conObservacionesDesdeSalariosBasicos) agregar({ codigo: "multas_de_transito", nivel: "con_observaciones", vigente: false, detalle: null, derivaDe: [] });

  // ---- el nivel: manda la peor señal ----
  let nivel: NivelDeRiesgo = "bajo";
  for (const m of motivos) if (GRAVEDAD[m.nivel] > GRAVEDAD[nivel]) nivel = m.nivel;

  // Sin historial de crédito (ninguna operación y las fuentes contestaron) no hay señales en contra, pero tampoco prueba de pago.
  const fuentesCaidas = entrada.fuentesSinRespuesta.length > 0;
  const sinHistorialDeCredito = entrada.operaciones.length === 0 && !fuentesCaidas;
  const scoreMaximo = sinHistorialDeCredito && nivel === "bajo" ? e.riesgo.scoreMaximoSinHistorial : null;

  const malComportamientoVigente = motivos.some((m) => m.nivel === "mal_comportamiento" && m.vigente);
  const malComportamientoHistorico = nivel === "mal_comportamiento" && !malComportamientoVigente;
  const conMal = nivel === "mal_comportamiento";
  const contexto = { mora, historial };
  // Quien debe una pensión alimenticia no está al día, aunque lo esté con los bancos (c-0ec2827c, segunda corrida del 2026-12-24).
  const alDia = motivos.some((m) => m.codigo === "pension_alimenticia_sobre_la_tolerancia") ? false : mora.hoyAlDia;
  const atenuantesDelDeteriorado = nivel !== "deteriorado" ? null : [
    { id: "hoy_al_dia" as const, estado: (alDia === null ? "no_medido" : alDia ? "se_cumple" : "no_se_cumple") as EstadoDeUnFactor, valor: alDia },
    ...evaluarAtenuantes(entrada, e, contexto).flatMap((x) => x.id === "endeudamiento_a_la_baja" || x.id === "estabilidad" || x.id === "ingreso_al_alza" ? [{ id: x.id, estado: x.estado, valor: x.valor }] : []),
  ].map((x) => ({ ...x, alcanzaSolo: e.riesgo.evitanNegarElDeteriorado.includes(x.id) }));
  // Un atraso de hasta 30 días no es un problema de pago de hoy, tampoco con la institución (c-0da029c8).
  const deterioran = motivos.filter((m) => m.nivel === "deteriorado").map((m) => m.codigo);
  const anio = new Date(entrada.fechaDeLaConsulta).getUTCFullYear();
  // Los tres casos en que el problema existe y se muestra, pero no alcanza para negar (negocio, 2026-12-24 y 2026-12-29). Un atraso no medido no es estar al día.
  const reglaDeHoy = e.riesgo.problemaDePagoDeHoy;
  const esAjena = mora.soloComoGarante && !reglaDeHoy.cuentaLaMoraComoGarante;
  const porMontoChico = !esAjena && deterioran.includes("mora_vigente") && !reglaDeHoy.cuentaLaMoraDeMontoChico && esMoraDeMontoChico(entrada, mora, e);
  const noAlcanzaParaNegar = (x: string) =>
    (x === "mora_vigente" && (porMontoChico || esAjena)) ||
    (x === "pension_alimenticia_sobre_la_tolerancia" && mora.hoyAlDia === true && (p.deudaUsd ?? Infinity) <= reglaDeHoy.pensionSolaHastaUsd);
  const problemaDePagoDeHoy = atenuantesDelDeteriorado === null ? null : {
    causas: [
      ...deterioran.filter((x): x is ProblemaDePagoDeHoy & typeof x => SON_PROBLEMAS_DE_PAGO.includes(x) && !noAlcanzaParaNegar(x)),
      ...(deterioran.includes("demanda_de_cobro") && demanda.anioMasReciente !== null && anio - demanda.anioMasReciente <= reglaDeHoy.demandaDeCobroHastaAnios ? ["demanda_de_cobro" as const] : []),
      ...((entrada.diasDeMoraConLaInstitucion ?? 0) > e.riesgo.moraVigente.masDeDias ? ["mora_con_la_institucion" as const] : []),
    ],
    loCompensan: atenuantesDelDeteriorado.filter((x) => x.alcanzaSolo && x.estado === "se_cumple").map((x) => x.id),
    porMontoChico,
  };
  const atenuantes = conMal ? evaluarAtenuantes(entrada, e, contexto) : null;
  const agravantes = conMal ? evaluarAgravantes(entrada, e, contexto) : null;
  const permiso = atenuantes ? puedeSubirLaIA(atenuantes, e) : null;
  const ia = permiso ? { permiso, techo: permiso.puede ? techoDeLaIA(e, malComportamientoVigente, mayorCastigoUsd(entrada)) : null } : null;

  return {
    version: RIESGO_VERSION,
    nivel,
    banda: e.riesgo.bandasDelScore[nivel],
    scoreMaximo,
    sinHistorialDeCredito,
    conBuro: entrada.conBuro,
    motivos,
    mora,
    salidaPorLaMora: porLaMora,
    historial,
    atrasosRepetidos: repetidos,
    demandaDeCobro: demanda,
    senales: senalesDeRiesgo(entrada, e, contexto),
    malComportamientoVigente,
    atrasoRegularizado,
    malComportamientoHistorico,
    atenuantes,
    agravantes,
    atenuantesDelDeteriorado,
    problemaDePagoDeHoy,
    ia,
    sinMedir,
  };
}
