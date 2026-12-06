-- 013: 월간 리포트용 숙제 이행 및 학교 시험 성적 기록.
begin;
create table if not exists public.homework_records (
 class_id text not null references public.classes(id) on delete cascade on update cascade,
 student_id uuid not null references public.students(id) on delete cascade,
 day date not null,
 title text not null check (length(trim(title)) between 1 and 200),
 completed boolean not null,
 primary key(class_id,student_id,day,title)
);
create table if not exists public.school_exam_scores (
 id uuid primary key default gen_random_uuid(),
 class_id text not null references public.classes(id) on delete cascade on update cascade,
 student_id uuid not null references public.students(id) on delete cascade,
 day date not null,
 subject text not null check (length(trim(subject)) between 1 and 100),
 title text not null check (length(trim(title)) between 1 and 200),
 score numeric(8,2) not null check(score>=0),
 max_score numeric(8,2) not null default 100 check(max_score>0 and score<=max_score),
 unique(class_id,student_id,day,subject,title)
);
create index if not exists homework_records_class_day on public.homework_records(class_id,day);
create index if not exists school_exam_scores_class_day on public.school_exam_scores(class_id,day);
alter table public.homework_records enable row level security;
alter table public.school_exam_scores enable row level security;
-- 담당 반 기록만 조회. 입력/수정은 해당 반의 수강 학생으로 한정.
do $$ declare tab text; begin
 foreach tab in array array['homework_records','school_exam_scores'] loop
  execute format('drop policy if exists report_read on public.%I',tab);
  execute format('create policy report_read on public.%I for select to authenticated using (public.can_see_class(class_id))',tab);
  execute format('drop policy if exists report_insert on public.%I',tab);
  execute format('create policy report_insert on public.%I for insert to authenticated with check (public.can_see_class(class_id) and exists (select 1 from public.enrollments e where e.class_id=%I.class_id and e.student_id=%I.student_id))',tab,tab,tab);
  execute format('drop policy if exists report_update on public.%I',tab);
  execute format('create policy report_update on public.%I for update to authenticated using (public.can_see_class(class_id)) with check (public.can_see_class(class_id) and exists (select 1 from public.enrollments e where e.class_id=%I.class_id and e.student_id=%I.student_id))',tab,tab,tab);
  execute format('drop policy if exists report_delete on public.%I',tab);
  execute format('create policy report_delete on public.%I for delete to authenticated using (public.can_see_class(class_id))',tab);
  execute format('revoke all on public.%I from public, anon',tab);
  execute format('grant select, insert, update, delete on public.%I to authenticated',tab);
  execute format('grant all on public.%I to service_role',tab);
 end loop;
end $$;
commit;
