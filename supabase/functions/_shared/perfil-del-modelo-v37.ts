// El perfil del modelo de marco-v37 (paso 4a de docs/plan-marco-v37.md). SIN CONECTAR: el análisis sigue leyendo
// armarPerfilDelModelo() con marco-v36, byte a byte igual, hasta que la v37 se despliegue entera (4a, 4b y 4c).
//
// Parte del mensaje de la v36 y le cambia tres cosas:
//   1. **El null con su marca.** Un campo cuya fuente no contestó llega en null y su grupo lo nombra en `sinRespuesta`: la v36 lee el
//      valor que escribía estructura-v24 (0, false, «sin demandas»). Medido el 2026-12-23: a 566 a 690 personas de 3.766 les falta
//      alguno. Lo que sí contestaron las demás fuentes no se pierde: va aparte, en `loQueSeVio`. Sin eso, una mora del BIESS de 184
//      días y los empleos vigentes de 17 personas quedarían en un null.
//   2. **Las lecturas** (hechos/senales/lecturas.ts) que se cumplen, y el nombre de las que no se pudieron medir.
//   3. **P61 y V11**: del valor de los vehículos llega sólo el colateral.
// E9-1 (la operación con la institución ya está en la deuda de bancos) llega como lectura: `lec.inst.ya_en_bancos`.
//
//   4. **Los días desde el reporte de Equifax**, y los veredictos de las reglas (veredictos-del-modelo-v37.ts) si se pasan.
//
// Falta de 4a: el bloque del ingreso con su escalera, que espera la revisión del predictor.

import { camposSinDato, GRUPOS_CON_SIN_DATO } from "./campos-sin-dato.ts";
import { catalogoCompleto } from "./hechos/indice.ts";
import { CATALOGO_DE_LECTURAS } from "./hechos/senales/lecturas.ts";
import { fechaEnEcuador } from "./equifax-estructura.ts";
import type { Senal } from "./hechos/tipos.ts";
import { armarPerfilDelModelo, type BuroDeLaInstitucion, limpiarValores, RUTAS_QUE_NO_LLEGAN } from "./perfil-del-modelo.ts";

type Registro = Record<string, unknown>;
const objeto = (v: unknown): Registro | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Registro) : null);

/** P61 y V11: ninguna es lo que se espera obtener al vender el vehículo; `valorColateralVehiculos` ya elige entre ellas. */
export const VALORES_DE_VEHICULOS_QUE_NO_LLEGAN = ["valorAvaluoVehiculos", "valorComercialTotalVehiculos", "valorVentaTotalVehiculos", "valorPromedioTotalVehiculos"];

/** Las que se dicen aunque no se cumplan: el marco pide no mencionar la pensión de quien no la tiene. */
export const LECTURAS_QUE_SE_DICEN_SIN_CUMPLIRSE = ["lec.jud.pension.estado"];

// El modelo lee estos campos con otro nombre.
const OTRO_NOMBRE: Record<string, string> = { "comportamientoBancario.numeroCreditosFormales": "numeroPrestamosIessBiess" };

// fuentesIngreso llega como la lectura del analista (ingresosDelPerfilDelModelo()), con otros campos que el perfil guardado: qué
// campos de esa lectura salen de cada uno guardado. El segmento, los aportes y los documentos no están: con una fuente caída son la
// mejor lectura de lo que sí contestó, y `segmentoConLoQueContesto` lo dice.
const DE_FUENTES_INGRESO: Record<string, string[]> = {
  pisoIngresoMensualReportado: ["ingresoReportadoIess", "esIngresoMinimoSbu"],
  corteIessUsado: ["informacionIess"],
  apareceEnUltimoCorte: ["sinInformacionActualEnElIess", "mesesSinAportar"],
  "detalle.continuidadLaboral": ["estabilidad"],
  "detalle.mesesConAporteUltimos12": ["estabilidad"],
};

// De qué partes del endeudamiento es cada campo. `conBuro`: las que trae el buró de la institución no dependen de estos.
const DEL_ENDEUDAMIENTO: Array<{ campo: string; partes: string[]; conBuro: boolean }> = [
  { campo: "comportamientoBancario.saldoTotalVigente", partes: ["deudaPropiaBancos", "deudaPropiaTotal"], conBuro: false },
  { campo: "comportamientoBancario.deudaEnAtraso", partes: ["deudaPropiaBancos", "deudaPropiaTotal", "deudaEnAtrasoTotal"], conBuro: false },
  { campo: "comportamientoBancario.totalDeudaRetail", partes: ["deudaPropiaRetail", "deudaPropiaTotal"], conBuro: true },
  { campo: "comportamientoBancario.valorVencidoRetail", partes: ["deudaEnAtrasoTotal"], conBuro: true },
  { campo: "comportamientoCooperativas.saldoTotal", partes: ["deudaPropiaCooperativas", "deudaPropiaTotal"], conBuro: false },
  { campo: "comportamientoCooperativas.saldoEnMora", partes: ["deudaEnAtrasoTotal"], conBuro: false },
  { campo: "comportamientoCooperativas.cuotaMensualTotal", partes: ["cuotaMensualConocida"], conBuro: false },
];

const diceAlgo = (v: unknown): boolean =>
  v !== null && v !== undefined && v !== false && v !== 0 && v !== "" && !(Array.isArray(v) && v.length === 0) && !(objeto(v) && Object.keys(v as Registro).length === 0);

const NO_LLEGAN = new Set(RUTAS_QUE_NO_LLEGAN);

/** El null y la marca, sobre el perfil del modelo ya armado con los valores de antes. */
function conLaMarca(modelo: Registro, guardado: Registro, conBuro: boolean): void {
  const faltan = new Set<string>();
  for (const grupo of GRUPOS_CON_SIN_DATO) for (const campo of camposSinDato(guardado[grupo])) faltan.add(`${grupo}.${campo}`);
  if (faltan.size === 0) return;

  for (const grupo of GRUPOS_CON_SIN_DATO) {
    const g = objeto(modelo[grupo]);
    if (!g || grupo === "fuentesIngreso") continue;
    const sinRespuesta: string[] = [];
    const loQueSeVio: Registro = {};
    for (const campo of camposSinDato(guardado[grupo])) {
      const ruta = `${grupo}.${campo}`;
      const nombre = OTRO_NOMBRE[ruta] ?? campo;
      // Lo que no llega (identificadores, lo del predictor, lo que el buró reemplaza) tampoco se nombra.
      if (NO_LLEGAN.has(ruta) || !(nombre in g)) continue;
      // El valor sale del modelo y no de la marca: ya está sin el nombre del empleador y con los campos apagados en null.
      if (diceAlgo(g[nombre])) loQueSeVio[nombre] = g[nombre];
      g[nombre] = null;
      sinRespuesta.push(nombre);
    }
    if (sinRespuesta.length) g.sinRespuesta = sinRespuesta;
    if (Object.keys(loQueSeVio).length) g.loQueSeVio = loQueSeVio;
  }

  const ingresos = objeto(modelo.fuentesIngreso);
  if (ingresos) {
    const sinRespuesta = [...new Set(Object.entries(DE_FUENTES_INGRESO).filter(([c]) => faltan.has(`fuentesIngreso.${c}`)).flatMap(([, campos]) => campos))].filter((c) => c in ingresos);
    for (const c of sinRespuesta) ingresos[c] = null;
    if (sinRespuesta.length) ingresos.sinRespuesta = sinRespuesta;
    if (faltan.has("fuentesIngreso.segmento")) ingresos.segmentoConLoQueContesto = true;
    // Un «no» que sólo dice que la fuente no contestó; un «sí» lo vio otra fuente y se queda.
    const pl = objeto(ingresos.perfilLaboral);
    const soloSiEs = (clave: string, falta: boolean) => {
      if (pl && falta && pl[clave] === false) pl[clave] = null;
    };
    const sinAportes = faltan.has("fuentesIngreso.pisoIngresoMensualReportado");
    soloSiEs("trabajaParaUnTercero", sinAportes);
    soloSiEs("aportaSinRucActivo", sinAportes);
    soloSiEs("tieneEmpleados", faltan.has("laboral.numeroEmpleadosRegistrados"));
  }

  const deuda = objeto(modelo.endeudamiento);
  if (deuda) {
    const sinRespuesta = [...new Set(DEL_ENDEUDAMIENTO.filter((d) => faltan.has(d.campo) && (!conBuro || d.conBuro)).flatMap((d) => d.partes))].filter((p) => p in deuda);
    for (const p of sinRespuesta) deuda[p] = null;
    if (sinRespuesta.length) deuda.sinRespuesta = sinRespuesta;
  }
}

const CAMPO_DEL_HECHO = new Map(catalogoCompleto().map((c) => [c.codigo, c.campoDelPerfil]));
const LECTURA = new Map(CATALOGO_DE_LECTURAS.map((c) => [c.codigo, c]));
// Con el buró de la institución, lo de bancos y cooperativas del proveedor no llega: una lectura sobre eso contradiría al buró.
const LA_REEMPLAZA_EL_BURO = /^lec\.(ban|coop|end)\./;

/** Las lecturas que llegan: las que se cumplen con su código, su valor y su texto; de las que no se pudieron medir, sólo de qué son. */
export function lecturasParaElModelo(lecturas: Senal[], camposDeshabilitados: Set<string> = new Set(), conBuro = false): { lecturas: Registro[]; lecturasSinMedir: string[] } {
  const salida = { lecturas: [] as Registro[], lecturasSinMedir: [] as string[] };
  for (const s of lecturas) {
    const c = LECTURA.get(s.codigo);
    if (!c || (conBuro && LA_REEMPLAZA_EL_BURO.test(s.codigo))) continue;
    // Un campo que el administrador apagó no vuelve a entrar por una lectura que lo cita.
    if (c.lee.some((h) => camposDeshabilitados.has(CAMPO_DEL_HECHO.get(h) ?? ""))) continue;
    if (s.estado === "no_se_puede_medir") salida.lecturasSinMedir.push(c.descripcion);
    else if (s.estado === "se_cumple" || LECTURAS_QUE_SE_DICEN_SIN_CUMPLIRSE.includes(s.codigo)) {
      salida.lecturas.push({ codigo: s.codigo, valor: s.valor, texto: s.texto ?? c.descripcion });
    }
  }
  return salida;
}

export interface EntradaDelPerfilV37 {
  perfil: Registro;
  /** De `derivarLecturas()` sobre los hechos de la misma consulta, con la fecha del análisis. */
  lecturas: Senal[];
  camposDeshabilitados?: Set<string>;
  buro?: BuroDeLaInstitucion | null;
  ahora?: Date | null;
  /** De `veredictosParaElModelo()`. */
  veredictos?: Registro | null;
}

const DIA = 86_400_000;
/** Días de calendario de Ecuador entre el reporte y el análisis: el modelo no sabe qué día es hoy y no puede restar. */
function diasDesdeElReporte(fechaDelReporte: unknown, ahora: Date | null | undefined): number | null {
  if (typeof fechaDelReporte !== "string" || !ahora) return null;
  const dias = Math.round((Date.parse(fechaEnEcuador(ahora.toISOString())) - Date.parse(fechaDelReporte)) / DIA);
  return Number.isFinite(dias) && dias >= 0 ? dias : null;
}

export function armarPerfilDelModeloV37(e: EntradaDelPerfilV37): Registro {
  const apagados = e.camposDeshabilitados ?? new Set<string>();
  const conBuro = Boolean(e.buro?.estructura);
  const { disponibilidad, ...modelo } = armarPerfilDelModelo(e.perfil, apagados, e.buro ?? null, e.ahora ?? null);
  conLaMarca(modelo, e.perfil, conBuro);
  const patrimonio = objeto(modelo.patrimonio);
  if (patrimonio) for (const c of VALORES_DE_VEHICULOS_QUE_NO_LLEGAN) delete patrimonio[c];
  // Lo decía el marco (P16): sin esto, la deuda total se lee como si trajera también la del BIESS. Con buró lo dice su sección.
  const deuda = objeto(modelo.endeudamiento);
  if (deuda && !conBuro) deuda.deudaPropiaTotalNoIncluye = "los préstamos del IESS/BIESS (comportamientoBancario.saldoPrestamosIessBiess): se nombran aparte";
  const reporte = objeto(modelo.buroEquifax);
  if (reporte) {
    const { fechaDelReporte, ...resto } = reporte;
    modelo.buroEquifax = { fechaDelReporte, diasDesdeElReporte: diasDesdeElReporte(fechaDelReporte, e.ahora), ...resto };
  }
  const veredictos = e.veredictos ? (limpiarValores(e.veredictos) as Registro) : {};
  // Los veredictos primero: la IA parte de ahí. Las lecturas, después de la disponibilidad y antes de los datos: dicen cómo se leen.
  return { ...veredictos, disponibilidad, ...(limpiarValores(lecturasParaElModelo(e.lecturas, apagados, conBuro)) as Registro), ...modelo };
}

