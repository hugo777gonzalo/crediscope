-- ============================================================
-- El rol de la pantalla (`authenticated`) queda sólo con los permisos que sus políticas usan.
--
-- Medido el 2026-12-28 al armar la línea base (docs/alta-de-una-institucion.md, sección 3): en 45 de
-- 66 tablas y en las 8 vistas tenía todos los permisos, heredados de lo que Supabase daba por
-- omisión. Dos cosas de más:
--
-- 1. TRUNCATE, TRIGGER, REFERENCES y MAINTAIN. La RLS no los frena: en la prueba, una sesión
--    vaciaba `lab_eventos`. PostgREST no expone ninguno, así que no había camino desde
--    afuera; es una segunda barrera.
-- 2. INSERT, UPDATE y DELETE donde ninguna política los contempla. Hoy la RLS los deja en 0 filas,
--    pero una política agregada por error alcanzaba para abrir la escritura.
--
-- SE CALCULA DESDE LAS POLÍTICAS, no de una lista: hay una base por institución, y entre que esto se
-- escribe y se aplica entran otras migraciones. Una lista fija quedaría vieja sin avisar.
--
-- QUÉ NO CAMBIA. La lectura (ninguna tabla ni vista pierde SELECT), `service_role` y `anon`. Las
-- escrituras de la pantalla y de las funciones `security invoker` que ella llama tienen su política;
-- lo prueba scripts/probar-linea-base.mjs como analista y como admin. Lo que escriben las Edge
-- Functions va con la clave de servicio, y audit_log, por funciones `security definer`.
--
-- LO QUE SE CREE DESPUÉS sigue naciendo con lectura y escritura (146), a propósito: sin eso, una tabla
-- nueva con sus políticas bien contesta «permission denied». Una que la pantalla sólo lee revoca lo que
-- sobra al crearse, como la 141; si se olvida, corta probar-linea-base.mjs en el PR.
--
-- Ninguna función depende de esto: no sube ESQUEMA_MINIMO. No abre su propia transacción.
-- ============================================================

-- «All tables» incluye las vistas.
revoke truncate, trigger, references, maintain on all tables in schema public from authenticated;
alter default privileges for role postgres in schema public
  revoke truncate, trigger, references, maintain on tables from authenticated;

do $$
declare
  v record;
begin
  for v in
    select c.oid, c.relname, p.permiso
      from pg_class c
      cross join (values ('INSERT', 'a'::"char"), ('UPDATE', 'w'), ('DELETE', 'd')) as p(permiso, letra)
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
       -- Una vista no tiene políticas: pierde las tres. Todas son de lectura.
       and not exists (select 1 from pg_policy o
                        where o.polrelid = c.oid and o.polpermissive and o.polcmd in (p.letra, '*')
                          and o.polroles && array[0::oid, 'authenticated'::regrole::oid])
  loop
    execute format('revoke %s on table public.%I from authenticated', v.permiso, v.relname);
    -- Un REVOKE no quita lo que dio otro rol y sólo deja un aviso: se comprueba.
    if has_table_privilege('authenticated', v.oid, v.permiso) then
      raise exception 'authenticated sigue con % en %: lo dio otro rol o PUBLIC.', v.permiso, v.relname;
    end if;
  end loop;
end;
$$;
