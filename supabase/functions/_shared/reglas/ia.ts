import { delPaso } from "./ficha.ts";
import type { Cambios } from "../estandar/cambios.ts";

// Todo este paso lo ajusta CrediScope: la institución lo ve explicado y no lo mueve (negocio, 2026-12-24).
const A = { flujo: "ambos", alcance: "persona", ajusta: "crediscope", estado: "en_produccion", fuentes: ["parametro"] } as const;
const margen = (c: Cambios) => ({ cambios: { margenDeLaIA: c } });
const mal = (c: Cambios) => ({ cambios: { malComportamiento: c } });
const MARGEN = "Cuánto puede mover la salida";
const MAL = "Cuando hay mal comportamiento";
const LEE = "Qué le llega ya calculado";
const LECTURA = { ...A, estado: "en_produccion", seccion: LEE, claves: [], codigo: ["hechos/senales/lecturas.ts#lectura("], sinMedida: "Actúa sobre lo que lee la IA: medirlo pide correr el modelo, con costo." } as const;
const SOLO_MARGEN = ["La medición muestra a cuántas personas les cambia el margen, no la salida: eso depende de lo que decida la IA."];

export const FICHAS_DE_IA = delPaso("ia", [
  {
    ...A, id: "ia.escalones", seccion: MARGEN, nombre: "Cuántos escalones puede mover",
    queDice: "La IA puede subir o bajar la salida un escalón: por ejemplo, de Revisar a Aprobado con Requisitos.",
    queMide: "El caso completo, incluido lo que las reglas no miden.", paraQue: "Sumar criterio sin que reemplace las reglas.",
    siSeEndurece: "Con 0, la IA sólo explica.", siSeAfloja: "Con 2, puede pasar de Revisar a Aprobar de un salto.",
    aTenerEnCuenta: ["Con 0 escalones, la IA tampoco puede recomendar Aprobar con Mal comportamiento.", "Nunca pasa del límite de un control ni de la tabla de ingreso e historial.", ...SOLO_MARGEN],
    riesgo: { nivel: "alto", porque: "Más escalones es más decisión sin una regla detrás." }, claves: ["margenDeLaIA.escalonesHaciaArriba", "margenDeLaIA.escalonesHaciaAbajo"], codigo: ["estandar/salida-base.ts#escalonesHaciaArriba"],
    prueba: { masEstricto: { cambios: { margenDeLaIA: { escalonesHaciaArriba: 0 }, malComportamiento: { salidasQueLaIAPuedeRecomendar: ["negar", "revisar"] } } } }, rechaza: margen({ escalonesHaciaArriba: 9 }).cambios,
  },
  {
    ...A, id: "ia.aprobacion_directa", seccion: MARGEN, nombre: "La IA y la Aprobación Directa",
    queDice: "La IA puede quitarla y nunca otorgarla.",
    queMide: "Si la salida es Aprobación Directa.", paraQue: "Lo automático lo deciden reglas; la IA sólo puede frenar.",
    aTenerEnCuenta: ["Que no la otorgue es fijo, para todos."], riesgo: { nivel: "alto", porque: "Daría dinero sin una regla que lo sostenga." },
    claves: ["margenDeLaIA.puedeOtorgarLaAprobacionDirecta", "margenDeLaIA.puedeQuitarLaAprobacionDirecta"], codigo: ["estandar/salida-base.ts#puedeQuitarLaAprobacionDirecta"],
    sinMedida: "Depende de lo que decida la IA.", rechaza: margen({ puedeOtorgarLaAprobacionDirecta: true }).cambios,
  },
  {
    ...A, id: "ia.desde_cambio_de_condiciones", seccion: MARGEN, nombre: "Subir desde Cambio de Condiciones",
    queDice: "La IA no puede aprobar el monto pedido cuando la cuenta dice que entra uno menor.",
    queMide: "Si la salida es Cambio de Condiciones.", paraQue: "Que un argumento no reemplace la capacidad de pago.",
    siSeEndurece: "Ya no puede.", siSeAfloja: "Podría aprobar un monto que no entra.",
    aTenerEnCuenta: SOLO_MARGEN, riesgo: { nivel: "alto", porque: "Aprueba una cuota que no puede pagar." }, claves: ["margenDeLaIA.puedeSubirDesdeCambioDeCondiciones"], codigo: ["estandar/salida-base.ts#puedeSubirDesdeCambioDeCondiciones"],
    prueba: { masFlexible: margen({ puedeSubirDesdeCambioDeCondiciones: true }) },
  },
  {
    ...A, id: "ia.motivo_con_un_hecho", seccion: MARGEN, nombre: "Todo cambio cita un hecho",
    queDice: "Si la IA mueve la salida, tiene que nombrar un dato de la persona. Sin eso, el cambio se descarta.",
    queMide: "Si el motivo cita un dato que existe en el perfil.", paraQue: "Poder explicar y auditar cada decisión.",
    aTenerEnCuenta: ["Es fijo, para todos."], riesgo: { nivel: "alto", porque: "Sin ella no se puede explicar por qué cambió." },
    claves: ["margenDeLaIA.exigeMotivoConUnHecho"], codigo: ["estandar/validar-estandar.ts#exigeMotivoConUnHecho"], sinMedida: "Depende de lo que decida la IA.", rechaza: margen({ exigeMotivoConUnHecho: false }).cambios,
  },
  {
    ...A, id: "ia.salidas_con_mal_comportamiento", seccion: MAL, nombre: "Qué puede recomendar",
    queDice: "Con Mal comportamiento, la IA puede mantener Negar o recomendar Revisar o Aprobar.",
    queMide: "Los atenuantes y agravantes del caso.", paraQue: "Una demanda vieja de alguien que hoy paga todo merece otra mirada.",
    siSeEndurece: "Sin Aprobar, lo más que consigue es Revisar.", siSeAfloja: "Ya están las tres.",
    aTenerEnCuenta: SOLO_MARGEN, riesgo: { nivel: "alto", porque: "Es la puerta para aprobar a quien no pagó." }, claves: ["malComportamiento.salidasQueLaIAPuedeRecomendar"], codigo: ["riesgo/atenuantes.ts#salidasQueLaIAPuedeRecomendar"],
    prueba: { masEstricto: mal({ salidasQueLaIAPuedeRecomendar: ["negar", "revisar"] }) }, rechaza: mal({ salidasQueLaIAPuedeRecomendar: ["aprobar"] }).cambios,
  },
  {
    ...A, id: "ia.con_mora_de_hoy", seccion: MAL, nombre: "Con mora de hoy",
    queDice: "Si hoy no está pagando, la IA llega como máximo a Revisar.",
    queMide: "Si el mal comportamiento es actual o pasado.", paraQue: "No aprobar a quien en este momento no paga.",
    siSeEndurece: "Ya es la opción más estricta.", siSeAfloja: "Podría aprobar a quien está en mora.",
    aTenerEnCuenta: SOLO_MARGEN, riesgo: { nivel: "alto", porque: "Aprueba a quien hoy no paga." }, claves: ["malComportamiento.conMoraDeHoyLaIAPuedeSubirHasta"], codigo: ["riesgo/atenuantes.ts#conMoraDeHoyLaIAPuedeSubirHasta"],
    prueba: { masFlexible: mal({ conMoraDeHoyLaIAPuedeSubirHasta: "aprobar" }) }, rechaza: mal({ conMoraDeHoyLaIAPuedeSubirHasta: "condicionado" }).cambios,
  },
  {
    ...A, id: "ia.atenuantes", seccion: MAL, nombre: "Los atenuantes y su orden",
    queDice: "Ocho hechos a favor, del que más pesa al que menos. Para subir hace falta uno de los tres primeros: una deuda al día en un banco o el BIESS, una en una cooperativa, o doce meses al día desde el último atraso.",
    queMide: "Si cada hecho se cumple, no se cumple o no se pudo medir.", paraQue: "Que un hecho menor, como pagar un almacén, no alcance para revertir un Negar.",
    siSeEndurece: "Con uno de los dos primeros, menos casos se revierten.", siSeAfloja: "Con ocho, cualquier atenuante alcanza.",
    aTenerEnCuenta: ["Lo que no se pudo medir no juega en contra.", "Sin buró no se miden los doce meses ni la baja de la deuda.", ...SOLO_MARGEN],
    fuentes: ["buroCreditoSuper", "buroCreditoCoop", "creditoQuirografario", "basesInternas", "retails", "equifax"], riesgo: { nivel: "alto", porque: "Decide cuándo se puede revertir un Negar." },
    claves: ["malComportamiento.atenuantesEnOrden", "malComportamiento.paraSubirHaceFaltaUnoDeLosPrimeros", "malComportamiento.minimoDeAtenuantes"], codigo: ["riesgo/atenuantes.ts#evaluarAtenuantes", "riesgo/atenuantes.ts#puedeSubirLaIA"],
    prueba: { masEstricto: mal({ paraSubirHaceFaltaUnoDeLosPrimeros: 1 }), masFlexible: mal({ paraSubirHaceFaltaUnoDeLosPrimeros: 8 }) }, rechaza: mal({ minimoDeAtenuantes: 2 }).cambios,
  },
  {
    ...A, id: "ia.cuando_se_cumple_un_atenuante", seccion: MAL, nombre: "Cuándo se cumple cada atenuante",
    queDice: "Deuda al día: desde 500 dólares. Estabilidad: 12 meses. Sin atrasos: 12 meses. Deuda a la baja: 10% menos en un año. Estar al día es A1 y cero días.",
    queMide: "El valor de cada hecho.", paraQue: "Que un atenuante sea un hecho medible y no una impresión.",
    siSeEndurece: "Con más meses o montos, se cumplen menos.", siSeAfloja: "Con menos, se cumplen por cosas menores.",
    aTenerEnCuenta: SOLO_MARGEN,
    fuentes: ["buroCreditoSuper", "buroCreditoCoop", "basesInternas", "trabajoHistoricos", "equifax"], riesgo: { nivel: "medio", porque: "Cambia cuántos casos puede revertir la IA." },
    claves: ["malComportamiento.atenuantes.deudaVigenteAlDia", "malComportamiento.atenuantes.estabilidad", "malComportamiento.atenuantes.mesesAlDiaDesdeElUltimoAtraso", "malComportamiento.atenuantes.endeudamientoALaBaja.bajaMinima", "malComportamiento.atenuantes.endeudamientoALaBaja.sinBuro"],
    codigo: ["riesgo/atenuantes.ts#mesesAlDiaDesdeElUltimoAtraso"],
    prueba: { masEstricto: mal({ atenuantes: { deudaVigenteAlDia: { desdeUsd: 2000 }, mesesAlDiaDesdeElUltimoAtraso: { mesesMinimos: 24 } } }), masFlexible: mal({ atenuantes: { deudaVigenteAlDia: { desdeUsd: 100 }, mesesAlDiaDesdeElUltimoAtraso: { mesesMinimos: 6 } } }) },
    rechaza: mal({ atenuantes: { estabilidad: { mesesMinimos: 0 } } }).cambios,
  },
  {
    ...A, id: "ia.definiciones_de_los_atenuantes", seccion: MAL, nombre: "Definiciones de los atenuantes",
    queDice: "Estar al día es A1 y cero días. La deuda se compara con la de hace 12 meses. El ingreso crece si sube más que el salario básico, comparando seis meses contra los seis anteriores.",
    queMide: "Cómo se calcula cada atenuante.", paraQue: "Dejar escrita la definición.",
    aTenerEnCuenta: ["Los 12 meses se pueden cambiar en el estándar y la cuenta seguiría usando 12."], riesgo: { nivel: "bajo", porque: "Mover el parámetro no hace nada." },
    sinConectar: "La cuenta usa estas mismas definiciones, escritas en el código.", claves: ["malComportamiento.atenuantes.hoyAlDia", "malComportamiento.atenuantes.ingresoAlAlza", "malComportamiento.atenuantes.endeudamientoALaBaja.enMeses"],
    codigo: ["riesgo/atenuantes.ts#ingreso_al_alza"], prueba: { masEstricto: mal({ atenuantes: { endeudamientoALaBaja: { enMeses: 24 } } }) }, rechaza: mal({ atenuantes: { hoyAlDia: { diasDeMoraAdmitidos: 5 } } }).cambios,
  },
  {
    ...A, id: "ia.agravantes", seccion: MAL, nombre: "Los agravantes y su orden",
    queDice: "Ocho hechos en contra, del que más pesa al que menos: reincidencia, atraso de más de 90 días, monto vencido alto, atraso reciente, garante en atraso, mora en varios sectores, pensión alimenticia y casas comerciales.",
    queMide: "Si cada hecho se cumple.", paraQue: "Que la IA los pese con el mismo orden en todos los casos.",
    aTenerEnCuenta: ["El orden guía a la IA y no hace ninguna cuenta: cambiarlo sólo se nota corriendo el modelo."],
    fuentes: ["demandas", "buroCreditoSuper", "buroCreditoCoop", "retails", "pensionAlimenticiaProveedorInfo1", "equifax"], riesgo: { nivel: "medio", porque: "Cambia lo que la IA considera más grave." },
    claves: ["malComportamiento.agravantesEnOrden"], codigo: ["riesgo/atenuantes.ts#evaluarAgravantes"], sinMedida: "Depende de lo que decida la IA.", rechaza: mal({ agravantesEnOrden: ["reincidencia"] }).cambios,
  },
  {
    ...A, id: "ia.con_riesgo_deteriorado", seccion: MAL, nombre: "Atenuantes con riesgo Deteriorado",
    queDice: "Un problema de pago de hoy se compensa si la persona hoy está al día, si su deuda baja o si su ingreso sube. La estabilidad se muestra, pero no alcanza sola.",
    queMide: "Los cuatro hechos, sólo con riesgo Deteriorado.", paraQue: "Separar a quien se está recuperando de quien empeora.",
    aTenerEnCuenta: ["La estabilidad dejó de alcanzar sola el 2026-12-24: tener trabajo no muestra que esté pagando.", "Desde el 2026-12-24 lo aplica la regla «Un problema de pago de hoy que nada compensa», no la IA."],
    fuentes: ["basesInternas", "buroCreditoSuper", "buroCreditoCoop", "pensionAlimenticiaProveedorInfo1", "equifax"], riesgo: { nivel: "alto", porque: "Decide entre Negar y dar una oportunidad con un problema de pago vigente." },
    claves: ["riesgo.evitanNegarElDeteriorado"], codigo: ["riesgo/veredicto-de-riesgo.ts#atenuantesDelDeteriorado"],
    prueba: { masEstricto: { cambios: { riesgo: { evitanNegarElDeteriorado: ["hoy_al_dia"] } } }, masFlexible: { cambios: { riesgo: { evitanNegarElDeteriorado: ["hoy_al_dia", "estabilidad", "endeudamiento_a_la_baja", "ingreso_al_alza"] } } } },
    rechaza: { riesgo: { evitanNegarElDeteriorado: ["reincidencia"] } },
  },
  {
    ...A, id: "ia.score_si_sube", seccion: MAL, nombre: "Score cuando la IA sube",
    queDice: "Si la IA revierte un Negar por mal comportamiento, el score quedaría entre 250 y 599.",
    queMide: "Si la IA subió la salida.", paraQue: "Que el score no diga «riesgo bajo» de alguien con mal comportamiento.",
    siSeEndurece: "Un tope menor.", siSeAfloja: "No puede pasar de la banda de Deteriorado.",
    aTenerEnCuenta: ["Mientras no se conecte, el score se queda en la banda de Mal comportamiento."], riesgo: { nivel: "bajo", porque: "Sólo cambia el score que se muestra." },
    sinConectar: "Ninguna parte del código lo lee.", claves: ["malComportamiento.bandaDelScoreSiLaIASube"], codigo: ["estandar/estandar.ts#bandaDelScoreSiLaIASube"],
    prueba: { masEstricto: mal({ bandaDelScoreSiLaIASube: [250, 500] }) }, rechaza: mal({ bandaDelScoreSiLaIASube: [250, 800] }).cambios,
  },
  {
    ...LECTURA, id: "ia.lecturas_de_deuda", nombre: "Lecturas de la deuda",
    queDice: "La calificación de bancos traducida a atraso, las deudas en atraso sin monto, la deuda toda en atraso, lo que garantiza, el atraso de hoy en cooperativas, las casas comerciales a su corte, las cuotas que faltan, la cuota y la deuda sobre el ingreso, y si no tiene mora o historial.",
    queMide: "Las deudas de la persona, ya resumidas.", paraQue: "Que la IA lea el resultado y no tenga que calcularlo: calculando se equivoca.",
    aTenerEnCuenta: ["Llega sólo lo que la persona tiene: a quien no tiene tarjetas no se le habla de tarjetas."],
    fuentes: ["buroCreditoSuper", "buroCreditoDiners", "buroCreditoCoop", "retails", "creditoQuirografario", "creditoHipotecario", "basesInternas"], riesgo: { nivel: "alto", porque: "Una lectura mal calculada engaña a la IA en todos los casos." },
    lecturas: ["ban.calificacion", "ban.atraso_sin_monto", "ban.deuda", "ban.garante", "coop.atraso_de_hoy", "ret.a_su_corte", "ret.deuda", "end.cuota_incompleta", "end.sin_mora_vigente", "end.sin_historial", "end.cuota_sobre_ingreso", "end.deuda_sobre_ingreso_anual", "inst.ya_en_bancos"],
  },
  {
    ...LECTURA, id: "ia.lecturas_judiciales", nombre: "Lecturas judiciales",
    queDice: "Hace cuántos años fue la última demanda de cobro y cuántas son de una institución financiera, qué procesos civiles cuentan, cómo está la pensión alimenticia y cuánto se paga, y la causa de un impedimento público.",
    queMide: "Los procesos judiciales, sin los archivados ni los trámites.", paraQue: "Que un divorcio no pese como una deuda.",
    aTenerEnCuenta: ["El impedimento por una deuda con el Estado se lee como negativo; por otra causa, no."],
    fuentes: ["demandas", "pensionAlimenticiaProveedorInfo1", "impedimentoCargosPublicos"], riesgo: { nivel: "alto", porque: "Leer mal un juicio cambia la recomendación." },
    lecturas: ["jud.cobro", "jud.civil", "jud.pension", "cum.impedimento"],
  },
  {
    ...LECTURA, id: "ia.lecturas_de_ingreso", nombre: "Lecturas del ingreso y el empleo",
    queDice: "Si lo reportado es el Ingreso Mínimo SBU, los indicios de un ingreso mayor, si dejó de aportar, la continuidad, los meses sin aporte, la caída del último año, el régimen militar o policial, si no hay un empleo vigente, un posible negocio familiar, los empleos con terceros y el nivel de educación.",
    queMide: "El empleo y los aportes, ya resumidos.", paraQue: "Que la IA distinga entre no tener ingreso y no verlo.",
    aTenerEnCuenta: ["Un posible negocio familiar no es negativo: pide otro respaldo.", "El nivel de educación sólo suma."],
    fuentes: ["basesInternas", "trabajoHistoricos", "trabajoHistoricosMecanizado", "sriImpuestoRenta", "contribuyente", "afiliacionIssfacCertMedico", "afiliacionSiisspol", "titulos", "general"], riesgo: { nivel: "medio", porque: "Leer mal el empleo baja a buenos pagadores." },
    lecturas: ["ing.minimo_sbu", "ing.indicios_de_ingreso_mayor", "ing.dejo_de_aportar", "ing.regimen_especial", "ing.continuidad", "ing.huecos_12_meses", "ing.variacion_anual", "lab.sin_empleo_registrado", "lab.posible_negocio_familiar", "lab.empleos_con_terceros", "ide.tercer_o_cuarto_nivel"],
  },
  {
    ...LECTURA, id: "ia.que_campos_lee", nombre: "Qué datos recibe la IA",
    queDice: "La IA recibe sólo el perfil del modelo: los datos de la persona sin nombre, cédula ni otros identificadores. En Configuración se puede apagar cada campo.",
    queMide: "Nada: define lo que se envía.", paraQue: "Proteger los datos de la persona y no distraer a la IA.",
    aTenerEnCuenta: ["Apagar un campo cambia lo que lee la IA en todos los análisis, y hoy no queda como una versión nueva ni se simula.", "Por eso esta pantalla tendría que quedar sólo para CrediScope."],
    riesgo: { nivel: "alto", porque: "Apagar un campo puede esconderle a la IA una deuda o un juicio." }, codigo: ["perfil-del-modelo.ts#export"],
  },
  {
    ...LECTURA, id: "ia.marco", nombre: "El marco interpretativo",
    queDice: "El texto que le enseña a la IA cómo leer cada dato y cómo explicar su recomendación.",
    queMide: "Nada: son las instrucciones.", paraQue: "Es el conocimiento de CrediScope.",
    aTenerEnCuenta: ["La institución no lo ve ni lo edita.", "Conviene mandarle a la IA sólo lo que esa persona tiene. La pieza que recorta el texto está hecha y apagada hasta validarla."],
    riesgo: { nivel: "alto", porque: "Una frase cambia todos los análisis." }, codigo: ["marco-interpretativo.ts#MARCO_VERSION", "marco-por-cliente.ts#componerMarco"],
  },
]);
