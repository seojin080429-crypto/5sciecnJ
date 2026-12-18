-- 078 시험용 최소 표 (진짜 표의 일부 칸만). 빈 로컬 DB 에서만 써요.
do $$ begin create role anon; exception when duplicate_object then null; end $$; do $$ begin create role authenticated; exception when duplicate_object then null; end $$; do $$ begin create role service_role; exception when duplicate_object then null; end $$;
create function public.is_staff() returns boolean language sql as 'select true';
create table public.students(id uuid primary key default gen_random_uuid(), name text);
create table public.tests(id uuid primary key default gen_random_uuid(), bank_items jsonb);
create table public.rounds(id uuid primary key default gen_random_uuid(), test_id uuid);
create table public.app_settings(key text primary key, value jsonb);
create table public.bank_questions(id uuid primary key default gen_random_uuid(), code text, category text, status text, img text, w_mm numeric, h_mm numeric, sol_img text, sol_w_mm numeric, kind text, typed jsonb, answer text, units jsonb, subject text, tags text[] default '{}');
create table public.bank_notes(id uuid primary key default gen_random_uuid(), student_id uuid, round_id uuid, title text, items jsonb, token uuid default gen_random_uuid(), created_at timestamptz default now(), opened_at timestamptz, checks jsonb not null default '{}');
