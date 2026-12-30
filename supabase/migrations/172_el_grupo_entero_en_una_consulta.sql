-- ============================================================
-- Monitoreo › Explorador por grupo: los campos de un grupo se calculan en UNA consulta.
--
-- `agregar_por_campo()` (070, 124) contesta un campo por llamada, y cada llamada lee el perfil entero de toda la cartera, que hay que
-- descomprimir. La pantalla pide todos los campos del grupo a la vez: compiten entre sí y los últimos pasan los 8 segundos que tiene
-- `authenticated`. Medido el 2026-12-30 con 3.766 personas: en «Cumplimiento y Listas de Control» se cortaban siempre los mismos tres, y la
-- pantalla escribía «Sin datos» en Causal (131 personas la tienen) y en el cargo y la entidad PEP (48 tienen el detalle).
--
-- Acá cada perfil se lee una vez y se suelta todo menos el grupo. Las cuentas son las de `agregar_por_campo()`, sin cambios; la única
-- diferencia es que un empate entre valores frecuentes se ordena por el valor, para que la lista no cambie de una carga a la otra.
-- scripts/probar-explorador-por-grupo.mjs compara las dos en cada PR.
--
-- SÓLO AGREGA. `agregar_por_campo()` queda: la usa la pantalla publicada hasta que se publique la nueva.
-- ============================================================

-- p_campos: [{ "campo": "detallePep.cargo", "tipo": "texto" }, ...], con la ruta adentro del grupo.
-- Devuelve { "detallePep.cargo": { "tipo": "distribucion", "conDato": 48, "top": [...] }, ... }.
create function public.agregar_campos_del_grupo(p_grupo text, p_campos jsonb)
 returns jsonb
 language sql
 stable
 set search_path to 'public'
as $function$
  with pedidos as (
    -- La ruta se usa con #>, que toma un arreglo de claves: el campo nunca se concatena adentro del SQL.
    select distinct on (c ->> 'campo') c ->> 'campo' as campo, c ->> 'tipo' as tipo, string_to_array(c ->> 'campo', '.') as ruta
    from jsonb_array_elements(p_campos) c
    where c ->> 'campo' <> ''
  ),
  -- `materialized` para que el perfil se descomprima una vez por persona y no una por campo.
  perfiles as materialized (
    select cp.standard_profile -> p_grupo as grupo
    from resumen_por_persona r join client_profiles cp on cp.id = r.perfil_id
    where not r.es_sintetico
  ),
  valores as materialized (
    select p.campo, p.tipo, x.v, coalesce(jsonb_typeof(x.v) <> 'null' and x.v <> '""'::jsonb, false) as con_dato
    from perfiles f cross join pedidos p cross join lateral (select f.grupo #> p.ruta as v) x
  ),
  cuentas as (
    select campo, count(*) as total, count(*) filter (where con_dato) as con_dato,
      count(*) filter (where v = 'true'::jsonb) as verdaderos,
      avg(case when tipo in ('numero', 'moneda', 'meses') and jsonb_typeof(v) = 'number' then v::text::numeric end) as promedio
    from valores group by campo
  ),
  -- Una lista se abre y cada elemento cuenta por separado.
  sueltos as (
    select campo, jsonb_array_elements_text(v) as v from valores
    where tipo not in ('booleano_si_true', 'numero', 'moneda', 'meses') and jsonb_typeof(v) = 'array'
    union all
    select campo, v #>> '{}' from valores
    where tipo not in ('booleano_si_true', 'numero', 'moneda', 'meses') and jsonb_typeof(v) not in ('array', 'null')
  ),
  frecuentes as (
    select campo, v, count(*) as n, row_number() over (partition by campo order by count(*) desc, v) as puesto
    from sueltos where v <> '' group by campo, v
  )
  select coalesce(jsonb_object_agg(p.campo, case
      when coalesce(c.con_dato, 0) = 0 then jsonb_build_object('tipo', 'vacio', 'conDato', 0)
      when p.tipo = 'booleano_si_true' then
        jsonb_build_object('tipo', 'porcentaje', 'conDato', c.con_dato, 'pct', round(100.0 * c.verdaderos / c.total))
      when p.tipo in ('numero', 'moneda', 'meses') then
        jsonb_build_object('tipo', 'promedio', 'conDato', c.con_dato, 'promedio', c.promedio)
      else jsonb_build_object('tipo', 'distribucion', 'conDato', c.con_dato, 'top',
        coalesce((select jsonb_agg(jsonb_build_array(f.v, f.n) order by f.puesto) from frecuentes f where f.campo = p.campo and f.puesto <= 6), '[]'::jsonb))
    end), '{}'::jsonb)
  from pedidos p left join cuentas c using (campo);
$function$;

comment on function public.agregar_campos_del_grupo(text, jsonb) is
  'Los campos de un grupo del Perfil de la Persona agregados sobre la cartera, en una sola lectura (172). Monitoreo › Explorador por grupo.';

revoke all on function public.agregar_campos_del_grupo(text, jsonb) from public, anon;
grant execute on function public.agregar_campos_del_grupo(text, jsonb) to authenticated, service_role;
