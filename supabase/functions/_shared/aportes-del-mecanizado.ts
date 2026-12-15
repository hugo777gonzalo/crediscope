// Los aportes mensuales al IESS (`basesInternas.tiess`) armados desde el historial mecanizado
// (`trabajoHistoricosMecanizado`), para cuando la base interna no contesta.
//
// POR QUÉ. `nova_bases_internas` da HTTP 500 desde el 2026-12-08 y el proveedor no dijo cuándo la
// activa; es obligatoria, así que ninguna consulta pasaba a análisis. De lo que trae, las listas ya
// las cubre `pn_listas_control` y lo de la institución no va a venir (decisión del negocio); lo único
// sin otra fuente eran los aportes. El historial mecanizado es el mismo dato: medido el 2026-12-14
// sobre los 2.567 crudos del 2026-10-03, en 2.203 personas y 151.746 meses, el 100% de los meses de
// `tiess` están en el mecanizado, con el mismo salario, el mismo RUC y el mismo tipo de empleador
// (fecha de ingreso y ocupación, 1 diferencia en 159.693 pares; el nombre del empleador, 84 escritos
// distinto). Cada fila del mecanizado trae `baseDate` ("2018-1"), `personaIngreso.valor`,
// `rucEmpresa`, `nombreEmpresa`, `tipoEmpresa`, `cargo.nombre`, `fechaIngreso` y
// `fechaAfiliacionHasta` (milisegundos).
//
// QUÉ SE PIERDE, dicho: los créditos del BIESS que sólo ve la base interna (54 hipotecarios vigentes
// en 2.567 personas, 2,1%, y la tasa y la cuota pactadas de otros 173), las listas internas (no
// agregan nada sobre `pn_listas_control`: mismas personas en PEP y providencias) y lo de la institución,
// que no va a venir. Por eso la fuente reconstruida lleva `origen` y el historial con la institución
// queda «sin dato»: no se dice «no es cliente» de quien no se pudo mirar.
//
// La base interna real, cuando contesta, manda: esto sólo la reemplaza si falló.

import type { RespuestaProveedorInfo1 } from "./types.ts";

type AnyRecord = Record<string, unknown>;

export const ORIGEN_MECANIZADO = "trabajoHistoricosMecanizado";

// «dd/mm/aaaa» como lo escribe el IESS en `tiess`; vacío si no hay fecha. La fuente manda las fechas a
// medianoche de Ecuador (05:00 UTC): la fecha UTC es la misma.
function fechaDelIess(ms: unknown): string {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0) return "";
  const d = new Date(ms);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}

// «2018-1» o «2018-01»: la fuente no rellena el mes con cero.
function anioYMes(baseDate: unknown): { anio: number; mes: number } | null {
  const m = String(baseDate ?? "").match(/^(\d{4})-(\d{1,2})$/);
  if (!m) return null;
  const mes = Number(m[2]);
  return mes >= 1 && mes <= 12 ? { anio: Number(m[1]), mes } : null;
}

/**
 * Una fila de `tiess` por cada fila del mecanizado, con los nombres de campo que leen la
 * clasificación de ingresos, el perfil laboral y la capa de hechos. `ci` y `nomAfi` (la persona
 * misma, que el mecanizado no repite en cada fila) salen de la consulta.
 */
export function aportesDelMecanizado(filas: unknown[], cedula: string, nombreDeLaPersona: string | null): AnyRecord[] {
  const salida: AnyRecord[] = [];
  for (const f of filas) {
    const r = (f ?? {}) as AnyRecord;
    const periodo = anioYMes(r.baseDate);
    if (!periodo) continue; // sin mes no es un aporte que se pueda ubicar
    const ingreso = ((r.personaIngreso ?? {}) as AnyRecord).valor;
    salida.push({
      ci: cedula,
      rucEmp: r.rucEmpresa ?? null,
      tipEmp: r.tipoEmpresa ?? null,
      nomEmp: r.nombreEmpresa ?? null,
      nomAfi: nombreDeLaPersona,
      salario: ingreso === null || ingreso === undefined ? null : String(ingreso),
      fecIng: fechaDelIess(r.fechaIngreso),
      fecSal: fechaDelIess(r.fechaAfiliacionHasta),
      ocupacion: ((r.cargo ?? {}) as AnyRecord).nombre ?? null,
      anio: periodo.anio,
      mes: periodo.mes,
    });
  }
  return salida;
}

/** ¿La base interna de esta respuesta se armó con el mecanizado y no la contestó la fuente? */
export function esUnaBaseInternaReconstruida(resultado: unknown): boolean {
  return (resultado as AnyRecord | null | undefined)?.origen === ORIGEN_MECANIZADO;
}

/**
 * Si la base interna no contestó y el mecanizado sí, la deja contestada con los aportes de éste.
 * Con el mecanizado también caído (o apagado) no cambia nada: los aportes siguen sin fuente y la
 * consulta queda incompleta, como antes. Una base interna apagada por la configuración tampoco se
 * toca: fue una decisión de quien administra.
 */
export function conLosAportesDelMecanizado(raw: RespuestaProveedorInfo1, cedula: string): RespuestaProveedorInfo1 {
  const base = raw.basesInternas;
  const mecanizado = raw.trabajoHistoricosMecanizado;
  if (!base || (base.status !== "error" && base.status !== "faltante")) return raw;
  if (!mecanizado || mecanizado.status !== "ok") return raw;
  const filas = (mecanizado.data as AnyRecord | null | undefined)?.mecanizadoEmpleados;
  if (!Array.isArray(filas)) return raw;
  const persona = ((raw.general?.data as AnyRecord | undefined)?.personaNatural ?? {}) as AnyRecord;
  const nombre = typeof persona.nombre === "string" && persona.nombre.trim() !== "" ? persona.nombre : null;
  return {
    ...raw,
    basesInternas: {
      ...base,
      status: "ok",
      data: { tiess: aportesDelMecanizado(filas, cedula, nombre), tiessemp: [] } as never,
      origen: ORIGEN_MECANIZADO,
      // El motivo de la falla queda, para saber por qué hubo que reconstruirla.
    },
  };
}
