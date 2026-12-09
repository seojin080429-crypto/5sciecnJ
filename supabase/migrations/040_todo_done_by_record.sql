-- 040 자동 체크된 할 일의 '완료한 사람' = 그 기록을 실제로 남긴 계정 이름 (정서진 요청 2026-12-09: "자동이 뭐니")
-- 출결 = 출결을 마지막으로 저장한 사람, 숙제 검사 = 숙제 기록을 남긴 사람, 채점 = 성적을 마지막으로 넣은 사람, 문자 = 보낸 사람.
-- 예전 기록처럼 누가 했는지 모르면, 자동 체크가 일어난 화면의 계정 이름을 써요.

alter table public.homework_records add column if not exists updated_by uuid references public.profiles(id) on delete set null default auth.uid();
alter table public.homework_records add column if not exists updated_at timestamptz default now();
alter table public.results add column if not exists updated_by uuid references public.profiles(id) on delete set null default auth.uid();

create or replace function public.stamp_updated_by() returns trigger language plpgsql set search_path = '' as $$
begin
 if auth.uid() is not null then new.updated_by := auth.uid(); end if;
 if tg_table_name = 'homework_records' then new.updated_at := now(); end if;
 return new;
end $$;
drop trigger if exists homework_records_by on public.homework_records;
create trigger homework_records_by before insert or update on public.homework_records for each row execute function public.stamp_updated_by();
drop trigger if exists results_by on public.results;
create trigger results_by before insert or update on public.results for each row execute function public.stamp_updated_by();

-- 그 반·날짜에서 이 종류의 기록을 마지막으로 남긴 계정
create or replace function public.todo_record_owner(cid text, d date, kind text) returns uuid
language sql stable security definer set search_path = '' as $$
 select case kind
  when 'attend' then (select a.updated_by from public.attendance a where a.class_id = cid and a.day = d and a.updated_by is not null order by a.updated_at desc limit 1)
  when 'homework' then (select h.updated_by from public.homework_records h where h.class_id = cid and h.day = d and h.updated_by is not null order by h.updated_at desc nulls last limit 1)
  when 'grade' then (select r.updated_by from public.results r join public.rounds ro on ro.id = r.round_id where ro.class_id = cid and ro.held_on = d and r.updated_by is not null order by r.updated_at desc limit 1)
  when 'message' then (select m.sent_by from public.message_log m where m.class_id = cid and (m.sent_at at time zone 'Asia/Seoul')::date = d and m.sent_by is not null order by m.sent_at desc limit 1)
 end
$$;
revoke all on function public.todo_record_owner(text, date, text) from public, anon, authenticated;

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
  who := case when new.done_auto and new.auto is not null then coalesce(public.todo_record_owner(new.class_id, new.day, new.auto), auth.uid()) else auth.uid() end;
  new.done_by := who;
  new.done_by_name := (select p.name from public.profiles p where p.id = who);
 else
  new.done_at := old.done_at; new.done_by := old.done_by; new.done_by_name := old.done_by_name;
 end if;
 return new;
end $$;

-- 이미 '자동'으로 남은 것 고치기 (기록한 사람을 모르면 비워 두지 않고 그 반 기록 주인 → 없으면 그대로 둠)
alter table public.todos disable trigger todos_stamp;
update public.todos t set
  done_by = coalesce(public.todo_record_owner(t.class_id, t.day, t.auto), t.done_by),
  done_by_name = coalesce((select p.name from public.profiles p where p.id = coalesce(public.todo_record_owner(t.class_id, t.day, t.auto), t.done_by)), t.done_by_name)
 where t.done_auto and t.done_at is not null and t.auto is not null;
alter table public.todos enable trigger todos_stamp;

-- 노션에 '분야' 칸이 새로 생겨서 전부 한 번 다시 보내요
update ops.todo_notion set synced_at = '-infinity';
