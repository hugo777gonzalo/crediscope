-- ============================================================
-- El tope de consultas por usuario y por día, como valor de la institución (auditoría externa, E8).
--
-- Lo lee `_shared/tope-por-usuario.ts`; sin esta fila rige el mismo 100 desde el código, así que no sube ESQUEMA_MINIMO. Hace falta para que
-- el administrador lo cambie desde Costos, Avisos (la pantalla actualiza, no inserta), y el cambio queda en audit_log (161).
--
-- El índice es para contar las consultas de una cuenta en el día: audit_log sólo tenía el de su clave, y ahora se cuenta antes de cada
-- consulta y cada vez que corre el vigía.
-- ============================================================

insert into config_operativa (clave, valor, descripcion) values
  ('tope_consultas_por_usuario', '100'::jsonb,
   'Cuántas personas puede consultar por día una cuenta desde la pantalla, por fuente. Los lotes, los guiones y la API no tienen tope: el vigía avisa.')
on conflict (clave) do nothing;

create index audit_log_actor_fecha_idx on audit_log (actor, created_at desc);
