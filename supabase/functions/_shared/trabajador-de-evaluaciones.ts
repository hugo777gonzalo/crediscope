// El cuerpo del trabajador de las evaluaciones de la API: toma las que están
// listas y corre UN paso de cada una. `procesar-evaluaciones` es la envoltura
// (quién llama, el esquema, contestar enseguida); acá vive lo que hay que poder
// probar de punta a punta sin levantar un servidor.
//
// Un paso por invocación, no la evaluación entera: Proveedor_Info_1 y el modelo juntos
// pasan los 150 s que vive una función, y un paso que se corta a la mitad se
// retoma solo (el reclamo vence a los 3 minutos y el paso se da por caído).
// El estado vive en `solicitudes`, no en memoria: no hay nada que perder entre
// una invocación y otra.
//
// Llama a los pasos directamente (pasos-de-evaluacion.ts) y no a las funciones
// de la pantalla: así no hay una puerta nueva a la consulta que cobra al buró
// ni a la que gasta modelo. Las consultas quedan a nombre de quien creó la
// evaluación (`creada_por`), que es lo que pregunta un auditor.
//
// El tope de evaluaciones reclamadas a la vez está medido, no supuesto
// (reclamar_evaluaciones, 139): con 24 consultas en paralelo Proveedor_Info_1 duplicó
// su mediana y el 28% necesitó reintento; con 8 va más rápido y sin fallas.

import { type CambiosDeLaCola, despuesDeUnPaso, despuesDeUnPasoCortadoDemasiadasVeces, despuesDelPlazo, elModeloNoContesto, type FilaDeLaCola } from "./cola-de-evaluaciones.ts";
import { marcarPaso, MODALIDADES, siguientePaso, todosHechos, type RegistroDePaso } from "./modalidades.ts";
import { correrPaso } from "./pasos-de-evaluacion.ts";

// Cuántas evaluaciones se trabajan en cada invocación, y el tope en toda la cola.
const POR_INVOCACION = 4;
const TOPE_EN_VUELO = 8;
// Lo que dura el reclamo: lo mismo que se tarda en dar un paso por caído.
const RECLAMO_SEGUNDOS = 180;
// Si hay evaluaciones pero ninguna con un paso para dar todavía, se vuelve a mirar en esto.
const ESPERA_SIN_PASO_MS = 30_000;

// deno-lint-ignore no-explicit-any
type Fila = Record<string, any>;
type Suerte = "sigue" | "espera" | "terminada" | "perdida";

export interface DependenciasDelTrabajador {
  // Cliente de servicio de supabase-js.
  // deno-lint-ignore no-explicit-any
  db: any;
  despertar: () => Promise<unknown>;
  ahora?: () => Date;
}

export async function rondaDeEvaluaciones({ db, despertar, ahora: reloj = () => new Date() }: DependenciasDelTrabajador): Promise<{ reclamadas: number; sigue: number }> {
  async function auditar(s: Fila, accion: string, meta: Record<string, unknown>) {
    await db.from("audit_log").insert({ actor: s.creada_por, action: accion, client_id: s.client_id ?? null, meta: { solicitud_id: s.id, origen: "api", ...meta } });
  }

  // Anota en la fila sólo si sigue siendo la que se tomó: `actualizada_el` cambia en
  // cada reclamo y en cada toma, así que hace de comprobante. Un paso que tarda más
  // que el reclamo (180 s) se retoma con el original todavía vivo; sin esto, el que
  // terminaba último pisaba lo que el otro ya había anotado, y podía reabrir una
  // evaluación terminada. Devuelve la fila guardada, o null si ya la tiene otro.
  async function anotar(fila: Fila, cambios: Fila): Promise<Fila | null> {
    const { data, error } = await db.from("solicitudes").update(cambios).eq("id", fila.id).eq("actualizada_el", fila.actualizada_el).select("*");
    if (error) console.error("procesar-evaluaciones: no se pudo anotar", error.code);
    return data?.[0] ?? null;
  }

  // El modelo no contestó: se entrega sin recomendación, y lo que falte (la
  // capacidad) sigue. Null si lo que se anotó es otra cosa.
  async function entregadaSinRecomendacion(antes: Fila, cambios: CambiosDeLaCola): Promise<Suerte | null> {
    if (!elModeloNoContesto(cambios.resultado as Fila | null) || elModeloNoContesto(antes.resultado)) return null;
    await auditar(antes, "solicitud.sin_recomendacion", { modalidad: antes.modalidad, intento: antes.intentos });
    return cambios.estado === "evaluada" ? "terminada" : "sigue";
  }

  async function avanzar(reclamada: Fila): Promise<Suerte> {
    const ahora = reloj();

    // Se acabó el plazo sin terminar: se cierra en el paso que quedaba.
    const vencida = despuesDelPlazo(reclamada as FilaDeLaCola, ahora);
    if (vencida) {
      if (!(await anotar(reclamada, vencida))) return "perdida";
      const entregada = await entregadaSinRecomendacion(reclamada, vencida);
      if (entregada) return entregada;
      await auditar(reclamada, "solicitud.plazo_vencido", { modalidad: reclamada.modalidad });
      return "terminada";
    }

    const pasos = reclamada.pasos as RegistroDePaso[];
    const paso = siguientePaso(pasos, ahora);
    if (!paso) {
      if (todosHechos(pasos)) {
        const cerrada = await anotar(reclamada, { estado: "evaluada", evaluada_el: ahora.toISOString(), terminada_el: ahora.toISOString(), reclamada_hasta: null, actualizada_el: ahora.toISOString() });
        return cerrada ? "terminada" : "perdida";
      }
      // Un paso en curso que todavía no se da por caído: se espera, no se pisa.
      const soltada = await anotar(reclamada, { reclamada_hasta: null, proximo_intento_el: new Date(ahora.getTime() + ESPERA_SIN_PASO_MS).toISOString(), actualizada_el: ahora.toISOString() });
      return soltada ? "espera" : "perdida";
    }

    // Un paso que se tomó todas las veces que se podía y siempre murió a mitad de
    // camino no se retoma: el del buró podría pagarse otra vez.
    const cortado = despuesDeUnPasoCortadoDemasiadasVeces(reclamada as FilaDeLaCola, paso, ahora);
    if (cortado) {
      if (!(await anotar(reclamada, cortado))) return "perdida";
      const entregada = await entregadaSinRecomendacion(reclamada, cortado);
      if (entregada) return entregada;
      await auditar(reclamada, "solicitud.paso_fallido", { paso, codigo: "error_interno", definitivo: true, intento: reclamada.intentos });
      return "terminada";
    }

    // Tomar el paso: sólo si nadie cambió la fila desde que se reclamó. Se usan las
    // filas que devolvió la actualización (CLAUDE.md): un paso del buró se cobra.
    // El intento se cuenta acá, antes de correr: si el trabajador muere con el paso
    // a medias, queda contado.
    const tomada = await anotar(reclamada, { pasos: marcarPaso(pasos, paso, "en_curso", undefined, ahora), intentos: reclamada.intentos + 1, actualizada_el: ahora.toISOString() });
    if (!tomada) return "perdida";

    const resultado = await correrPaso(paso, tomada, { db, desde: "api", actorId: tomada.creada_por, puedeCobrarEquifax: true, ahora });
    const cambios = despuesDeUnPaso(tomada as FilaDeLaCola, paso, resultado, reloj());
    const guardada = await anotar(tomada, cambios);
    // Falló la base, o el paso tardó tanto que otro ya lo retomó. Lo que hizo el paso
    // quedó guardado por su módulo, así que quien lo tenga ahora lo reutiliza (el
    // buró no se vuelve a pagar); si nadie lo tiene, se da por caído a los 3 minutos.
    if (!guardada) {
      console.error("procesar-evaluaciones: el paso terminó pero no se pudo anotar", paso);
      return "perdida";
    }

    if (resultado.ok) {
      if (guardada.estado === "evaluada") {
        await auditar(guardada, "solicitud.evaluada", { modalidad: guardada.modalidad, pasos: MODALIDADES[guardada.modalidad as keyof typeof MODALIDADES].pasos });
        return "terminada";
      }
      return "sigue";
    }
    const entregada = await entregadaSinRecomendacion(tomada, cambios);
    if (entregada) return entregada;
    // Qué pasó con el fallo: reprogramado para más tarde, o definitivo. Sin el
    // mensaje: el del paso es nuestro, pero el detalle va a la fila y no hace falta
    // repetirlo en la auditoría.
    const definitivo = guardada.estado === "fallida";
    await auditar(guardada, "solicitud.paso_fallido", { paso, codigo: resultado.fallo.codigo, definitivo, intento: tomada.intentos });
    return definitivo ? "terminada" : "espera";
  }

  const { data: reclamadas, error } = await db.rpc("reclamar_evaluaciones", {
    p_max: POR_INVOCACION,
    p_tope_en_vuelo: TOPE_EN_VUELO,
    p_segundos: RECLAMO_SEGUNDOS,
  });
  if (error) {
    console.error("procesar-evaluaciones: no se pudo reclamar", error.code);
    return { reclamadas: 0, sigue: 0 };
  }
  const filas = (reclamadas ?? []) as Fila[];
  const suertes = await Promise.all(
    filas.map((f) =>
      avanzar(f).catch(async (err) => {
        // Algo nuestro, fuera de un paso: se suelta el reclamo para que otro lo intente.
        // Sólo si el paso no llegó a tomarse; si no, el reclamo vence solo.
        console.error("procesar-evaluaciones:", (err as Error)?.name);
        await anotar(f, { reclamada_hasta: null, actualizada_el: reloj().toISOString() });
        return "espera" as Suerte;
      }).then(async (suerte) => {
        // Hay otro paso listo ya: se avisa apenas queda, no al terminar la ronda. Una
        // evaluación rápida esperaba a la más lenta de las que se reclamaron con ella.
        // El tope de evaluaciones a la vez lo cuida el reclamo, no la cantidad de avisos.
        if (suerte === "sigue") await despertar().catch((err) => console.error("procesar-evaluaciones: no se pudo despertar", (err as Error)?.name));
        return suerte;
      })
    ),
  );
  return { reclamadas: filas.length, sigue: suertes.filter((x) => x === "sigue").length };
}
