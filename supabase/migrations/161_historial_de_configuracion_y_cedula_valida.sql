-- ============================================================
-- Dos cosas que la base no garantizaba sola (auditoría externa, E14 y E16).
--
-- 1. EL HISTORIAL DE LA CONFIGURACIÓN. Apagar una fuente, cambiar el presupuesto del modelo o el rol de una cuenta pisaba el valor anterior
--    sin decir cuál era ni quién lo cambió. Ahora cada cambio deja una fila en `audit_log` («configuracion.cambio»), que ya no se puede
--    modificar ni borrar (113). Lo escribe un disparador y no la pantalla: así cuenta también lo que cambie un guion, una función o una
--    migración, y si no se puede anotar, el cambio no entra.
--
--    Va a `audit_log` y no a una tabla nueva porque ya es inalterable y ya se respalda. Se guarda sólo lo que cambió, con su valor anterior.
--    `actor` queda vacío cuando no hay una sesión (guion o migración): `meta.conexion` dice con qué rol se hizo.
--
--    `estandares_de_institucion` no va: cada versión es una fila que no se modifica (155), ya es su propio historial.
--
-- 2. LA CÉDULA VÁLIDA EN `clients`. La validaban las funciones (`cedulaBienFormada()`, identificacion.ts) y nada en la base: un guion con la
--    clave de servicio podía crear una persona con una cédula imposible. Es la misma cuenta, incluida la decisión de no mirar el tercer dígito
--    (hay 30 personas reales con un 6 ahí). Medido el 2026-12-26: las 19.015 filas la cumplen, así que entra ya validada.
--
-- Ninguna función depende de esta migración: no sube ESQUEMA_MINIMO.
-- ============================================================

create function anotar_cambio_de_configuracion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  -- Primer argumento: las columnas que identifican la fila. Segundo: las que no se copian (fechas, textos largos, el nombre de la cuenta).
  v_clave    text[] := string_to_array(tg_argv[0], ',');
  v_sin      text[] := string_to_array(coalesce(tg_argv[1], ''), ',');
  v_antes    jsonb := '{}';
  v_despues  jsonb := '{}';
  v_fila     jsonb;
  v_meta     jsonb := jsonb_build_object('tabla', tg_table_name, 'operacion', lower(tg_op),
                        'conexion', coalesce(nullif(auth.role(), ''), session_user::text));
begin
  if tg_op = 'TRUNCATE' then
    insert into audit_log (actor, action, meta) values (auth.uid(), 'configuracion.cambio', v_meta);
    return null;
  end if;

  if tg_op <> 'INSERT' then v_antes := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_despues := to_jsonb(new); end if;
  v_fila := case when tg_op = 'DELETE' then v_antes else v_despues end;

  v_meta := v_meta || jsonb_build_object('fila', (select jsonb_object_agg(k, v_fila -> k) from unnest(v_clave) k));
  v_antes := v_antes - v_sin;
  v_despues := v_despues - v_sin;

  if tg_op = 'UPDATE' then
    -- Guardar lo mismo no es un cambio (la pantalla reescribe la fecha cada vez).
    if v_antes = v_despues then return null; end if;
    select jsonb_object_agg(k, v_antes -> k), jsonb_object_agg(k, v_despues -> k) into v_antes, v_despues
      from jsonb_object_keys(v_despues) k where v_antes -> k is distinct from v_despues -> k;
  end if;

  insert into audit_log (actor, action, meta)
  values (auth.uid(), 'configuracion.cambio', v_meta || jsonb_build_object('antes', v_antes, 'despues', v_despues));
  return null;
end;
$$;
revoke all on function anotar_cambio_de_configuracion() from public, anon, authenticated;

comment on function anotar_cambio_de_configuracion() is
  'Disparador: deja en audit_log («configuracion.cambio») qué fila de configuración cambió, el valor anterior, el nuevo y quién (161).';

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('proveedor_info_1_resource_config', 'recurso',     'updated_at'),
      ('aval_field_config',                'grupo,campo', 'updated_at'),
      ('standard_profile_field_config',    'grupo,campo', 'updated_at'),
      ('standard_profile_segment_config',  'grupo',       'updated_at'),
      ('config_operativa',                 'clave',       'actualizado_at,actualizado_por,descripcion'),
      ('proveedores',                      'clave',       'created_at'),
      ('profiles',                         'id',          'created_at,updated_at,nombre_corto'),
      ('modelos_de_ingreso',               'id',          'metricas,origen,calibracion')
    ) as x(tabla, clave, sin_copiar)
  loop
    execute format('create trigger configuracion_con_historial after insert or update or delete on %I
                      for each row execute function anotar_cambio_de_configuracion(%L, %L)', t.tabla, t.clave, t.sin_copiar);
    execute format('create trigger configuracion_vaciada_con_historial after truncate on %I
                      for each statement execute function anotar_cambio_de_configuracion(%L, %L)', t.tabla, t.clave, t.sin_copiar);
  end loop;
end;
$$;

create function cedula_bien_formada(p_cedula text) returns boolean
language sql immutable parallel safe set search_path = pg_catalog as $$
  select case
    when p_cedula is null or p_cedula !~ '^[0-9]{10}$' then false
    when not (left(p_cedula, 2)::int between 1 and 24 or left(p_cedula, 2) = '30') then false
    else (
      select (10 - sum(case when p > 9 then p - 9 else p end) % 10) % 10 = right(p_cedula, 1)::int
      from (select substr(p_cedula, i, 1)::int * (case when i % 2 = 1 then 2 else 1 end) as p from generate_series(1, 9) i) d
    )
  end
$$;

comment on function cedula_bien_formada(text) is
  'La misma cuenta que cedulaBienFormada() de identificacion.ts: provincia y dígito verificador, sin mirar el tercer dígito (161).';

alter table clients add constraint clients_cedula_bien_formada check (cedula_bien_formada(cedula));
