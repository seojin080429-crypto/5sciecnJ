-- Railway Postgres 를 Supabase 와 같은 모양으로 맞추는 기본 설정 (여러 번 실행해도 안전)
-- migrate.mjs 가 배포 때마다 먼저 실행해요. {{…}} 자리는 migrate.mjs 가 환경 변수 값으로 바꿔 넣어요.
--   AUTHENTICATOR_PASSWORD  PostgREST 접속용 (AUTHENTICATOR_PASSWORD)
--   AUTH_DB_PASSWORD        로그인 서버(GoTrue) 접속용 (AUTH_DB_PASSWORD)

-- 1) Supabase 와 같은 이름의 역할
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if not exists (select 1 from pg_roles where rolname = r) then
      execute format('create role %I nologin noinherit', r);
    end if;
  end loop;
  alter role service_role bypassrls;
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator login noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    create role supabase_auth_admin login createrole noinherit;
  end if;
  -- Supabase 덤프의 GRANT·DEFAULT PRIVILEGES 가 가리키는 역할 (로그인 불가, 이름만 있으면 돼요)
  foreach r in array array['supabase_admin', 'dashboard_user', 'supabase_storage_admin',
                           'supabase_realtime_admin', 'supabase_replication_admin',
                           'supabase_read_only_user', 'pgbouncer', 'supabase_functions_admin'] loop
    if not exists (select 1 from pg_roles where rolname = r) then
      execute format('create role %I nologin', r);
    end if;
  end loop;
end $$;

grant anon, authenticated, service_role to authenticator;
alter role authenticator with password {{AUTHENTICATOR_PASSWORD}};
alter role supabase_auth_admin with password {{AUTH_DB_PASSWORD}};
alter role supabase_auth_admin set search_path = auth;
-- PostgREST 가 요청마다 역할을 바꿀 때 쓰는 시간 제한 (Supabase 기본값과 같게)
alter role anon set statement_timeout = '3s';
alter role authenticated set statement_timeout = '8s';

-- 2) 확장: Supabase 처럼 extensions 스키마에 (002·011 이 extensions.crypt 를 써요)
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;

-- 3) auth 스키마: 로그인 서버(GoTrue)가 처음 켜질 때 안에 표를 만들어요
create schema if not exists auth authorization supabase_auth_admin;
grant usage on schema auth to anon, authenticated, service_role;
alter default privileges for role supabase_auth_admin in schema auth
  grant execute on functions to anon, authenticated, service_role;
do $$ begin execute format('grant create on database %I to supabase_auth_admin', current_database()); end $$;

-- 4) public: Supabase 와 같은 기본 권한
grant usage on schema public to anon, authenticated, service_role;

-- 5) 마이그레이션 기록 (PostgREST 에 안 보이는 스키마)
create schema if not exists ops;
revoke all on schema ops from public;
create table if not exists ops.schema_migrations (
  name       text primary key,
  applied_at timestamptz not null default now(),
  note       text
);

-- 6) PostgREST 가 스키마 변경을 바로 알아채게
notify pgrst, 'reload schema';
