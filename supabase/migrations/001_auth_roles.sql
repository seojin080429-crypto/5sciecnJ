-- 오준석T 운영실 · 1단계: 계정 · 역할 · 반 배정 · RLS
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run.
-- 로그인 방식: 휴대폰 번호 + 비밀번호
--   (번호는 내부적으로 01012345678@ta.example.com 형태의 가짜 이메일로 저장돼요. 메일은 절대 보내지지 않아요.)

-- ============ 1. 역할 ============
do $$ begin
  create type public.app_role as enum ('admin', 'ta');
exception when duplicate_object then null; end $$;

-- ============ 2. 프로필 (auth.users 1:1) ============
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  name       text not null default '',
  phone      text unique,                      -- 숫자만: 01012345678
  role       public.app_role not null default 'ta',
  active     boolean not null default true,    -- false면 로그인해도 아무것도 못 봐요
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============ 3. 지점 · 반 · 반 배정 ============
create table if not exists public.branches (
  id   text primary key,
  name text not null,
  sort int  not null default 0
);

create table if not exists public.classes (
  id        text primary key,
  branch_id text not null references public.branches(id) on update cascade,
  name      text not null,
  subject   text,
  active    boolean not null default true,
  sort      int not null default 0
);

-- 조교 ↔ 반 (조교는 배정된 반의 기록만 보게 돼요)
create table if not exists public.class_staff (
  class_id text not null references public.classes(id) on delete cascade,
  user_id  uuid not null references public.profiles(id) on delete cascade,
  primary key (class_id, user_id)
);

-- ============ 4. 권한 확인 함수 (RLS에서 사용) ============
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and role = 'admin' and active);
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;

-- 이 반을 볼 수 있나? (관리자는 전부, 조교는 배정된 반만)
create or replace function public.can_see_class(cid text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.class_staff cs
    join public.profiles p on p.id = cs.user_id
    where cs.user_id = auth.uid() and cs.class_id = cid and p.active);
$$;

-- ============ 5. 가입 시 프로필 자동 생성 ============
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, phone)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'name', ''),
          nullif(new.raw_user_meta_data->>'phone', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ 6. 본인이 역할·번호·활성 상태를 못 바꾸게 ============
create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- auth.uid() 가 비어 있으면 SQL Editor·서버(secret 키)에서 직접 실행한 것이라 허용해요.
  -- (로그인 안 한 브라우저 요청은 RLS 정책이 없어서 애초에 update 가 안 돼요)
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role
       or new.active is distinct from old.active
       or new.phone is distinct from old.phone then
      raise exception '역할·번호·활성 상태는 관리자만 바꿀 수 있어요';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ============ 7. RLS ============
alter table public.profiles    enable row level security;
alter table public.branches    enable row level security;
alter table public.classes     enable row level security;
alter table public.class_staff enable row level security;

-- profiles: 본인 것 보기·이름 고치기, 관리자는 전부
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
drop policy if exists profiles_admin_delete on public.profiles;
create policy profiles_admin_delete on public.profiles for delete to authenticated
  using (public.is_admin());

-- branches / classes: 직원이면 보기, 관리자만 쓰기
drop policy if exists branches_select on public.branches;
create policy branches_select on public.branches for select to authenticated using (public.is_staff());
drop policy if exists branches_admin on public.branches;
create policy branches_admin on public.branches for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists classes_select on public.classes;
create policy classes_select on public.classes for select to authenticated using (public.is_staff());
drop policy if exists classes_admin on public.classes;
create policy classes_admin on public.classes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- class_staff: 본인 배정 보기, 관리자만 배정
drop policy if exists class_staff_select on public.class_staff;
create policy class_staff_select on public.class_staff for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists class_staff_admin on public.class_staff;
create policy class_staff_admin on public.class_staff for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ============ 8. 지금 사이트의 지점·반 옮겨 넣기 ============
insert into public.branches (id, name, sort) values
  ('bc','러셀 부천',1), ('md','러셀 목동',2), ('yt','러셀 영통',3),
  ('pc','러셀 평촌',4), ('s16','1630학원',5)
on conflict (id) do update set name = excluded.name, sort = excluded.sort;

insert into public.classes (id, branch_id, name, subject, sort) values
  ('bc-ts','bc','통합과학','통합과학1',1), ('bc-ch','bc','화학','화학',2),
  ('bc-me','bc','물질과 에너지','화학',3), ('bc-cr','bc','화학 반응의 세계','화학',4),
  ('md-ch','md','화학','화학',1), ('md-cr','md','화학 반응의 세계','화학',2),
  ('yt-t1a','yt','통합과학1 종합','통합과학1',1), ('yt-t1b','yt','통합과학1 단과','통합과학1',2),
  ('pc-ch','pc','화학','화학',1),
  ('s16-ch','s16','화학','화학',1), ('s16-me','s16','물질과 에너지','화학',2),
  ('s16-cr','s16','화학 반응의 세계','화학',3), ('s16-es','s16','지구과학','지구과학',4)
on conflict (id) do update set branch_id = excluded.branch_id, name = excluded.name,
  subject = excluded.subject, sort = excluded.sort;

-- ============ 9. 첫 관리자 지정 (한 번만, 번호를 본인 것으로 바꿔서 실행) ============
-- update public.profiles set role = 'admin', name = '정서진' where phone = '01000000000';
