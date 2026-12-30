// Cómo vuelve el analista a la lista de donde vino, tal como la dejó.
//
// Si volver reinicia los filtros, lo que se gana en leer veinte filas de un vistazo se pierde en rearmarlos cada vez que se abre un caso. Y el
// gesto es constante: abrir, mirar, volver, abrir el siguiente.
//
// Se guarda en sessionStorage y no en la URL del Expediente porque el Expediente tiene que poder compartirse: pegar su enlace en un chat no
// debería arrastrar los filtros de quien lo mandó. Y sessionStorage y no localStorage: la lista de ayer no es la de hoy.

const CLAVE = "crediscope.lista";
const LISTAS = { "/solicitudes": "Bandeja", "/personas": "Personas" };

export function recordarLista(ruta, busqueda) {
  try {
    sessionStorage.setItem(CLAVE, busqueda ? `${ruta}?${busqueda}` : ruta);
  } catch {
    // modo privado o almacenamiento bloqueado: se vuelve a la lista sin filtros, que es molesto pero no rompe nada
  }
}

/** La lista a la que volver: { a, texto }. Quien llegó por un enlace vuelve a Personas, que es la sección del Expediente. */
export function listaDeRegreso() {
  let guardada = null;
  try {
    guardada = sessionStorage.getItem(CLAVE);
  } catch {
    // lo mismo
  }
  const ruta = String(guardada ?? "").split("?")[0];
  return Object.hasOwn(LISTAS, ruta) ? { a: guardada, texto: LISTAS[ruta] } : { a: "/personas", texto: LISTAS["/personas"] };
}
