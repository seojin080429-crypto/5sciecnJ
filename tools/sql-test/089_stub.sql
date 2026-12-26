-- 089(수업 PPT 진도) 시험용 최소 표. 운영 DB에 돌리지 마세요.
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role; exception when duplicate_object then null; end $$;
create schema auth; create schema ops; grant usage on schema auth, public to anon, authenticated, service_role;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
create table public.profiles (id uuid primary key, name text, role text, active boolean default true);
insert into public.profiles values ('00000000-0000-4000-8000-000000000001', '관리자(시험)', 'admin'), ('00000000-0000-4000-8000-000000000002', '조교(시험)', 'ta');
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and active) $$;
create function public.is_staff() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.profiles where id = auth.uid() and active) $$;
create table public.materials (id uuid primary key default gen_random_uuid(), title text, category text, subject text, url text, created_at timestamptz default now());
create table ops.drive_files (drive_id text primary key, kind text check (kind in ('bank', 'report')));
