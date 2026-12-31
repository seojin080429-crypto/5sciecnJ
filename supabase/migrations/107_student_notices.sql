-- 107 학생 전달사항 (정서진 2026-12-31: 한 수업에 빠진 학생에게 다음 수업 때 교재·프린트를 전해 줄 일을 "어플에다가 적고 싶긴해")
-- 반·날짜·학생마다 "무엇을 전할지"를 적고, 전한 사람과 시각을 남겨요. 관리자와 그 반 담당 조교가 함께 봐요.
-- 전하지 못한 것은 날짜가 지나도 남아서 그 반 출결·수업 관리에 계속 보여요. 여러 번 실행해도 안전해요.
create table if not exists public.student_notices (
 id uuid primary key default gen_random_uuid(),
 class_id text not null references public.classes(id) on delete cascade on update cascade,
 student_id uuid not null references public.students(id) on delete cascade,
 day date not null,
 body text not null check (length(trim(body)) between 1 and 500),
 owner text check (length(owner) <= 40),
 created_by uuid references public.profiles(id) on delete set null default auth.uid(),
 created_by_name text,
 created_at timestamptz not null default now(),
 done_at timestamptz,
 done_by uuid references public.profiles(id) on delete set null,
 done_by_name text
);
create index if not exists student_notices_class_day on public.student_notices(class_id, day);
create index if not exists student_notices_open on public.student_notices(class_id) where done_at is null;
create index if not exists student_notices_student on public.student_notices(student_id);
alter table public.student_notices enable row level security;
drop policy if exists student_notices_read on public.student_notices;
create policy student_notices_read on public.student_notices for select to authenticated using (public.can_see_class(class_id));
drop policy if exists student_notices_add on public.student_notices;
create policy student_notices_add on public.student_notices for insert to authenticated
 with check (public.can_see_class(class_id) and exists (select 1 from public.enrollments e where e.class_id = student_notices.class_id and e.student_id = student_notices.student_id));
drop policy if exists student_notices_edit on public.student_notices;
create policy student_notices_edit on public.student_notices for update to authenticated using (public.can_see_class(class_id)) with check (public.can_see_class(class_id));
drop policy if exists student_notices_del on public.student_notices;
create policy student_notices_del on public.student_notices for delete to authenticated using (public.can_see_class(class_id));
revoke all on public.student_notices from public, anon, authenticated;
grant select, delete on public.student_notices to authenticated;
grant insert (class_id, student_id, day, body, owner), update (day, body, owner, done_at) on public.student_notices to authenticated;
grant all on public.student_notices to service_role;

-- 적은 사람·전한 사람과 시각은 서버가 채워요 (조교는 다른 사람 프로필을 못 봐서 이름을 같이 남겨요)
create or replace function public.student_notices_stamp() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if tg_op = 'INSERT' and auth.uid() is not null then
  new.created_by := auth.uid();
  new.created_by_name := (select p.name from public.profiles p where p.id = auth.uid());
 end if;
 if new.done_at is null then
  new.done_by := null; new.done_by_name := null;
 elsif tg_op = 'INSERT' or old.done_at is null then
  if auth.uid() is not null then
   new.done_at := now(); new.done_by := auth.uid();
   new.done_by_name := (select p.name from public.profiles p where p.id = auth.uid());
  end if;
 else
  new.done_at := old.done_at; new.done_by_name := old.done_by_name;
 end if;
 return new;
end $$;
revoke all on function public.student_notices_stamp() from public, anon, authenticated;
drop trigger if exists student_notices_stamp on public.student_notices;
create trigger student_notices_stamp before insert or update on public.student_notices for each row execute function public.student_notices_stamp();
