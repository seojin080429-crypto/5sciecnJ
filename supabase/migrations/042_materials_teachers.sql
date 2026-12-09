-- 042 자료 등록 권한을 여러 계정에 (정서진 요청 2026-12-09 "정서진 계정에도 자료등록 권한 주라고")
-- 예전: materials_teacher 한 명(오준석). 이제 materials_teachers에 있는 관리자 모두 자료 등록·Drive 연동 가능.
create table if not exists public.materials_teachers (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table public.materials_teachers enable row level security;
revoke all on public.materials_teachers from public,anon,authenticated;
grant all on public.materials_teachers to service_role;
insert into public.materials_teachers(user_id) select user_id from public.materials_teacher on conflict do nothing;
insert into public.materials_teachers(user_id)
select p.id from public.profiles p where p.name = '정서진' and p.role = 'admin' and p.active
on conflict do nothing;
create or replace function public.is_materials_teacher()
returns boolean language sql stable security definer set search_path='' as $$
 select public.is_admin() and exists(select 1 from public.materials_teachers where user_id=auth.uid())
$$;
revoke all on function public.is_materials_teacher() from public,anon;
grant execute on function public.is_materials_teacher() to authenticated,service_role;
