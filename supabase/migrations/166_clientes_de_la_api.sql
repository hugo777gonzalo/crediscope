-- ============================================================
-- Con qué credencial entra una institución a la API (api/openapi.yaml, POST /oauth/token; decisión D2).
--
-- EL NÚMERO SE TOMA AL APLICARLA (CLAUDE.md, regla 1).
--
-- NO ABRE LA API. La tabla nace vacía y la función atiende credenciales sólo con el interruptor API_CLIENTES=activo, que no está puesto.
--
-- 1. `api_clientes`: una credencial es una clave PÚBLICA, sus alcances y las IP desde donde vale. De este lado no hay nada secreto que
--    robar. `sandbox` nace en verdadero: una credencial de prueba no puede consultar a una persona de verdad.
--    `cuenta_id` es la cuenta de CrediScope que responde por lo que hace la credencial: `creada_por` y `audit_log.actor` piden una cuenta.
-- 2. `api_fichas`: la ficha de acceso es un número al azar y acá queda sólo su huella. No es un JWT a propósito: no hace falta una clave
--    de firma más que cuidar, y desactivar la credencial o quitarle un alcance vale en el pedido siguiente.
-- 3. `api_aserciones`: las aserciones ya usadas, para que ninguna sirva dos veces.
-- 4. `solicitudes.api_cliente`: qué credencial pidió cada evaluación.
--
-- Ninguna tabla lleva datos de personas: no entran en suprimir_titular().
-- ============================================================

create table api_clientes (
  client_id       text primary key check (client_id ~ '^[a-z0-9][a-z0-9-]{2,63}$'),
  nombre          text not null check (length(btrim(nombre)) > 0),
  sandbox         boolean not null default true,
  activo          boolean not null default true,
  -- Claves públicas en formato JWK. Hasta tres, para cambiarlas sin cortar el servicio. Una clave privada no entra.
  claves_publicas jsonb not null check (jsonb_typeof(claves_publicas) = 'array' and jsonb_array_length(claves_publicas) between 1 and 3
                                        and not jsonb_path_exists(claves_publicas, '$[*].d')),
  alcances        text[] not null check (cardinality(alcances) > 0 and alcances <@ array[
                    'evaluaciones:crear', 'evaluaciones:leer', 'decisiones:escribir', 'simulaciones:crear', 'capacidades:crear', 'estimaciones:crear']),
  -- Sin una red declarada no entra nadie, y «cualquiera» (/0) no es una red declarada.
  ips_permitidas  cidr[] not null check (cardinality(ips_permitidas) > 0 and not ('0.0.0.0/0'::cidr = any (ips_permitidas)) and not ('::/0'::cidr = any (ips_permitidas))),
  cuenta_id       uuid not null references profiles(id),
  creado_el       timestamptz not null default now()
);
comment on table api_clientes is 'Las credenciales de la API de la institución: clave pública, alcances e IP (166). Las da de alta scripts/clientes-de-la-api.mjs.';

create trigger configuracion_con_historial after insert or update or delete on api_clientes
  for each row execute function anotar_cambio_de_configuracion('client_id', 'creado_el');
create trigger configuracion_vaciada_con_historial after truncate on api_clientes
  for each statement execute function anotar_cambio_de_configuracion('client_id', 'creado_el');

create table api_fichas (
  huella     text primary key check (huella ~ '^[0-9a-f]{64}$'),
  client_id  text not null references api_clientes(client_id) on delete cascade,
  alcances   text[] not null,
  emitida_el timestamptz not null default now(),
  vence_el   timestamptz not null
);
create index api_fichas_vence_idx on api_fichas (vence_el);
comment on table api_fichas is 'Fichas de acceso emitidas, por su huella (166). Se borran al día de vencer.';

create table api_aserciones (
  client_id text not null references api_clientes(client_id) on delete cascade,
  huella    text not null check (huella ~ '^[0-9a-f]{64}$'),
  vence_el  timestamptz not null,
  primary key (client_id, huella)
);
create index api_aserciones_vence_idx on api_aserciones (vence_el);
comment on table api_aserciones is 'Aserciones ya usadas (la huella de su jti), para que ninguna sirva dos veces (166).';

alter table solicitudes add column api_cliente text references api_clientes(client_id);
comment on column solicitudes.api_cliente is 'La credencial que pidió la evaluación (166); null si la pidió una sesión de CrediScope.';

alter table api_clientes enable row level security;
alter table api_fichas enable row level security;
alter table api_aserciones enable row level security;
create policy api_clientes_lectura on api_clientes for select
  using (exists (select 1 from profiles where id = auth.uid() and rol = 'admin'));
revoke all on api_clientes, api_fichas, api_aserciones from anon, authenticated;
grant select on api_clientes to authenticated;

-- La credencial, y si el pedido sale de una de sus redes. Una IP que no se entiende no está permitida.
create function public.cliente_de_la_api(p_client_id text, p_ip text)
 returns table (client_id text, sandbox boolean, claves_publicas jsonb, alcances text[], cuenta_id uuid, ip_permitida boolean)
 language plpgsql stable set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  v_ip inet;
begin
  -- Se convierte acá y no adentro de la consulta: con un «case», el planificador evalúa la conversión antes y corta con error.
  begin
    v_ip := p_ip::inet;
  exception when invalid_text_representation then
    v_ip := null;
  end;
  return query
    select c.client_id, c.sandbox, c.claves_publicas, c.alcances, c.cuenta_id,
           coalesce((select bool_or(v_ip <<= r) from unnest(c.ips_permitidas) r), false)
      from api_clientes c
     where c.client_id = p_client_id and c.activo;
end;
$function$;

-- Gasta la aserción y guarda la ficha, juntas. Falso si la aserción ya se había usado.
create function public.emitir_ficha_de_la_api(
  p_client_id text, p_asercion text, p_asercion_vence timestamptz, p_ficha text, p_alcances text[], p_ficha_vence timestamptz
)
 returns boolean
 language plpgsql set search_path to 'public'
as $function$
begin
  delete from api_aserciones where vence_el < now() - interval '1 day';
  delete from api_fichas where vence_el < now() - interval '1 day';
  insert into api_aserciones (client_id, huella, vence_el) values (p_client_id, p_asercion, p_asercion_vence) on conflict do nothing;
  if not found then
    return false;
  end if;
  insert into api_fichas (huella, client_id, alcances, vence_el) values (p_ficha, p_client_id, p_alcances, p_ficha_vence);
  return true;
end;
$function$;

-- La ficha vigente de una credencial activa, con los alcances que la credencial todavía tiene.
create function public.ficha_de_la_api(p_ficha text, p_ip text)
 returns table (client_id text, sandbox boolean, alcances text[], cuenta_id uuid, ip_permitida boolean)
 language sql stable set search_path to 'public'
as $function$
  select c.client_id, c.sandbox, array(select unnest(f.alcances) intersect select unnest(c.alcances)), c.cuenta_id, c.ip_permitida
    from api_fichas f
    cross join lateral cliente_de_la_api(f.client_id, p_ip) c
   where f.huella = p_ficha and f.vence_el > now();
$function$;

revoke all on function public.cliente_de_la_api(text, text) from public, anon, authenticated;
revoke all on function public.emitir_ficha_de_la_api(text, text, timestamptz, text, text[], timestamptz) from public, anon, authenticated;
revoke all on function public.ficha_de_la_api(text, text) from public, anon, authenticated;
grant execute on function public.cliente_de_la_api(text, text) to service_role;
grant execute on function public.emitir_ficha_de_la_api(text, text, timestamptz, text, text[], timestamptz) to service_role;
grant execute on function public.ficha_de_la_api(text, text) to service_role;
