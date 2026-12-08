-- 019: 숙제 이행도 3단계(양호·미흡·미제출) + 월말 리포트 v2
-- SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 괜찮아요.
--
-- homework_records.status: good 양호 · poor 미흡 · missing 미제출 (completed는 '제출했는지'로 계속 채워요: 미제출만 false)
-- get_monthly_report: 숙제 이행도, 지점·반 이름, 시험별 성적표 링크 토큰, 추이 기간 5개월 전까지.

alter table public.homework_records add column if not exists status text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'homework_records_status_check') then
    alter table public.homework_records add constraint homework_records_status_check check (status is null or status in ('good','poor','missing'));
  end if;
end $$;
update public.homework_records set status = case when completed then 'good' else 'missing' end where status is null;

create or replace function public.get_monthly_report(t uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.monthly_reports; s date; e date; ps date;
begin
  select * into m from public.monthly_reports where token = t;
  if not found then return null; end if;
  s := m.month; e := (m.month + interval '1 month')::date; ps := (m.month - interval '5 month')::date;
  return jsonb_build_object(
    'month', m.month,
    'comment', m.comment,
    'student', (select name from public.students where id = m.student_id),
    'school',  (select school from public.students where id = m.student_id),
    'grade',   (select grade from public.students where id = m.student_id),
    'branch',  (select b.name from public.classes c join public.branches b on b.id = c.branch_id where c.id = m.class_id),
    'class_name', (select c.name from public.classes c where c.id = m.class_id),
    'class',   (select coalesce(replace(b.name,'러셀 ','') || ' ', '') || c.name from public.classes c left join public.branches b on b.id = c.branch_id where c.id = m.class_id),
    'academy', (select value - 'sms' from public.app_settings where key = 'report'),
    'attendance', (select coalesce(jsonb_agg(jsonb_build_object('day', a.day, 'status', a.status) order by a.day), '[]'::jsonb)
                   from public.attendance a where a.class_id = m.class_id and a.student_id = m.student_id and a.day >= s and a.day < e),
    'homework', (select coalesce(jsonb_agg(jsonb_build_object('day', h.day, 'title', h.title, 'completed', h.completed, 'status', coalesce(h.status, case when h.completed then 'good' else 'missing' end)) order by h.day, h.title), '[]'::jsonb)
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
        'token',   r.report_token,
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
