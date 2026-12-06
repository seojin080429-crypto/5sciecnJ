-- 012: 조교 본인 급여 기록, 관리자 전체 조회/관리.
begin;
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
commit;
