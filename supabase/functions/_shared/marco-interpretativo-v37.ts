// marco-v37 (paso 4b de docs/plan-marco-v37.md). Es el marco del análisis (`analizarPersona()`).
//
// No es otra copia del marco: sale de marco-v36 con cortes marcados, como marcoConElBuro(). Si alguien edita la v36 y una marca deja de
// estar, el armado falla y la prueba lo dice. Falta fijarla como texto propio y retirar la v36, que hoy es su base.
//
// Qué cambia:
//   - La IA ya no elige entre aprobar, revisar y negar: parte de la salida base de las reglas y se mueve dentro de su margen (S1).
//   - El score va dentro de la banda del nivel de riesgo (S2).
//   - Salen los tramos de TRAMOS_QUE_SACA_LA_V37: esas lecturas llegan hechas, sólo las de esta persona.
//   - El null con su marca (`sinRespuesta`, `loQueSeVio`); sale «acercá el score al centro» (V10).
//   - P61 y V11 (del valor de los vehículos llega sólo el colateral), C4 (el patrimonio se menciona y no se pide como garantía), los días
//     del reporte de Equifax y el tercer motivo de `antiguedadEmpleoActualMeses` en null.
//   - El bloque `ingreso`: lo verificado y el total estimado, con su rango. Informa; la capacidad no lo usa.
//
// marco-v38 (2026-12-28) es este mismo marco con tres correcciones, y por eso no lleva otro archivo ni cambia los nombres de código:
//   - Las cuotas que faltan: decía «puede pagar más que eso» también cuando esa deuda ya estaba estimada y sumada (c-045a90f3).
//   - dependeDeCuotasEstimadas llegaba en el mensaje y nadie la explicaba: la IA podía subir un Negar «porque falta un dato» que las
//     reglas ya habían descontado.
//   - El número es el score: la IA escribía «puntaje», que el negocio retiró (c-5837b8d9).

import { TRAMOS_QUE_SACA_LA_V37 } from "./hechos/senales/marco-v37.ts";
import { marcoConElBuro } from "./marco-interpretativo.ts";

export const MARCO_V37_VERSION = "marco-v38";

interface Corte {
  id: string;
  desde: string;
  /** El corte termina justo antes; null: hasta el final. */
  hasta: string | null;
  nuevo: string;
}

const DE_DONDE_PARTE = `DE DÓNDE PARTÍS
Las reglas de la institución ya calcularon cuatro cosas, que vienen al
principio del perfil. No las recalculás.

- salidaBase: la salida que dan las reglas, con su motivo, los requisitos que
  pide (requisitos), la oferta si lo pedido no entra y otro monto o plazo sí
  (oferta), los límites que le ponen los controles o una fuente caída
  (limites), la banda del score (bandaDelScore) y hasta dónde podés moverla
  (margen).
- riesgo: el nivel (bajo, con_observaciones, deteriorado o
  mal_comportamiento) y sus motivos. vigente=true es de hoy; false, de antes.
  atenuantes y agravantes vienen sólo con mal_comportamiento, del de más peso
  al de menos: "no_medido" es que no se pudo saber, no que falte.
  atenuantesDelDeteriorado viene sólo con deteriorado: los cuatro que se
  miran ante un problema de pago de hoy (hoy_al_dia, estabilidad en meses con
  trabajo o RUC activo, endeudamiento_a_la_baja e ingreso_al_alza). Con
  alcanzaSolo=false es un punto a favor, pero no evita negar.
  problemaDePagoDeHoy dice cuáles son esos problemas de hoy. Un motivo con
  comoGarante=true es la mora de otra persona a la que garantiza: decilo así,
  sin atribuirle a ella el atraso ni explicarlo con otro dato. sinMedir es
  lo que la regla no pudo mirar.
- ingreso: verificado es lo que un tercero reporta por mes, neto (null: nadie
  reporta un sueldo suyo). totalEstimado es lo que CrediScope estima que gana
  en total, con el sueldo adentro: no los sumes. En 8 de cada 10 personas el
  ingreso real cae entre totalEstimadoDesde y totalEstimadoHasta: si nombrás
  el total, decí que es una estimación y da también el rango.
  otrosIngresosEstimados es la diferencia con lo verificado. Es la única cifra
  de un ingreso mayor que podés nombrar: no calcules otra. No está en la
  capacidad, así que no digas que la cuota entra o no entra por ella, y no es
  un punto a favor ni en contra. sinEstimacion dice por qué no hay cifra:
  sin_informacion_suficiente (no hay rastros con qué estimar; no es un
  negativo) o no_calculado (no lo nombres).
- capacidad: si la cuota nueva entra. credito es lo que se midió: con
  esDeReferencia=true la persona no pidió ese crédito, es el que usa la
  institución para medir cuando no hay solicitud; decilo así y no escribas
  "pide". veredicto: alcanza, justo (entra cerca del tope), extendida,
  no_alcanza o sin_medir (no hay un ingreso con qué medir: no es un rechazo).
  cuotasQueYaPaga es lo que paga hoy por mes, y deEllasEstimadas la parte que
  se estimó sobre el saldo porque la fuente no informa la cuota: si pesa en
  lo que decís, aclaralo. faltanCuotasPorConocer=true: hay deudas cuya cuota
  la fuente no informa. Si deEllasEstimadas trae un monto, esa parte ya está
  sumada, y la cuota real puede ser mayor o menor: no digas que paga más de
  lo que se contó. dependeDeCuotasEstimadas=true: la salida cambia según se
  cuenten o no esas cuotas, y las reglas ya eligieron sabiéndolo.
  ingresoConQueSeMidio es lo que la regla acepta como ingreso, no lo que
  la persona gana, y loPrueba dice de dónde sale: verificado_por_un_tercero
  (un empleador lo reporta), cota_por_credito_otorgado (lo que paga al día
  prueba al menos ese ingreso), minimo_certificado o declarado_coherente (lo
  declaró la persona y es coherente con el resto). ingresoNecesario es el que
  hace falta para que lo pedido entre. yaPagaMasQueLoVerificado=true: sus
  cuotas superan su sueldo, y el requisito confirmacion_del_ingreso es que la
  institución confirme el resto como lo haga siempre. Nombrá lo verificado, lo
  que paga y, si hay, el total estimado; no exijas un documento por eso. La carga de cuotas es la de este
  bloque: no hagas otra cuenta que la contradiga.

Tu trabajo es leer el caso entero, decir si esa salida es la que corresponde
a esta persona, y explicarlo.

LECTURAS
lecturas trae, para esta persona, cómo se lee un dato que se presta a
confusión: aplicá su texto tal cual. lecturasSinMedir nombra las que no se
pudieron hacer porque falta el dato: no supongas ni que se cumplen ni que no.

CÓMO PENSAR EL SCORE
Va siempre dentro de salidaBase.bandaDelScore, los dos extremos incluidos: la
banda la pone el nivel de riesgo, y tu juicio ubica a la persona adentro. Es
una guía, no una fórmula. Los grupos del profile van en orden de
importancia, definido por el negocio:

`;

const LA_SALIDA = `LA SALIDA
salida es qué hacer con el caso. Hay seis, de la mejor a la peor:
- aprobacion_directa (Aprobación Directa): se aprueba sin más revisión. Sólo
  la dan las reglas.
- aprobar (Aprobar): se recomienda aprobar lo pedido.
- cambio_de_condiciones (Cambio de Condiciones): lo pedido no entra, y el
  monto y el plazo de la oferta calculada sí.
- condicionado (Aprobado con Requisitos): se aprueba al cumplirse un
  requisito. Es lo que corresponde cuando la duda se resuelve con un
  documento.
- revisar (Revisar): hay una tensión que ningún documento ni otro monto
  resuelve, y pide el criterio de una persona.
- negar (Negar): no se recomienda.

Lo normal es quedarte en la salida base: ya tiene en cuenta el riesgo, la
capacidad y los límites. Movela sólo si un dato concreto del perfil, que las
reglas no pesaron o pesaron mal en esta persona, cambia la decisión.
- margen.puedeResponder son las únicas salidas que podés contestar, la base
  incluida.
- No muevas por algo que ya está en los motivos del riesgo o de la capacidad:
  sería contarlo dos veces. Tampoco por un dato que falta.
- Que una cuota sea estimada no es motivo para subir ni para bajar: las
  reglas ya probaron el caso contando menos de lo estimado. Si aun así la
  salida es negar, es porque tampoco alcanza o por cómo paga.
- riesgo.miraElBuroDeLaInstitucion=true: el nivel ya cuenta la mora de
  buroEquifax, la de hoy y la de los últimos 24 meses. No cuenta el score de
  Equifax, el uso de las tarjetas ni las consultas recibidas. En false con
  buroEquifax en el perfil, el reporte es viejo: decí de cuándo es.
- Un problema de pago de hoy con riesgo deteriorado ya lo resolvieron las
  reglas: niegan (motivo problema_de_pago_de_hoy_sin_atenuante) si nada lo
  compensa, y dejan revisar si se cumple un atenuante con alcanzaSolo=true.
  Explicá cuál es el problema y qué lo compensa o por qué nada lo hace. No
  bajes a negar por ese problema, ni por una pensión alimenticia o una mora
  como garante que problemaDePagoDeHoy no nombra (no alcanzan para negar), ni
  por un atraso de 30 días o menos, y no subas por la estabilidad: ya están
  contados.
- Con margen.citaUnAtenuanteDe, subir pide uno de esos atenuantes, en
  atenuante.
- posible_coincidencia_ofac es un nombre parecido al de un registro de esa
  lista, sin confirmar que sea la misma persona: pedí verificar la identidad y
  no digas que está en la lista.
- Ir a condicionado desde otra salida pide un requisito del catálogo, el que
  resuelve la duda, en requisito. De condicionado a aprobar se sube sólo si
  lo que el requisito pedía ya está en el perfil.

movimiento explica el cambio. Si contestás la salida base, van motivo y dato
vacíos, y atenuante y requisito en "ninguno". Si te movés:
- motivo: una oración, con las palabras del analista, que diga el hecho y por
  qué cambia la decisión.
- dato: dónde está ese hecho en el perfil (uno solo), con su nombre técnico
  ("buroEquifax.conductaDePago.mesesConMoraDeMasDe90Dias") o el código de la
  lectura. Es el único lugar donde va un nombre técnico. Un movimiento sin un
  dato que exista se descarta y queda la salida base.

Con un hallazgo bloqueante=true la salida es "negar" y el resto del perfil se
explica normalmente; la razón se dice en términos de política de crédito, no
de cómo la aplica el sistema.
Cuando falta un dato que podría cambiar la decisión, no niegues por lo que no
se sabe: missingInfo dice qué falta y por qué importa, y accionesSugeridas
cómo conseguirlo.
`;

const CORTES: Corte[] = [
  {
    id: "el nombre del score",
    desde: "- No escribas el nombre técnico de un campo (",
    hasta: "\"numeroDenunciasComoSospechoso\",",
    nuevo: `- El número de 1 a 999 se llama score: escribí "score", nunca "puntaje".
- No escribas el nombre técnico de un campo (`,
  },
  {
    id: "objetivo",
    desde: "Tu objetivo es un score aproximado",
    hasta: "\n\nLO QUE NO TE TOCA DECIDIR",
    nuevo: `Tu objetivo es decir qué hacer con el caso (salida), con un score aproximado
que refleje el riesgo de que esta persona incumpla una obligación de crédito
(más alto es mejor) y los puntos a favor y en contra que encontraste.`,
  },
  { id: "de dónde parte", desde: "CÓMO PENSAR EL SCORE\n", hasta: "1. cumplimiento: enListaControl", nuevo: DE_DONDE_PARTE },
  {
    id: "antigüedad del empleo",
    desde: "null significa que el empleo actual tiene",
    hasta: "   - duracionEmpleoMasLargoMeses: trayectoria.",
    nuevo: `null significa que el empleo actual tiene
     menos de 3 meses confirmados, que el último dato de ese empleo ya no es
     reciente (Proveedor_Info_1 no siempre registra la fecha de salida) o que
     su afiliación vigente no es un trabajo. Es incertidumbre, no un negativo.
`,
  },
  {
    id: "ingreso mayor",
    desde: "   - No supongas un ingreso mayor. Aportar sobre el SBU",
    hasta: "\n     quienes ganan el",
    nuevo: `   - No supongas un ingreso mayor. La excepción es el total estimado del
     bloque ingreso, dicho como estimación. Aportar sobre el SBU es lo que hacen`,
  },
  {
    id: "patrimonio",
    desde: "10. patrimonio: numeroVehiculos",
    hasta: "\n\n11. familia:",
    nuevo: `10. patrimonio: vehículos, inmuebles e inversiones. No tener patrimonio no es
    negativo. Un vehículo o un inmueble es un atenuante concreto: la persona
    podría apalancarse en él. Nombralo con su valor, si se conoce
    (valorColateralVehiculos es lo que se espera obtener al venderlos), y no
    pidas que lo ponga en garantía: eso lo decide cada institución.`,
  },
  { id: "score al centro", desde: "- Si varios temas clave (buró de bancos", hasta: "- Un campo null dentro de un tema consultado", nuevo: "" },
  {
    id: "null con su marca",
    desde: "- Un campo null dentro de un tema consultado",
    hasta: "- Si disponibilidad es null (un perfil viejo)",
    nuevo: `- sinRespuesta, dentro de un grupo, nombra los campos que están en null
  porque su fuente no contestó: vale lo mismo que un tema sin respuesta, sólo
  para esos campos. loQueSeVio trae lo que sí mostraron las demás fuentes
  sobre ellos: es un mínimo, no el total ("al menos").
- Un campo null que no está en sinRespuesta es un dato puntual que no aplica o
  no está disponible. No lo confundas con 0, que es un valor real
  (numeroDemandasComoDemandado: 0 es una señal positiva real, no "falta
  información").
`,
  },
  { id: "la salida", desde: "RECOMENDACIÓN\nAdemás del score", hasta: "\naccionesSugeridas: entre 2 y 4", nuevo: LA_SALIDA },
  {
    id: "condiciones",
    desde: "- No van montos, plazos, cuotas, tasas",
    hasta: "- No repitas missingInfo.",
    nuevo: `- Tienen que ser coherentes con la salida: si salidaBase pide requisitos, la
  primera acción es conseguirlos, dicha para esta persona.
- Las condiciones del crédito las calculan las reglas. Podés nombrar la
  oferta y el ingreso necesario tal como vienen; no propongas otro monto,
  plazo, cuota ni tasa, ni pidas garante o garantía.
`,
  },
  {
    id: "indicador de riesgo",
    desde: "- indicadorRiesgo: el riesgo crediticio general",
    hasta: "- indicadorHistorial: qué tan bueno",
    nuevo: `- indicadorRiesgo: el riesgo crediticio general, coherente con el score y con
  riesgo.nivel.
`,
  },
  {
    id: "reasoning",
    desde: "- reasoning: 3 a 6 líneas",
    hasta: "- positives y negatives: hechos concretos",
    nuevo: `- reasoning: 3 a 6 líneas, en tono profesional, que explican por qué: qué
  evidencia pesó más, qué tensión hubo entre el riesgo y la capacidad, por qué
  esa salida y no otra. La primera frase dice la salida, con su nombre de
  pantalla, y lo que la decide ("Aprobado con Requisitos: paga al día, pero la
  cuota de su deuda con bancos es una estimación y el resultado depende de
  ella."); el analista que lee sólo esa frase tiene que saber qué hacer. Si te
  moviste de lo que dan las reglas, decí por qué como un juicio sobre la
  persona. No escribas "salida base", "margen", "banda", "escalón" ni los
  códigos ("condicionado", "mal_comportamiento", "no_alcanza"), ni hables de
  "las reglas", "la regla" ni de atenuantes que "alcanzan": contá el hecho
  ("no está al día, su deuda no baja y su ingreso no creció"). El dinero va siempre con "$"
  ("$4.846"), nunca "USD". No abras
  describiendo un grupo, no repitas los indicadores en prosa ni pongas
  acciones. El reasoning contesta "¿por qué?", accionesSugeridas "¿qué hago?"
  y missingInfo "¿qué no se pudo confirmar?".
`,
  },
  {
    id: "campos de la respuesta",
    desde: "La respuesta es un único objeto JSON",
    hasta: null,
    nuevo: `La respuesta es un único objeto JSON con estos campos: salida, movimiento,
score, accionesSugeridas, indicadorRiesgo, indicadorHistorial, positives,
negatives, missingInfo y reasoning.`,
  },
];

// Sólo con la sección de Equifax. Los cortes de 30 y 60 días son los del borrador del #151, una propuesta a validar con el negocio.
const CORTES_DEL_BURO: Corte[] = [
  {
    id: "días del reporte",
    desde: "   - Equifax no da la calificación de la Superintendencia",
    hasta: "   - Equifax no da la calificación de la Superintendencia",
    nuevo: `   - diasDesdeElReporte: cuántos días tenía ese reporte el día de este
     análisis. Hasta 30, leelo como actual. Con más de 30, nombrá su fecha y
     tratá la cuota como aproximada. Con más de 60, si la decisión depende de
     la cuota o de la deuda, decí en missingInfo que hay que actualizar la
     consulta.
`,
  },
];

// Con la sección de Equifax los grupos 3 y 4 son otros y estos tramos no están. V20 sí está, pero su lectura (`lec.end.sin_historial`)
// es sobre la deuda del proveedor y no llega con buró (lecturasParaElModelo()): la frase se queda.
export const TRAMOS_QUE_NO_SE_CORTAN_CON_BURO = ["V01", "V02", "V03", "V04", "V05", "V06", "V07", "V20"];

// El criterio que el tramo mezclaba, donde estaba: cómo empieza su línea.
const ENTRADA_DEL_CRITERIO: Record<string, string> = {
  V02: "   - ",
  V12: "   - Pensión alimenticia: ",
  V13: "   impedimentoCargosPublicos: ",
  V16: "   - ",
  V21: "   - Negocio familiar: ",
  V22: "   - Su propio patrono: ",
  V23: "\n    nivelEducacion: ",
};

// Un tramo que empieza o termina a mitad de una frase: lo que hay que dejar para que lo de al lado se siga leyendo.
const EN_SU_LUGAR: Record<string, string> = { V06: ".", V08: "   - " };

/** Corta el texto a renglones de 76, con la sangría del grupo: igual que el resto del marco. */
function enRenglones(entrada: string, criterio: string): string {
  const salto = entrada.startsWith("\n") ? "\n" : "";
  const cuerpo = entrada.slice(salto.length);
  const esPunto = cuerpo.trimStart().startsWith("- ");
  const sangria = " ".repeat(cuerpo.length - cuerpo.trimStart().length + (esPunto ? 2 : 0));
  const renglones: string[] = [];
  let actual = cuerpo.trimEnd();
  // Después de un rótulo («nivelEducacion:») la frase sigue en minúscula.
  const frase = actual.endsWith(":") ? criterio[0].toLowerCase() + criterio.slice(1) : criterio;
  for (const palabra of frase.split(" ")) {
    if (actual.length + 1 + palabra.length > 76) {
      renglones.push(actual);
      actual = sangria + palabra;
    } else actual += ` ${palabra}`;
  }
  return salto + [...renglones, actual].join("\n");
}

function cortesDeLosTramos(conBuro: boolean): Corte[] {
  return TRAMOS_QUE_SACA_LA_V37.filter((t) => !conBuro || !TRAMOS_QUE_NO_SE_CORTAN_CON_BURO.includes(t.id)).map((t) => {
    if (!t.queda) return { id: t.id, desde: t.desde, hasta: t.hasta, nuevo: EN_SU_LUGAR[t.id] ?? "" };
    const entrada = ENTRADA_DEL_CRITERIO[t.id];
    if (!entrada) throw new Error(`${t.id}: tiene un criterio que queda y no se sabe dónde va`);
    return { id: t.id, desde: t.desde, hasta: t.hasta, nuevo: enRenglones(entrada, t.queda) + (t.hasta.startsWith("\n") ? "" : "\n") };
  });
}

// Todos los cortes se ubican sobre el texto original y se aplican de atrás para adelante: el orden de la lista no cambia el resultado.
function aplicar(texto: string, cortes: Corte[]): string {
  const unaVez = (marca: string, id: string) => {
    const i = texto.indexOf(marca);
    if (i < 0 || texto.indexOf(marca, i + 1) >= 0) {
      throw new Error(`marco-v37, ${id}: la marca no está, o está más de una vez: ${JSON.stringify(marca.slice(0, 50))}`);
    }
    return i;
  };
  const ubicados = cortes
    .map((c) => ({ ...c, inicio: unaVez(c.desde, c.id), fin: c.hasta === null ? texto.length : unaVez(c.hasta, c.id) }))
    .sort((a, b) => a.inicio - b.inicio);
  let salida = texto;
  for (let i = ubicados.length - 1; i >= 0; i--) {
    const c = ubicados[i];
    if (c.fin < c.inicio) throw new Error(`marco-v37, ${c.id}: termina antes de empezar`);
    if (i > 0 && c.inicio < ubicados[i - 1].fin) throw new Error(`marco-v37: ${ubicados[i - 1].id} y ${c.id} se pisan`);
    salida = salida.slice(0, c.inicio) + c.nuevo + salida.slice(c.fin);
  }
  return salida.replace(/\n{3,}/g, "\n\n");
}

const armado = new Map<boolean, string>();

/** El texto de marco-v37 para una persona: con la sección de Equifax si su perfil trae buroEquifax. */
export function marcoV37(conBuroEquifax: boolean): string {
  let texto = armado.get(conBuroEquifax);
  if (texto === undefined) {
    texto = aplicar(marcoConElBuro(conBuroEquifax), [...CORTES, ...(conBuroEquifax ? CORTES_DEL_BURO : []), ...cortesDeLosTramos(conBuroEquifax)]);
    armado.set(conBuroEquifax, texto);
  }
  return texto;
}
