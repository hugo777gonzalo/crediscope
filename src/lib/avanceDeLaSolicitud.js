// Hace avanzar una solicitud paso a paso hasta que termina, sin React para poder probarlo (scripts/probar-avance-de-la-solicitud.mjs).
//
// Cada pedido corre un paso y contesta al terminarlo. Pero si el paso ya lo tomó otro pedido (otra pestaña, o el mismo que el navegador
// volvió a mandar al cortarse la conexión), contesta enseguida con el paso en curso, y ahí sólo queda volver a mirar. Hasta el 2026-12-30
// se miraba 8 veces, unos 45 segundos: un análisis de 56 terminó y la pantalla siguió en «En curso» hasta que se recargó.

const ESPERA_MS = 4000;

// Cuánto se mira un paso que no cambia. Más que lo que tarda el servidor en dar un paso por caído (PASO_CAIDO_MS, 3 minutos) y en
// correrlo de nuevo: si el que lo tenía se cayó, lo retoma este mismo pedido.
export const PACIENCIA_MS = 6 * 60_000;

/**
 * `pedirPaso(id)` devuelve la fila; `alCambiar(fila)` la muestra; `sigue()` dice si la pantalla todavía está abierta.
 * Devuelve `{ agotada }`: true si dejó de mirar con un paso todavía en curso.
 */
export async function avanzarHastaTerminar(inicial, { pedirPaso, alCambiar, sigue, esperar = (ms) => new Promise((r) => setTimeout(r, ms)), ahora = Date.now }) {
  let actual = inicial;
  let ultimoCambio = ahora();
  while (sigue() && actual?.estado === "en_evaluacion") {
    // Marca el próximo paso como en curso en la pantalla mientras corre.
    const proximo = actual.pasos.find((p) => p.estado === "pendiente");
    if (proximo) alCambiar({ ...actual, pasos: actual.pasos.map((p) => (p === proximo ? { ...p, estado: "en_curso" } : p)) });
    const nuevo = await pedirPaso(actual.id);
    if (!sigue()) return { agotada: false };
    const sinCambios = JSON.stringify(nuevo.pasos) === JSON.stringify(actual.pasos);
    actual = nuevo;
    alCambiar(nuevo);
    if (!sinCambios) ultimoCambio = ahora();
    else if (ahora() - ultimoCambio >= PACIENCIA_MS) return { agotada: true };
    // Lo está corriendo otro pedido: esperar y volver a mirar.
    if (sinCambios) await esperar(ESPERA_MS);
  }
  return { agotada: false };
}
