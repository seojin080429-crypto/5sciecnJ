-- 039 수업 업무 체크리스트 (정서진 요청 2026-12-09)
-- 기본 즐겨찾기 '수업관리 To-do'를 선생님이 정한 9개 수업 업무로 바꾸고,
-- '근무 기록'처럼 사람마다 각자 체크하는 항목(per_person)을 둬요. 누가 몇 시에 체크했는지 todo_checks에 남아요.

alter table public.todos add column if not exists per_person boolean not null default false;

create table if not exists public.todo_checks (
 todo_id uuid not null references public.todos(id) on delete cascade,
 user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 name text,
 done_at timestamptz not null default now(),
 primary key (todo_id, user_id)
);
alter table public.todo_checks enable row level security;
drop policy if exists todo_checks_read on public.todo_checks;
create policy todo_checks_read on public.todo_checks for select to authenticated
 using (exists (select 1 from public.todos t where t.id = todo_id and public.can_see_class(t.class_id)));
-- 체크는 자기 것만 넣고 지워요
drop policy if exists todo_checks_own on public.todo_checks;
create policy todo_checks_own on public.todo_checks for insert to authenticated
 with check (user_id = auth.uid() and exists (select 1 from public.todos t where t.id = todo_id and t.per_person and public.can_see_class(t.class_id)));
drop policy if exists todo_checks_del on public.todo_checks;
create policy todo_checks_del on public.todo_checks for delete to authenticated using (user_id = auth.uid() or public.is_admin());
revoke all on public.todo_checks from public, anon;
grant select, insert, delete on public.todo_checks to authenticated;
grant all on public.todo_checks to service_role;

-- 이름은 서버가 채워요
create or replace function public.todo_checks_name() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 new.user_id := auth.uid();
 new.name := (select p.name from public.profiles p where p.id = auth.uid());
 new.done_at := now();
 return new;
end $$;
drop trigger if exists todo_checks_name on public.todo_checks;
create trigger todo_checks_name before insert on public.todo_checks for each row execute function public.todo_checks_name();

-- 사람별 항목은 그 반 담당 조교 전원이 체크하면 완료예요(담당 조교가 없으면 한 명만 체크해도 완료)
create or replace function public.todo_checks_roll() returns trigger language plpgsql security definer set search_path = '' as $$
declare tid uuid := coalesce(new.todo_id, old.todo_id); cid text; need int; have int; last timestamptz;
begin
 select t.class_id into cid from public.todos t where t.id = tid;
 if cid is null then return null; end if;
 select count(*) into need from public.class_staff cs join public.profiles p on p.id = cs.user_id where cs.class_id = cid and p.active;
 select count(*), max(c.done_at) into have, last from public.todo_checks c where c.todo_id = tid
   and (need = 0 or exists (select 1 from public.class_staff cs where cs.class_id = cid and cs.user_id = c.user_id));
 update public.todos set
   done_at = case when have >= greatest(need, 1) then last end,
   done_by_name = case when have >= greatest(need, 1) then '전원 ' || have || '명' end,
   done_auto = false
  where id = tid;
 return null;
end $$;
drop trigger if exists todo_checks_roll on public.todo_checks;
create trigger todo_checks_roll after insert or delete on public.todo_checks for each row execute function public.todo_checks_roll();

-- 사람별 항목은 체크로만 완료돼요: 완료 칸을 직접 바꾸면 무시하고, 체크 집계가 쓴 값만 받아요
create or replace function public.todos_stamp() returns trigger language plpgsql security definer set search_path = '' as $$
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
  new.done_by := auth.uid();
  new.done_by_name := case when new.done_auto then '자동' else (select p.name from public.profiles p where p.id = auth.uid()) end;
 else
  new.done_at := old.done_at; new.done_by := old.done_by; new.done_by_name := old.done_by_name;
 end if;
 return new;
end $$;

-- 기본 즐겨찾기를 9개 수업 업무로 바꿔요(이름이 '수업관리 To-do'인 묶음, 없으면 새로)
update public.todo_templates set items = '[
 {"title":"분필 및 스캐너 세팅"},
 {"title":"숙제 및 복습 Test, 유인물 출력"},
 {"title":"수업 시작 후 1시간 뒤 출석부 수령 및 기입","auto":"attend"},
 {"title":"숙제 검사","auto":"homework"},
 {"title":"복습 Test 채점 및 기입","auto":"grade"},
 {"title":"1교시 칠판 정리"},
 {"title":"2교시 칠판 정리"},
 {"title":"숙제 및 오답노트 배부"},
 {"title":"근무 기록","each":true}
]'::jsonb, updated_at = now() where name = '수업관리 To-do';
insert into public.todo_templates (name, items, sort)
select '수업관리 To-do', '[{"title":"분필 및 스캐너 세팅"},{"title":"숙제 및 복습 Test, 유인물 출력"},{"title":"수업 시작 후 1시간 뒤 출석부 수령 및 기입","auto":"attend"},{"title":"숙제 검사","auto":"homework"},{"title":"복습 Test 채점 및 기입","auto":"grade"},{"title":"1교시 칠판 정리"},{"title":"2교시 칠판 정리"},{"title":"숙제 및 오답노트 배부"},{"title":"근무 기록","each":true}]'::jsonb, 0
where not exists (select 1 from public.todo_templates where name = '수업관리 To-do');
