// El estándar de la institución como dato (F14; docs/estandar-de-la-institucion.md, secciones 1 y 5).
//
// Sólo formas y listas cerradas: ninguna regla de cálculo vive acá. El estándar son parámetros,
// listas cerradas y tablas, nunca texto libre que lea el modelo (1.1): lo que el modelo lee es el
// resultado, no el estándar entero. Una institución nueva se configura con una plantilla y sus
// cambios (`configurar-estandar.ts`), sin tocar código; `validar-estandar.ts` se niega a cargar un
// valor fuera de rango o una plantilla incompleta.
//
// LO LEE LA CAPACIDAD DE PAGO desde capacidad-v9 (`estandar-vigente.ts` lee la fila vigente y la
// escalera toma sus parámetros con `lectura-de-la-escalera.ts`). El análisis y el perfil del modelo
// no lo leen, ni el veredicto de riesgo (E10) ni la salida base (`salida-base.ts`) están conectados: eso va con la versión mayor del marco.
//
// Las fracciones van como fracción (0,40 es 40%) y los montos en dólares. Las claves van sin tildes
// (son nombres de código) y los valores son códigos de listas cerradas.

// forma-v1 (F14, 2026-11-22). Una clave nueva o una lista cerrada que cambia sube la forma: el
// contenido guardado de una versión anterior se sigue leyendo con la forma con que se guardó.
// Mientras `estandares_de_institucion` (155, aplicada) no tenga ninguna fila, no hay nada guardado con la forma v1,
// y una clave nueva entra sin subirla (el 2026-11-25 entró `deUnaPersonaNaturalMientrasPesaMenos`, y el 2026-12-02
// las dos del peldaño 3a con margen, y el 2026-12-23 la de quien ya paga demasiado y la de la mora del buró: el check de la tabla exige 'estandar-forma-v1').
// Desde la primera fila guardada, cada clave nueva sube la forma.
export const FORMA_DEL_ESTANDAR = "estandar-forma-v1";

export const PLANTILLAS = ["base", "conservadora", "optimista"] as const;
export type NombreDePlantilla = (typeof PLANTILLAS)[number];

export const NIVELES_DE_RIESGO = ["bajo", "con_observaciones", "deteriorado", "mal_comportamiento"] as const;
export type NivelDeRiesgo = (typeof NIVELES_DE_RIESGO)[number];

// Las seis salidas (sección 0). La clave `condicionado` es interna: el nombre de pantalla es «Aprobado con Requisitos» (S5).
export const SALIDAS = ["aprobacion_directa", "aprobar", "cambio_de_condiciones", "condicionado", "revisar", "negar"] as const;
export type Salida = (typeof SALIDAS)[number];

export const VEREDICTOS_DE_CAPACIDAD = ["alcanza", "justo", "extendida", "alcanza_con_cambio", "no_alcanza", "sin_medir"] as const;
export type VeredictoDeCapacidad = (typeof VEREDICTOS_DE_CAPACIDAD)[number];

// Los seis peldaños de la escalera del ingreso, con los nombres de `escalera-del-ingreso.ts`.
export const PELDANOS_ACEPTADOS = [
  "verificado_por_un_tercero",
  "verificado_con_documento",
  "cota_por_credito_otorgado",
  "minimo_certificado",
  "declarado_coherente",
  "declarado_sin_respaldo",
] as const;
export type PeldanoAceptado = (typeof PELDANOS_ACEPTADOS)[number];

export const EVIDENCIAS_DE_LA_CELDA = ["verificado", "inferido", "sin_evidencia"] as const;
export const HISTORIALES_DE_LA_CELDA = ["probado", "corto", "sin_historial"] as const;
export type EvidenciaDeLaCelda = (typeof EVIDENCIAS_DE_LA_CELDA)[number];
export type HistorialDeLaCelda = (typeof HISTORIALES_DE_LA_CELDA)[number];
export type ClaveDeCelda = `${EvidenciaDeLaCelda}/${HistorialDeLaCelda}`;

export const CLAVES_DE_CELDA: ClaveDeCelda[] = EVIDENCIAS_DE_LA_CELDA.flatMap((e) => HISTORIALES_DE_LA_CELDA.map((h) => `${e}/${h}` as ClaveDeCelda));

// Los controles. Los fijos bloquean siempre y no se mueven (1.2); los configurables tienen un efecto que la institución elige.
export const CONTROLES_FIJOS = ["fallecido", "fraude_documental", "delito_de_seguridad_ciudadana", "lista_de_control_con_identificacion"] as const;
export const CONTROLES_CONFIGURABLES = [
  "ofac_sin_identificacion",
  "posible_homonimo_en_demanda_penal",
  "cedula_inconsistente",
  "providencia_de_retencion",
  "providencia_de_certificacion",
  "pep",
  "homonimo_en_lista",
  "lista_de_mal_pagador",
] as const;
export type ControlConfigurable = (typeof CONTROLES_CONFIGURABLES)[number];
export const EFECTOS_DE_UN_CONTROL = ["bloquea", "verificar_identidad", "advertencia", "limita_a_revisar", "informa", "dato_de_comportamiento"] as const;
export type EfectoDeUnControl = (typeof EFECTOS_DE_UN_CONTROL)[number];

// El catálogo de requisitos (4.1, 6): los códigos que usa la matriz Base no se quitan.
export const REQUISITOS_FIJOS = [
  "sustento_de_ingreso",
  // Quien paga más que su sueldo: la institución confirma el ingreso como lo haga siempre. No nombra un documento (negocio, 2026-12-23).
  "confirmacion_del_ingreso",
  "detalle_de_la_deuda_sin_cuota",
  "certificado_de_estar_al_dia",
  "certificado_del_juicio",
  "certificado_de_pension_alimenticia",
  "certificado_laboral_vigente",
  "ruc_activo_y_declaraciones",
  "aclaracion_entre_fuentes",
  "verificacion_de_identidad",
  "debida_diligencia_reforzada",
  "constitucion_de_colateral",
  "actualizacion_de_datos",
] as const;
export const MOMENTOS_DE_UN_REQUISITO = ["antes_de_aprobar", "antes_de_desembolsar"] as const;

// R4 (decisión 13, 2026-11-22): los atenuantes y los agravantes, y su orden de mayor a menor peso. El orden es un dato del
// estándar, no un texto: el modelo los recibe así, cada uno con su estado (medido o no medido).
/** Los que se miran con riesgo deteriorado y un problema de pago de hoy (negocio, 2026-12-24). */
export const ATENUANTES_DEL_DETERIORADO = ["hoy_al_dia", "estabilidad", "endeudamiento_a_la_baja", "ingreso_al_alza"] as const;
export type AtenuanteDelDeteriorado = (typeof ATENUANTES_DEL_DETERIORADO)[number];

export const ATENUANTES = [
  "deuda_al_dia_en_banco_o_biess",
  "deuda_al_dia_en_cooperativa",
  "doce_meses_al_dia_desde_el_ultimo_atraso",
  "atraso_pasado_chico",
  "estabilidad",
  "endeudamiento_a_la_baja",
  "ingreso_al_alza",
  "al_dia_con_una_casa_comercial",
] as const;
export type Atenuante = (typeof ATENUANTES)[number];
export const AGRAVANTES = [
  "reincidencia",
  "atraso_pasado_de_mas_de_90_dias",
  "vencido_de_entonces_sobre_la_tolerancia_de_negar",
  "atraso_en_los_ultimos_6_meses",
  "garante_de_una_operacion_en_atraso",
  "mora_en_mas_de_un_sector",
  "pension_alimenticia_en_mora_dentro_de_la_tolerancia",
  "casa_comercial_en_mora_a_su_corte",
] as const;
export type Agravante = (typeof AGRAVANTES)[number];

export const CALIFICACIONES_DE_BANCOS = ["A1", "A2", "A3", "B1", "B2", "C1", "C2", "D", "E"] as const;

// ---------------------------------------------------------------- las subsecciones

export interface ControlesDelEstandar {
  fijos: string[];
  configurables: Record<ControlConfigurable, EfectoDeUnControl>;
  efectos: Record<EfectoDeUnControl, { salida?: Salida; score?: number; salidaMaxima?: Salida; requisito?: string }>;
  consultaParcial: { salidaMaxima: Salida };
}

export interface MoraDeUnSector {
  /** Hasta cuántos dólares vencidos el tramo es «Aceptar». */
  aceptarHastaUsd: number;
  /** Hasta cuántos dólares vencidos el tramo es «Revisar»; por encima, «Negar». */
  revisarHastaUsd: number;
}

// R2 y R3 (2026-11-18 y 22): lo vencido de las operaciones con más de 30 días, por sector, sin sumar entre sectores.
export interface MoraVigente {
  /** Más de cuántos días de mora cuenta una operación (R2). */
  masDeDias: number;
  /** El atraso de 1 a `masDeDias` días: con observaciones (2.2), no es tramo de R2. */
  atrasoCortoNivel: NivelDeRiesgo;
  sectores: { sbs: MoraDeUnSector; seps: MoraDeUnSector; comercial: MoraDeUnSector };
  /** Más de 90 días con un monto dentro de lo tolerable: nunca queda en Aceptar (decisión 5). */
  masDeNoventaDiasConMontoTolerable: "revisar" | "negar";
  /** Lo que se hace con el tramo Revisar si la capacidad alcanza (decisión 3). */
  tramoRevisarConCapacidadQueAlcanza: Salida;
  /** El garante de una operación en mora baja un tramo (R2). */
  comoGaranteBajaUnTramo: boolean;
  /** Los umbrales en dólares se revisan cada enero (decisión 8): el SBU sube solo y los dólares no. */
  revisionDeLosUmbrales: { cadaAnioEn: "enero"; proximaRevision: string };
  /** Decisión 1: se compara lo vencido de las operaciones con más de `masDeDias` días, no todo el saldo en atraso (vencido, no devenga, demanda y castigo). */
  montoQueSeCompara: "vencido_de_las_operaciones_con_mas_de_dias" | "saldo_en_atraso";
  /** Decisión 2: sin buró de la institución, los bancos van por la letra (B1 a C2 Revisar, D y E Negar); con buró, los dólares. */
  bancosSinBuro: "por_la_letra" | "por_los_dolares";
  /** Decisión 4: manda el peor sector, sin sumar; la mora en varios sectores es un agravante. */
  variosSectores: "manda_el_peor" | "suma_los_montos";
  /** Decisión 6: el retail del proveedor (corte de julio de 2025) es historial (R4) hasta tener buró, no mora de hoy. */
  retailDelProveedor: "historial" | "mora_de_hoy";
}

// R4 (2026-11-22): el historial de mal comportamiento y cómo pierde peso.
export interface HistorialDelEstandar {
  /** Decisión 11: los meses desde el último mes con mora que separan las cuatro filas de la tabla de decaimiento (6, 12 y 24; la conservadora, el doble). */
  decaimientoEnMeses: [number, number, number];
  superado: {
    /** Decisión 10: «superado» es hoy al día en todo y con una deuda formal (SBS o SEPS) al día de este saldo o más. */
    deudaFormalAlDiaDesdeUsd: number;
    /** Con buró, además, meses seguidos sin mora de más de `masDeDias` desde el evento. */
    mesesSinMoraConBuro: number;
  };
  /** Decisión 12: superado, la demanda de cobro baja un tramo de R1, salvo reincidencia. */
  demandaDeCobroSuperadoBajaUnTramo: boolean;
  /** Un atraso de más de este número de días empieza una fila más arriba de la tabla (pesa como uno más reciente). */
  atrasoLargoDesdeDias: number;
  /** Con esta cantidad de meses o más con atrasos de más de `masDeDias` días dentro de la ventana, el riesgo no baja de Con observaciones aunque hoy esté al día (negocio, 2026-12-24). */
  atrasosRepetidos: {
    mesesConAtraso: number;
    enLosUltimosMeses: number;
    /** Con esta cantidad de meses o más en la misma ventana, y un atraso de más de estos días, es mal comportamiento (negocio, 2026-12-29). Sólo cuentan los meses serios. */
    malComportamiento: {
      mesesConAtraso: number;
      masDeDias: number;
      /** Fuera de los bancos y las cooperativas, un mes cuenta sólo con esto o más de deuda castigada: así llega la de un banco vendida a una empresa de cobranza. */
      castigoComercialDesdeUsd: number;
    };
  };
}

export interface RiesgoDelEstandar {
  /**
   * Un atraso ya regularizado, con la persona hoy al día (negocio, 2026-12-29): «revisar», no niega y no pasa de Revisar si antes negaba; «negar», pesa
   * como si fuera de hoy. Lo que estuvo castigado o en demanda no entra acá y sigue negando.
   */
  atrasoRegularizado: "revisar" | "negar";
  bandasDelScore: Record<NivelDeRiesgo, [number, number]>;
  scoreMaximoSinHistorial: number;
  senales: {
    /** Cada letra en el nivel que aporta (sin buró manda la letra, decisión 2). */
    calificacionEnBancos: Record<Exclude<NivelDeRiesgo, "bajo">, string[]>;
    /** IESS y BIESS en el sector SBS, por días mientras el perfil no traiga lo vencido (decisión 7). */
    diasDeMoraIessBiess: { con_observaciones: [number, number]; deteriorado: [number, number]; malComportamientoDesde: number };
    retailAlCorte: { deterioradoDesdeDias: number; malComportamientoDesdeDias: number; valorVencidoMinimoUsd: number };
    operacionCastigadaOEnCobroJudicial: NivelDeRiesgo;
    listaDeMalPagador: NivelDeRiesgo;
    comoGaranteBajaUnNivel: boolean;
    /** R6 (2026-11-18): hasta la tolerancia, agravante menor; por encima, Revisar. Ni deteriorado ni mal comportamiento directo. */
    pensionAlimenticiaEnMora: { toleranciaUsd: number; porEncima: Salida };
    multasDeTransito: { conObservacionesDesdeSalariosBasicos: number };
    impedimentoParaCargosPublicos: NivelDeRiesgo;
  };
  moraVigente: MoraVigente;
  historial: HistorialDelEstandar;
  /** Con riesgo deteriorado y un problema de pago de hoy que nada compensa, la salida que habría sido Revisar. `demandaDeCobroHastaAnios`: hasta cuándo una demanda es de hoy. */
  problemaDePagoDeHoy: {
    sinAtenuante: Salida;
    demandaDeCobroHastaAnios: number;
    /** Con todos sus créditos al día, una pensión alimenticia impaga de hasta este monto no hace negar: queda en Revisar. */
    pensionSolaHastaUsd: number;
    /** Si la mora de una deuda ajena que garantiza alcanza, por sí sola, para negar. */
    cuentaLaMoraComoGarante: boolean;
    /** Si una mora de hoy por un monto chico (hasta `revisarHastaUsd` de su sector, `esMoraDeMontoChico()`) alcanza, por sí sola, para negar. */
    cuentaLaMoraDeMontoChico: boolean;
  };
  /** Los que compensan un problema de pago de hoy. Los demás se muestran, pero no alcanzan solos. */
  evitanNegarElDeteriorado: AtenuanteDelDeteriorado[];
}

export interface MalComportamientoDelEstandar {
  demandaDeCobro: {
    ventanaAnios: number;
    pesaMenosHastaAnios: number;
    nivelMientrasPesaMenos: NivelDeRiesgo;
    cuentaSiDemanda: string[];
    /**
     * Lo que pesa la demanda de una persona natural dentro de `ventanaAnios`. Con los años pierde peso, como la de una entidad pero con
     * niveles más suaves (negocio, 2026-11-25): pasa a `deUnaPersonaNaturalMientrasPesaMenos` y, después de `pesaMenosHastaAnios`, sólo se menciona.
     */
    deUnaPersonaNatural: NivelDeRiesgo;
    /** Entre `ventanaAnios` y `pesaMenosHastaAnios`. «bajo» es que no mueve el nivel y sólo se menciona. Nunca más que `nivelMientrasPesaMenos`. */
    deUnaPersonaNaturalMientrasPesaMenos: NivelDeRiesgo;
    reiteradas: { cantidad: number; enAnios: number };
  };
  atenuantes: {
    hoyAlDia: { calificacionAdmitida: string[]; diasDeMoraAdmitidos: number };
    endeudamientoALaBaja: { bajaMinima: number; enMeses: number; sinBuro: "no_medido" };
    estabilidad: { mesesMinimos: number };
    /**
     * R4: el ingreso reportado al IESS sube más que el Salario Básico Unificado del año (el alza se mide contra la del SBU, no contra un 5% fijo), y además el
     * de hoy supera al del mismo mes de hace un año en más de `subaMinimaEnUnAnio` (negocio, 2026-12-26).
     */
    ingresoAlAlza: { compara: "ultimos_6_meses_contra_los_6_anteriores"; descontandoLaVariacionDelSbu: true; subaMinimaEnUnAnio: number };
    /** Decisión 13: una deuda vigente al día con este saldo o más pesa como atenuante en un banco o el BIESS. */
    deudaVigenteAlDia: { desdeUsd: number };
    /** El tercer atenuante: meses al día desde el último atraso (con buró; sin él, no medido). */
    mesesAlDiaDesdeElUltimoAtraso: { mesesMinimos: number; sinBuro: "no_medido" };
  };
  /** Decisión 13: de mayor a menor peso. Tiene que ser una permutación de la lista completa. */
  atenuantesEnOrden: Atenuante[];
  agravantesEnOrden: Agravante[];
  /** Decisión 14: para que la IA suba hace falta un atenuante de los primeros N (3). Con 0 no hace falta ninguno (la opción b: cualquiera alcanza, sin mínimo). */
  paraSubirHaceFaltaUnoDeLosPrimeros: number;
  /** Decisión 9: con mora de hoy (tramo Negar) la IA sube como mucho hasta acá, nunca a Aprobar. */
  conMoraDeHoyLaIAPuedeSubirHasta: "revisar" | "aprobar";
  /** Con un castigo de este monto o más, de hoy o de los 24 meses del reporte de Equifax, la IA sube como mucho a Revisar (negocio, 2026-12-29). */
  castigoDejaLaIAEnRevisarDesdeUsd: number;
  /** Decidido: no hay número mínimo de atenuantes. No es un parámetro que una plantilla cambie. */
  minimoDeAtenuantes: 0;
  salidasQueLaIAPuedeRecomendar: Salida[];
  bandaDelScoreSiLaIASube: [number, number];
}

export interface IngresoDelEstandar {
  aceptadoPorPeldano: Record<PeldanoAceptado, number>;
  declaradoCoherenteHastaVeces: number;
  /** c de la cota por cuotas (I5, provisional en 0,75). */
  cargaParaLaCotaPorCuotas: number;
  /**
   * El peldaño 3a con margen (negocio, 2026-12-01, V15): quien está al día prueba un ingreso de lo que paga por (1 + margen),
   * dividido por la carga máxima, y ese ingreso crea espacio. Fracción: Conservadora 0,10, Base 0,20, Optimista 0,30.
   */
  margenSobreLoQuePagaAlDia: number;
  /**
   * Hasta cuántas veces lo verificado (peldaños 1 y 2) puede pagar al día alguien para que el margen de arriba cree espacio sin más
   * (negocio, 2026-12-23). Quien paga más de eso ya paga demasiado: lo que paga evita que se lo niegue, pero deuda nueva sólo con la
   * institución confirmando ese ingreso, sin exigir un documento. Con 1: cuando sus cuotas superan todo su sueldo. La lee `capacidadVigente()` (capacidad-v10).
   */
  margenSinSustentoHastaVecesLoVerificado: number;
  /**
   * Con un ingreso que sólo prueba lo que paga al día, Aprobar pasa a Aprobado con Requisitos si la deuda subió en 12 meses al menos esta
   * fracción y estos dólares, o si Equifax da un sobreendeudamiento alto (negocio, 2026-12-24). Sin reporte de Equifax no se mide.
   */
  confirmarSiLaDeudaCrece: { subaMinima: number; subaMinimaUsd: number; conSobreendeudamientoAlto: boolean };
  /**
   * Sin buró de la institución, si la cuota de bancos estimada sobre el saldo cuenta como pagada en el 3a con margen cuando
   * Proveedor_Info_1 no muestra atraso (negocio, 2026-12-01, V16): sí en la Base y la Optimista, con aviso; no en la Conservadora.
   */
  cuotaEstimadaDeBancosCuentaComoPagada: boolean;
  /**
   * Lo que se acepta del adicional estimado del dependiente con RUC activo, dentro del peldaño 4 compuesto (el sueldo cuenta entero).
   * De 0 a 1, sin y con buró. Decidido el 2026-11-29: Conservadora 0,5, Base 0,75, Optimista 1 (propuesta del adicional, 9.3 y 9.4).
   */
  aceptadoDelAdicionalDelDependiente: number;
}

export interface TramoDeFactor {
  /** null: sin tope (el último tramo). */
  hastaSaldoPorOperacion: number | null;
  factor: number;
}

export interface CapacidadDelEstandar {
  /** La carga máxima de siempre (negocio, 2026-10-17): el piso de la carga por riesgo. La que lee la escalera de hoy. */
  cargaMaxima: number;
  margenJusto: number;
  /** Fijo en CrediScope: el aporte personal del régimen general del IESS. */
  aportePersonalIess: number;
  /** La previa de la recomendación (4.1): sólo con evidencia verificada. La que lee la escalera de hoy. */
  cargaExtendida: { habilitada: boolean; hasta: number; exigeRiesgo: NivelDeRiesgo; exigeHistorial: HistorialDeLaCelda; exigeEvidencia: EvidenciaDeLaCelda };
  /**
   * C2 (negocio, 2026-11-18): la carga máxima va del 40 al 60% según el riesgo (más riesgo, menos capacidad). «mal_comportamiento» no tiene carga: la base es Negar. Los porcentajes por nivel los aceptó el
   * negocio el 2026-11-23 (Base 60/50/40, Conservadora 50/45/35, Optimista 60/55/45) y los puso a regir con marco-v37 el 2026-12-24, sobre el
   * ingreso neto: los gastos del hogar no los trae ninguna fuente. La lee la salida base; sin un nivel de riesgo rige `cargaMaxima`.
   */
  cargaMaximaPorRiesgo: { baseDeLaCarga: "ingreso_neto"; porNivel: Record<Exclude<NivelDeRiesgo, "mal_comportamiento">, number> };
  /** C1 (2026-11-18): la cuota de una deuda sin cuota se estima por tramo de saldo; el hipotecario sin plazo, con un factor propio. */
  /**
   * `fraccionParaLaAprobacionDirecta` es el factor de la prueba de estrés de la Aprobación Directa (4.4, criterio 6): la capacidad sigue alcanzando si
   * cada deuda sin cuota que no es hipotecaria se estima con él. Es el tramo más alto de C1 (6,5%; negocio, 2026-11-23): nunca puede ser menor que
   * un factor de los tramos, o no sería un estrés. El hipotecario sin plazo usa su propio factor.
   * `parteQueSeCuentaAlProbar` es cuánto de lo estimado se sigue contando para que alguien suba desde Negar o Revisar porque su salida depende
   * de esa estimación (negocio, 2026-12-26: la cuarta parte). Con 0, la deuda se prueba como si no existiera.
   */
  cuotaEstimadaDeDeudaSinCuota: { tramosDeSaldo: TramoDeFactor[]; hipotecarioSinPlazo: number; fraccionParaLaAprobacionDirecta: number; parteQueSeCuentaAlProbar: number };
  creditoDeReferencia: { monto: number; plazoMeses: number };
  /** Historial probado (3.2): deuda vigente al día desde este monto, o dos o más operaciones vigentes al día. */
  historialProbado: { deudaAlDiaDesdeUsd: number; operacionesAlDiaDesde: number };
}

export interface CeldaDelEstandar {
  salidaMaxima: Salida;
  montoMaximoEnIngresos?: number;
  plazoMaximoMeses?: number;
  montoMaximo?: number;
  /** Hasta cuánto se presta sin colateral. Sin la clave, la celda no pone ese límite (el producto ya trae el colateral). */
  montoMaximoSinColateral?: number;
  /** Con historial probado e inferido: la cuota nueva no pasa de la mayor cuota que ya paga al día (reemplazo de cuota). */
  cuotaMaxima?: "la_mayor_cuota_pagada_al_dia";
}

export interface AprobacionDirectaDelEstandar {
  /** C3 (2026-11-18): sin buró está permitida y la activa cada institución según su apetito al riesgo. */
  habilitada: boolean;
  exigeControles: "limpio";
  exigeConsulta: "completa";
  diasMaximosDeLaConsulta: number;
  exigeRiesgo: NivelDeRiesgo;
  aniosSinDemandaDeCobro: number;
  exigeCapacidad: VeredictoDeCapacidad;
  exigePeldano: PeldanoAceptado;
  /** Los historiales con los que se otorga; la optimista la abre también en el corto. */
  historialesAdmitidos: HistorialDeLaCelda[];
  mesesMinimosDeEstabilidad: number;
  montoMaximo: number;
  montoMaximoEnIngresos: number;
  plazoMaximoMeses: number;
  scoreMinimo: number;
}

export interface MargenDeLaIA {
  escalonesHaciaArriba: number;
  escalonesHaciaAbajo: number;
  /** Fijo: la Aprobación Directa sólo la otorga el código (S1). */
  puedeOtorgarLaAprobacionDirecta: false;
  puedeQuitarLaAprobacionDirecta: boolean;
  puedeSubirDesdeCambioDeCondiciones: boolean;
  exigeMotivoConUnHecho: true;
}

export interface RequisitoDelCatalogo {
  momento: (typeof MOMENTOS_DE_UN_REQUISITO)[number];
  llevaIngresoNecesario?: boolean;
}

// C4 (2026-11-18): el garante y el colateral son requisitos de cada institución, no del estándar de CrediScope.
export interface ProductoDelCatalogo {
  nombre: string;
  montoMinimo: number;
  montoMaximo: number;
  plazoMinimoMeses: number;
  plazoMaximoMeses: number;
  tasaNominalMinimaPorcentaje: number;
  tasaNominalMaximaPorcentaje: number;
  desgravamenAnualPorcentaje: number;
  pideGarante: boolean;
  /** `lo_pide_segun_la_celda`: el límite sin colateral es el de cada celda (`montoMaximoSinColateral`); `no_lo_pide` lo apaga. */
  colateral: "no_lo_pide" | "lo_pide_siempre" | "lo_pide_segun_la_celda";
}

export interface EstandarDeLaInstitucion {
  forma: typeof FORMA_DEL_ESTANDAR;
  plantilla: NombreDePlantilla;
  /** Sin buró de la institución se diseña primero; con él cambian las señales, no la forma (2.5). */
  conBuroDeLaInstitucion: boolean;
  controles: ControlesDelEstandar;
  riesgo: RiesgoDelEstandar;
  malComportamiento: MalComportamientoDelEstandar;
  ingreso: IngresoDelEstandar;
  capacidad: CapacidadDelEstandar;
  celdas: Record<ClaveDeCelda, CeldaDelEstandar>;
  /** Lo que se hace con un monto por encima del límite sin colateral de la celda (3.3). Lo elige cada institución. */
  siSeSuperaElMontoSinColateral: "cambio_de_condiciones" | "condicionado";
  matriz: Record<NivelDeRiesgo, Record<VeredictoDeCapacidad, Salida>>;
  aprobacionDirecta: AprobacionDirectaDelEstandar;
  margenDeLaIA: MargenDeLaIA;
  requisitos: Record<string, RequisitoDelCatalogo>;
  /** El catálogo de productos: una institución tiene al menos uno. */
  productos: Record<string, ProductoDelCatalogo>;
}

// Lo que se guarda por versión (1.1): una fila por versión, la vigente es una sola y las anteriores no se tocan.
export interface FilaDelEstandar {
  version: string;
  plantilla: NombreDePlantilla;
  contenido: EstandarDeLaInstitucion;
  huella: string;
  vigenteDesde: string;
  pedidoPor: string;
  aplicadoPor: string;
}
