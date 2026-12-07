-- 016: 월말 종합 평가 리포트 (학부모용 링크 ?m=<token>)
-- SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 괜찮아요.
--
-- monthly_reports: 반·학생·월마다 한 줄. 선생님 코멘트와 링크 토큰을 저장해요.
-- get_monthly_report(token): 로그인 없이 한 달 출결·과제·테스트·클리닉·내신·코멘트를 모아 돌려줘요.
-- 다른 학생의 이름·답안·연락처는 돌려주지 않아요 (반 평균·석차만).

create table if not exists public.monthly_reports (
  id         uuid primary key default gen_random_uuid(),
  class_id   text not null references public.classes(id) on delete cascade on update cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  month      date not null check (extract(day from month) = 1),
  comment    text check (comment is null or length(comment) <= 2000),
  token      uuid not null default gen_random_uuid() unique,
  sent_at    timestamptz,
  updated_at timestamptz not null default now(),
  unique (class_id, student_id, month)
);
create index if not exists monthly_reports_month on public.monthly_reports (month, class_id);
alter table public.monthly_reports enable row level security;

drop policy if exists mr_read on public.monthly_reports;
create policy mr_read on public.monthly_reports for select to authenticated using (public.can_see_class(class_id));
drop policy if exists mr_insert on public.monthly_reports;
create policy mr_insert on public.monthly_reports for insert to authenticated
  with check (public.can_see_class(class_id) and exists (select 1 from public.enrollments e where e.class_id = monthly_reports.class_id and e.student_id = monthly_reports.student_id));
drop policy if exists mr_update on public.monthly_reports;
create policy mr_update on public.monthly_reports for update to authenticated
  using (public.can_see_class(class_id)) with check (public.can_see_class(class_id));
drop policy if exists mr_delete on public.monthly_reports;
create policy mr_delete on public.monthly_reports for delete to authenticated using (public.is_admin());

revoke all on public.monthly_reports from public, anon;
grant select, insert, update, delete on public.monthly_reports to authenticated;
grant all on public.monthly_reports to service_role;

create or replace function public.get_monthly_report(t uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.monthly_reports; s date; e date; ps date;
begin
  select * into m from public.monthly_reports where token = t;
  if not found then return null; end if;
  s := m.month; e := (m.month + interval '1 month')::date; ps := (m.month - interval '3 month')::date;
  return jsonb_build_object(
    'month', m.month,
    'comment', m.comment,
    'student', (select name from public.students where id = m.student_id),
    'school',  (select school from public.students where id = m.student_id),
    'grade',   (select grade from public.students where id = m.student_id),
    'class',   (select coalesce(replace(b.name,'러셀 ','') || ' ', '') || c.name from public.classes c left join public.branches b on b.id = c.branch_id where c.id = m.class_id),
    'academy', (select value - 'sms' from public.app_settings where key = 'report'),
    'attendance', (select coalesce(jsonb_agg(jsonb_build_object('day', a.day, 'status', a.status) order by a.day), '[]'::jsonb)
                   from public.attendance a where a.class_id = m.class_id and a.student_id = m.student_id and a.day >= s and a.day < e),
    'homework', (select coalesce(jsonb_agg(jsonb_build_object('day', h.day, 'title', h.title, 'completed', h.completed) order by h.day, h.title), '[]'::jsonb)
                 from public.homework_records h where h.class_id = m.class_id and h.student_id = m.student_id and h.day >= s and h.day < e),
    'school_exams', (select coalesce(jsonb_agg(jsonb_build_object('day', x.day, 'subject', x.subject, 'title', x.title, 'score', x.score, 'max', x.max_score) order by x.day), '[]'::jsonb)
                 from public.school_exam_scores x where x.student_id = m.student_id and x.day >= s and x.day < e),
    'clinic', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'time', to_char(c.start_time, 'HH24:MI'), 'title', c.title, 'status', b.status) order by c.day, c.start_time), '[]'::jsonb)
               from public.clinic_bookings b join public.clinic_sessions c on c.id = b.session_id
               where b.student_id = m.student_id and b.status <> 'canceled' and c.day >= s and c.day < e),
    -- 이번 달 + 앞 3개월 테스트 (추이용). 이번 달 것만 답안·정답·단원을 담아요.
    'tests', (select coalesce(jsonb_agg(q order by q->>'held_on', (q->>'round_no')::int), '[]'::jsonb) from (
      select jsonb_build_object(
        'round_no', x.round_no, 'held_on', x.held_on, 'title', te.title, 'in_month', x.held_on >= s,
        'score', r.score, 'absent', r.absent, 'correct', r.correct, 'q', jsonb_array_length(te.answers),
        'full', case when jsonb_typeof(te.points) = 'array' and jsonb_array_length(te.points) = jsonb_array_length(te.answers)
                     then coalesce(nullif((select sum(v::numeric) from jsonb_array_elements_text(te.points) p(v)), 0), 100) else 100 end,
        'avg',  (select round(avg(o.score), 1) from public.results o where o.round_id = x.id and not o.absent and o.score is not null),
        'n',    (select count(*) from public.results o where o.round_id = x.id and not o.absent and o.score is not null),
        'rank', case when not r.absent and r.score is not null then (select count(*) + 1 from public.results o where o.round_id = x.id and not o.absent and o.score > r.score) end,
        'key',     case when x.held_on >= s then te.answers end,
        'answers', case when x.held_on >= s then r.answers end,
        'units',   case when x.held_on >= s then te.units end
      ) q
      from public.rounds x
      join public.tests te on te.id = x.test_id
      join public.results r on r.round_id = x.id and r.student_id = m.student_id
      where x.class_id = m.class_id and x.held_on >= ps and x.held_on < e
    ) z)
  );
end $$;
revoke all on function public.get_monthly_report(uuid) from public;
grant execute on function public.get_monthly_report(uuid) to anon, authenticated;
