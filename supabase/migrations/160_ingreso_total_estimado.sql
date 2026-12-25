-- ============================================================
-- El ingreso total estimado de cada consulta (negocio, 2026-12-25: toda persona lleva una estimación).
--
-- Dos cosas:
-- 1. Un tercer tipo de modelo, «total» (total-v2), en `modelos_de_ingreso`: uno vigente sin Equifax (nivel 1) y otro con Equifax (nivel 2).
-- 2. La tabla donde queda cada estimación.
--
-- POR QUÉ UNA TABLA NUEVA y no `estimaciones_de_ingreso`: la última fila de aquélla alimenta la escalera del ingreso
-- (`leerLaEstimacionDelPerfil()`), y esta estimación NO entra en la capacidad de pago (negocio, 2026-12-23). Mezcladas, un filtro olvidado
-- le sumaría a la capacidad un ingreso que nadie verificó. Además trae tres cuantiles y no doce.
--
-- Una fila por estimación y no una columna en `client_profiles`: cuando llega Equifax se estima de nuevo, y lo que ya leyó un análisis no
-- se pisa. La borra en cascada `suprimir_titular()`, que borra los perfiles.
-- ============================================================

alter table modelos_de_ingreso drop constraint modelos_de_ingreso_tipo_check;
alter table modelos_de_ingreso add constraint modelos_de_ingreso_tipo_check check (tipo in ('ingreso', 'adicional', 'total'));

create table ingresos_totales_estimados (
  id                 uuid primary key default gen_random_uuid(),
  creada_el          timestamptz not null default now(),
  client_id          uuid not null references clients(id) on delete cascade,
  client_profile_id  uuid not null references client_profiles(id) on delete cascade,
  modelo_id          uuid not null references modelos_de_ingreso(id),
  -- La consulta de Equifax que se usó (su id, o su objeto en el depósito si vino de AWS). Vacía: sin Equifax.
  consulta_equifax   text,
  version            text not null,
  total              integer not null check (total > 0),
  desde              integer not null check (desde > 0),
  hasta              integer not null,
  confianza          text not null check (confianza in ('alta', 'media', 'baja')),
  camino             text not null,
  -- Las variables con que se evaluó, sin identificadores: con ellas y el modelo se rehace la cuenta.
  variables          jsonb not null,
  check (desde <= total and total <= hasta)
);

comment on table ingresos_totales_estimados is
  'El ingreso total estimado por mes de cada consulta, con su rango y su confianza (160). Informa: no entra en la capacidad de pago. La escriben sólo las funciones; la pantalla lee.';

create index ingresos_totales_estimados_perfil_idx on ingresos_totales_estimados (client_profile_id, creada_el desc);
create index ingresos_totales_estimados_cliente_idx on ingresos_totales_estimados (client_id);

alter table ingresos_totales_estimados enable row level security;
create policy ingresos_totales_estimados_lectura on ingresos_totales_estimados for select
  using (exists (select 1 from profiles where id = auth.uid() and rol in ('analista', 'admin')));
revoke all on ingresos_totales_estimados from anon, authenticated;
grant select on ingresos_totales_estimados to authenticated;
