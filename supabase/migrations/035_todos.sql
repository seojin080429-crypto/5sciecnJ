-- 035 할 일(To-do): 위쪽 막대 오른쪽 할 일 버튼 (정서진 요청 2026-12-09)
-- 할 일은 반·날짜 단위로 저장해 관리자와 그 반 담당 조교가 함께 보고 체크해요. 누가 언제 끝냈는지 남겨요.
-- 즐겨찾기(묶음)를 누르면 묶음의 항목들이 그 반·날짜의 할 일로 한꺼번에 생겨요. 묶음은 관리자가 만들고 고쳐요.
-- auto: attend 출결 · homework 숙제 검사 · grade 채점 · message 문자 발송 → 실제 기록이 생기면 앱이 자동으로 체크해요.

create table if not exists public.todo_templates (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 1 and 60),
 items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 30),
 sort int not null default 0,
 created_by uuid references public.profiles(id) on delete set null default auth.uid(),
 updated_at timestamptz not null default now()
);
alter table public.todo_templates enable row level security;
drop policy if exists todo_templates_read on public.todo_templates;
create policy todo_templates_read on public.todo_templates for select to authenticated using (public.is_staff());
drop policy if exists todo_templates_admin on public.todo_templates;
create policy todo_templates_admin on public.todo_templates for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.todos (
 id uuid primary key default gen_random_uuid(),
 class_id text not null references public.classes(id) on delete cascade on update cascade,
 day date not null,
 title text not null check (length(trim(title)) between 1 and 200),
 auto text check (auto in ('attend','homework','grade','message')),
 template_id uuid references public.todo_templates(id) on delete set null,
 sort int not null default 0,
 done_at timestamptz,
 done_by uuid references public.profiles(id) on delete set null,
 done_by_name text,
 done_auto boolean not null default false,
 created_by uuid references public.profiles(id) on delete set null default auth.uid(),
 created_at timestamptz not null default now()
);
create index if not exists todos_class_day on public.todos(class_id, day, sort);
create index if not exists todos_day_open on public.todos(day) where done_at is null;
alter table public.todos enable row level security;
drop policy if exists todos_rw on public.todos;
create policy todos_rw on public.todos for all to authenticated
 using (public.can_see_class(class_id)) with check (public.can_see_class(class_id));

-- 끝낸 사람 이름은 서버가 채워요(조교는 다른 사람 프로필을 못 봐서 이름을 같이 남겨요)
create or replace function public.todos_stamp() returns trigger language plpgsql security definer set search_path = '' as $$
begin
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
drop trigger if exists todos_stamp on public.todos;
create trigger todos_stamp before insert or update on public.todos for each row execute function public.todos_stamp();

-- 그 반·날짜에 실제 기록이 생겼는지 (문자 발송 기록은 관리자만 보는 표라 여기서 개수만 알려 줘요)
create or replace function public.todo_auto_status(cid text, d date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare n_stu int; n_att int; n_come int; n_hw int; n_round int; n_graded int; n_msg int;
begin
 if not public.can_see_class(cid) then return null; end if;
 select count(*) into n_stu from public.enrollments e join public.students s on s.id = e.student_id where e.class_id = cid and s.active;
 select count(*), count(*) filter (where a.status not in ('absent','excused')) into n_att, n_come
   from public.attendance a where a.class_id = cid and a.day = d;
 select count(distinct h.student_id) into n_hw from public.homework_records h where h.class_id = cid and h.day = d;
 select count(*), count(*) filter (where exists (select 1 from public.results r where r.round_id = ro.id))
   into n_round, n_graded from public.rounds ro where ro.class_id = cid and ro.held_on = d;
 select count(*) into n_msg from public.message_log m
   where m.class_id = cid and (m.sent_at at time zone 'Asia/Seoul')::date = d and coalesce(m.status, '') <> 'failed';
 return jsonb_build_object('students', n_stu, 'attend', n_att, 'came', n_come, 'homework', n_hw,
   'rounds', n_round, 'graded', n_graded, 'messages', n_msg);
end $$;

revoke all on public.todo_templates, public.todos from public, anon;
grant select, insert, update, delete on public.todo_templates, public.todos to authenticated;
grant all on public.todo_templates, public.todos to service_role;
revoke all on function public.todo_auto_status(text, date) from public, anon;
grant execute on function public.todo_auto_status(text, date) to authenticated;
revoke all on function public.todos_stamp() from public, anon;

-- 기본 즐겨찾기 한 개
insert into public.todo_templates (name, items, sort)
select '수업관리 To-do', '[{"title":"출결","auto":"attend"},{"title":"숙제 검사","auto":"homework"},{"title":"채점","auto":"grade"},{"title":"문자 발송","auto":"message"}]'::jsonb, 0
where not exists (select 1 from public.todo_templates);
