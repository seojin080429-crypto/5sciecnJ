-- 059 조교 급여 기록(staff_payroll). 012 와 같은 내용이에요.
-- 012 는 옛 Supabase 에 적용된 적이 없는데 Railway 이관 때 기준점(018)으로 '적용됨' 처리돼서
-- 실제 DB 에 표가 없었어요(근무 정산·내 급여 기록 화면이 '불러오지 못했어요', API 404). 여러 번 실행해도 안전해요.
create table if not exists public.staff_payroll (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references public.profiles(id) on delete restrict,
 day date not null default current_date,
 amount integer not null check (amount >= 0),
 note text not null default '',
 created_at timestamptz not null default now()
);
create index if not exists staff_payroll_user_day_idx on public.staff_payroll(user_id,day);
alter table public.staff_payroll enable row level security;
drop policy if exists payroll_select on public.staff_payroll;
create policy payroll_select on public.staff_payroll for select to authenticated using (public.is_admin() or (public.is_staff() and user_id=auth.uid()));
drop policy if exists payroll_insert on public.staff_payroll;
create policy payroll_insert on public.staff_payroll for insert to authenticated with check (public.is_admin() or (public.is_staff() and user_id=auth.uid()));
drop policy if exists payroll_update on public.staff_payroll;
create policy payroll_update on public.staff_payroll for update to authenticated using (public.is_admin() or (public.is_staff() and user_id=auth.uid())) with check (public.is_admin() or (public.is_staff() and user_id=auth.uid()));
drop policy if exists payroll_delete on public.staff_payroll;
create policy payroll_delete on public.staff_payroll for delete to authenticated using (public.is_admin() or (public.is_staff() and user_id=auth.uid()));
revoke all on public.staff_payroll from public, anon;
grant select,insert,update,delete on public.staff_payroll to authenticated;
grant all on public.staff_payroll to service_role;
