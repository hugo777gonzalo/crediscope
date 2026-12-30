// El riesgo mira también el buró de la institución (Equifax) cuando la persona tiene un reporte (negocio, 2026-12-23: «la información es
// integral»). Reemplaza a V6, que calculaba el nivel sin buró y sólo le dejaba a la IA bajar citando una mora grave.
//
// Las reglas son las mismas de R2, R3 y R4: acá sólo se arma la entrada. Qué manda cuando las dos fuentes hablan de lo mismo:
// - Por sistema (bancos y tarjeta Diners, cooperativas, BIESS), lo de hoy lo dice la fuente con el corte más reciente; en el empate, Equifax,
//   que trae días y dólares donde el proveedor trae una letra. Nunca se suman: es la misma deuda.
// - Las deudas de bancos en las que la persona es garante las trae sólo el proveedor (de 41 personas que lo son, Equifax no trajo ninguna): quedan.
// - Si el corte del proveedor es posterior, lo que Equifax mostraba pasa a ser un mes de la historia, no la mora de hoy.
// - El sector comercial de Equifax se suma como mora de hoy; el retail del proveedor sigue siendo historial (son otras empresas, a julio de 2025).
// - La historia de 24 meses sale siempre de Equifax: el proveedor no la tiene.
//
// Un reporte de más de seis meses (la primera ventana del decaimiento) no dice cómo está hoy la persona: no se usa.
// Función pura sobre la estructura guardada de la consulta; una anterior a `equifax-estructura-v4` no trae las operaciones y es un error usarla.

import type { MesConMora, OperacionParaElRiesgo } from "../equifax-estructura.ts";
import type { EstandarDeLaInstitucion } from "../estandar/estandar.ts";
import { exigirEstandarValido } from "../estandar/validar-estandar.ts";
import type { EntradaDeRiesgo, MesDeHistoria, OperacionDeRiesgo, Sector } from "./entrada.ts";
import { mesesEntre } from "./historial.ts";

type Registro = Record<string, unknown>;
type Fuente = "bancos" | "cooperativas" | "biess";

const SECTOR: Record<MesConMora["sistema"], Sector> = { bancos: "sbs", cooperativas: "seps", comercial: "comercial" };
const DEL_PROVEEDOR: Record<Fuente, ReadonlyArray<OperacionDeRiesgo["sistema"]>> = { bancos: ["bancos", "tarjeta_diners"], cooperativas: ["cooperativas"], biess: ["iess_biess"] };
const mesDe = (fecha: string | null | undefined) => fecha?.slice(0, 7) ?? "";
const ultimoCorte = (fechas: Array<string | null>) => fechas.map(mesDe).sort().at(-1) ?? "";
const redondear = (n: number) => Math.round(n * 100) / 100;

function operacionDelBuro(o: OperacionParaElRiesgo, i: number): OperacionDeRiesgo {
  return {
    clave: `buro-${i + 1}`, delBuro: true, sistema: o.esDelBiess ? "iess_biess" : o.sistema, sector: SECTOR[o.sistema], rol: o.rol, calificacion: null,
    diasDeMora: o.diasDeMora, saldoVencido: o.vencidoUsd, saldoNoDevenga: o.noDevengaInteresesUsd, saldoEnDemanda: o.demandaJudicialUsd,
    saldoCastigado: o.carteraCastigadaUsd, saldoVigente: o.porVencerUsd, cuotaMensual: o.cuotaMensualUsd,
    saldoTotal: o.sistema === "cooperativas" ? o.saldoDeudaUsd : null, fechaDelDato: o.fechaDeCorte,
  };
}

/** La entrada del riesgo con lo que dice el reporte de Equifax. Sin reporte, o con uno viejo, la misma entrada. */
export function conElBuro(entrada: EntradaDeRiesgo, buro: { estructura: Registro; consultadoEl: string } | null, estandar: EstandarDeLaInstitucion): EntradaDeRiesgo {
  if (!buro) return entrada;
  const e = exigirEstandarValido(estandar);
  // El reloj no puede ser anterior a un dato que se lee.
  const fechaDeLaConsulta = new Date(buro.consultadoEl) > new Date(entrada.fechaDeLaConsulta) ? buro.consultadoEl : entrada.fechaDeLaConsulta;
  if (mesesEntre(buro.consultadoEl, fechaDeLaConsulta) >= e.riesgo.historial.decaimientoEnMeses[0]) return entrada;
  const crudas = buro.estructura.operacionesParaElRiesgo;
  // null: Equifax no mandó el detalle. undefined: una estructura vieja, que hay que rehacer desde el crudo antes de analizar.
  if (crudas === undefined) throw new Error("la estructura de Equifax es anterior a equifax-estructura-v4: hay que rehacerla desde su crudo");
  if (crudas === null) return entrada;

  const delBuro = (crudas as OperacionParaElRiesgo[]).map(operacionDelBuro);
  const historia = new Map<string, MesDeHistoria>();
  for (const m of (buro.estructura.mesesConMoraPorSistema ?? []) as MesConMora[]) {
    historia.set(`${m.mes} ${SECTOR[m.sistema]}`, { mes: m.mes, sector: SECTOR[m.sistema], diasDeMoraMaxima: m.maximoDiasDeMora, vencido: m.vencidoUsd, castigado: m.castigadoUsd, enDemanda: m.demandaJudicialUsd });
  }

  const operaciones = entrada.operaciones.filter((o) => o.sistema === "comercial");
  operaciones.push(...delBuro.filter((o) => o.sistema === "comercial"));
  const mandaElBuro: Record<Fuente, boolean> = { bancos: true, cooperativas: true, biess: true };
  for (const fuente of ["bancos", "cooperativas", "biess"] as const) {
    const deEsta = (o: OperacionDeRiesgo) => DEL_PROVEEDOR[fuente].includes(o.sistema);
    const suyas = entrada.operaciones.filter(deEsta);
    const nuestras = delBuro.filter(deEsta);
    // Sin operaciones en Equifax, su corte es el del reporte.
    const corte = nuestras.length ? ultimoCorte(nuestras.map((o) => o.fechaDelDato)) : mesDe(buro.consultadoEl);
    mandaElBuro[fuente] = ultimoCorte(suyas.map((o) => o.fechaDelDato)) <= corte;
    operaciones.push(...(mandaElBuro[fuente] ? nuestras : suyas));
    if (mandaElBuro[fuente] && !nuestras.some((o) => o.rol === "garante")) operaciones.push(...suyas.filter((o) => o.rol === "garante"));
    if (mandaElBuro[fuente]) continue;
    // Lo que Equifax mostraba en su corte, ya pasado. La historia puede traer ese mes: no se suma dos veces.
    const conMora = nuestras.filter((o) => o.rol === "titular" && (o.diasDeMora ?? 0) > e.riesgo.moraVigente.masDeDias);
    if (conMora.length === 0 || historia.has(`${corte} ${conMora[0].sector}`)) continue;
    historia.set(`${corte} ${conMora[0].sector}`, {
      mes: corte, sector: conMora[0].sector, diasDeMoraMaxima: Math.max(...conMora.map((o) => o.diasDeMora ?? 0)),
      vencido: redondear(conMora.reduce((a, o) => a + (o.saldoVencido ?? 0), 0)),
      castigado: redondear(conMora.reduce((a, o) => a + (o.saldoCastigado ?? 0), 0)),
      enDemanda: redondear(conMora.reduce((a, o) => a + (o.saldoEnDemanda ?? 0), 0)),
    });
  }

  const evolucion = (buro.estructura.evolucion ?? null) as Registro | null;
  const variacion = evolucion?.variacionDeLaDeuda12MesesPorcentaje;
  const hoyUsd = evolucion?.deudaActualUsd;
  const hace12MesesUsd = evolucion?.deudaHace12MesesUsd;
  const sobreendeudamiento = ((buro.estructura.scores ?? null) as Registro | null)?.nivelDeSobreendeudamiento;
  const creditos = (buro.estructura.creditosOtorgados ?? null) as Registro | null;
  const ultimaConcesion = creditos?.fechaDeLaUltimaConcesion;
  const tomoOtroCredito = typeof ultimaConcesion === "string" && mesesEntre(ultimaConcesion, buro.consultadoEl) < 12;

  return {
    ...entrada,
    fechaDeLaConsulta,
    conBuro: true,
    operaciones,
    // El detalle de Equifax trae los tres sistemas y el BIESS: lo que el proveedor no contestó queda medido.
    fuentesSinRespuesta: entrada.fuentesSinRespuesta.filter((f) => f !== "comercial" && !mandaElBuro[f]),
    saldoTotalCooperativas: mandaElBuro.cooperativas
      ? redondear(delBuro.filter((o) => o.sistema === "cooperativas" && o.rol === "titular").reduce((a, o) => a + (o.saldoTotal ?? 0), 0))
      : entrada.saldoTotalCooperativas,
    historialMensual: [...historia.values()].sort((a, b) => a.mes.localeCompare(b.mes)),
    deudaDelBuro: typeof hoyUsd === "number" && typeof hace12MesesUsd === "number" ? { hoyUsd, hace12MesesUsd } : null,
    sobreendeudamientoAlto: typeof sobreendeudamiento === "string" ? sobreendeudamiento === "alto" : null,
    // Con una operación nueva en el año, una deuda menor no es endeudamiento a la baja. Equifax calcula la serie con todos los roles.
    bajaDelEndeudamiento12Meses: typeof variacion !== "number" ? null : tomoOtroCredito ? 0 : Math.max(0, -variacion / 100),
  };
}
