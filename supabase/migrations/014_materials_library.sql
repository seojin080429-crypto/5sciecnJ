begin;
create table if not exists public.materials (
 id uuid primary key default gen_random_uuid(),
 title text not null, category text not null default '기타',
 class_id text references public.classes(id) on delete cascade,
 url text not null check (url ~* '^https://'),
 note text, created_by uuid references public.profiles(id) on delete set null default auth.uid(),
 created_at timestamptz not null default now()
);
alter table public.materials add column if not exists subject text not null default '미분류';
alter table public.materials add column if not exists unit text not null default '미분류';
alter table public.materials add column if not exists unit_order integer not null default 999;
alter table public.materials add column if not exists file_name text;
alter table public.materials add column if not exists file_size bigint;
alter table public.materials add column if not exists mime_type text;
alter table public.materials drop constraint if exists materials_class_id_fkey;
alter table public.materials add constraint materials_class_id_fkey foreign key(class_id) references public.classes(id) on delete cascade;
create index if not exists materials_units_idx on public.materials(subject,unit_order,unit,created_at desc);
create table if not exists public.materials_teacher (
 singleton boolean primary key default true check(singleton),
 user_id uuid not null references public.profiles(id) on delete cascade
);
alter table public.materials_teacher enable row level security;
revoke all on public.materials_teacher from public,anon,authenticated;
grant all on public.materials_teacher to service_role;
insert into public.materials_teacher(singleton,user_id)
select true,p.id from public.profiles p
where p.name='오준석' and p.role='admin' and p.active
and (select count(*) from public.profiles where name='오준석' and role='admin' and active)=1
on conflict(singleton) do nothing;
create or replace function public.is_materials_teacher()
returns boolean language sql stable security definer set search_path='' as $$
 select public.is_admin() and exists(select 1 from public.materials_teacher where user_id=auth.uid())
$$;
revoke all on function public.is_materials_teacher() from public,anon;
grant execute on function public.is_materials_teacher() to authenticated,service_role;
alter table public.materials enable row level security;
drop policy if exists materials_select on public.materials;
drop policy if exists materials_admin on public.materials;
drop policy if exists materials_teacher_write on public.materials;
create policy materials_select on public.materials for select to authenticated
using (public.is_staff() and (class_id is null or public.can_see_class(class_id)));
create policy materials_teacher_write on public.materials for all to authenticated
using (public.is_materials_teacher()) with check (public.is_materials_teacher());
revoke all on public.materials from public,anon;
grant select,insert,update,delete on public.materials to authenticated;
grant all on public.materials to service_role;
commit;
