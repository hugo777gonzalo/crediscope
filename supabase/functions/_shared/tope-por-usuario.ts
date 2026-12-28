// Cuántas personas puede consultar por día una cuenta desde la pantalla, y cuándo avisar que consulta más de lo normal
// (auditoría externa, E8). Hasta acá una cuenta robada podía recorrer la población entera: cada consulta quedaba anotada y nada la frenaba.
//
// EL TOPE es sólo de lo que se hace con una sesión de usuario, por fuente (Proveedor_Info_1 y Aval se cuentan aparte: la misma persona pasa
// por las dos). Los lotes, los guiones y la API no llevan tope: son del administrador, declaran su base legal y su volumen es a propósito.
// De ésos se AVISA (`avisosPorVolumen`, lo llama el vigía).
//
// EL VALOR vive en config_operativa y lo cambia el administrador; el cambio queda en audit_log (161). Sin la fila rige el de acá. Medido el
// 2026-12-28: en 60 días, nadie pasó de 2 consultas en un día desde la pantalla.

import { inicioDelDiaEcuador } from "./vigencia-mensual.ts";

export const CLAVE_DEL_TOPE = "tope_consultas_por_usuario";
export const TOPE_POR_USUARIO_POR_DEFECTO = 100;

/** Lo que anota en audit_log cada fuente al consultar. */
export type AccionDeConsulta = "client.structure" | "aval.consulta";
const ACCIONES_CON_PERSONA = ["client.structure", "aval.consulta", "lote.consulta"];

// deno-lint-ignore no-explicit-any
type Base = any;

/** Un valor que no es un entero de 1 en adelante no apaga el tope: rige el de por defecto. */
export function topeValido(valor: unknown): number {
  const n = typeof valor === "number" ? valor : Number.NaN;
  return Number.isInteger(n) && n >= 1 ? n : TOPE_POR_USUARIO_POR_DEFECTO;
}

export async function leerElTope(db: Base): Promise<number> {
  const { data, error } = await db.from("config_operativa").select("valor").eq("clave", CLAVE_DEL_TOPE).maybeSingle();
  if (error) throw new Error(`No se pudo leer el tope de consultas: ${error.message}`);
  return topeValido(data?.valor);
}

async function contar(db: Base, actorId: string, acciones: string[], desde: Date, soloPantalla: boolean): Promise<number> {
  let q = db.from("audit_log").select("id", { count: "exact", head: true }).eq("actor", actorId).in("action", acciones).gte("created_at", desde.toISOString());
  // `origen` lo llevan el guion y la API; la pantalla no manda nada.
  if (soloPantalla) q = q.is("meta->>origen", null);
  const { count, error } = await q;
  if (error || typeof count !== "number") throw new Error(`No se pudieron contar las consultas de la cuenta: ${error?.message ?? "sin cuenta"}`);
  return count;
}

export type RespuestaDelTope = { ok: true } | { ok: false; status: 429 | 503; error: string };

/** Antes de consultar. Si no se puede contar, no se consulta: sin el número no hay tope (el mismo criterio que Equifax). */
export async function revisarElTope(db: Base, actorId: string, accion: AccionDeConsulta, ahora: Date = new Date()): Promise<RespuestaDelTope> {
  let tope: number, hoy: number;
  try {
    [tope, hoy] = await Promise.all([leerElTope(db), contar(db, actorId, [accion], inicioDelDiaEcuador(ahora), true)]);
  } catch (err) {
    console.error("tope por usuario:", (err as Error).message);
    return { ok: false, status: 503, error: "No se pudo comprobar cuántas consultas hizo tu cuenta hoy. No se consultó a la persona; probá de nuevo en unos minutos." };
  }
  if (hoy < tope) return { ok: true };
  return {
    ok: false, status: 429,
    error: `Tu cuenta llegó al tope de ${tope} consultas por día. Podés seguir mañana, o pedirle al administrador que lo suba en Costos, Avisos.`,
  };
}

export interface UsoDeUnaCuenta { id: string; rol: string; pantalla: number; total: number }
export interface AvisoDeVolumen { referencia: string; titulo: string; cuerpo: string }

/** Qué avisar de lo consultado hoy. Uno por cuenta, día y nivel; la cuenta va por su código, no por su nombre (el aviso sale por Telegram). */
export function avisosPorVolumen(usos: UsoDeUnaCuenta[], tope: number, dia: string): AvisoDeVolumen[] {
  const avisos: AvisoDeVolumen[] = [];
  for (const u of usos) {
    const cuenta = `cuenta ${u.id.slice(0, 8)} (${u.rol})`;
    if (u.pantalla >= tope) {
      avisos.push({ referencia: `${dia}:${u.id}:tope`, titulo: `CrediScope: la ${cuenta} llegó al tope del día`,
        cuerpo: `Hizo ${u.pantalla} consultas desde la pantalla; el tope es ${tope}. No puede consultar más hasta mañana. Si no era esperable, cerrá su sesión y cambiá la contraseña.` });
    } else if (u.pantalla >= tope / 2) {
      avisos.push({ referencia: `${dia}:${u.id}:mitad`, titulo: `CrediScope: la ${cuenta} consulta más de lo habitual`,
        cuerpo: `Van ${u.pantalla} consultas desde la pantalla hoy; el tope es ${tope}. Es un aviso, no frena nada.` });
    }
    // Lote, guion o API: sin tope, pero que alguien se entere.
    if (u.total - u.pantalla >= tope) {
      avisos.push({ referencia: `${dia}:${u.id}:masiva`, titulo: "CrediScope: consulta masiva en curso",
        cuerpo: `A nombre de la ${cuenta} van ${u.total - u.pantalla} consultas por lote, guion o API hoy. Es un aviso, no frena nada.` });
    }
  }
  return avisos;
}

/** El uso de hoy de cada cuenta con rol. Cuenta por cuenta: bajar las filas cortaría en 1.000. `pantalla` es la fuente que más consultó. */
export async function usoDeHoy(db: Base, ahora: Date = new Date()): Promise<UsoDeUnaCuenta[]> {
  const desde = inicioDelDiaEcuador(ahora);
  const { data, error } = await db.from("profiles").select("id, rol").in("rol", ["analista", "admin"]);
  if (error) throw new Error(error.message);
  return await Promise.all((data ?? []).map(async (p: { id: string; rol: string }) => {
    const [estructura, aval, sesion, total] = await Promise.all([
      contar(db, p.id, ["client.structure"], desde, true),
      contar(db, p.id, ["aval.consulta"], desde, true),
      contar(db, p.id, ["client.structure", "aval.consulta"], desde, true),
      contar(db, p.id, ACCIONES_CON_PERSONA, desde, false),
    ]);
    const pantalla = Math.max(estructura, aval);
    // Lo que no salió de una sesión es el total menos TODO lo de la sesión, no menos la fuente más usada.
    return { id: p.id, rol: p.rol, pantalla, total: pantalla + (total - sesion) };
  }));
}
