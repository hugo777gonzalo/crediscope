// Una base vacía de Supabase en memoria, para probar la línea base sin una base
// alojada: Postgres 17 (PGlite, el mismo número mayor que producción) más lo
// que la plataforma trae puesto y nuestro esquema usa.
//
// Lo que NO reproduce, y por eso no se da por probado acá: que el rol `postgres`
// de una base alojada no es superusuario, las extensiones pg_cron, pg_net y Vault
// de verdad (acá son tablas y funciones con su misma firma) y los límites de la
// API de gestión. Eso lo prueba un proyecto vacío (docs/alta-de-una-institucion.md).
//
// AVISO: este archivo no pasa por lint ni build; lo usa probar-linea-base.mjs.

import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";

const PLATAFORMA = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema extensions; create schema auth; create schema storage; create schema vault; create schema net; create schema cron;
grant usage on schema extensions, auth, storage to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- El caso más abierto: los permisos que Supabase daba por omisión hasta el 2026-10-30, también a
-- anon. Si la línea base no los quitara, las pruebas de anon fallarían.
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;

create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, created_at timestamptz default now(), last_sign_in_at timestamptz);
create table auth.mfa_factors (id uuid primary key, status text);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
create function auth.email() returns text language sql stable as $$ select auth.jwt()->>'email' $$;

create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, owner uuid);
alter table storage.objects enable row level security;

create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text, description text);
create view vault.decrypted_secrets as select *, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(new_secret text, new_name text, new_description text default '') returns uuid language sql as
  $$ insert into vault.secrets (secret, name, description) values (new_secret, new_name, new_description) returning id $$;
create function vault.update_secret(secret_id uuid, new_secret text) returns void language sql as $$ update vault.secrets set secret = new_secret where id = secret_id $$;

create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text, active boolean default true, username text default current_user);
create table cron.job_run_details (runid bigserial primary key, jobid bigint, command text, status text, start_time timestamptz, end_time timestamptz);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values ($1, $2, $3) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
create function cron.unschedule(job_name text) returns boolean language sql as $$ with b as (delete from cron.job where jobname = $1 returning 1) select exists (select 1 from b) $$;
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000) returns bigint language sql as $$ select 1::bigint $$;
`;

/** Las extensiones que acá son simuladas: no se crean ni se comparan. */
export const SIMULADAS = ["pg_cron", "pg_net", "supabase_vault"];

export async function baseVacia() {
  const db = new PGlite({ extensions: { pgcrypto, uuid_ossp } });
  await db.exec(PLATAFORMA);
  return db;
}

/** Corre SQL en una transacción, como el corredor: entra entero o no entra nada. */
export async function enTransaccion(db, sql) {
  const propio = SIMULADAS.reduce((s, e) => s.replaceAll(new RegExp(`^create extension if not exists "?${e}"?.*$`, "gim"), "-- (simulada)"), sql);
  try {
    await db.exec(`begin;\n${propio}\n;\ncommit;`);
  } catch (e) {
    await db.exec("rollback").catch(() => {});
    // El search_path de la transacción no sobrevive; el de la sesión, por las dudas.
    await db.exec("reset search_path");
    throw e;
  }
}

/** Corre algo con el rol y la sesión de quien llama a la API, y vuelve atrás lo que haya escrito. */
export async function comoRol(db, rol, { usuario } = {}, hacer) {
  await db.exec("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: rol, ...(usuario ? { sub: usuario } : {}) })]);
    await db.exec(`set local role ${rol}`);
    return await hacer(db);
  } finally {
    await db.exec("rollback");
  }
}
