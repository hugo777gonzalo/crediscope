// Qué permisos de `authenticated` (el rol de la pantalla) no salen de una política,
// y qué políticas se quedaron sin su permiso (170). Una sola consulta para los dos
// que la usan: auditar-seguridad.mjs contra la base viva y probar-linea-base.mjs en
// cada PR, contra las migraciones.
//
//   - `sobra`: puede escribir y ninguna política lo contempla (la RLS lo deja en 0
//     filas, pero si alguien suma una política por error no queda otra barrera), o
//     tiene TRUNCATE, TRIGGER, REFERENCES o MAINTAIN, que la RLS no frena.
//   - `falta`: la política existe y el permiso no: la pantalla contesta «permission
//     denied». Es el error contrario, el de una migración que quita de más.
//
// Mide el permiso efectivo (has_table_privilege), no el escrito: ve también el que
// llega por PUBLIC. Las vistas no tienen políticas: sólo se leen.
//
// Devuelve filas (k, v) para unirse a la consulta del control. Sólo lee el catálogo.
//
// AVISO: este archivo no pasa por lint ni build; lo prueba probar-linea-base.mjs.

export const CONSULTA_DE_PERMISOS = `
select 'authenticated_' || case when x.tiene then 'sobra' else 'falta' end as k, x.relname || ' (' || string_agg(x.permiso, ', ' order by x.permiso) || ')' as v
from (
  select c.relname, p.permiso,
    has_table_privilege('authenticated', c.oid, p.permiso)
      or (p.permiso in ('INSERT', 'UPDATE', 'REFERENCES') and has_any_column_privilege('authenticated', c.oid, p.permiso)) as tiene,
    case when p.letra is null then false
         when c.relkind = 'v' and p.permiso = 'SELECT' then true
         else exists (select 1 from pg_policy o where o.polrelid = c.oid and o.polpermissive and o.polcmd in (p.letra, '*')
                       and o.polroles && array[0::oid, 'authenticated'::regrole::oid]) end as corresponde
  from pg_class c
  cross join (values ('SELECT', 'r'::"char"), ('INSERT', 'a'), ('UPDATE', 'w'), ('DELETE', 'd'),
                     ('TRUNCATE', null), ('TRIGGER', null), ('REFERENCES', null), ('MAINTAIN', null)) as p(permiso, letra)
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
) x
-- Leer sin política da 0 filas y no se quita: acá se vigila lo que escribe.
where x.tiene <> x.corresponde and not (x.tiene and x.permiso = 'SELECT')
group by x.tiene, x.relname
union all
select 'authenticated_sobra', 'por omisión (' || string_agg(a.privilege_type, ', ' order by a.privilege_type) || ')'
from pg_default_acl d cross join lateral aclexplode(d.defaclacl) a
where d.defaclrole = 'postgres'::regrole and d.defaclobjtype = 'r' and d.defaclnamespace in (0, 'public'::regnamespace)
  and a.grantee in (0, 'authenticated'::regrole) and a.privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN')
having count(*) > 0`;
