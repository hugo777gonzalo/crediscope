import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { recordarLista } from "./regresoALaLista.js";

/**
 * Una lista que se filtra, se ordena y se pagina en la base, con los filtros en la dirección. `leerFiltros(params)` y `traer(filtros)` tienen
 * que ser fijas (del módulo, no armadas en cada dibujo): si cambian, se vuelve a pedir.
 */
export function useLista({ ruta, leerFiltros, traer }) {
  const [params, setParams] = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [leerFiltros, params]);
  const [estado, setEstado] = useState({ datos: null, cargando: true, error: null });

  useEffect(() => {
    let vigente = true;
    setEstado((e) => ({ ...e, cargando: true, error: null }));
    traer(filtros)
      // Una respuesta que llega tarde no puede pisar a la de un filtro más nuevo.
      .then((datos) => vigente && setEstado({ datos, cargando: false, error: null }))
      // Con un error se saca lo que había: serían las filas de otro filtro.
      .catch((error) => vigente && setEstado({ datos: null, cargando: false, error }));
    return () => {
      vigente = false;
    };
  }, [filtros, traer]);

  useEffect(() => {
    recordarLista(ruta, params.toString());
  }, [ruta, params]);

  function cambiar(cambios) {
    const siguiente = new URLSearchParams(params);
    for (const [clave, valor] of Object.entries(cambios)) {
      if (valor === "" || valor === null || valor === undefined) siguiente.delete(clave);
      else siguiente.set(clave, String(valor));
    }
    // Quedarse en la página 7 de un resultado que ahora tiene 2 es una pantalla vacía sin explicación.
    if (!("pagina" in cambios)) siguiente.delete("pagina");
    setParams(siguiente, { replace: true });
  }

  /** Saca los filtros y deja el estado elegido arriba y el orden. */
  function limpiar() {
    setParams(new URLSearchParams([...params].filter(([clave]) => ["estado", "orden"].includes(clave))), { replace: true });
  }

  return { ...estado, filtros, cambiar, limpiar };
}
