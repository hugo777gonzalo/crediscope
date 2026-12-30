import { GRUPOS_CONFIG, formatValor } from "./perfilClienteCampos.js";
import { decimal } from "./formatos.js";

// Lo que queda de la agregación en el navegador.
//
// Hasta el 2026-09-16 este archivo calculaba TODO el Reporte Gerencial
// acá: se bajaban los client_profiles y analysis_results completos --con
// el standard_profile de cada persona adentro-- y se agregaba en
// memoria. Con decenas de clientes era correcto y simple; con 2.565 y
// 3.054 perfiles son unos 30 MB por carga de pantalla.
//
// El cálculo se movió a la base: metricas_gerenciales() y
// agregar_campos_del_grupo(), migraciones 070 y 172. Acá sobrevive lo que sigue siendo
// del navegador: la deduplicación por cliente, que usan las pantallas
// que ya tienen sus filas en la mano, y la lista de campos de cada eje,
// que sale de la misma curación que ve el analista en Perfil del
// Cliente.

// Compara fechas en vez de confiar en el orden en que llegaron las
// filas.
//
// Antes se quedaba con la PRIMERA fila de cada cliente, dando por hecho
// que quien llama ordenó por fecha descendente. Funcionaba porque todos
// los llamadores lo hacían; el día que uno se olvide, esto devuelve la
// consulta más vieja de cada persona y no hay forma de notarlo mirando
// la pantalla. Un supuesto que solo se verifica leyendo el código de
// otro archivo no es un supuesto, es una trampa.
export function ultimoPorCliente(rows) {
  const porCliente = new Map();
  for (const r of rows || []) {
    const previo = porCliente.get(r.client_id);
    if (!previo || new Date(r.created_at) > new Date(previo.created_at)) porCliente.set(r.client_id, r);
  }
  return [...porCliente.values()];
}

// Los campos de un eje, con su tipo. El tipo es lo que decide qué
// calcula agregar_campos_del_grupo() del lado de la base: porcentaje para los
// booleanos, promedio para los números, distribución para el resto.
export function camposDeEje(grupo) {
  return GRUPOS_CONFIG[grupo]?.campos ?? [];
}

// El promedio de un campo, como se lee. El de una cantidad casi nunca es entero:
// formatValor() está hecho para el dato de una persona y lo escribía «2.15».
export function textoDelPromedio(promedio, tipo) {
  if (tipo === "numero") return decimal(promedio, 2);
  return formatValor(tipo === "meses" ? Math.round(promedio) : promedio, tipo);
}

// Uno de los valores más frecuentes de una distribución, como se lee. La base
// abre las listas y devuelve cada elemento como texto: el de una lista simple ya
// es el valor, pero un empleo o una categoría de demandas llega como JSON y
// formatValor() espera la lista. Hasta el 2026-12-30 se le pasaba el texto, y
// elegir «Situación Laboral e Ingresos» tiraba abajo Monitoreo entero.
export function textoDelValorFrecuente(valor, tipo) {
  if (tipo === "lista") return formatValor(valor, "texto");
  if (tipo === "empleos" || tipo === "categorias") return formatValor([JSON.parse(valor)], tipo);
  return formatValor(valor, tipo);
}
