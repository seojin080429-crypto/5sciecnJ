-- 041 할 일 '완료한 사람'에 '자동' 대신 실제로 그 일을 한 계정 이름 (정서진 요청 2026-12-09 "완료한 사람은 그것을 완료한 계정의 이름으로, 자동이 뭐니")
-- 자동 체크(출결·숙제 검사·채점·문자 발송)는 그 반·날짜 기록을 마지막으로 남긴 계정 이름으로 적어요.
-- 누가 남겼는지 모르는 예전 기록이면 체크가 일어난 앱의 로그인 계정 이름으로 적어요.

-- 숙제 검사·채점 기록에 '누가 마지막으로 저장했는지'를 남겨요 (출결은 이미 updated_by 가 있어요)
alter table public.homework_records add column if not exists updated_by uuid references public.profiles(id) on delete set null default auth.uid();
alter table public.homework_records add column if not exists updated_at timestamptz not null default now();
alter table public.results add column if not exists updated_by uuid references public.profiles(id) on delete set null default auth.uid();

create or replace function public.stamp_updated_by() returns trigger language plpgsql set search_path = '' as $$
begin
 new.updated_by := coalesce(auth.uid(), new.updated_by);
 new.updated_at := now();
 return new;
end $$;
revoke all on function public.stamp_updated_by() from public, anon;
drop trigger if exists homework_records_stamp on public.homework_records;
create trigger homework_records_stamp before update on public.homework_records for each row execute function public.stamp_updated_by();
drop trigger if exists results_stamp on public.results;
create trigger results_stamp before update on public.results for each row execute function public.stamp_updated_by();
drop trigger if exists attendance_stamp on public.attendance;
create trigger attendance_stamp before update on public.attendance for each row execute function public.stamp_updated_by();

-- 자동 체크 항목을 실제로 한 사람: 그 반·날짜 기록을 마지막으로 남긴 계정
create or replace function public.todo_auto_doer(cid text, d date, kind text) returns uuid
language sql stable security definer set search_path = '' as $$
 select case kind
  when 'attend' then (select a.updated_by from public.attendance a where a.class_id = cid and a.day = d and a.updated_by is not null order by a.updated_at desc limit 1)
  when 'homework' then (select h.updated_by from public.homework_records h where h.class_id = cid and h.day = d and h.updated_by is not null order by h.updated_at desc limit 1)
  when 'grade' then (select r.updated_by from public.results r join public.rounds ro on ro.id = r.round_id
                      where ro.class_id = cid and ro.held_on = d and r.updated_by is not null order by r.updated_at desc limit 1)
  when 'message' then (select m.sent_by from public.message_log m where m.class_id = cid and (m.sent_at at time zone 'Asia/Seoul')::date = d
                      and m.sent_by is not null and coalesce(m.status, '') <> 'failed' order by m.sent_at desc limit 1)
 end
$$;
revoke all on function public.todo_auto_doer(text, date, text) from public, anon, authenticated;

create or replace function public.todos_stamp() returns trigger language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
 if new.per_person then
  if tg_op = 'UPDATE' and pg_trigger_depth() <= 1 then
   new.done_at := old.done_at; new.done_by := old.done_by; new.done_by_name := old.done_by_name; new.done_auto := false;
  elsif tg_op = 'INSERT' then
   new.done_at := null; new.done_by := null; new.done_by_name := null; new.done_auto := false;
  end if;
  return new;
 end if;
 if new.done_at is null then
  new.done_by := null; new.done_by_name := null; new.done_auto := false;
 elsif tg_op = 'INSERT' or old.done_at is null or new.done_auto is distinct from old.done_auto then
  who := auth.uid();
  if new.done_auto and new.auto is not null then who := coalesce(public.todo_auto_doer(new.class_id, new.day, new.auto), who); end if;
  new.done_by := who;
  new.done_by_name := (select p.name from public.profiles p where p.id = who);
 else
  new.done_at := old.done_at; new.done_by := old.done_by; new.done_by_name := old.done_by_name;
 end if;
 return new;
end $$;
revoke all on function public.todos_stamp() from public, anon;

-- 이미 '자동'으로 적힌 항목도 사람 이름으로 고쳐요 (트리거는 잠시 끄고, 노션이 다시 보내도록 updated_at 갱신)
set local session_replication_role = replica;
update public.todos t
   set done_by = coalesce(public.todo_auto_doer(t.class_id, t.day, t.auto), t.done_by),
       done_by_name = (select p.name from public.profiles p where p.id = coalesce(public.todo_auto_doer(t.class_id, t.day, t.auto), t.done_by)),
       updated_at = now()
 where t.done_by_name = '자동';
set local session_replication_role = origin;
