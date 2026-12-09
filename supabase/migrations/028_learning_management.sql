-- 028: 수업별 공지와 학생별 관리 이력 (담당 반 범위)
alter table public.lesson_logs add column if not exists next_task text;
alter table public.lesson_logs add column if not exists notice text;
create table if not exists public.student_learning_notes (
 class_id text not null references public.classes(id) on delete cascade on update cascade,
 student_id uuid not null references public.students(id) on delete cascade,
 day date not null,
 feedback text not null default '' check(length(feedback)<=4000),
 goal text not null default '' check(length(goal)<=4000),
 goal_status text not null default 'pending' check(goal_status in ('pending','done','partial')),
 updated_at timestamptz not null default now(),
 updated_by uuid default auth.uid() references public.profiles(id) on delete set null,
 primary key(class_id,student_id,day)
);
create index if not exists learning_notes_student_day on public.student_learning_notes(student_id,day);
alter table public.student_learning_notes enable row level security;
drop policy if exists learning_notes_read on public.student_learning_notes;
create policy learning_notes_read on public.student_learning_notes for select to authenticated using (public.can_see_class(class_id) and public.can_see_student(student_id));
drop policy if exists learning_notes_write on public.student_learning_notes;
create policy learning_notes_write on public.student_learning_notes for all to authenticated using (public.can_see_class(class_id) and public.can_see_student(student_id)) with check (public.can_see_class(class_id) and exists(select 1 from public.enrollments e where e.class_id=student_learning_notes.class_id and e.student_id=student_learning_notes.student_id));
revoke all on public.student_learning_notes from public,anon;
grant select,insert,update,delete on public.student_learning_notes to authenticated;
grant all on public.student_learning_notes to service_role;
create table if not exists public.student_consultations (
 id uuid primary key default gen_random_uuid(),
 class_id text not null references public.classes(id) on delete cascade on update cascade,
 student_id uuid not null references public.students(id) on delete cascade,
 day date not null,
 content text not null check(length(trim(content)) between 1 and 4000),
 created_by uuid default auth.uid() references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);
create index if not exists consultations_student_day on public.student_consultations(student_id,day);
alter table public.student_consultations enable row level security;
drop policy if exists consultations_admin on public.student_consultations;
create policy consultations_admin on public.student_consultations for all to authenticated using(public.is_admin()) with check(public.is_admin() and exists(select 1 from public.enrollments e where e.class_id=student_consultations.class_id and e.student_id=student_consultations.student_id));
revoke all on public.student_consultations from public,anon;
grant select,insert,update,delete on public.student_consultations to authenticated;
grant all on public.student_consultations to service_role;
