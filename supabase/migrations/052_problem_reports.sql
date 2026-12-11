-- 052 받은 문제: 운영실·문제은행 앱의 '문제 보내기' 버튼(정서진 요청 2026-12-12)
-- 직원(관리자·조교)은 보내기만, 보기·고치기·지우기는 관리자만 (화면 사진에 학생 정보가 찍힐 수 있어요)
create table if not exists public.problem_reports (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 reporter uuid default auth.uid() references public.profiles(id) on delete set null,
 reporter_name text not null default '' check (length(reporter_name) <= 80),
 app text not null default 'ops' check (app in ('ops','bank')),
 app_version text not null default '' check (length(app_version) <= 40),
 os text not null default '' check (length(os) <= 160),
 route text not null default '' check (length(route) <= 500),
 screen text not null default '' check (length(screen) <= 40),
 note text not null default '' check (length(note) <= 4000),
 errors jsonb not null default '[]'::jsonb check (jsonb_typeof(errors) = 'array' and pg_column_size(errors) <= 300000),
 screenshot text check (screenshot is null or (screenshot like 'data:image/%' and length(screenshot) <= 4000000)),
 status text not null default 'new' check (status in ('new','checking','done')),
 admin_note text not null default '' check (length(admin_note) <= 4000)
);
create index if not exists problem_reports_created on public.problem_reports(created_at desc);
create index if not exists problem_reports_status on public.problem_reports(status, created_at desc);

-- 보낸 사람·이름은 서버가 채워요(화면에서 다른 사람 이름으로 못 보내게)
create or replace function public.problem_reports_fill()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.reporter := auth.uid(); end if;
    new.reporter_name := coalesce((select p.name from public.profiles p where p.id = new.reporter), '');
    new.status := 'new'; new.admin_note := ''; new.created_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists problem_reports_fill on public.problem_reports;
create trigger problem_reports_fill before insert or update on public.problem_reports
 for each row execute function public.problem_reports_fill();

alter table public.problem_reports enable row level security;
drop policy if exists problem_reports_insert on public.problem_reports;
create policy problem_reports_insert on public.problem_reports for insert to authenticated
 with check (public.is_staff() and reporter = auth.uid());
drop policy if exists problem_reports_admin_read on public.problem_reports;
create policy problem_reports_admin_read on public.problem_reports for select to authenticated using (public.is_admin());
drop policy if exists problem_reports_admin_update on public.problem_reports;
create policy problem_reports_admin_update on public.problem_reports for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists problem_reports_admin_delete on public.problem_reports;
create policy problem_reports_admin_delete on public.problem_reports for delete to authenticated using (public.is_admin());

revoke all on public.problem_reports from public, anon;
grant select, insert, update, delete on public.problem_reports to authenticated;
grant all on public.problem_reports to service_role;
revoke all on function public.problem_reports_fill() from public, anon;
