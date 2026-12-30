import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Search, ShieldAlert } from "lucide-react";
import { POR_PAGINA } from "../../lib/listas.js";
import { entero, plural } from "../../lib/formatos.js";

// Lo que comparten la bandeja de solicitudes y Personas.

/** Los estados con su cantidad. Cada uno es un filtro: ver «6 por decidir» y no poder tocarlo es mostrarle al analista su trabajo detrás de un vidrio. */
export function EstadosDeLaLista({ rotulo, estados, conteos, elegido, alElegir }) {
  return (
    <div role="group" aria-label={rotulo} className="crediscope-estados">
      {estados.map(([clave, nombre]) => (
        <button key={clave} type="button" className="crediscope-estado" aria-pressed={elegido === clave} onClick={() => alElegir(clave)}>
          <span className="crediscope-estado-nombre">{nombre}</span>
          <span className="crediscope-estado-cuantas">{conteos ? entero(conteos[clave] ?? 0) : "—"}</span>
        </button>
      ))}
    </div>
  );
}

/** Se busca al enviar y no en cada letra: cada búsqueda son dos consultas a la base. */
export function Buscador({ id, aplicado, alBuscar }) {
  const [texto, setTexto] = useState(aplicado);
  // El filtro también cambia desde afuera: al limpiar, al volver atrás o por un enlace a esta misma lista.
  useEffect(() => setTexto(aplicado), [aplicado]);
  return (
    <form
      role="search"
      className="crediscope-filtro crediscope-filtro-ancho"
      onSubmit={(e) => {
        e.preventDefault();
        alBuscar(texto.trim());
      }}
    >
      <label htmlFor={id}>Cédula o nombre</label>
      <div className="crediscope-buscador">
        <input
          id={id}
          type="search"
          value={texto}
          autoComplete="off"
          placeholder="Cédula, nombre o apellido"
          onChange={(e) => {
            setTexto(e.target.value);
            if (!e.target.value && aplicado) alBuscar("");
          }}
        />
        <button className="crediscope-btn" type="submit" title="Buscar" aria-label="Buscar">
          <Search size={15} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}

/** `opciones`: pares [valor, texto]. `sinElegir`: lo que dice cuando no filtra; sin eso, siempre hay una elegida. */
export function Filtro({ id, rotulo, valor, opciones, sinElegir = null, alCambiar }) {
  return (
    <div className="crediscope-filtro">
      <label htmlFor={id}>{rotulo}</label>
      <select id={id} value={valor} onChange={(e) => alCambiar(e.target.value)}>
        {sinElegir ? <option value="">{sinElegir}</option> : null}
        {opciones.map(([v, texto]) => (
          <option key={v} value={v}>
            {texto}
          </option>
        ))}
      </select>
    </div>
  );
}

export function PieDeLaLista({ datos, cargando, uno, varios, alCambiar }) {
  const { filas, total, pagina } = datos;
  if (!total) return null;
  const primera = pagina * POR_PAGINA;
  return (
    <div className="crediscope-lista-pie">
      <span className="crediscope-muted" role="status">
        {total > filas.length ? `${entero(primera + 1)}–${entero(primera + filas.length)} de ` : ""}
        {plural(total, uno, varios)}
        {cargando ? " · actualizando..." : ""}
      </span>
      {total > POR_PAGINA ? (
        <div className="crediscope-paginacion-botones">
          <button type="button" className="crediscope-btn crediscope-btn-ghost" disabled={pagina === 0} onClick={() => alCambiar(pagina - 1)}>
            <ChevronLeft size={15} aria-hidden="true" style={{ verticalAlign: "-2px" }} /> Anterior
          </button>
          <button type="button" className="crediscope-btn crediscope-btn-ghost" disabled={primera + filas.length >= total} onClick={() => alCambiar(pagina + 1)}>
            Siguiente <ChevronRight size={15} aria-hidden="true" style={{ verticalAlign: "-2px" }} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function SinFilas({ texto, conFiltros, alLimpiar }) {
  return (
    <div className="crediscope-lista-vacia">
      <span>{texto}</span>
      {conFiltros ? (
        <button type="button" className="crediscope-btn crediscope-btn-ghost" onClick={alLimpiar}>
          Limpiar los filtros
        </button>
      ) : null}
    </div>
  );
}

export function ListaDeControl() {
  return (
    <span className="crediscope-lista-sub crediscope-lista-mal">
      <ShieldAlert size={13} aria-hidden="true" style={{ verticalAlign: "-2px" }} /> Lista de control
    </span>
  );
}
