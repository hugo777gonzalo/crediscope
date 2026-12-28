// El esquema de una base, leído de su catálogo con una sola consulta de sólo
// lectura, y las tres cosas que se hacen con él (línea base, E15):
//
//   CONSULTA_DEL_CATALOGO   qué hay en la base (una fila, un JSON);
//   sqlDelEsquema()         el SQL que lo vuelve a armar en una base vacía;
//   diferencias()           en qué se distinguen dos bases.
//
// Por qué no `supabase db dump`: necesita Docker y este equipo no lo tiene. Y
// aunque lo hubiera, el volcado deja afuera lo que no vive en `public` (la
// agenda de pg_cron, los depósitos y las políticas de Storage, el disparador
// de auth.users, la clave de Vault): habría que leer el catálogo igual.
//
// La garantía no es que el generador sea completo por escrito, sino la vuelta
// entera: se arma una base vacía con el SQL, se le lee el catálogo con ESTA
// MISMA consulta y tiene que dar lo mismo (scripts/probar-linea-base.mjs).
// Eso no ve una clase de objeto que la consulta no lea: por eso `sin_cubrir`
// cuenta las que el generador no sabe escribir y corta si aparece una.
//
// No lee ninguna fila de datos: las del producto las elige
// scripts/_comun/filas-del-producto.mjs.
//
// AVISO: este archivo no pasa por lint ni build; lo prueba probar-linea-base.mjs.

import { createHash } from "node:crypto";

/** Los roles de la API a los que se les dan permisos. Los demás son de la plataforma. */
const ROLES = ["public", "anon", "authenticated", "service_role"];

const PERMISOS = (acl, objeto, dueno) => `(
  select coalesce(jsonb_object_agg(g.rol, g.privilegios), '{}'::jsonb) from (
    select case when a.grantee = 0 then 'public' else r.rolname end as rol,
           string_agg(a.privilege_type || case when a.is_grantable then ' con opción' else '' end, ', ' order by a.privilege_type collate "C") as privilegios
      from aclexplode(coalesce(${acl}, acldefault('${objeto}', ${dueno}))) a
      left join pg_roles r on r.oid = a.grantee
     where a.grantee = 0 or r.rolname in ('anon', 'authenticated', 'service_role')
     group by 1) g)`;

// search_path vacío, como pg_dump: así pg_get_viewdef, pg_get_constraintdef y
// las demás devuelven cada nombre con su esquema y el SQL no depende del
// search_path de quien lo aplique. Va adentro de la consulta porque `--read-only`
// no deja pasar un SET: "camino" se lee antes que las subconsultas, que se
// evalúan recién al armar la fila.
export const CONSULTA_DEL_CATALOGO = `
with camino as materialized (
  select set_config('search_path', '', true)
), rel as (
  select c.* from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace
), fun as (
  select p.* from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace
     and not exists (select 1 from pg_depend d where d.objid = p.oid and d.classid = 'pg_proc'::regclass and d.deptype = 'e')
)
select jsonb_build_object(
  'extensiones', (select jsonb_agg(jsonb_build_object('nombre', e.extname, 'esquema', n.nspname) order by e.extname collate "C")
      from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname in ('pgcrypto', 'uuid-ossp', 'pg_cron', 'pg_net', 'supabase_vault')),
  'tipos', (select jsonb_agg(jsonb_build_object('nombre', t.typname, 'valores',
        (select jsonb_agg(e.enumlabel order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid)) order by t.typname collate "C")
      from pg_type t where t.typnamespace = 'public'::regnamespace and t.typtype = 'e'),
  'secuencias', (select jsonb_agg(jsonb_build_object('nombre', c.relname, 'tipo', format_type(s.seqtypid, null), 'inicio', s.seqstart::text, 'paso', s.seqincrement::text,
        'minimo', s.seqmin::text, 'maximo', s.seqmax::text, 'cache', s.seqcache::text, 'cicla', s.seqcycle, 'permisos', ${PERMISOS("c.relacl", "s", "c.relowner")},
        'columna', (select jsonb_build_object('tabla', tc.relname, 'columna', a.attname, 'identidad', d.deptype = 'i') from pg_depend d
             join pg_class tc on tc.oid = d.refobjid join pg_attribute a on a.attrelid = d.refobjid and a.attnum = d.refobjsubid
            where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.refclassid = 'pg_class'::regclass and d.deptype in ('a', 'i'))) order by c.relname collate "C")
      from rel c join pg_sequence s on s.seqrelid = c.oid),
  'tablas', (select jsonb_agg(jsonb_build_object('nombre', c.relname, 'rls', c.relrowsecurity, 'rls_forzada', c.relforcerowsecurity,
        'opciones', c.reloptions, 'permisos', ${PERMISOS("c.relacl", "r", "c.relowner")},
        'columnas', (select jsonb_agg(jsonb_build_object('nombre', a.attname, 'tipo', format_type(a.atttypid, a.atttypmod), 'obligatoria', a.attnotnull,
              'por_omision', pg_get_expr(ad.adbin, ad.adrelid), 'generada', a.attgenerated, 'identidad', a.attidentity,
              'permisos', case when a.attacl is null then null else ${PERMISOS("a.attacl", "c", "c.relowner")} end) order by a.attnum)
            from pg_attribute a left join pg_attrdef ad on ad.adrelid = a.attrelid and ad.adnum = a.attnum
           where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped)) order by c.relname collate "C")
      from rel c where c.relkind = 'r'),
  'restricciones', (select jsonb_agg(jsonb_build_object('tabla', c.relname, 'nombre', k.conname, 'clase', k.contype, 'definicion', pg_get_constraintdef(k.oid))
        order by c.relname collate "C", k.conname collate "C")
      from pg_constraint k join rel c on c.oid = k.conrelid where k.contype in ('p', 'u', 'c', 'f', 'x')),
  'indices', (select jsonb_agg(jsonb_build_object('nombre', ic.relname, 'definicion', pg_get_indexdef(i.indexrelid)) order by ic.relname collate "C")
      from pg_index i join pg_class ic on ic.oid = i.indexrelid join rel c on c.oid = i.indrelid
     where not exists (select 1 from pg_constraint k where k.conindid = i.indexrelid and k.contype in ('p', 'u', 'x'))),
  'vistas', (select jsonb_agg(jsonb_build_object('nombre', c.relname, 'definicion', pg_get_viewdef(c.oid), 'opciones', c.reloptions, 'permisos', ${PERMISOS("c.relacl", "r", "c.relowner")},
        'usa', (select coalesce(jsonb_agg(distinct v.relname), '[]'::jsonb) from pg_rewrite w join pg_depend d on d.classid = 'pg_rewrite'::regclass and d.objid = w.oid
             join rel v on d.refclassid = 'pg_class'::regclass and v.oid = d.refobjid and v.relkind = 'v' and v.oid <> c.oid where w.ev_class = c.oid)) order by c.relname collate "C")
      from rel c where c.relkind = 'v'),
  'funciones', (select jsonb_agg(jsonb_build_object('nombre', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', 'argumentos', oidvectortypes(p.proargtypes), 'corto', p.proname,
        'definicion', pg_get_functiondef(p.oid), 'permisos', ${PERMISOS("p.proacl", "f", "p.proowner")}) order by p.proname collate "C", pg_get_function_identity_arguments(p.oid) collate "C")
      from fun p where p.prokind in ('f', 'p')),
  'disparadores', (select jsonb_agg(jsonb_build_object('tabla', t.tgrelid::regclass::text, 'nombre', t.tgname, 'definicion', pg_get_triggerdef(t.oid), 'estado', t.tgenabled)
        order by t.tgrelid::regclass::text collate "C", t.tgname collate "C")
      from pg_trigger t where not t.tgisinternal and t.tgfoid in (select oid from fun)),
  'politicas', (select jsonb_agg(jsonb_build_object('tabla', p.schemaname || '.' || p.tablename, 'nombre', p.policyname, 'permisiva', p.permissive = 'PERMISSIVE', 'roles', p.roles::text[],
        'comando', p.cmd, 'condicion', p.qual, 'comprobacion', p.with_check) order by p.schemaname collate "C", p.tablename collate "C", p.policyname collate "C")
      from pg_policies p where p.schemaname in ('public', 'storage')),
  'comentarios', (select jsonb_agg(x.c order by x.c->>'objeto' collate "C") from (
      select jsonb_build_object('objeto', case when d.objsubid > 0 then 'column public.' || quote_ident(c.relname) || '.' || quote_ident(a.attname)
             else case c.relkind when 'v' then 'view' when 'i' then 'index' when 'S' then 'sequence' else 'table' end || ' public.' || quote_ident(c.relname) end, 'texto', d.description) as c
        from pg_description d join rel c on d.classoid = 'pg_class'::regclass and c.oid = d.objoid left join pg_attribute a on a.attrelid = c.oid and a.attnum = d.objsubid
      union all
      select jsonb_build_object('objeto', 'function public.' || quote_ident(p.proname) || '(' || pg_get_function_identity_arguments(p.oid) || ')', 'texto', d.description)
        from pg_description d join fun p on d.classoid = 'pg_proc'::regclass and p.oid = d.objoid) x),
  'permisos_por_defecto', (select jsonb_agg(jsonb_build_object('esquema', coalesce(n.nspname, ''), 'clase', d.defaclobjtype, 'permisos', ${PERMISOS("d.defaclacl", "r", "d.defaclrole")})
        order by coalesce(n.nspname, '') collate "C", d.defaclobjtype)
      from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace
     where d.defaclrole = 'postgres'::regrole and coalesce(n.nspname, 'public') = 'public'),
  'depositos', (select jsonb_agg(jsonb_build_object('id', b.id, 'nombre', b.name, 'publico', b.public, 'tope_bytes', b.file_size_limit, 'tipos', b.allowed_mime_types) order by b.id collate "C") from storage.buckets b),
  'tareas', (select jsonb_agg(jsonb_build_object('nombre', j.jobname, 'agenda', j.schedule, 'comando', j.command, 'activa', j.active) order by j.jobname collate "C") from cron.job j),
  'sin_cubrir', (select coalesce(jsonb_agg(x.que order by x.que collate "C"), '[]'::jsonb) from (
      select 'relación de clase ' || c.relkind::text || ': ' || c.relname as que from rel c where c.relkind not in ('r', 'v', 'i', 'S')
      union all select 'relación con dueño distinto de postgres: ' || c.relname from rel c where c.relowner <> 'postgres'::regrole
      union all select 'función con dueño distinto de postgres: ' || p.proname from fun p where p.proowner <> 'postgres'::regrole
      union all select 'función de clase ' || p.prokind::text || ': ' || p.proname from fun p where p.prokind not in ('f', 'p')
      union all select 'tipo ' || t.typname from pg_type t where t.typnamespace = 'public'::regnamespace and t.typtype in ('d', 'r', 'm')
      union all select 'tipo compuesto ' || c.relname from rel c where c.relkind = 'c'
      union all select 'herencia o partición: ' || i.inhrelid::regclass::text from pg_inherits i join rel c on c.oid = i.inhrelid and c.relkind = 'r'
      union all select 'regla ' || r.rulename from pg_rewrite r join rel c on c.oid = r.ev_class where r.rulename <> '_RETURN'
      union all select 'estadística extendida ' || s.stxname from pg_statistic_ext s where s.stxnamespace = 'public'::regnamespace
      union all select 'identidad de réplica: ' || c.relname from rel c where c.relkind = 'r' and c.relreplident <> 'd'
      union all select 'orden de texto propio: ' || c.relname || '.' || a.attname from rel c join pg_attribute a on a.attrelid = c.oid join pg_type t on t.oid = a.atttypid
          where c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attcollation <> t.typcollation
      union all select 'almacenamiento propio: ' || c.relname || '.' || a.attname from rel c join pg_attribute a on a.attrelid = c.oid join pg_type t on t.oid = a.atttypid
          where c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attstorage <> t.typstorage
      union all select 'tabla publicada: ' || t.tablename from pg_publication_tables t where t.schemaname = 'public'
      union all select 'esquema propio: ' || n.nspname from pg_namespace n where n.nspname !~ '^pg_'
          and n.nspname not in ('information_schema', 'public', 'extensions', 'auth', 'storage', 'realtime', 'vault', 'net', 'cron', 'graphql', 'graphql_public', 'pgbouncer', 'supabase_migrations', 'supabase_functions')
      union all select 'comentario sobre ' || d.classoid::regclass::text from pg_description d
          where (d.classoid = 'pg_policy'::regclass and d.objoid in (select p.oid from pg_policy p join rel c on c.oid = p.polrelid))
             or (d.classoid = 'pg_constraint'::regclass and d.objoid in (select k.oid from pg_constraint k join rel c on c.oid = k.conrelid))
             or (d.classoid = 'pg_trigger'::regclass and d.objoid in (select t.oid from pg_trigger t join rel c on c.oid = t.tgrelid))
             or (d.classoid = 'pg_type'::regclass and d.objoid in (select t.oid from pg_type t where t.typnamespace = 'public'::regnamespace))) x)
) as catalogo from camino;
`;

export const id = (s) => `"${String(s).replaceAll('"', '""')}"`;
export const texto = (s) => `'${String(s).replaceAll("'", "''")}'`;
// Una definición con \\r dentro del texto (escrita desde Windows) cambiaría al
// pasar por git: se guarda siempre con \\n. Entre dos bases no es una diferencia.
const sinCR = (s) => (typeof s === "string" ? s.replaceAll("\r\n", "\n") : s);
const recorrer = (v) =>
  Array.isArray(v) ? v.map(recorrer) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, recorrer(x)])) : sinCR(v);

/** El catálogo listo para guardar o comparar: sin \\r y con la URL del proyecto en su marcador. */
export function normalizar(catalogo, { url } = {}) {
  const c = recorrer(catalogo);
  for (const k of Object.keys(c)) c[k] ??= [];
  // `x between a and b and otra` se guarda como ((x>=a and x<=b) and otra) y, al volver a
  // leer ese texto, Postgres lo aplana: el mismo control con un paréntesis menos.
  for (const k of c.restricciones) {
    k.definicion = k.definicion.replace(/\(\(((?:[^()]|\([^()]*\))+) >= ([^()]+)\) AND \(\1 <= ([^()]+)\)\) AND /g, "($1 >= $2) AND ($1 <= $3) AND ");
  }
  for (const t of c.tareas) {
    // La clave en texto plano dentro de la agenda es lo que sacaron la 114 y la 140.
    if (/x-vigia-clave/i.test(t.comando) && !/vault\.decrypted_secrets/i.test(t.comando)) {
      throw new Error(`La tarea ${t.nombre} lleva la clave en texto plano: no se guarda ni se compara. Pasarla a Vault primero.`);
    }
    if (url) t.comando = t.comando.replaceAll(url, "<<PROYECTO_URL>>");
  }
  return c;
}

const ordenarVistas = (vistas) => {
  const listas = [];
  const puestas = new Set();
  let faltan = [...vistas];
  while (faltan.length) {
    const ya = faltan.filter((v) => v.usa.every((u) => puestas.has(u)));
    if (!ya.length) throw new Error(`Vistas que se usan entre sí: ${faltan.map((v) => v.nombre).join(", ")}`);
    for (const v of ya) {
      listas.push(v);
      puestas.add(v.nombre);
    }
    faltan = faltan.filter((v) => !puestas.has(v.nombre));
  }
  return listas;
};

function permisos(clase, objeto, dados) {
  const lineas = [`revoke all on ${clase} ${objeto} from ${ROLES.join(", ")};`];
  for (const rol of ROLES) {
    if (!dados[rol]) continue;
    if (dados[rol].includes("con opción")) throw new Error(`${objeto}: ${rol} tiene permisos con opción de darlos; no está previsto.`);
    lineas.push(`grant ${dados[rol].toLowerCase()} on ${clase} ${objeto} to ${rol};`);
  }
  return lineas.join("\n");
}

/**
 * El SQL que arma el esquema en una base vacía de Supabase. `filas` (el SQL de
 * las filas del producto) va antes de las claves foráneas y de los
 * disparadores, como hace pg_dump: si no, cada fila de configuración dejaría
 * un «cambio de configuración» en audit_log que nadie hizo.
 */
export function sqlDelEsquema(c, { filas = "" } = {}) {
  if (c.sin_cubrir.length) throw new Error(`El generador no sabe escribir: ${c.sin_cubrir.join("; ")}`);
  const partes = [];
  const seccion = (titulo, lineas) => lineas.length && partes.push(`-- ${"-".repeat(60)}\n-- ${titulo}\n-- ${"-".repeat(60)}\n${lineas.join("\n")}`);
  const tabla = (n) => `public.${id(n)}`;

  seccion("Extensiones", c.extensiones.filter((e) => e.nombre !== "supabase_vault").map((e) =>
    `create extension if not exists ${id(e.nombre)}${e.esquema === "pg_catalog" ? "" : ` with schema ${id(e.esquema)}`};`));
  // Antes de crear nada: lo que se cree nace con los permisos de la plantilla y no con los de la plataforma.
  const CLASES = { r: "tables", S: "sequences", f: "functions" };
  const defecto = [];
  for (const [clase, plural] of Object.entries(CLASES)) {
    defecto.push(`alter default privileges for role postgres in schema public revoke all on ${plural} from ${ROLES.join(", ")};`);
    if (clase === "f") defecto.push("alter default privileges for role postgres revoke execute on functions from public;");
    const dado = c.permisos_por_defecto.find((p) => p.esquema === "public" && p.clase === clase)?.permisos ?? {};
    for (const rol of ROLES) if (dado[rol]) defecto.push(`alter default privileges for role postgres in schema public grant ${dado[rol].toLowerCase()} on ${plural} to ${rol};`);
  }
  seccion("Permisos por defecto", defecto);
  seccion("Tipos", c.tipos.map((t) => `create type public.${id(t.nombre)} as enum (${t.valores.map(texto).join(", ")});`));
  seccion("Secuencias", c.secuencias.filter((s) => !s.columna?.identidad).map((s) =>
    `create sequence public.${id(s.nombre)} as ${s.tipo} start with ${s.inicio} increment by ${s.paso} minvalue ${s.minimo} maxvalue ${s.maximo} cache ${s.cache}${s.cicla ? " cycle" : ""};`));
  seccion("Tablas", c.tablas.map((t) => {
    const columnas = t.columnas.map((k) => {
      let l = `  ${id(k.nombre)} ${k.tipo}`;
      if (k.generada === "s") l += ` generated always as (${k.por_omision}) stored`;
      else if (k.generada) throw new Error(`${t.nombre}.${k.nombre}: columna generada de clase ${k.generada}, no prevista`);
      if (k.identidad) {
        const s = c.secuencias.find((x) => x.columna?.identidad && x.columna.tabla === t.nombre && x.columna.columna === k.nombre);
        l += ` generated ${k.identidad === "a" ? "always" : "by default"} as identity (sequence name public.${id(s.nombre)} start with ${s.inicio} increment by ${s.paso} minvalue ${s.minimo} maxvalue ${s.maximo} cache ${s.cache})`;
      }
      return l + (k.obligatoria ? " not null" : "");
    });
    return `create table ${tabla(t.nombre)} (\n${columnas.join(",\n")}\n)${t.opciones ? ` with (${t.opciones.join(", ")})` : ""};`;
  }));
  seccion("Secuencias de sus columnas", c.secuencias.filter((s) => s.columna && !s.columna.identidad).map((s) =>
    `alter sequence public.${id(s.nombre)} owned by ${tabla(s.columna.tabla)}.${id(s.columna.columna)};`));
  // Una función puede devolver el tipo de una tabla y una tabla usar una función: por eso los valores
  // por omisión y las restricciones van después. Los cuerpos no se comprueban: se nombran entre sí.
  seccion("Funciones", ["set local check_function_bodies = off;", ...c.funciones.map((f) => `${f.definicion.trimEnd()}\n;`)]);
  seccion("Valores por omisión", c.tablas.flatMap((t) => t.columnas.filter((k) => k.por_omision !== null && !k.generada).map((k) =>
    `alter table ${tabla(t.nombre)} alter column ${id(k.nombre)} set default ${k.por_omision};`)));
  const restriccion = (k) => `alter table ${tabla(k.tabla)} add constraint ${id(k.nombre)} ${k.definicion};`;
  seccion("Claves primarias, únicas y controles", ["p", "u", "x", "c"].flatMap((clase) => c.restricciones.filter((k) => k.clase === clase).map(restriccion)));
  seccion("Vistas", ordenarVistas(c.vistas).map((v) =>
    `create view ${tabla(v.nombre)}${v.opciones ? ` with (${v.opciones.join(", ")})` : ""} as\n${v.definicion.trimEnd()}`));
  if (filas) partes.push(filas.trimEnd());
  seccion("Claves foráneas", c.restricciones.filter((k) => k.clase === "f").map(restriccion));
  seccion("Índices", c.indices.map((i) => `${i.definicion};`));
  seccion("Disparadores", c.disparadores.flatMap((t) => {
    const ESTADOS = { O: null, D: "disable", R: "enable replica", A: "enable always" };
    return [`${t.definicion};`, ...(ESTADOS[t.estado] ? [`alter table ${t.tabla} ${ESTADOS[t.estado]} trigger ${id(t.nombre)};`] : [])];
  }));
  seccion("RLS", c.tablas.flatMap((t) => [
    ...(t.rls ? [`alter table ${tabla(t.nombre)} enable row level security;`] : []),
    ...(t.rls_forzada ? [`alter table ${tabla(t.nombre)} force row level security;`] : []),
  ]));
  seccion("Políticas", c.politicas.map((p) =>
    `create policy ${id(p.nombre)} on ${p.tabla}${p.permisiva ? "" : " as restrictive"} for ${p.comando.toLowerCase()} to ${p.roles.map((r) => (r === "public" ? r : id(r))).join(", ")}` +
    `${p.condicion ? `\n  using (${p.condicion})` : ""}${p.comprobacion ? `\n  with check (${p.comprobacion})` : ""};`));
  seccion("Permisos por rol", [
    ...c.tablas.flatMap((t) => [permisos("table", tabla(t.nombre), t.permisos), ...t.columnas.filter((k) => k.permisos && Object.keys(k.permisos).length).flatMap((k) =>
      Object.entries(k.permisos).map(([rol, p]) => `grant ${p.toLowerCase().split(", ").map((x) => `${x} (${id(k.nombre)})`).join(", ")} on table ${tabla(t.nombre)} to ${rol};`))]),
    ...c.vistas.map((v) => permisos("table", tabla(v.nombre), v.permisos)),
    ...c.secuencias.map((s) => permisos("sequence", `public.${id(s.nombre)}`, s.permisos)),
    ...c.funciones.map((f) => permisos("function", `public.${id(f.corto)}(${f.argumentos})`, f.permisos)),
  ]);
  seccion("Comentarios", c.comentarios.map((k) => `comment on ${k.objeto} is ${texto(k.texto)};`));
  seccion("Depósitos de Storage (vacíos)", c.depositos.map((d) =>
    `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values (${texto(d.id)}, ${texto(d.nombre)}, ${d.publico}, ${d.tope_bytes ?? "null"}, ${d.tipos ? `array[${d.tipos.map(texto).join(", ")}]` : "null"});`));
  // La clave del vigía antes que la agenda que la lee (114).
  seccion("Clave de la agenda en Vault y tareas de pg_cron", [
    `select vault.create_secret('<<VIGIA_CLAVE>>', 'vigia_clave', 'Clave del vigía y del trabajador de lotes: la manda la agenda (pg_cron) en x-vigia-clave (114).');`,
    ...c.tareas.map((t) => {
      if (!t.activa) throw new Error(`La tarea ${t.nombre} está apagada en la plantilla: decidir si la base nueva la lleva.`);
      return `select cron.schedule(${texto(t.nombre)}, ${texto(t.agenda)}, ${texto(t.comando)});`;
    }),
  ]);
  return `${partes.join("\n\n")}\n`;
}

// Un nombre por objeto, para decir QUÉ difiere y no sólo que algo difiere.
const CLAVE = {
  restricciones: (x) => `${x.tabla}.${x.nombre}`, disparadores: (x) => `${x.tabla}.${x.nombre}`, politicas: (x) => `${x.tabla}.${x.nombre}`,
  comentarios: (x) => x.objeto, depositos: (x) => x.id, permisos_por_defecto: (x) => `${x.esquema || "global"} ${x.clase}`, sin_cubrir: (x) => x,
};
const ordenado = (v) => (Array.isArray(v) ? v.map(ordenado) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenado(v[k])])) : v);

const huella = (v) => createHash("sha256").update(JSON.stringify(ordenado(v))).digest("hex").slice(0, 16);

/** Una huella por objeto: lo que se guarda en git para saber qué objeto cambió, sin repetir el esquema entero. */
export const huellas = (c) =>
  Object.fromEntries(Object.keys(c).sort().map((clase) => [clase, Object.fromEntries(c[clase].map((x) => [(CLAVE[clase] ?? ((y) => y.nombre))(x), huella(x)]))]));

// En el archivo cada objeto es «huella nombre» y no "nombre": "huella": un nombre que termina en
// _pkey seguido de una huella tiene la forma de una clave, y gitleaks frenaba el PR (2026-12-28).
export const escribirHuellas = (version, h) =>
  `${JSON.stringify({ version, objetos: Object.fromEntries(Object.entries(h).map(([clase, x]) => [clase, Object.entries(x).map(([n, v]) => `${v} ${n}`)])) }, null, 1)}\n`;
export const leerHuellas = (contenido) => {
  const { version, objetos } = JSON.parse(contenido);
  return { version, objetos: Object.fromEntries(Object.entries(objetos).map(([clase, xs]) => [clase, Object.fromEntries(xs.map((x) => [x.slice(17), x.slice(0, 16)]))])) };
};

/** Las diferencias entre dos juegos de huellas (el guardado y el de una base). */
export function diferenciasDeHuellas(guardadas, otras) {
  const salida = [];
  for (const clase of new Set([...Object.keys(guardadas), ...Object.keys(otras)])) {
    const a = guardadas[clase] ?? {}, b = otras[clase] ?? {};
    for (const n of Object.keys(a)) if (a[n] !== b[n]) salida.push({ clase, nombre: n, que: b[n] ? "distinto" : "falta" });
    for (const n of Object.keys(b)) if (!a[n]) salida.push({ clase, nombre: n, que: "sobra" });
  }
  return salida;
}

/** Lo que `otra` no tiene, tiene de más o tiene distinto que `referencia`. Vacío: el mismo esquema. */
export function diferencias(referencia, otra) {
  const salida = [];
  for (const clase of new Set([...Object.keys(referencia), ...Object.keys(otra)])) {
    const clave = CLAVE[clase] ?? ((x) => x.nombre);
    const a = new Map((referencia[clase] ?? []).map((x) => [clave(x), x]));
    const b = new Map((otra[clase] ?? []).map((x) => [clave(x), x]));
    for (const [n, x] of a) {
      if (!b.has(n)) salida.push({ clase, nombre: n, que: "falta" });
      else if (JSON.stringify(ordenado(x)) !== JSON.stringify(ordenado(b.get(n)))) {
        const y = b.get(n);
        salida.push({ clase, nombre: n, que: "distinto", en: Object.keys(x).filter((k) => JSON.stringify(ordenado(x[k])) !== JSON.stringify(ordenado(y[k]))) });
      }
    }
    for (const n of b.keys()) if (!a.has(n)) salida.push({ clase, nombre: n, que: "sobra" });
  }
  return salida;
}
