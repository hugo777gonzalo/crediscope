// Tipos compartidos por las Edge Functions de CrediScope.
//
// Confirmado contra producción (2026-09) vía 2 HAR capturados de la
// interfaz web de Proveedor_Info_1 (uno de una persona "limpia", otro con
// historial real: demandas, mora bancaria, etc.): TODOS los recursos de
// datos comparten el mismo sobre de respuesta ->
// { estado: { codigo, mensaje }, <campoArray>: [...] }.
// `estado.codigo !== "OK"` (o un HTTP != 200) es la señal de "sin datos",
// ver isEstadoOk() en proveedor-info-1-client.ts.
//
// Diseño: el score NO lo calcula una fórmula determinística. Un LLM
// (llm-scoring.ts) recibe el StandardClientProfile (ver process.ts) y
// el marco interpretativo (ver marco-interpretativo.ts) y devuelve un
// score aproximado + pros/contras + razonamiento. Lo único
// determinístico son los "controles de bloqueo" (controles-bloqueo.ts):
// hechos binarios objetivos (persona fallecida, coincidencia en listas
// de control/OFAC/PEP/lista negra) que NO deben quedar a criterio
// aproximado del LLM — ver ResultadoControlBloqueo.
//
// BIESS: descartado — no corresponde a ningún dato real de Proveedor_Info_1
// (confirmado por el usuario, no es un endpoint que exista).

// "deshabilitado" = la fuente no se consultó porque un admin la
// desactivó en proveedor_info_1_resource_config (ver runtime-config.ts) — a
// propósito distinto de "faltante" (Proveedor_Info_1 no tenía datos) o "error"
// (falló la consulta), para no confundir una decisión operativa con una
// falla real de la fuente.
export type EstadoFuente = "ok" | "faltante" | "error" | "deshabilitado";

export interface ResultadoFuente<T> {
  status: EstadoFuente;
  data: T | null;
  errorMessage?: string;
  // Cuánto tardó la fuente (desde el 2026-10-09; los crudos anteriores no
  // lo traen) y si se cortó por el plazo en vez de contestar.
  duracionMs?: number;
  tiempoAgotado?: boolean;
  // De dónde salió el contenido cuando no lo contestó la fuente misma: hoy sólo la base interna
  // reconstruida con el historial mecanizado (aportes-del-mecanizado.ts).
  origen?: string;
}

// El estado de cada fuente consultada, una entrada por fuente.
export type EstadoPorFuente = Record<string, EstadoFuente>;

// ---------- pn_inf_basica (bloque "general") ----------
// Confirmado contra producción (2026-09).
export interface RawGeneral {
  estado: { codigo: string; mensaje: string };
  personaNatural: {
    identificacion: string;
    nombre: string;
    tipoIdentificacion?: { idTipoIdentificacion: number; descripcion: string };
    fechaNacimiento?: string; // "YYYY-MM-DD"
    fechaDefuncion?: string | null; // presente => persona fallecida, señal crítica (ver controles-bloqueo.ts)
    informacionAdicional?: string | null; // ej. "CIUDADANO." o menciones de fallecimiento
    genero?: { idGenero: number; descripcion: string };
    [key: string]: unknown;
  };
  nacionalidades?: Array<{ pais?: { nombre: string; codigoIso3: string } }>;
  profesiones?: Array<{ profesion?: { descripcion: string } }>;
  estadoCivil?: { estadoCivil?: { descripcion: string } };
  personaNaturalConyuge?: { personaConyuge?: { identificacion: string | null; nombre: string } };
  nivelEducacion?: { nivelEducacion?: { descripcion: string; nivel: number } };
  [key: string]: unknown;
}

// ---------- Sobre genérico confirmado para el resto de recursos ----------

export interface ProveedorInfo1Envelope {
  estado: { codigo: string; mensaje: string | null };
  // El nombre del campo array/objeto varía por recurso (personaVehiculo,
  // afiliacionIess, demandas, direcciones, datosSuper...) — se accede
  // dinámicamente en process.ts.
  [campo: string]: unknown;
}

// Una entrada por fuente consultada: nombre corto -> resultado de esa
// llamada a Proveedor_Info_1. Plana, sin la capa intermedia de los nueve
// bloques que existió hasta la migración 078.
//
// El nombre corto de cada fuente es único entre las 52 y por eso la
// tabla puede ser plana: es la misma clave que usa
// proveedor_info_1_resource_config.recurso, así que lo que se lee acá y lo que
// se apaga desde la pantalla de configuración se llaman igual.
//
// `general` se declara aparte porque es la única con forma rica ya
// tipada (RawGeneral); el resto comparte el sobre genérico.
export type RespuestaProveedorInfo1 = {
  general: ResultadoFuente<RawGeneral>;
} & Record<string, ResultadoFuente<ProveedorInfo1Envelope> | ResultadoFuente<RawGeneral>>;

// ---------- Controles de bloqueo (determinísticos, no delegados al LLM) ----------

export type CodigoControlBloqueo =
  | "fallecido"
  | "cedula_inconsistente"
  | "lista_control"
  | "lista_negra"
  | "listas_control_interno"
  | "pep"
  | "homonimo_en_lista_control"
  // Un registro de OFAC que puede ser de la persona, sin confirmar (estructura-v38, ofac.ts): pide verificar la identidad, no
  // bloquea. El de otra persona con un nombre parecido sale como homonimo_en_lista_control.
  | "posible_coincidencia_ofac"
  | "delito_seguridad_ciudadana"
  // Una demanda por un delito de seguridad en la que el demandado no es la
  // persona (estructura-v20, delitos-seguridad.ts): se avisa, no bloquea.
  | "posible_homonimo_en_demanda_penal"
  // Una providencia de certificación (un pedido de información) no bloquea
  // (E12, R5): avisa y topa la salida en Revisar (providencias.ts).
  | "providencia_certificacion";

export interface HallazgoControlBloqueo {
  code: CodigoControlBloqueo;
  message: string;
  // true => este hallazgo por sí solo fuerza bloqueado=true. false => es
  // informativo (ej. PEP, cédula inconsistente): se muestra en el
  // análisis pero NO fuerza el score a 1 ni se debe tratar como negativo.
  bloqueante: boolean;
  // Una advertencia que no bloquea pero limita lo más que puede recomendarse.
  salidaMaxima?: "revisar";
  // Un bloqueo mantenido de una consulta anterior (bloqueo-de-lista-negra.ts): la fecha en que se vio de verdad.
  vistoEl?: string;
}

export interface ResultadoControlBloqueo {
  bloqueado: boolean; // true => score se fuerza a 1 sin importar el criterio del LLM
  hallazgos: HallazgoControlBloqueo[];
  // Sin bloqueo, lo más que puede recomendarse ("aprobar" pasa a "revisar").
  // Opcional: los controles guardados antes de E12 no lo traen.
  salidaMaxima?: "revisar" | null;
}

// ---------- Estructura estandarizada (procesada/calculada) ----------
// Reemplaza arrays crudos por campos YA calculados (conteos, sumas,
// booleanos, "el más reciente") para que el
// LLM reciba mucho menos texto por persona. Ver docs/estructura-estandarizada.md
// y process.ts (que la construye) — validada con 25 clientes reales antes
// de conectarla al scoring (con una copia en Node que se borró el
// 2026-10-13: ver el encabezado de process.ts).
//
// Convención de null vs 0: los conteos/sumas son 0 (no null) cuando el
// eje SÍ se consultó pero no hay registros — null se reserva para "no se
// pudo calcular" (ej. MAX de un array vacío, o el eje vino faltante/error
// — ver metaConsulta).
//
// Grupos según Cambios_Reagrupacion (usuario, v1): "comportamientoInterno"
// es un grupo nuevo que separa el scoring propio de Proveedor_Info_1
// (personasIncumplimientos) de comportamientoBancario, por su peso.

import type { AnalisisFuentesIngreso } from "./fuentes-ingreso.ts";
import type { QuienDemanda } from "./demandas.ts";

export interface StandardClientProfile {
  cedula: string;
  consultadoEn: string; // ISO timestamp

  identidad: {
    nombreCompleto: string | null;
    edad: number | null;
    genero: string | null;
    estadoCivil: string | null;
    nivelEducacion: string | null;
    profesiones: string[];
    fallecido: boolean;
    tieneConyuge: boolean;
    cantonNacimiento: string | null;
    provinciaNacimiento: string | null;
    paisOrigen: string | null;
    paisOrigenIso3: string | null;
    paisOrigenIso: number | null;
    esExtranjero: boolean | null;
    añosCasado: number | null; // null si no hay cónyuge ACTUAL (evita usar fechaMatrimonio de un matrimonio ya disuelto)
    edadConyuge: number | null;
    // Del registro de títulos (SENESCYT vía pn_titulos). Hasta marco-v20
    // el nivel de educación venía solo de la ficha general; esto lo
    // respalda con el título concreto y la institución que lo emitió --
    // o lo contradice, que es igual de informativo.
    titulosRegistrados: number;
    tituloMasAlto: string | null;
    nivelMaximoSegunTitulos: string | null;
    institucionTituloMasAlto: string | null;
  };

  contacto: {
    numeroDirecciones: number;
    numeroTelefonos: number;
    numeroCorreos: number;
    direccionActualizada12M: boolean;
    telefonoActualizado12M: boolean;
    correoActualizado12M: boolean;
  };

  familia: {
    numeroHijos: number;
    tieneHijoMenorEdad: boolean;
    padresFallecidos: number;
    tieneHijos: boolean;
  };

  laboral: {
    // TODOS los empleos vigentes al último corte del IESS, no uno solo:
    // el 33% de la cartera tiene más de uno y nombrarlos de a uno
    // escondía al segundo empleador -- que es justo donde aparece el
    // empleo familiar. Vacía = sin registro confiable de los últimos 3
    // meses, que no es lo mismo que no trabajar.
    empleosActuales: Array<{ empleador: string | null; cargo: string | null; salarioAprox: number | null }>;
    // ¿El empleador lleva alguno de los apellidos del cliente? Señal de
    // empleo en negocio familiar: no es riesgo por sí sola, pero cambia
    // cuánto vale el ingreso reportado como evidencia. null = no hay
    // empleo actual o falta el nombre. Ver la nota en process.ts sobre
    // falsos positivos con apellidos frecuentes en razones sociales.
    empleadorConApellidoDelCliente: boolean | null;
    // El patrono registrado ES el propio cliente: trabajo por cuenta
    // propia formalizado, no empleo familiar. Se separa porque sin esta
    // distinción los dos casos se confunden (2 de 7 positivos en la
    // muestra real eran esto).
    clienteEsSuPropioEmpleador: boolean | null;
    // Empleadores con evidencia de actividad en algún momento de los
    // últimos 24 meses (fecSal, o si viene vacío, el último snapshot
    // (anio,mes) confirmado — NO se asume "activo hoy" solo porque
    // Proveedor_Info_1 nunca registró una salida, ver antiguedadEmpleoActualMeses).
    numeroEmpleadoresUltimos24Meses: number;
    ingresoPromedioUltimos6Meses: number | null;
    esEmpleadorOAdministrador: boolean;
    tieneRucActivo: boolean;
    tieneEstablecimientoActivo: boolean;
    esIndependiente: boolean;
    numeroEmpleadosRegistrados: number;
    tipoEmpleador: string | null;
    obligacionesPatronalesEnMora: boolean | null; // null si no aplica (no es empleador)
    // Desde estructura-v16, empleadores distintos (por RUC) entre el
    // historial (pn_trabajo_historicos), el mecanizado y los aportes del IESS.
    historialEmpleosRegistrados: number;
    // El techo de lo que esta persona ganó alguna vez: el máximo entre el
    // historial, el mecanizado y los aportes. Complementa el ingreso
    // reportado al IESS: los dos juntos acotan el ingreso real mucho mejor
    // que cualquiera solo.
    salarioMasAltoRegistrado: number | null;
    // El cargo del empleo actual; null sin empleo actual.
    cargoVigente: string | null;
    // De pn_trabajo_historicos, que trae QUIÉN es el empleador, y sólo si
    // ese registro es del empleador de un empleo actual (mismo RUC); si no,
    // null. ACTIVA, INDEFINIDA, DISOLUCION... Un empleador que no está activo
    // es un riesgo de continuidad del ingreso, no del cliente.
    empleadorVigenteSituacionLegal: string | null;
    empleadorVigenteTipoCompania: string | null;
    empleadorVigenteAntiguedadAnios: number | null;
    // Empleadores que son empresa; mismo criterio, null si el historial no
    // trae al empleador de un empleo actual.
    empleadoresJuridicos: number | null;
    // Fechas crudas del registro RUC (contribuyente) — del registro
    // activo si existe, si no del primero disponible. Para auditar
    // tieneRucActivo/tieneEstablecimientoActivo contra el SRI sin tener
    // que ir a la data cruda de Proveedor_Info_1 cada vez.
    fechaInicioActividadesRuc: string | null; // YYYY-MM-DD
    fechaCeseActividadesRuc: string | null; // más reciente entre cancelación y suspensión definitiva
    fechaReinicioActividadesRuc: string | null;
    // El estado del RUC (tieneRucActivo, a nivel de contribuyente) es
    // DISTINTO del estado de cada establecimiento — una persona puede
    // tener el RUC activo con un establecimiento abierto y otro
    // cerrado. Fuente: establecimientoActEconomica (por eso son campos
    // aparte, no reemplazan a tieneEstablecimientoActivo que sigue
    // siendo a nivel de RUC — ver process.ts).
    numeroEstablecimientosActivos: number;
    numeroEstablecimientosInactivos: number;
    tieneEstablecimientosRegistrados: boolean;
    // Estado y antigüedad de la actividad económica — Proveedor_Info_1/SRI solo
    // guardan la fecha del cese y del reinicio MÁS RECIENTES, no un
    // historial completo de ciclos, así que "años desde el inicio" solo
    // alcanza cuando nunca hubo cese. Ver los 5 casos documentados en
    // process.ts (caso real confirmado: cédula c-ba4c16f0 — reinicio
    // 2014 anterior al cese 2018, o sea inactiva hace ~8 años pese a
    // que el inicio fue en 2009).
    estadoActividadEconomica:
      | "sin_ruc"
      | "activa_sin_interrupciones"
      | "activa_reactivada"
      | "inactiva_nunca_reactivada"
      | "inactiva_tras_reactivacion"
      | null;
    antiguedadUltimaEtapaActivaMeses: number | null; // de la racha activa actual (si activa) o de la última antes de cesar (si inactiva)
    mesesInactivoActividadEconomica: number | null; // null si está activa
    // Tipo del cese más reciente del RUC (null si nunca hubo cese) —
    // SRI distingue "cancelación" (puede ser un trámite ordinario) de
    // "suspensión definitiva" (case real: cédula c-18fa16ee, fecha de
    // suspensión definitiva = fecha de cancelación, con
    // observ_solicitud_suspension="CESE DE ACTIVIDADES"). Informativo,
    // no cambia estadoActividadEconomica ni el score por sí solo.
    tipoUltimoCeseRuc: "cancelacion" | "suspension_definitiva" | "suspension_temporal" | null;
    // El SRI lo dio de baja de oficio, por depuración (estructura-v18, ruc.ts;
    // en v17 se llamaba rucDepuradoEnRelacionDeDependencia y exigía esa
    // actividad). null: sin RUC.
    rucDepuradoPorElSri?: boolean | null;
    // «Obligado a llevar contabilidad» del mismo registro RUC que las
    // fechas (desde estructura-v15; ruc.ts lo lee: «SI»/«S» y «NO»/«N»).
    // null = sin RUC o un valor que no se reconoce. Lo lee el nivel 1 del
    // predictor de ingresos (variables-de-ingreso.ts, sri_obligado).
    obligadoALlevarContabilidadRuc: boolean | null;
    // Antigüedad laboral — fuente tiess (fecIng/fecSal), independiente
    // de empleoActual (fuente trabajoHistoricosMecanizado, puede diferir
    // levemente en el nombre del empleador). Solo se reporta si hay al
    // menos 3 snapshots mensuales confirmados para ese empleo Y el
    // último snapshot es reciente (≤3 meses) — fecSal vacío en tiess
    // NO significa "sigue activo hoy", solo "Proveedor_Info_1 nunca registró
    // una salida" (caso real: cédula c-18fa16ee, único empleo con
    // último snapshot en 2021-11 y fecSal vacío — sin este chequeo daba
    // "6 años 5 meses de antigüedad actual" para un empleo sin
    // evidencia real desde hace ~4 años).
    antiguedadEmpleoActualMeses: number | null;
    // Empleo más largo registrado históricamente (incluye el actual si
    // es el más largo) — señal de estabilidad aparte de la antigüedad
    // actual: alguien con un empleo corto hoy pero años de tenencias
    // largas es más estable que alguien que salta de trabajo en trabajo.
    // Cuando fecSal viene vacío, la duración se cuenta hasta el ÚLTIMO
    // snapshot confirmado de ese empleo, no hasta hoy (mismo caso real
    // de arriba — evita inflar la duración de un empleo abandonado que
    // nunca se cerró formalmente en el dato).
    duracionEmpleoMasLargoMeses: number | null;
    // Desde estructura-v30: los campos que la fuente que los alimenta no contestó van null y acá, con
    // lo que escribía la v29 (campos-sin-dato.ts).
    camposSinDato?: Record<string, unknown>;
  };

  tributario: {
    // La renta y el ISD son null, y van en camposSinDato, si la fuente falló (estructura-v35).
    pagaISD: boolean | null;
    montoMaximoISD: number | null;
    fechaMasRecienteISD: number | null; // periodoFiscal (año)
    generaImpuestoRenta: boolean | null;
    montoMaximoImpuestoRenta: number | null;
    fechaMasRecienteImpuestoRenta: number | null;
    esAfiliadoUnipersonal: boolean; // false si nunca tuvo RUC (no "no se sabe")
    camposSinDato?: Record<string, unknown>;
  };

  seguridadSocial: {
    // null si el recurso pn_afiliacion_iess no trajo datos (Proveedor_Info_1 no
    // pudo consultarlo para esta persona) — DISTINTO de false (se
    // consultó bien y el estado real es "no afiliado"/inactivo). Hueco
    // de dato frecuente: 32 de 40 clientes de la muestra de auditoría
    // traen este recurso "faltante" pese a tener empleo real confirmado
    // por otras fuentes (tiess/mecanizado) — ver process.ts.
    afiliadoIessActivo: boolean | null;
    esPensionista: boolean;
    esJubilado: boolean;
    estadoAfiliacionIess: string | null;
    // Cobertura de salud, de pn_afiliacion_salud. Responde por las tres
    // entidades a la vez (IESS, ISSFA, ISSPOL) diciendo cuál registra
    // cobertura. Es una corroboración independiente del empleo formal:
    // "seguro general tiempo completo" no lo tiene alguien sin relación
    // de dependencia vigente.
    tieneCoberturaSalud: boolean | null;
    entidadesSaludConCobertura: string[];
    tipoSeguroSalud: string | null;
    // Regímenes especiales. No son mejores ni peores: son OTRA fuente de
    // ingreso, con su propia estabilidad y sus propios plazos. Desde
    // estructura-v9, sólo el titular (militar o policía en servicio activo
    // o pasivo): los familiares cubiertos no cuentan.
    afiliadoSeguridadPolicial: boolean;
    afiliadoSeguridadMilitar: boolean;
    // "militar en servicio activo", "militar en servicio pasivo
    // (retirado)", "beneficiario de montepío militar", o lo mismo de la
    // policía. null si no es ninguna. Desde estructura-v9.
    servicioMilitarOPolicial?: string | null;
  };

  patrimonio: {
    numeroVehiculos: number;
    valorAvaluoVehiculos: number;
    numeroInmuebles: number;
    numeroInversiones: number;
    tieneVehiculos: boolean;
    numeroAutos: number;
    numeroVehiculosPesados: number;
    numeroMotos: number;
    valorComercialTotalVehiculos: number;
    valorVentaTotalVehiculos: number;
    valorPromedioTotalVehiculos: number;
    // Suma, por vehículo, del primer precio de mercado que trae la fuente
    // (precioPromedio, precioComercial, precioVentaPromedio,
    // precioVentaPublico) y, sin ninguno, del avalúo (estructura-v21; hasta
    // v20 era el máximo de siete precios). El valor a usar para colaterales:
    // valorAvaluo usa depreciación fiscal lineal y castiga a los vehículos
    // viejos. La regla, `pat.colateral@2` (hechos/grupos/patrimonio.ts).
    valorColateralVehiculos: number;
  };

  // "Comportamiento Bancos BIESS Diners" (Cambios_Reagrupacion, grupo 8)
  // numeroOperacionesBuroCredito/calificacionRiesgo: fuente es el buró
  // de crédito (antes "central de riesgos"). Un cliente con 2+
  // operaciones puede tener calificaciones distintas — se exponen ambos
  // extremos: peorCalificacionRiesgo (la señal de riesgo más relevante,
  // pesa fuerte aunque las demás operaciones estén bien) y
  // mejorCalificacionRiesgo (contexto: no es lo mismo "peor=E, única
  // operación" que "peor=E, mejor=A1, 5 operaciones").
  //
  // Desde estructura-v8 los campos de operaciones, calificaciones y saldos
  // son sólo de lo PROPIO (riesgo "T", titular). Lo que la persona
  // garantiza o codeuda va aparte: sumado, 319 personas cargaban $73,8 M
  // ajenos, y en 125 la peor calificación era de otra persona.
  comportamientoBancario: {
    numeroOperacionesBuroCredito: number | null;
    peorCalificacionRiesgo: string | null;
    mejorCalificacionRiesgo: string | null;
    // De pn_deudores. Solo la presencia: el recurso vino vacío en las 16
    // personas con las que se inspeccionó, así que no se conoce la
    // estructura de un registro. Figurar es una señal; no figurar, que
    // es el caso de todos hasta ahora, también.
    figuraEnRegistroDeudores: boolean | null;
    tieneOperacionConDemanda: boolean | null;
    tieneOperacionCastigada: boolean | null;
    saldoTotalVigente: number | null;
    // Monto total en mora (campos mora/saldomora por operación) — antes
    // no se extraía, dejando a saldoTotalVigente como único indicador de
    // deuda aunque no refleja atrasos. Sin caso real en la muestra
    // actual con valor >0 (calificaciones vistas: A1-B2, ninguna con
    // mora) — se extrae de forma proactiva para cerrar el hueco del
    // schema, a confirmar la forma exacta cuando aparezca un caso real.
    saldoEnMoraBuroCredito: number | null;
    // Desde estructura-v8. La cartera que no devenga intereses: la parte
    // de una operación en atraso que el banco dejó de contar como
    // productiva. No se leía, y 56 personas con $626.743 así figuraban
    // con $0 en mora (una E de Produbanco con $28.252 en c-3293f7eb).
    saldoNoDevengaIntereses?: number | null;
    // Vencido + no devenga + demanda judicial + castigo: todo lo propio
    // que está en atraso.
    deudaEnAtraso?: number | null;
    // Operaciones propias calificadas B1..E sin monto en vigente, mora,
    // no devenga, demanda ni castigo (9 personas en la cartera: 2 sin
    // ningún valor y las que sólo traen los tramos, que no son montos
    // confiables). La calificación está, el monto no se informó.
    operacionesEnAtrasoSinMonto?: number | null;
    numeroOperacionesComoGaranteOCodeudor?: number | null;
    deudaComoGaranteOCodeudor?: number | null;
    peorCalificacionComoGaranteOCodeudor?: string | null;
    // Préstamos quirografarios e hipotecarios del IESS/BIESS, no
    // operaciones del buró (en el perfil del modelo se llama
    // numeroPrestamosIessBiess).
    numeroCreditosFormales: number | null;
    // Retail: casas comerciales, OTRA fuente que el buró.
    numeroDeudasRetail: number | null;
    diasMoraMaximaRetail: number | null;
    totalDeudaRetail: number | null;
    // Desde estructura-v8: lo vencido de la deuda retail. 85 personas
    // tienen retail vencido y el total solo se leía como "vigente".
    valorVencidoRetail?: number | null;
    // Corte de las deudas retail (la `fecha` de cada fila, la más antigua de
    // ellas, YYYY-MM-DD). No es el día de la consulta. Desde estructura-v16;
    // null sin deudas retail.
    fechaCorteRetail?: string | null;
    tieneCreditoIessBiess: boolean | null;
    diasMoraCreditoIessBiess: number | null;
    // Desde estructura-v16: saldo (por vencer y vencido) de los préstamos
    // del IESS/BIESS de las dos fuentes; null si no hay ninguno.
    saldoPrestamosIessBiess?: number | null;
    // Desde estructura-v22: cada préstamo con su tipo, saldo y fecha de fin
    // (yyyy-mm-dd; null si la fuente no la trae). No llega al modelo.
    // Desde estructura-v33 trae también el monto, la concesión, la tasa anual (fracción) y la cuota estimada de la
    // base interna, y de dónde es el saldo (`fuenteDelSaldo`) y a qué corte (`fechaCorte`, sólo el de la fuente de
    // préstamos). Un perfil anterior no los trae.
    operacionesIessBiess?: Array<{
      tipo: "quirografario" | "hipotecario" | null;
      saldo: number;
      fechaFin: string | null;
      monto?: number | null;
      fechaConcesion?: string | null;
      tasaAnual?: number | null;
      cuotaEstimada?: number | null;
      fuenteDelSaldo?: "prestamos" | "base_interna";
      fechaCorte?: string | null;
    }> | null;
    // Desde estructura-v37: lo que es de Diners dentro de saldoTotalVigente + deudaEnAtraso de arriba (saldo por vencer más
    // atraso de sus operaciones propias). La capacidad de pago cuenta esa deuda, sin Equifax, con la cuota de una tarjeta.
    // No llega al modelo; un perfil anterior no lo trae.
    deudaEnDiners?: number | null;
    // Desde estructura-v25: los campos de arriba cuya fuente no contestó (o
    // está apagada). Ese campo es null, y acá va lo que dicen las fuentes que
    // sí contestaron: lo que el perfil escribía como si fuera el total hasta la
    // v24, y lo que el modelo sigue leyendo hasta la versión mayor del marco
    // (campos-sin-dato.ts). Sin fuentes caídas, la clave no está.
    camposSinDato?: Record<string, unknown>;
  };

  // "Comportamiento Cooperativas" (grupo 9)
  comportamientoCooperativas: {
    numeroOperaciones: number | null;
    // El atraso A LA FECHA DEL CORTE de la operación más atrasada, no uno
    // histórico: el modelo lo leyó como histórico ("actualmente sin
    // mora") en un caso con 10 días de atraso vigente.
    diasMoraMaxima: number | null;
    saldoTotal: number | null;
    // Ver nota de saldoEnMoraBuroCredito en comportamientoBancario —
    // mismo hueco, misma decisión.
    saldoEnMora: number | null;
    tieneOperacionConDemanda: boolean | null;
    tieneOperacionCastigada: boolean | null;
    // Desde estructura-v8: la suma de las cuotas mensuales que informa
    // cada operación (693 de 747 la traen). Los bancos no la informan.
    cuotaMensualTotal?: number | null;
    // Desde estructura-v41: cada operación al día que la fuente mandó sin su cuota (en cero), con su saldo. La suma de arriba no las
    // cuenta. No llega al modelo; un perfil anterior no lo trae.
    operacionesSinCuota?: Array<{ saldo: number }> | null;
    // Desde estructura-v25, como en comportamientoBancario.
    camposSinDato?: Record<string, unknown>;
  };

  // "Comportamiento Interno" (grupo 14, NUEVO) — el scoring propio de
  // Proveedor_Info_1 (basesInternas.personasIncumplimientos), separado del resto
  // de comportamientoBancario por su peso.
  comportamientoInterno: {
    proveedorInfo1ResultadoHabitoPago: string | null;
    proveedorInfo1PerfilInterno: string | null;
    proveedorInfo1DiasMoraMaxima: number | null;
    proveedorInfo1DiasMoraVigente: number | null;
    proveedorInfo1SaldoCapitalVigente: number | null;
    esClienteInterno: boolean;
    // Desde estructura-v21 (p3): todos los campos de arriba salen de UNA
    // operación (elegirOperacion, hechos/grupos/historial-con-la-institucion.ts), y éste dice si
    // está vigente o cancelada. Es historia de pago: nada de acá se suma.
    proveedorInfo1EstadoOperacion: string | null;
    // Desde estructura-v29: con la base interna sin respuesta, los campos son null (esClienteInterno
    // también) y acá va lo que escribía la v28 (campos-sin-dato.ts).
    camposSinDato?: Record<string, unknown>;
  };

  transitoVehicular: {
    // Desde estructura-v40, null y en camposSinDato si alguna de sus fuentes no contestó.
    tieneLicenciaVigente: boolean | null;
    puntosLicencia: number | null;
    numeroMultas: number | null;
    valorAdeudadoTransito: number | null;
    // Solo el conteo, a propósito. Las dos fuentes llegan agrupadas por aseguradora
    // (aseguradora › pólizas › siniestros): se cuentan las pólizas y los siniestros,
    // no las aseguradoras (estructura-v34, conteo-de-seguros.ts). Antes de la v34
    // el número era el de aseguradoras.
    numeroSiniestros: number | null;
    numeroPolizas: number | null;
    camposSinDato?: Record<string, unknown>;
  };

  // Demandas de cobro/pagarés/letras de cambio/ejecuciones — señal
  // fuerte de comportamiento de pago (separado de riesgoJudicialCivil a
  // pedido del usuario; antes era el booleano demandaProblemaCrediticio
  // dentro de ese grupo). La regla vive en demandas.ts (esDemandaDeCobro).
  riesgoJudicialCrediticio: {
    numeroDemandasComoDemandado: number | null;
    // Legibles desde estructura-v11: sin número de artículo ni tildes rotas.
    // Desde v12, la que es de cobro sólo por quién la presentó lo dice:
    // "Otros (demanda de una institución financiera)".
    tiposDemandasComoDemandado: string[] | null;
    // Desde estructura-v21 (p5): de cada demanda de cobro, el año y quién
    // demanda, de la más reciente a la más vieja (demandas.ts).
    demandasDeCobro: { anio: number | null; quienDemanda: QuienDemanda | null }[] | null;
    // Desde estructura-v24 (D2): las de cobro que no se cuentan porque el
    // demandado es otra persona («posible homónimo»), y las que se cuentan sin
    // poder confirmar que son suyas. Un perfil anterior no los trae.
    numeroDemandasDeOtroDemandado?: number | null;
    numeroDemandasSinCotejo?: number | null;
    // Desde estructura-v27: los campos de arriba cuya fuente no contestó. Ese
    // campo es null y acá va lo que dicen las fuentes que sí contestaron (lo que
    // el perfil escribía como si fuera el total hasta la v26; campos-sin-dato.ts).
    camposSinDato?: Record<string, unknown>;
  };

  // Demandas civiles NO crediticias (laboral, familia, tránsito,
  // propiedad, etc.) — contexto, no comportamiento de pago directo.
  riesgoJudicialCivil: {
    numeroDemandasComoDemandado: number | null;
    tiposDemandasComoDemandado: string[] | null; // demanda.delito, NO tipoDemanda.descripcion (ver nota en process.ts)
    // Desde estructura-v11: cuántas hay de cada categoría del catálogo de
    // demandas.ts, con sus tipos legibles. Distingue un juicio de una
    // investigación penal archivada, de un trámite o de tránsito.
    demandasPorCategoria?: Array<{ categoria: string; cantidad: number; tipos: string[] }> | null;
    // Desde estructura-v24 (D2): lo mismo que en riesgoJudicialCrediticio, de
    // las que no son de cobro.
    numeroDemandasDeOtroDemandado?: number | null;
    numeroDemandasSinCotejo?: number | null;
    numeroDemandasComoOfendido: number | null;
    // Solo cuenta la deuda/mora del registro pn_supa donde el CLIENTE es
    // el obligado a pagar (ver esClienteObligadoSupa en process.ts) — un
    // registro donde el cliente es representanteLegal significa que a
    // él/ella LE DEBEN, no al revés. BUG real corregido: 6 de 12
    // clientes de la muestra de auditoría con pensionAlimenticiaEnMora=true
    // eran en realidad este error de rol (caso confirmado: cédula
    // c-18fa16ee).
    // false => no tiene ninguna pensión alimenticia a su cargo. Sin
    // este campo, pensionAlimenticiaEnMora=false significaba a la vez
    // "no tiene" y "tiene y está al día" (ver process.ts).
    tienePensionAlimenticia: boolean | null;
    pensionAlimenticiaEnMora: boolean | null;
    // Desde estructura-v8 es la SUMA de las deudas de cada proceso (antes
    // el máximo: 13 personas con más de una pensión en mora quedaban con
    // la deuda subestimada).
    deudaPensionAlimenticia: number | null;
    // Desde estructura-v8, contando cada proceso una vez (la fuente los
    // repite). "Vigente" = con pago mensual: las al día con $0 mensual ya
    // no son un gasto (decisión del negocio, 2026-09-27).
    numeroPensionesAlimenticias?: number | null;
    numeroPensionesVigentes?: number | null;
    valorMensualPensiones?: number | null;
    numeroPensionesEnMora?: number | null;
    // Desde estructura-v27: los campos cuya fuente no contestó, como en
    // riesgoJudicialCrediticio.
    camposSinDato?: Record<string, unknown>;
  };

  riesgoPenal: {
    tieneAntecedentesPenales: boolean | null;
    descripcionAntecedentes: string | null;
    // Reemplaza a numeroDenunciasFiscalia (contaba todas las denuncias
    // por igual, sin mirar el rol del cliente) — mismo criterio que
    // numeroDemandasComoDemandado/ComoOfendido en riesgoJudicialCivil.
    numeroDenunciasComoSospechoso: number; // penaliza
    // Denuncias en las que figura, con su cédula, con otro papel que el de
    // acusada: denunciante, víctima, perjudicado, testigo — SOLO CONTEXTO,
    // no penaliza. Desde estructura-v9 no cuenta las denuncias en las que su
    // cédula no figura (ver denuncias.ts).
    numeroDenunciasComoVictima: number;
  };

  cumplimiento: {
    enListaControl: boolean;
    // Providencia de certificación (un pedido de información): no bloquea y
    // topa la salida en Revisar (estructura-v23, providencias.ts).
    tieneProvidenciaDeCertificacion: boolean;
    // Homónimo: Proveedor_Info_1 encontró a alguien más con el MISMO NOMBRE pero
    // CÉDULA DISTINTA en una lista de control — no es el cliente. Dato
    // informativo, nunca descalifica (ver controles-bloqueo.ts, código
    // homonimo_en_lista_control: a propósito no bloqueante). Confirmado
    // con casos reales que la identificación del homónimo nunca coincide
    // con la del cliente consultado.
    tieneHomonimoEnListaControl: boolean;
    enListaNegra: boolean;
    impedimentoCargosPublicos: boolean;
    causalImpedimento: string | null;
    registraSercopContraloria: boolean;
    // Persona Expuesta Políticamente (cargo público relevante, actual o
    // pasado) — dato de cumplimiento/PLA-FT, NO es señal de riesgo
    // crediticio ni descalifica al cliente. Ver controles-bloqueo.ts: a
    // propósito no fuerza bloqueado=true.
    esPersonaExpuestaPoliticamente: boolean;
    // Detalle del registro PEP más reciente — confirmado con datos
    // reales (cargo/empresa/sueldo/fecha vienen poblados en Proveedor_Info_1),
    // antes se descartaba a un booleano sin contexto pese a que el
    // prompt del LLM ya asumía que existía este detalle.
    detallePep: {
      cargo: string | null;
      empresa: string | null;
      sueldo: number | null;
      fecha: string | null;
    } | null;
  };

  // "Riesgo de Seguridad Ciudadana" — grupo propio, mismo nivel que
  // Riesgo Judicial Crediticio/Civil, a pedido explícito del usuario
  // (antes vivía como 2 campos sueltos dentro de cumplimiento). Cubre
  // lavado de activos, narcotráfico/tráfico de sustancias, trata de
  // personas, tenencia/porte de armas, extorsión, delincuencia
  // organizada, asociación ilícita y asesinato/homicidio intencional —
  // control de bloqueo duro, fuerza el score a 1 igual que las listas
  // de sanciones (ver controles-bloqueo.ts). Confirmado con casos
  // reales (extorsión, tenencia de armas, delincuencia organizada,
  // asociación ilícita, asesinato, lavado de activos) — narcotráfico y
  // trata de personas siguen sin caso real, palabras clave por
  // conocimiento general del COIP (ver nota en process.ts).
  riesgoSeguridadCiudadana: {
    tieneDelitoSeguridadCiudadana: boolean | null;
    categoriasDelitoSeguridadCiudadana: string[] | null; // ej. ["Extorsión", "Delincuencia organizada"]
    // Desde estructura-v27: si la fuente de demandas, la de denuncias o la de
    // antecedentes no contestó, el campo es null y acá va lo que dicen las que sí
    // (campos-sin-dato.ts). El bloqueo lee ese parcial: una fuente caída no
    // desbloquea a quien tiene un delito en otra.
    camposSinDato?: Record<string, unknown>;
  };

  // De qué vive el cliente y qué tan evidenciado está (ver
  // fuentes-ingreso.ts). Módulo aparte porque sus reglas cambian a otro
  // ritmo que el resto del perfil.
  // Desde estructura-v31 puede traer `camposSinDato` (campos-sin-dato.ts): un campo cuya fuente no contestó es null.
  fuentesIngreso: AnalisisFuentesIngreso & { camposSinDato?: Record<string, unknown> };

  // Qué se pudo medir en esta consulta, fuente por fuente, en los tres
  // estados de docs/declaracion-de-disponibilidad.md. `sinDatos` es
  // evidencia ("no tiene deudas" es un hecho); `noMedidas` es un hueco
  // del que no se concluye nada.
  //
  // Antes de estructura-v3 esto contaba los nueve bloques y se llamaba
  // ejesOk/ejesFaltantes/ejesConError. Nueve bloques exageran: uno
  // figuraba "ok" con una sola de sus catorce fuentes contestando, así
  // que "9 de 9 ejes" podía querer decir "14 de 52 fuentes" -- medido
  // sobre los perfiles del 2026-09-17, que reportaban 9/9 con 14 a 25
  // fuentes reales. Los perfiles anteriores conservan las claves viejas
  // y hay que leer las dos formas (ver calidad-de-la-consulta.ts).
  metaConsulta: {
    fuentesConDatos: string[];
    fuentesSinDatos: string[];
    fuentesNoMedidas: string[];
    // Marca de la base interna armada con el mecanizado (aportes-del-mecanizado.ts): sin lo de la institución.
    baseInternaReconstruida?: boolean;
  };
}

// ---------- Resultado del scoring por LLM ----------

// Acción sugerida al analista, además del score. Desde marco-v27 toda la
// zona gris es "revisar": que el caso sea limítrofe o que falte
// información lo dicen missingInfo y accionesSugeridas, no la etiqueta.
// "observar" (v14 a v26) ya no se produce, pero queda en
// analysis_results: las pantallas la siguen mostrando.
export type RecomendacionAccion = "aprobar" | "revisar" | "negar";

// Indicadores de lectura rápida (marco-v15). Son etiquetas para mostrar
// como estado junto al score, no prosa. null cuando el modelo no
// devolvió un valor válido — la pantalla los omite antes que inventar
// una etiqueta.
export type NivelRiesgo = "muy bajo" | "bajo" | "moderado" | "alto" | "muy alto";
export type NivelHistorial = "excelente" | "bueno" | "regular" | "malo" | "sin historial";

// Metadata de cada llamada al modelo dentro de un scoring. Son 1 o 2:
// el modelo base siempre, y el de escalamiento cuando el caso cae en la
// zona gris (ver la cascada en llm-scoring.ts). Se devuelven para que
// quien orquesta registre el consumo de las dos por separado -- si solo
// se registrara la última, el costo del caso escalado quedaría a mitad.
export interface LlamadaRealizada {
  modelo: string;
  exito: boolean;
  error?: string | null;
  stopReason?: string;
  uso?: Record<string, unknown>;
  requestId?: string;
  duracionMs: number;
  escalamiento?: boolean;
  // Número de intento sobre el mismo pedido, empezando en 1. Un
  // reintento es una llamada aparte y se paga aparte: si no quedara
  // registrado, el costo por consulta se vería más barato de lo que es
  // y una racha de fallas del proveedor pasaría por una sola falla.
  intento?: number;
}

export interface LlmScoringResult {
  score: number; // 1-999, APROXIMADO — el LLM lo estima con el marco interpretativo, no es una fórmula
  recomendacion: RecomendacionAccion;
  // Qué hacer con el caso: 2-4 pasos concretos (marco-v16). Es lo único
  // accionable del análisis — el resto explica o describe.
  accionesSugeridas: string[];
  indicadorRiesgo: NivelRiesgo | null;
  indicadorHistorial: NivelHistorial | null;
  positives: string[];
  negatives: string[];
  missingInfo: string[];
  reasoning: string; // explicación en lenguaje natural de cómo llegó al score
  // Metadata de la llamada al LLM, para auditar/depurar (ver
  // supabase/migrations/001_llm_metadata.sql). stopReason "max_tokens"
  // significa que la respuesta se cortó a medias — señal de que hay que
  // subir el presupuesto de tokens.
  // null en una negativa por control sin modelo (resultadoSinModelo).
  llmModel: string | null;
  llmStopReason?: string;
  llmUsage?: Record<string, unknown>;
  llmRequestId?: string;
  llamadas: LlamadaRealizada[];
  // Mensaje de error cuando el scoring cayó al resultado por defecto.
  // Sin esto no se puede distinguir "el modelo respondió score 500" de
  // "falló y devolvimos 500" al registrar el consumo (ver llm-log.ts).
  fallo?: string;
  // Lo que leyó el modelo, tal cual (perfil del modelo + hallazgos del
  // control de bloqueo). Se guarda con el análisis (090): reconstruirlo
  // después exige el código de esa versión, y el código cambia.
  mensajeAlModelo?: Record<string, unknown>;
  // La huella del pedido entero (huellaDelPedido en llm-scoring.ts, 119):
  // con ella un pedido idéntico reutiliza el análisis en vez de volver a
  // preguntar.
  huellaPedido?: string;
}
