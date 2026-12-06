-- 오준석T 운영실 · 학생 명부 · 시험지 · 회차별 성적
-- SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 괜찮아요.
--
-- 권한 요약
--   관리자: 전부 보고 고칠 수 있어요.
--   조교:   배정된 반의 학생 이름·학교·학년, 그 반의 회차와 답안만 보고 입력해요.
--           학생·학부모 전화번호(student_contacts)는 볼 수 없어요.

-- ============ 1. 학생 ============
create table if not exists public.students (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  school     text,
  grade      text,                       -- 예: 중3, 고1
  memo       text,
  active     boolean not null default true,   -- false = 퇴원(기록은 남김)
  created_at timestamptz not null default now()
);
create index if not exists students_name_idx on public.students (name);

-- 연락처는 관리자만 (조교에게 번호가 보이지 않게 따로 둬요)
create table if not exists public.student_contacts (
  student_id   uuid primary key references public.students(id) on delete cascade,
  phone        text,                     -- 숫자만
  parent_phone text
);

-- 반 ↔ 학생 (수강)
create table if not exists public.enrollments (
  class_id   text not null references public.classes(id) on delete cascade on update cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (class_id, student_id)
);
create index if not exists enrollments_student_idx on public.enrollments (student_id);

-- ============ 2. 시험지 (정답표) ============
create table if not exists public.tests (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  subject     text,
  choices     int  not null default 5 check (choices between 2 and 9),  -- 객관식 선지 수
  answers     jsonb not null default '[]',   -- ["3","1","2|4",...]  '|' = 복수 정답
  points      jsonb,                         -- [4,4,3,...]  비우면 문항당 1점 → 100점 환산
  created_at  timestamptz not null default now()
);

-- ============ 3. 회차 (반에서 시험지를 본 날) ============
create table if not exists public.rounds (
  id         uuid primary key default gen_random_uuid(),
  class_id   text not null references public.classes(id) on delete cascade on update cascade,
  test_id    uuid not null references public.tests(id) on delete restrict,
  round_no   int  not null,
  held_on    date not null default current_date,
  sent_at    timestamptz,                  -- 학부모 발송 시각 (다음 단계)
  created_at timestamptz not null default now(),
  unique (class_id, round_no)
);
create index if not exists rounds_held_idx on public.rounds (held_on desc);

-- ============ 4. 답안·점수 ============
create table if not exists public.results (
  round_id   uuid not null references public.rounds(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  answers    jsonb not null default '[]',  -- 학생이 고른 답 ["3","",...]
  correct    int,
  score      numeric(6,2),
  absent     boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (round_id, student_id)
);

-- ============ 5. 권한 확인 함수 ============
create or replace function public.can_see_student(sid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.enrollments e
    where e.student_id = sid and public.can_see_class(e.class_id));
$$;

create or replace function public.can_see_round(rid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rounds r where r.id = rid and public.can_see_class(r.class_id));
$$;

-- ============ 6. RLS ============
alter table public.students         enable row level security;
alter table public.student_contacts enable row level security;
alter table public.enrollments      enable row level security;
alter table public.tests            enable row level security;
alter table public.rounds           enable row level security;
alter table public.results          enable row level security;

drop policy if exists students_select on public.students;
create policy students_select on public.students for select to authenticated using (public.can_see_student(id));
drop policy if exists students_admin on public.students;
create policy students_admin on public.students for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists student_contacts_admin on public.student_contacts;
create policy student_contacts_admin on public.student_contacts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists enrollments_select on public.enrollments;
create policy enrollments_select on public.enrollments for select to authenticated using (public.can_see_class(class_id));
drop policy if exists enrollments_admin on public.enrollments;
create policy enrollments_admin on public.enrollments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 시험지: 직원은 보기(채점에 정답이 필요), 관리자만 등록·수정
drop policy if exists tests_select on public.tests;
create policy tests_select on public.tests for select to authenticated using (public.is_staff());
drop policy if exists tests_admin on public.tests;
create policy tests_admin on public.tests for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 회차: 그 반을 볼 수 있으면 보기·만들기·고치기, 지우기는 관리자만
drop policy if exists rounds_select on public.rounds;
create policy rounds_select on public.rounds for select to authenticated using (public.can_see_class(class_id));
drop policy if exists rounds_insert on public.rounds;
create policy rounds_insert on public.rounds for insert to authenticated with check (public.can_see_class(class_id));
drop policy if exists rounds_update on public.rounds;
create policy rounds_update on public.rounds for update to authenticated
  using (public.can_see_class(class_id)) with check (public.can_see_class(class_id));
drop policy if exists rounds_delete on public.rounds;
create policy rounds_delete on public.rounds for delete to authenticated using (public.is_admin());

-- 답안: 그 회차의 반을 볼 수 있으면 보기·입력
drop policy if exists results_select on public.results;
create policy results_select on public.results for select to authenticated using (public.can_see_round(round_id));
drop policy if exists results_write on public.results;
create policy results_write on public.results for all to authenticated
  using (public.can_see_round(round_id)) with check (public.can_see_round(round_id) and public.can_see_student(student_id));

-- ============ 7. 권한 (이 프로젝트는 자동으로 안 붙어요) ============
grant select, insert, update, delete on
  public.students, public.student_contacts, public.enrollments, public.tests, public.rounds, public.results
  to authenticated;
grant all on
  public.students, public.student_contacts, public.enrollments, public.tests, public.rounds, public.results
  to service_role;
grant execute on function public.can_see_student(uuid), public.can_see_round(uuid) to authenticated;
