-- 오준석T 운영실 · 클리닉 예약
-- SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 괜찮아요.
--
-- 클리닉 일정(clinic_sessions)을 만들고 학생을 예약(clinic_bookings)해요.
-- 관리자는 전부, 조교는 담당 반 일정과 '모든 반' 일정을 보고 예약·참석 체크를 해요.

create table if not exists public.clinic_sessions (
  id         uuid primary key default gen_random_uuid(),
  class_id   text references public.classes(id) on delete set null on update cascade,  -- 비우면 모든 반
  day        date not null,
  start_time time not null,
  end_time   time,
  title      text not null default '클리닉',
  place      text,
  capacity   int check (capacity is null or capacity > 0),
  staff_name text,                 -- 담당 (조교 이름 등)
  memo       text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists clinic_sessions_day_idx on public.clinic_sessions (day, start_time);

-- status: booked 예약 · attended 참석 · absent 불참 · canceled 취소
create table if not exists public.clinic_bookings (
  session_id uuid not null references public.clinic_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  status     text not null default 'booked' check (status in ('booked','attended','absent','canceled')),
  note       text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (session_id, student_id)
);

create or replace function public.can_see_clinic(sid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.clinic_sessions s
                 where s.id = sid and public.is_staff()
                   and (s.class_id is null or public.can_see_class(s.class_id)));
$$;

alter table public.clinic_sessions enable row level security;
alter table public.clinic_bookings enable row level security;

drop policy if exists clinic_sessions_select on public.clinic_sessions;
create policy clinic_sessions_select on public.clinic_sessions for select to authenticated
  using (public.is_staff() and (class_id is null or public.can_see_class(class_id)));
-- 만들기·고치기: 관리자는 전부, 조교는 담당 반 일정만
drop policy if exists clinic_sessions_write on public.clinic_sessions;
create policy clinic_sessions_write on public.clinic_sessions for all to authenticated
  using (public.is_admin() or (class_id is not null and public.can_see_class(class_id)))
  with check (public.is_admin() or (class_id is not null and public.can_see_class(class_id)));

drop policy if exists clinic_bookings_select on public.clinic_bookings;
create policy clinic_bookings_select on public.clinic_bookings for select to authenticated
  using (public.can_see_clinic(session_id));
drop policy if exists clinic_bookings_write on public.clinic_bookings;
create policy clinic_bookings_write on public.clinic_bookings for all to authenticated
  using (public.can_see_clinic(session_id))
  with check (public.can_see_clinic(session_id) and public.can_see_student(student_id));

grant select, insert, update, delete on public.clinic_sessions, public.clinic_bookings to authenticated;
grant all on public.clinic_sessions, public.clinic_bookings to service_role;
grant execute on function public.can_see_clinic(uuid) to authenticated;
