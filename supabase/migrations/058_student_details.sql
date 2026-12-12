-- 058 학생 관리 자세히 (정서진 2026-12-12: "운영실에서 학생 관리를 좀 더 자세하게")
-- 1) students.status: active(재원) / paused(휴원) / left(퇴원). 기존 active 칸은 그대로 두고 status와 자동으로 맞춰요
--    (active = status가 재원일 때만 true → 휴원·퇴원 학생은 출결·성적·숙제 명단에서 빠져요).
--    예전 코드가 active만 바꿔도 status가 따라 바뀌어요.
-- 2) students.enrolled_on(등록일)·left_on(퇴원일)·pause_until(휴원 복귀 예정일).
-- 3) student_contacts.parent_name·parent_relation(보호자 이름·관계) — 관리자 전용 표라 조교에게 안 보여요.
-- 4) student_events: 학생 이력(등록·상태 변경·학교/학년 변경·반 들어감/빠짐·직접 적은 메모). 관리자만 보고 써요.
--    상태 사유가 민감할 수 있어서 조교에게는 열지 않아요. 상태 변경은 set_student_status()로 사유와 함께 남겨요.

alter table public.students add column if not exists status text;
alter table public.students add column if not exists enrolled_on date;
alter table public.students add column if not exists left_on date;
alter table public.students add column if not exists pause_until date;
update public.students set status = case when active then 'active' else 'left' end where status is null;
update public.students set enrolled_on = (created_at at time zone 'Asia/Seoul')::date where enrolled_on is null;
alter table public.students alter column status set default 'active';
alter table public.students alter column status set not null;
do $$ begin
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.students'::regclass and conname = 'students_status_check') then
    alter table public.students add constraint students_status_check check (status in ('active', 'paused', 'left'));
  end if;
end $$;
create index if not exists students_status_idx on public.students (status);

alter table public.student_contacts add column if not exists parent_name text;
alter table public.student_contacts add column if not exists parent_relation text;

-- ============ 학생 이력 ============
create table if not exists public.student_events (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  day        date not null default (now() at time zone 'Asia/Seoul')::date,
  kind       text not null check (kind in ('join', 'status', 'school', 'class_in', 'class_out', 'note')),
  content    text not null default '',
  by_name    text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists student_events_student on public.student_events (student_id, day desc, created_at desc);
create index if not exists student_events_day on public.student_events (day);
alter table public.student_events enable row level security;
drop policy if exists se_admin on public.student_events;
create policy se_admin on public.student_events for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.student_events from public, anon;
grant select, insert, update, delete on public.student_events to authenticated;
grant all on public.student_events to service_role;

create or replace function public.student_event_by()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select p.name from public.profiles p where p.id = auth.uid()), '');
$$;
revoke all on function public.student_event_by() from public, anon;
grant execute on function public.student_event_by() to authenticated, service_role;

create or replace function public.student_events_fill()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.by_name = '' then new.by_name := public.student_event_by(); end if;
  return new;
end $$;
drop trigger if exists student_events_fill on public.student_events;
create trigger student_events_fill before insert on public.student_events for each row execute function public.student_events_fill();

create or replace function public.student_status_label(s text)
returns text language sql immutable set search_path = '' as $$
  select case s when 'active' then '재원' when 'paused' then '휴원' when 'left' then '퇴원' else coalesce(s, '') end;
$$;

-- status ↔ active 맞추기 (BEFORE)
create or replace function public.students_status_sync()
returns trigger language plpgsql set search_path = '' as $$
declare kst date := (now() at time zone 'Asia/Seoul')::date;
begin
  if tg_op = 'INSERT' then
    if new.status is null then new.status := case when new.active is false then 'left' else 'active' end; end if;
    if new.active is false and new.status = 'active' then new.status := 'left'; end if;
    new.enrolled_on := coalesce(new.enrolled_on, (coalesce(new.created_at, now()) at time zone 'Asia/Seoul')::date);
  elsif new.status is distinct from old.status then
    null;
  elsif new.active is distinct from old.active then
    new.status := case when new.active then 'active' else 'left' end;
  end if;
  new.active := new.status = 'active';
  if new.status = 'left' then new.left_on := coalesce(new.left_on, kst); new.pause_until := null;
  elsif new.status = 'paused' then new.left_on := null;
  else new.left_on := null; new.pause_until := null;
  end if;
  return new;
end $$;
drop trigger if exists students_status_sync on public.students;
create trigger students_status_sync before insert or update on public.students for each row execute function public.students_status_sync();

-- 이력 남기기 (AFTER). set_student_status()가 사유와 함께 직접 남길 때는 건너뛰어요.
create or replace function public.students_log_events()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a text; b text;
begin
  if tg_op = 'INSERT' then
    insert into public.student_events (student_id, day, kind, content)
    values (new.id, coalesce(new.enrolled_on, (now() at time zone 'Asia/Seoul')::date), 'join',
            '등록' || coalesce(' · ' || nullif(concat_ws(' ', new.school, new.grade), ''), ''));
    return new;
  end if;
  if new.status is distinct from old.status and coalesce(current_setting('ops.student_status_logged', true), '') <> '1' then
    insert into public.student_events (student_id, kind, content)
    values (new.id, 'status', public.student_status_label(old.status) || ' → ' || public.student_status_label(new.status));
  end if;
  if new.school is distinct from old.school or new.grade is distinct from old.grade then
    a := nullif(concat_ws(' ', old.school, old.grade), ''); b := nullif(concat_ws(' ', new.school, new.grade), '');
    insert into public.student_events (student_id, kind, content)
    values (new.id, 'school', coalesce(a, '(없음)') || ' → ' || coalesce(b, '(없음)'));
  end if;
  return new;
end $$;
drop trigger if exists students_log_events on public.students;
create trigger students_log_events after insert or update on public.students for each row execute function public.students_log_events();

create or replace function public.enrollments_log_events()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; cname text;
begin
  if tg_op = 'INSERT' then r := new; else r := old; end if;
  -- 학생을 지울 때(연쇄 삭제)는 남기지 않아요
  if not exists (select 1 from public.students s where s.id = r.student_id) then return null; end if;
  select coalesce(replace(b.name, '러셀 ', '') || ' ', '') || c.name into cname
    from public.classes c left join public.branches b on b.id = c.branch_id where c.id = r.class_id;
  insert into public.student_events (student_id, kind, content)
  values (r.student_id, case when tg_op = 'INSERT' then 'class_in' else 'class_out' end, coalesce(cname, r.class_id));
  return null;
end $$;
drop trigger if exists enrollments_log_events on public.enrollments;
create trigger enrollments_log_events after insert or delete on public.enrollments for each row execute function public.enrollments_log_events();

-- 상태 바꾸기 (관리자): 재원·휴원·퇴원 + 날짜 + 사유 + 휴원 복귀 예정일
create or replace function public.set_student_status(sid uuid, new_status text, on_day date default null, reason text default null, until_day date default null)
returns public.students language plpgsql security definer set search_path = '' as $$
declare s public.students; o text; d date := coalesce(on_day, (now() at time zone 'Asia/Seoul')::date);
begin
  if not public.is_admin() then raise exception '관리자만 학생 상태를 바꿀 수 있어요'; end if;
  if new_status not in ('active', 'paused', 'left') then raise exception '상태는 재원·휴원·퇴원 중 하나예요'; end if;
  select status into o from public.students where id = sid;
  if not found then raise exception '학생을 찾지 못했어요'; end if;
  perform set_config('ops.student_status_logged', '1', true);
  update public.students set status = new_status,
         left_on = case when new_status = 'left' then d end,
         pause_until = case when new_status = 'paused' then until_day end
   where id = sid returning * into s;
  perform set_config('ops.student_status_logged', '', true);
  insert into public.student_events (student_id, day, kind, content)
  values (sid, d, 'status', public.student_status_label(o) || ' → ' || public.student_status_label(new_status)
          || case when new_status = 'paused' and until_day is not null then ' (복귀 예정 ' || to_char(until_day, 'YYYY.FMMM.FMDD') || ')' else '' end
          || coalesce(' · ' || nullif(trim(reason), ''), ''));
  return s;
end $$;
revoke all on function public.set_student_status(uuid, text, date, text, date) from public, anon;
grant execute on function public.set_student_status(uuid, text, date, text, date) to authenticated, service_role;
