-- ============================================================
-- Los topes de la API por minuto y por día (api/openapi.yaml, «Topes»; decisión D4).
--
-- EL NÚMERO SE TOMA AL APLICARLA (CLAUDE.md, regla 1).
--
-- Un contador por credencial y por ventana, en la base y no en la memoria de la función: cada pedido puede caer en otro proceso.
-- Todo o nada: si no entra en alguno de los topes, no gasta ninguno. El día es el de Ecuador (UTC-5, sin horario de verano).
--
-- Los valores son de la institución y se cambian en `config_operativa`. Por minuto, el pico que decidió el negocio (60). El tope por día
-- y el de pedidos todavía no los decidió nadie: quedan en un valor prudente hasta que se definan.
-- Sin datos de personas: no entra en suprimir_titular().
-- ============================================================

insert into config_operativa (clave, valor, descripcion) values
  ('api_tope_por_minuto', '60'::jsonb, 'Cuántas evaluaciones por minuto puede pedir cada credencial de la API.'),
  ('api_tope_por_dia', '2000'::jsonb, 'Cuántas evaluaciones por día puede pedir cada credencial de la API. Provisorio: falta que lo decida el negocio.'),
  ('api_tope_pedidos_por_minuto', '600'::jsonb, 'Cuántos pedidos de cualquier tipo por minuto puede hacer cada credencial de la API, contando las lecturas. Provisorio.')
on conflict (clave) do nothing;

create table api_consumo (
  quien   text not null,
  tope    text not null,
  ventana timestamptz not null,
  usados  integer not null check (usados > 0),
  primary key (quien, tope, ventana)
);
comment on table api_consumo is 'Cuánto usó cada credencial de la API de cada tope, por ventana (167). Se borra a los dos días.';
alter table api_consumo enable row level security;
revoke all on api_consumo from anon, authenticated;

-- p_topes: [{ "nombre": "por-minuto", "tope": 60, "segundos": 60 }]. Una fila por tope: si entra, cuántos quedan y en cuántos segundos se renueva.
create function public.consumir_topes_de_la_api(p_quien text, p_topes jsonb)
 returns table (nombre text, entra boolean, quedan integer, renueva_en integer)
 language plpgsql set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  v_ahora numeric := extract(epoch from now());
  v_leidos jsonb;
  v_entran boolean;
begin
  -- Dos pedidos a la vez de la misma credencial no pueden leer el mismo conteo.
  perform pg_advisory_xact_lock(hashtext('api_consumo:' || p_quien));
  delete from api_consumo where quien = p_quien and ventana < now() - interval '2 days';

  select jsonb_agg(jsonb_build_object('nombre', t.nombre, 'tope', t.tope, 'segundos', t.segundos, 'ventana', v.ventana, 'usados', coalesce(c.usados, 0))),
         bool_and(coalesce(c.usados, 0) < t.tope)
    into v_leidos, v_entran
    from jsonb_to_recordset(p_topes) as t(nombre text, tope integer, segundos integer)
    cross join lateral (select to_timestamp(floor((v_ahora - 18000) / t.segundos) * t.segundos + 18000) as ventana) v
    left join api_consumo c on c.quien = p_quien and c.tope = t.nombre and c.ventana = v.ventana;

  if v_entran then
    insert into api_consumo as c (quien, tope, ventana, usados)
      select p_quien, t.nombre, t.ventana, 1 from jsonb_to_recordset(v_leidos) as t(nombre text, ventana timestamptz)
      on conflict (quien, tope, ventana) do update set usados = c.usados + 1;
  end if;
  return query
    select t.nombre, t.usados < t.tope, greatest(t.tope - t.usados - case when v_entran then 1 else 0 end, 0),
           greatest(1, ceil(extract(epoch from t.ventana) + t.segundos - v_ahora)::integer)
      from jsonb_to_recordset(v_leidos) as t(nombre text, tope integer, segundos integer, ventana timestamptz, usados integer);
end;
$function$;
revoke all on function public.consumir_topes_de_la_api(text, jsonb) from public, anon, authenticated;
grant execute on function public.consumir_topes_de_la_api(text, jsonb) to service_role;
