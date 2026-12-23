-- ============================================================
-- El tipo del modelo de ingresos: el ingreso total o el adicional del dependiente.
--
-- Sesión 2 de la sección 9.2 de docs/propuesta-adicional-del-dependiente.md (negocio,
-- 2026-11-28): al dependiente con sueldo verificado y RUC activo se le estima lo que
-- gana APARTE del sueldo, con dos modelos nuevos en el mismo formato
-- (`crediscope-arboles-1`): adicional-v1-sin-buro (nivel 1) y adicional-v1 (nivel 2).
--
-- POR QUÉ UNA COLUMNA. La 141 deja un solo modelo vigente por nivel
-- (`modelos_de_ingreso_un_vigente_por_nivel`), y el nivel 1 ya tiene vigente a
-- ingreso-v1: el adicional sin buró no podría estar vigente a la vez. Con `tipo`, hay
-- uno vigente por tipo y nivel, y `activar_modelo_de_ingreso()` retira sólo el del
-- mismo tipo. Lo que ya está queda como «ingreso».
--
-- ANTES DE ACTIVAR UN ADICIONAL, la función `estimar-ingreso` tiene que leer el vigente
-- con `tipo = 'ingreso'`: hoy lo lee por nivel con `maybeSingle()`, y con dos vigentes
-- en el nivel 1 contestaría 503 a todos los independientes. Ese cambio sube
-- ESQUEMA_MINIMO a 156 y va con la escalera conectada (paso 7 del núcleo).
-- `publicar-modelo-de-ingreso.mjs` se niega a activar un adicional mientras tanto.
--
-- La definición de la función sale de la base viva (pg_get_functiondef, 2026-11-29),
-- igual a la de la 141. Se aplica con el corredor, recién fusionada en main.
-- ============================================================

alter table modelos_de_ingreso
  add column tipo text not null default 'ingreso' check (tipo in ('ingreso', 'adicional'));

comment on column modelos_de_ingreso.tipo is
  'ingreso: el ingreso total de quien no lo tiene verificado (ingreso-v1, ingreso-v2). adicional: lo que gana el dependiente con RUC activo aparte del sueldo (adicional-v1 con buró, nivel 2; adicional-v1-sin-buro, nivel 1). Uno vigente por tipo y nivel (156).';

drop index modelos_de_ingreso_un_vigente_por_nivel;
create unique index modelos_de_ingreso_un_vigente_por_tipo_y_nivel on modelos_de_ingreso (tipo, nivel) where estado = 'vigente';

comment on table modelos_de_ingreso is
  'Los modelos del predictor de ingresos (141; el tipo, 156). Una fila por modelo, un solo vigente por tipo y nivel. La escribe scripts/publicar-modelo-de-ingreso.mjs; el archivo está en el depósito modelos-de-ingreso.';

create or replace function public.activar_modelo_de_ingreso(p_modelo uuid)
 returns void
 language plpgsql
 set search_path to 'public'
as $function$
declare
  v_nivel smallint;
  v_tipo text;
begin
  select nivel, tipo into v_nivel, v_tipo from modelos_de_ingreso where id = p_modelo and estado <> 'vigente';
  if v_nivel is null then
    raise exception 'El modelo no existe o ya está vigente.';
  end if;
  -- Sólo el del mismo tipo: activar el adicional no retira el modelo del ingreso total del mismo nivel.
  update modelos_de_ingreso set estado = 'retirado', retirado_el = now() where nivel = v_nivel and tipo = v_tipo and estado = 'vigente';
  update modelos_de_ingreso set estado = 'vigente', vigente_desde = now(), retirado_el = null where id = p_modelo;
end;
$function$;

-- `create or replace` conserva los permisos de la 141; se repiten para que la migración diga lo que vale.
revoke execute on function activar_modelo_de_ingreso(uuid) from public, anon, authenticated;
grant execute on function activar_modelo_de_ingreso(uuid) to service_role;
