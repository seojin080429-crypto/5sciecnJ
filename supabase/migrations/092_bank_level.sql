-- 092 문제은행 난이도 1~9 (정서진 2026-12-26 "넣기", 준석쌤이 1~9와 '6 = 중상'을 확인)
--   level = 난이도 1~9: 하 1~3 · 중 4~6(6 = 중상) · 상 7~9. 새 문제은행 앱(0.2.49부터)은 이 칸만 읽고 써요.
--   옛 칸 difficulty(1~5)는 지우거나 바꾸지 않아요. 아직 업데이트 안 한 앱과 PC 저장 도구가 써요.
--   트리거가 두 칸을 맞춰요: level을 바꾸면 difficulty를, difficulty만 바꾸면 level을 고쳐요.
--     difficulty → level: 1→1, 2→2, 3→5, 4→8, 5→9   /   level → difficulty: 1→1, 2·3→2, 4~6→3, 7·8→4, 9→5
--   그래서 하·중·상 묶음은 옛 앱과 새 앱에서 똑같아요. 권한은 표 단위라 그대로예요(046·047).

alter table public.bank_questions add column if not exists level smallint;
do $$ begin
  alter table public.bank_questions add constraint bank_questions_level_chk check (level between 1 and 9);
exception when duplicate_object then null; end $$;
comment on column public.bank_questions.level is '난이도 1~9 (하 1~3, 중 4~6, 상 7~9). difficulty(1~5)는 옛 앱용이고 트리거가 맞춰요';

create or replace function public.bank_questions_level()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.level is not null) or (tg_op = 'UPDATE' and new.level is distinct from old.level) then
    new.difficulty := case when new.level is null then null when new.level <= 1 then 1 when new.level <= 3 then 2 when new.level <= 6 then 3 when new.level <= 8 then 4 else 5 end;
  elsif tg_op = 'INSERT' or new.difficulty is distinct from old.difficulty then
    new.level := (array[1, 2, 5, 8, 9])[new.difficulty];
  end if;
  return new;
end $$;
revoke all on function public.bank_questions_level() from public, anon, authenticated;
drop trigger if exists bank_questions_level on public.bank_questions;
create trigger bank_questions_level before insert or update on public.bank_questions
  for each row execute function public.bank_questions_level();

-- 이미 난이도가 있는 문제: 고친 시각·고친 사람이 바뀌지 않게 트리거를 끄고 level만 채워요
do $$ declare n int; begin
  set local session_replication_role = replica;
  update public.bank_questions set level = (array[1, 2, 5, 8, 9])[difficulty] where level is null and difficulty is not null;
  get diagnostics n = row_count;
  set local session_replication_role = origin;
  raise notice '난이도 1~9로 옮긴 문제: %개', n;
end $$;
