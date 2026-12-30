-- ============================================================
-- El aviso firmado de que una evaluación terminó (api/openapi.yaml, webhook `evaluacion.terminada`).
--
-- LLEVA UN MARCADOR (<<PROYECTO_URL>>): lo rellena el corredor. EL NÚMERO SE TOMA AL APLICARLA (CLAUDE.md, regla 1).
--
-- 1. La dirección es de la credencial y la registra CrediScope: nunca viaja en un pedido, para que nadie pueda hacer que la función le
--    pegue a una dirección elegida por él. Sin dirección no hay aviso, y hoy no hay ninguna.
-- 2. El secreto con que se firma vive en Vault (`aviso_api_<client_id>`), como la clave de la agenda. Lo lee sólo la función que reclama.
-- 3. El aviso lo crea un disparador sobre `solicitudes`: una evaluación termina por varios caminos (el trabajador, el plazo, la
--    cancelación) y cada uno tendría que acordarse.
-- 4. `api_avisos` no guarda la referencia ni nada de la persona: se leen de la solicitud al enviar, y borrar la solicitud borra el aviso.
-- 5. Los envía `procesar-evaluaciones`: la agenda ahora también lo despierta si hay un aviso listo.
-- ============================================================

alter table api_clientes add column aviso_url text
  -- Sin usuario, sin puerto y con un nombre, no una IP. La función además mira a qué IP resuelve.
  check (aviso_url is null or (length(aviso_url) <= 500 and aviso_url ~ '^https://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9](/[^\s#]*)?$'));
comment on column api_clientes.aviso_url is 'A dónde se avisa que una evaluación terminó (168). La registra registrar_aviso_de_la_api().';

create table api_avisos (
  id                 uuid primary key default gen_random_uuid(),
  solicitud_id       uuid not null unique references solicitudes(id) on delete cascade,
  client_id          text not null references api_clientes(client_id) on delete cascade,
  estado             text not null default 'pendiente' check (estado in ('pendiente', 'entregado', 'no_entregado')),
  ocurrido_el        timestamptz not null default now(),
  intentos           integer not null default 0,
  proximo_intento_el timestamptz not null default now(),
  reclamado_hasta    timestamptz,
  -- Qué pasó en el último intento: el estado HTTP o una palabra nuestra. Nunca lo que contestó la institución.
  ultimo_resultado   text,
  entregado_el       timestamptz
);
create index api_avisos_pendientes_idx on api_avisos (proximo_intento_el) where estado = 'pendiente';
comment on table api_avisos is 'Los avisos de evaluación terminada a la institución, con sus reintentos (168). Sin datos de personas.';
alter table api_avisos enable row level security;
create policy api_avisos_lectura on api_avisos for select
  using (exists (select 1 from profiles where id = auth.uid() and rol = 'admin'));
revoke all on api_avisos from anon, authenticated;
grant select on api_avisos to authenticated;

create function public.anotar_aviso_de_la_api() returns trigger
 language plpgsql set search_path to 'public'
as $function$
begin
  insert into api_avisos (solicitud_id, client_id)
    select new.id, c.client_id from api_clientes c where c.client_id = new.api_cliente and c.aviso_url is not null
  on conflict (solicitud_id) do nothing;
  return null;
end;
$function$;
revoke all on function public.anotar_aviso_de_la_api() from public, anon, authenticated;

create trigger solicitudes_aviso_de_la_api after update of estado on solicitudes
  for each row when (new.api_cliente is not null and old.estado = 'en_evaluacion' and new.estado <> 'en_evaluacion')
  execute function anotar_aviso_de_la_api();

-- La dirección y su secreto, juntos: una dirección sin secreto mandaría avisos sin firma. Con p_url null se dejan de mandar.
create function public.registrar_aviso_de_la_api(p_client_id text, p_url text, p_secreto text)
 returns void
 language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_nombre text := 'aviso_api_' || p_client_id;
  v_id uuid;
begin
  if p_url is not null and p_secreto !~ '^whsec_[A-Za-z0-9+/]{43}=$' then
    raise exception 'El secreto son 32 bytes en base64 con el prefijo whsec_.';
  end if;
  update api_clientes set aviso_url = p_url where client_id = p_client_id;
  if not found then
    raise exception 'Esa credencial no existe.';
  end if;
  select id into v_id from vault.secrets where name = v_nombre;
  if p_url is null then
    delete from vault.secrets where id = v_id;
  elsif v_id is null then
    perform vault.create_secret(p_secreto, v_nombre, 'Firma de los avisos de la API (168)');
  else
    perform vault.update_secret(v_id, p_secreto);
  end if;
end;
$function$;

-- Reclama los avisos listos: hasta 4 a la vez por credencial, para que una dirección que no contesta no frene a las demás. El intento
-- se cuenta al tomarlo. Un aviso de una credencial inactiva o sin dirección no sale.
create function public.reclamar_avisos_de_la_api(p_max integer default 8)
 returns table (id uuid, solicitud_id uuid, url text, secreto text, ocurrido_el timestamptz, intentos integer)
 language plpgsql security definer set search_path to 'public'
as $function$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(hashtext('reclamar_avisos_de_la_api'));
  return query
  with listos as (
    select a.id, a.proximo_intento_el,
           row_number() over (partition by a.client_id order by a.proximo_intento_el)
             + (select count(*) from api_avisos o where o.client_id = a.client_id and o.estado = 'pendiente' and o.reclamado_hasta > now()) as lugar
      from api_avisos a
     where a.estado = 'pendiente' and a.proximo_intento_el <= now() and (a.reclamado_hasta is null or a.reclamado_hasta <= now())
  ), tomados as (
    update api_avisos a
       set intentos = a.intentos + 1, reclamado_hasta = now() + interval '60 seconds'
      from api_clientes c, vault.decrypted_secrets s
     where a.id in (select l.id from listos l where l.lugar <= 4 order by l.proximo_intento_el limit p_max)
       and c.client_id = a.client_id and c.activo and c.aviso_url is not null
       and s.name = 'aviso_api_' || c.client_id
    returning a.id, a.solicitud_id, c.aviso_url, s.decrypted_secret, a.ocurrido_el, a.intentos
  )
  select * from tomados;
end;
$function$;

revoke all on function public.registrar_aviso_de_la_api(text, text, text) from public, anon, authenticated;
revoke all on function public.reclamar_avisos_de_la_api(integer) from public, anon, authenticated;
grant execute on function public.registrar_aviso_de_la_api(text, text, text) to service_role;
grant execute on function public.reclamar_avisos_de_la_api(integer) to service_role;

select cron.unschedule('procesar-evaluaciones-crediscope')
 where exists (select 1 from cron.job where jobname = 'procesar-evaluaciones-crediscope');

select cron.schedule(
  'procesar-evaluaciones-crediscope',
  '* * * * *',
  $$
  select net.http_post(
    url := '<<PROYECTO_URL>>/functions/v1/procesar-evaluaciones',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-vigia-clave', (select decrypted_secret from vault.decrypted_secrets where name = 'vigia_clave')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  )
  where exists (
    select 1 from solicitudes
     where origen = 'api'
       and estado = 'en_evaluacion'
       and (reclamada_hasta is null or reclamada_hasta <= now())
       and (proximo_intento_el is null or proximo_intento_el <= now())
       and decision is distinct from 'desistido'
  ) or exists (
    select 1 from api_avisos a join api_clientes c using (client_id)
     where a.estado = 'pendiente'
       and a.proximo_intento_el <= now()
       and (a.reclamado_hasta is null or a.reclamado_hasta <= now())
       and c.activo and c.aviso_url is not null
  );
  $$
);
