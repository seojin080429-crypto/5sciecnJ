-- 092·093 시험용 최소 표. 빈 로컬 DB 에서만 써요. 나머지는 진짜 마이그레이션(046·047·060)을 그대로 돌려요.
do $$ begin create role anon; exception when duplicate_object then null; end $$; do $$ begin create role authenticated; exception when duplicate_object then null; end $$; do $$ begin create role service_role; exception when duplicate_object then null; end $$;
create schema auth; create function auth.uid() returns uuid language sql as $f$select '00000000-0000-0000-0000-000000000001'::uuid$f$;
create function public.is_staff() returns boolean language sql as 'select true';
create function public.is_admin() returns boolean language sql as 'select true';
create table public.tests(id uuid primary key default gen_random_uuid());
create table public.materials(id uuid primary key default gen_random_uuid());
create table public.profiles(id uuid primary key, name text);
grant usage on schema public, auth to authenticated; 
