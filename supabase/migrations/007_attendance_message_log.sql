-- 오준석T 운영실 · 출결 · 문자 발송 기록
-- SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 괜찮아요.

-- ============ 1. 출결 ============
-- status: present 출석 · late 지각 · early 조퇴 · absent 결석 · excused 사유 결석(보강 등)
create table if not exists public.attendance (
  class_id   text not null references public.classes(id) on delete cascade on update cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  day        date not null,
  status     text not null check (status in ('present','late','early','absent','excused')),
  memo       text,
  updated_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (class_id, student_id, day)
);
create index if not exists attendance_day_idx on public.attendance (day);

alter table public.attendance enable row level security;
-- 그 반을 볼 수 있으면(관리자 전체, 조교는 배정된 반) 보고 입력해요
drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance for select to authenticated using (public.can_see_class(class_id));
drop policy if exists attendance_write on public.attendance;
create policy attendance_write on public.attendance for all to authenticated
  using (public.can_see_class(class_id))
  with check (public.can_see_class(class_id) and public.can_see_student(student_id));

-- ============ 2. 문자 발송 기록 (관리자만) ============
create table if not exists public.message_log (
  id         uuid primary key default gen_random_uuid(),
  sent_at    timestamptz not null default now(),
  class_id   text references public.classes(id) on delete set null on update cascade,
  student_id uuid references public.students(id) on delete set null,
  template   text,              -- 수업 리포트, 과제 안내 …
  target     text,              -- 학부모 / 학생
  phone      text,
  body       text,
  sent_by    uuid references public.profiles(id) on delete set null default auth.uid()
);
create index if not exists message_log_sent_idx on public.message_log (sent_at desc);

alter table public.message_log enable row level security;
drop policy if exists message_log_admin on public.message_log;
create policy message_log_admin on public.message_log for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ============ 3. 권한 (이 프로젝트는 자동으로 안 붙어요) ============
grant select, insert, update, delete on public.attendance, public.message_log to authenticated;
grant all on public.attendance, public.message_log to service_role;
