// Las escrituras que la pantalla hace con la sesión del usuario (src/lib/api.js y
// src/lib/laboratorio.js), en el orden en que se hacen, para probarlas con cada rol
// en la base simulada. Existe por la 170: quitarle a `authenticated` un permiso que
// la pantalla usa no lo ven ni lint ni build, y se descubriría apretando un botón.
//
// Una escritura nueva desde `src/` se suma acá. Los datos son inventados.
//
// AVISO: este archivo no pasa por lint ni build; lo usa probar-linea-base.mjs.

const ESCALA = ["A1", "A2", "A3", "B1", "B2", "C1", "C2", "D", "E"];
const TABLA_DE_CALIFICACION = JSON.stringify(["bancos", "cooperativas"].flatMap((sistema) =>
  ESCALA.map((categoria, i) => ({ sistema, categoria, dias_desde: i * 10, dias_hasta: i === 8 ? "" : i * 10 + 9 }))));

/** Cada paso: [qué, SQL, valores(ids), clave con que se guarda lo que devuelve]. */
const pasos = (usuario, cedula) => [
  ["Fuentes: apagar una", "update proveedor_info_1_resource_config set enabled = false, motivo = 'x', updated_at = now() where recurso = (select min(recurso) from proveedor_info_1_resource_config) returning recurso"],
  ["Campos: apagar uno", "update standard_profile_field_config set enabled = false, updated_at = now() where (grupo, campo) = (select grupo, campo from standard_profile_field_config order by 1, 2 limit 1) returning campo"],
  ["Campos de Aval: apagar uno", "update aval_field_config set enabled = false, updated_at = now() where (grupo, campo) = (select grupo, campo from aval_field_config order by 1, 2 limit 1) returning campo"],
  ["Segmentos: cambiar el modo", "update standard_profile_segment_config set modo = 'nunca', updated_at = now() where grupo = (select min(grupo) from standard_profile_segment_config) returning grupo"],
  ["Proveedores: activar", "update proveedores set activo = true, notas = 'x' where clave = 'aval' returning clave"],
  ["Configuración operativa", "update config_operativa set valor = '5', actualizado_at = now() where clave = 'dias_validez_perfil' returning clave"],
  ["elegir_buro()", "select elegir_buro('equifax') as id"],
  ["crear_lote()", "select crear_lote('x', 'x.xlsx', 1, 1, 0, 0, $1::jsonb, 'Contrato de prueba') as id", () => [JSON.stringify([{ ingresado: "x", fila: 1, cedula, tipo: "C", estado: "pendiente", motivo: "" }])], "lote"],
  ["Lote: arrancar", "update lotes set estado = 'en_proceso', iniciado_at = now() where id = $1 and estado = 'preparado' returning id", (i) => [i.lote]],
  ["cancelar_lote()", "select cancelar_lote($1) as id", (i) => [i.lote]],
  ["Institución: crear", "insert into lab_instituciones (nombre, tipo, creada_por) values ('x', 'banco', $1) returning id", () => [usuario], "institucion"],
  ["Institución: cambiar", "update lab_instituciones set notas = 'x' where id = $1 returning id", (i) => [i.institucion]],
  ["Proyecto: crear", "insert into lab_proyectos (institucion_id, nombre, creado_por) values ($1, 'x', $2) returning id", (i) => [i.institucion, usuario], "proyecto"],
  ["Proyecto: cambiar", "update lab_proyectos set notas = 'x' where id = $1 returning id", (i) => [i.proyecto]],
  ["Carga: crear", "insert into lab_cargas (etiqueta, origen, es_sintetica, fecha_corte, cargada_por) values ('x', 'ifi', false, '2026-06-30', $1) returning id", () => [usuario], "carga"],
  ["Carga: guardar la ruta", "update lab_cargas set archivo_ruta = 'x' where id = $1 returning id", (i) => [i.carga]],
  ["Carga: operaciones", "insert into lab_operaciones (carga_id, cedula, numero_operacion, producto, monto, plazo_meses, fecha_desembolso, estado_operacion, dias_mora_max_12m) values ($1, $2, '1', 'consumo', 1000, 12, '2025-01-15', 'vigente', 0) returning id", (i) => [i.carga, cedula]],
  ["Carga: decisiones", "insert into lab_decisiones_institucion (carga_id, cedula, fecha_solicitud, decision) values ($1, $2, '2025-01-15', 'negada') returning id", (i) => [i.carga, cedula]],
  ["lab_cerrar_carga()", "select lab_cerrar_carga($1) as id", (i) => [i.carga]],
  ["Carga: asignar", "update lab_cargas set institucion_id = $2, proyecto_id = $3 where id = $1 returning id", (i) => [i.carga, i.institucion, i.proyecto]],
  ["lab_guardar_tabla_calificacion()", "select lab_guardar_tabla_calificacion($1::jsonb, 'prueba') as id", () => [TABLA_DE_CALIFICACION]],
  ["lab_crear_definicion()", "select lab_crear_definicion('x', 30, 0, null) as id", () => [], "definicion"],
  ["lab_congelar_corte()", "select lab_congelar_corte('x', array[$1]::uuid[], $2, 12) as id", (i) => [i.carga, i.definicion], "corte"],
  ["lab_congelar_solicitudes()", "select lab_congelar_solicitudes($1) as id", (i) => [i.corte]],
  ["Corte: guardar un resultado", "insert into lab_resultados (corte_id, tipo, metodologia, resultado, huella, origen, calculado_por) values ($1, 'desempeno', '{}', '{}', 'x', 'navegador', $2) on conflict (corte_id, huella) do nothing returning id", (i) => [i.corte, usuario]],
  ["lab_simular_politica()", "select lab_simular_politica($1, jsonb_build_object('entonces', 'negar', 'condiciones', jsonb_build_array(jsonb_build_object('variable', (select min(id) from lab_catalogo_variables), 'op', '>', 'valor', 1)))) as id", (i) => [i.corte]],
  ["Propuesta: crear", "insert into lab_propuestas (titulo, hallazgo, tipo, corte_id, creada_por) values ('x', 'x', 'dato_nuevo', $1, $2) returning id", (i) => [i.corte, usuario], "propuesta"],
  ["Propuesta: revisar", "update lab_propuestas set estado = 'revisada', revisada_por = $2, revisada_en = now() where id = $1 returning id", (i) => [i.propuesta, usuario]],
  ["Candidata: crear", "insert into lab_variables_candidatas (nombre, definicion, origen, ruta_crudo, creada_por) values ('x', 'x', 'crudo', 'x', $1) returning id", () => [usuario], "candidata"],
  ["Candidata: cambiar", "update lab_variables_candidatas set estado = 'en_revision' where id = $1 returning id", (i) => [i.candidata]],
  ["Carga: anular", "update lab_cargas set estado = 'anulada' where id = $1 returning id", (i) => [i.carga]],
  ["registrar_evento()", "select 'x' as id from (select registrar_evento('exportacion.lote')) e"],
];

/**
 * Corre las escrituras con la sesión que ya esté puesta (ver comoRol) y dice qué pasó
 * con cada una: `filas` o `error`. Un paso que falla no corta a los demás.
 */
export async function escriturasDeLaPantalla(db, { usuario, cedula }) {
  const ids = {}, resultado = [];
  for (const [que, sql, valores = () => [], clave] of pasos(usuario, cedula)) {
    await db.exec("savepoint paso");
    try {
      const { rows } = await db.query(sql, valores(ids).map((v) => v ?? null));
      if (clave) ids[clave] = rows[0]?.id;
      resultado.push({ que, filas: rows.length });
    } catch (e) {
      await db.exec("rollback to savepoint paso");
      resultado.push({ que, filas: 0, error: e.message });
    }
  }
  return resultado;
}
