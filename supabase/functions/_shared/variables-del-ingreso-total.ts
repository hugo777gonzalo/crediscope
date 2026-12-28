// Las variables del predictor del ingreso total (total-v2): del crudo de Proveedor_Info_1 al vector con que aprendió el modelo
// (docs/propuesta-predictor-de-ingresos-para-todos.md, 13). Una sola implementación: la usan la consulta, el análisis y los guiones.
//
// Sale del CRUDO y no del perfil estandarizado porque así se armó la tabla de entrenamiento (q3_armar.py, fuera de git), y el perfil no
// guarda todo el historial de aportes. Cada cuenta repite la de allá, también las que se harían distinto: servir un número «mejor» que el
// que vio el modelo es darle uno que nunca vio. La paridad se midió con las 600 personas del segundo examen.
//
// El sexo, el estado civil y los hijos no entran (negocio, 2026-12-23), ni la cifra de ingreso de Equifax.
//
// AVISO: Node 24 ejecuta este archivo borrando los tipos (scripts/): sólo sintaxis que se pueda borrar.

type Registro = Record<string, unknown>;
export type CrudoPorFuente = Record<string, { status?: string; data?: unknown } | null | undefined>;

export const VARIABLES_DEL_INGRESO_TOTAL_VERSION = "variables-del-ingreso-total-v1";

export type CaminoDelIngreso = "1 dependiente" | "2 dependiente con RUC" | "3 independiente" | "4 obligado" | "5 sin sueldo ni RUC";

/** Las tres fuentes sin las que no hay nada que estimar: la edad, los aportes y el RUC. */
export const FUENTES_DEL_INGRESO_TOTAL = ["general", "basesInternas", "contribuyente"] as const;

export interface VariablesDelIngresoTotal {
  /** Por nombre, con `null` en lo que no se conoce. `saldo` es la deuda de hoy en Proveedor_Info_1. */
  variables: Record<string, number | null>;
  camino: CaminoDelIngreso;
  jubilado: boolean;
  /** El sueldo neto vigente que paga un tercero: el total no puede quedar por debajo. */
  sueldoNeto: number | null;
  /**
   * Sin sueldo en 36 meses, aporte propio en 12, RUC activo, pensión, bienes ni deudas de USD 500 o más: casi no hay con qué estimar. Son 8 de
   * 3.093 en la cartera (2026-12-25); cinco de ellos, con una deuda de menos de USD 320, un RUC cerrado o un sueldo de hace cinco años.
   */
  sinRastro: boolean;
}

// El entrenamiento expresa cada sueldo en salarios básicos de su año.
const SBU: Record<number, number> = { 2018: 386, 2019: 394, 2020: 400, 2021: 400, 2022: 425, 2023: 450, 2024: 460, 2025: 470, 2026: 482, 2027: 500 };
// El del entrenamiento: a él se llevan los sueldos de años anteriores.
const SBU_POR_OMISION = 482;
// Lo que queda del sueldo después del aporte personal, como en el entrenamiento.
const NETO_DEL_SUELDO = 0.9055;
const DIA = 86_400_000;

const objeto = (v: unknown): Registro => (v && typeof v === "object" && !Array.isArray(v) ? v as Registro : {});
const lista = (v: unknown): Registro[] => (Array.isArray(v) ? v.map(objeto) : []);
const numero = (v: unknown): number => {
  if (v === null || v === undefined || v === "") return 0;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error("un monto del crudo no es un número");
  return n;
};
const suma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const maximo = (xs: number[]) => (xs.length ? Math.max(...xs) : 0);

/** Una fecha del crudo: aaaa-mm-dd, aaaa/mm/dd, dd/mm/aaaa o dd-mm-aaaa. `null` si no se entiende. */
export function fechaDelCrudo(v: unknown): number | null {
  const s = typeof v === "string" ? v.trim() : "";
  let m = /^(\d{4})[-/](\d{2})[-/](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  m = /^(\d{2})[/-](\d{2})[/-](\d{4})/.exec(s);
  return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : null;
}

/** ¿Alcanza lo que contestó? Sin la edad, los aportes o el RUC falta la consulta, no el ingreso: se reconsulta. */
export function faltaParaElIngresoTotal(crudo: CrudoPorFuente): string[] {
  return FUENTES_DEL_INGRESO_TOTAL.filter((k) => {
    const estado = crudo[k]?.status;
    return k === "contribuyente" ? estado !== "ok" && estado !== "sin_datos" : estado !== "ok";
  });
}

/**
 * @param fecha AAAA-MM-DD, el día de la consulta en Ecuador. Devuelve `null` si no se conoce la edad.
 * @param corteIess AAAA-MM, el último mes que el IESS había informado ese día. Los meses desde el último aporte se cuentan contra el mes
 *   siguiente a ése y no contra el calendario: el modelo aprendió con el mes anterior ya informado, y en una consulta del día el IESS llega
 *  hasta dos meses atrás. Contado con el calendario, a 90 de 90 dependientes de la cartera les faltaba un mes de sueldo que nadie había
 *   informado todavía (2026-12-25): una entrada que el modelo casi no vio. El monto cambia poco; la entrada era la equivocada.
 */
export function variablesDelIngresoTotal(crudo: CrudoPorFuente, identificacion: string, fecha: string, corteIess?: string | null): VariablesDelIngresoTotal | null {
  const ref = Date.parse(`${fecha}T00:00:00Z`);
  if (!Number.isFinite(ref)) throw new Error("la fecha de la consulta no es válida");
  const anio = Number(fecha.slice(0, 4)), mes = Number(fecha.slice(5, 7));
  const D = (k: string) => objeto(crudo[k]?.data);
  const aniosHasta = (t: number) => Math.floor((ref - t) / DIA) / 365.25;

  // ---- la persona ----
  const general = D("general"), natural = objeto(general.personaNatural);
  const nacimiento = fechaDelCrudo(natural.fechaNacimiento);
  if (nacimiento === null) return null;
  const v: Record<string, number | null> = { edad: aniosHasta(nacimiento), anio_mes: anio + (mes - 1) / 12 };
  const nivel = objeto(objeto(general.nivelEducacion).nivelEducacion).nivel;
  const nivelEducativo = typeof nivel === "number" ? nivel : 0;
  const titulos = lista(D("titulos").titulos)
    .filter((t) => (fechaDelCrudo(t.fechaRegistro) ?? Infinity) < ref)
    .map((t) => objeto(objeto(t.titulo).nivelEducacion).nivel)
    .filter((n): n is number => typeof n === "number" && n !== 0);
  v.titulo_max = maximo(titulos);
  v.n_titulos = titulos.length;
  v.instr = Math.max(v.titulo_max, nivelEducativo) >= 7 ? 4 : nivelEducativo >= 6 || v.titulo_max >= 6 ? 3 : nivelEducativo >= 3 ? 2 : null;

  // ---- el RUC ----
  const ruc = lista(D("contribuyente").datosContribuyente)[0] ?? {};
  const inicio = fechaDelCrudo(ruc.fecha_inicio_actividades), suspension = fechaDelCrudo(ruc.fecha_suspension_definitiva), reinicio = fechaDelCrudo(ruc.fecha_reinicio_actividades);
  const tieneRuc = inicio !== null && inicio <= ref;
  const suspendido = suspension !== null && suspension <= ref && !(reinicio !== null && reinicio > suspension && reinicio <= ref);
  v.ruc = tieneRuc ? 1 : 0;
  v.ruc_activo = tieneRuc && !suspendido ? 1 : 0;
  v.ruc_antig = tieneRuc ? aniosHasta(inicio) : null;
  v.obligado = tieneRuc && ["S", "SI"].includes(String(ruc.obligado).toUpperCase()) ? 1 : 0;
  v.estab = lista(D("establecimientoActEconomica").datosEstablecimientoActEco).filter((e) => String(e.estado_establecimiento).startsWith("ABI")).length;

  // ---- los aportes, hasta el mes anterior: el sueldo que paga un tercero y el aporte propio ----
  const corte = /^(\d{4})-(\d{2})/.exec(corteIess ?? "");
  const mesDeRef = Math.min(anio * 12 + mes - 1, corte ? +corte[1] * 12 + +corte[2] : Infinity);
  const deTercero = new Map<number, number>(), propio = new Map<number, number>();
  for (const e of lista(D("basesInternas").tiess)) {
    const m = Math.trunc(Number(e.anio)) * 12 + Math.trunc(Number(e.mes)) - 1;
    if (!(m < mesDeRef)) continue;
    const tipo = String(e.tipEmp);
    const esPropio = String(e.rucEmp).slice(0, 10) === identificacion || ["32-", "23-", "33-"].some((x) => tipo.startsWith(x)) || /CAMPESIN|VOLUNTARIA|HOGAR/.test(tipo);
    const a = esPropio ? propio : deTercero;
    a.set(m, (a.get(m) ?? 0) + numero(e.salario) / (SBU[Math.trunc(Number(e.anio))] ?? SBU_POR_OMISION));
  }
  const meses = [...deTercero.keys()].sort((a, b) => a - b), ultimo = meses.at(-1);
  v.sal_n = meses.length;
  v.sal_hace = ultimo === undefined ? null : mesDeRef - ultimo;
  v.sal_ult = ultimo === undefined ? null : deTercero.get(ultimo)!;
  v.sal_max = meses.length ? Math.max(...deTercero.values()) : null;
  const doce = meses.slice(-12).map((m) => deTercero.get(m)!);
  v.sal_med12 = doce.length ? suma(doce) / doce.length : null;
  v.sueldo_vigente = ultimo !== undefined && mesDeRef - ultimo <= 3 ? 1 : 0;
  const ultimoPropio = propio.size ? Math.max(...propio.keys()) : null;
  v.propio_ult = ultimoPropio === null ? null : propio.get(ultimoPropio)!;
  v.propio_n = propio.size;
  v.propio_hace = ultimoPropio === null ? null : mesDeRef - ultimoPropio;

  // ---- la nómina, las compañías y los bienes ----
  const nomina = new Map<number, { n: number; total: number }>();
  for (const e of lista(D("empleados").empleados)) {
    const m = Math.trunc(Number(e.anio)) * 12 + Math.trunc(Number(e.mes)) - 1;
    if (!(m <= mesDeRef) || String(e.ci).padStart(10, "0") === identificacion) continue;
    const x = nomina.get(m) ?? { n: 0, total: 0 };
    nomina.set(m, { n: x.n + 1, total: x.total + numero(e.salario) });
  }
  const mesDeNomina = nomina.size ? Math.max(...nomina.keys()) : null;
  const deNomina = mesDeNomina !== null && mesDeRef - mesDeNomina <= 6 ? nomina.get(mesDeNomina)! : { n: 0, total: 0 };
  v.empleados = deNomina.n;
  v.nomina = deNomina.total;
  const inmuebles = lista(D("bienesInmueble").bienesInmueble).map((b) => numero(objeto(b.bienInmueble).valorTotal));
  v.inmuebles = inmuebles.length;
  v.inm_valor = suma(inmuebles);
  const companias = lista(D("inversiones").inversiones);
  v.companias = companias.length;
  v.cia_capital = suma(companias.map((c) => numero(c.capital)));
  // El vehículo comprado en los últimos 60 días puede ser el del crédito que se pide.
  const vehiculos = lista(D("vehiculos").personaVehiculo).filter((x) => {
    const compra = fechaDelCrudo(x.fechaCompraRegistro);
    if (compra !== null && compra >= ref - 60 * DIA) return false;
    return !!x.fechaCompraRegistro || numero(x.anioModelo) < anio;
  });
  const valores = vehiculos.map((x) => Math.max(numero(x.precioComercial), numero(x.valorAvaluo)));
  v.veh = vehiculos.length;
  v.veh_valor = suma(valores);
  v.veh_max = maximo(valores);
  v.veh_anio = vehiculos.length ? anio - Math.max(...vehiculos.map((x) => Math.trunc(numero(x.anioModelo)))) : null;
  v.veh_trabajo = vehiculos.filter((x) => /CAMION$|TRACTO|BUS|ESPECIAL/.test(String(x.clase)) || /PUBLIC/.test(String(x.codigoTipoServicio))).length;

  // ---- la deuda de hoy y los préstamos del BIESS ----
  const deTitular = (k: string) => lista(D(k).datosSuper).filter((e) => e.riesgo === "T");
  const saldo = (e: Registro) => numero(e.saldoVigente) + numero(e.noDevengaInteres) + numero(e.saldomora);
  v.saldo = suma([...deTitular("buroCreditoSuper"), ...deTitular("buroCreditoDiners")].map(saldo)) + suma(lista(D("buroCreditoCoop").datosSuper).map((e) => numero(e.val_saldo_total)));
  const prestamo = (k: string) => maximo(lista(D(k).prestamos).filter((p) => (fechaDelCrudo(p.fechaConcesion) ?? Infinity) < ref).map((p) => numero(p.valorPrestamo)));
  v.biess_q = prestamo("creditoQuirografario");
  v.biess_h = prestamo("creditoHipotecario");
  const trae = (x: unknown) => (Array.isArray(x) ? x.length > 0 : !!x && (typeof x !== "object" || Object.keys(x).length > 0));
  v.jubilado = trae(D("jubilados").trabajos) || trae(D("pensionista").pensionista) ? 1 : 0;

  // ---- el camino ----
  const conSueldo = v.sueldo_vigente === 1 && (v.sal_ult ?? 0) > 0.3, activo = v.ruc_activo === 1;
  const camino: CaminoDelIngreso = conSueldo ? (activo ? "2 dependiente con RUC" : "1 dependiente") : activo ? (v.obligado ? "4 obligado" : "3 independiente") : "5 sin sueldo ni RUC";
  const reciente = (n: number | null, tope: number) => n !== null && n <= tope;
  const sinRastro = !v.sueldo_vigente && !activo && !v.jubilado && !reciente(v.sal_hace, 36) && !reciente(v.propio_hace, 12) && v.saldo < 500 && !v.veh && !v.inmuebles && !v.companias;
  // Un sueldo de 2027 vuelve a dólares con el salario básico de 2027: con el de 2026, uno de $1.000 quedaría en $964.
  const sbuDelSueldo = ultimo === undefined ? SBU_POR_OMISION : Math.max(SBU_POR_OMISION, SBU[Math.floor(ultimo / 12)] ?? SBU_POR_OMISION);
  return { variables: v, camino, jubilado: v.jubilado === 1, sueldoNeto: conSueldo ? v.sal_ult! * sbuDelSueldo * NETO_DEL_SUELDO : null, sinRastro };
}
