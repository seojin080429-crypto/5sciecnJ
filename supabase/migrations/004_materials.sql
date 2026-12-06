-- 자료실: 선생님(관리자)이 구글 드라이브 공유 링크를 등록하고, 로그인한 사람은 목록에서 열거나 내려받아요.
create table if not exists public.materials (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  category   text not null default '기타',
  class_id   text references public.classes(id) on delete set null,   -- 비우면 모든 반
  url        text not null check (url ~* '^https://'),
  note       text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists materials_created_idx on public.materials (created_at desc);

alter table public.materials enable row level security;

drop policy if exists materials_select on public.materials;
create policy materials_select on public.materials for select to authenticated
  using (public.is_staff() and (class_id is null or public.can_see_class(class_id)));
drop policy if exists materials_admin on public.materials;
create policy materials_admin on public.materials for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 이 프로젝트는 권한이 자동으로 안 붙어요
grant select, insert, update, delete on public.materials to authenticated;
grant all on public.materials to service_role;
