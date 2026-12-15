-- 074 주간 리포트(?w) '다른 주차 리포트 보기' 목록 (정서진 2026-12-15: 오늘뿐 아니라 다른 날 리포트도 보게)
-- get_weekly_report_list(token): 같은 반·같은 학생의 수업 날짜(수업 기록·출결·복습 테스트가 있는 날, 오늘까지)마다
--   주간 리포트 링크를 돌려줘요. 아직 링크(weekly_reports 행)가 없는 날은 여기서 만들어요.
--   그 학생 자신의 리포트 링크만 돌려주고, 다른 학생 정보는 없어요.
-- get_weekly_report: 시험 성적표를 주간 리포트에 합치면서, 수업 날짜와 같은 주차에 본 복습 테스트도 '이번 주 시험'으로 (발송 화면이 같은 주차 시험을 고르므로).

create or replace function public.get_weekly_report(t uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare w public.weekly_reports; sd date;
begin
  select * into w from public.weekly_reports where token = t;
  if not found then return null; end if;
  select start_day into sd from public.classes where id = w.class_id;
  return jsonb_build_object(
    'day', w.day,
    'week', coalesce((select l.week from public.lesson_logs l where l.class_id = w.class_id and l.day = w.day),
                     case when sd is not null and w.day >= sd then least(60, (w.day - sd) / 7 + 1) end),
    'student', (select name from public.students where id = w.student_id),
    'school',  (select school from public.students where id = w.student_id),
    'grade',   (select grade from public.students where id = w.student_id),
    'branch',  (select b.name from public.classes c join public.branches b on b.id = c.branch_id where c.id = w.class_id),
    'class_name', (select c.name from public.classes c where c.id = w.class_id),
    'class',   (select coalesce(replace(b.name,'러셀 ','') || ' ', '') || c.name from public.classes c left join public.branches b on b.id = c.branch_id where c.id = w.class_id),
    'academy', (select value - 'sms' - 'contact' from public.app_settings where key = 'report'),
    'lesson', (select jsonb_build_object('learned', l.learned, 'level', l.test_level, 'next_task', l.next_task, 'notice', l.notice)
               from public.lesson_logs l where l.class_id = w.class_id and l.day = w.day),
    'attendance', (select a.status from public.attendance a where a.class_id = w.class_id and a.student_id = w.student_id and a.day = w.day),
    'homework', (select coalesce(jsonb_agg(jsonb_build_object('title', h.title, 'status', coalesce(h.status, case when h.completed then 'good' else 'missing' end)) order by h.title), '[]'::jsonb)
                 from public.homework_records h where h.class_id = w.class_id and h.student_id = w.student_id and h.day = w.day),
    'note', (select jsonb_build_object('feedback', n.feedback, 'goal', n.goal, 'goal_status', n.goal_status)
             from public.student_learning_notes n where n.class_id = w.class_id and n.student_id = w.student_id and n.day = w.day),
    'prev_note', (select jsonb_build_object('day', n.day, 'goal', n.goal, 'goal_status', n.goal_status)
                  from public.student_learning_notes n
                  where n.class_id = w.class_id and n.student_id = w.student_id and n.day < w.day and length(trim(n.goal)) > 0
                  order by n.day desc limit 1),
    'clinic', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'time', to_char(c.start_time, 'HH24:MI'), 'title', c.title, 'status', b.status) order by c.day, c.start_time), '[]'::jsonb)
               from public.clinic_bookings b join public.clinic_sessions c on c.id = b.session_id
               where b.student_id = w.student_id and b.status <> 'canceled' and c.day > w.day - 7 and c.day <= w.day),
    -- 이 수업 날짜까지(같은 주차 시험 포함) 최근 테스트 4회. 그 주차에 본 시험은 today=true + 성적표 토큰
    'tests', (select coalesce(jsonb_agg(q order by q->>'held_on', (q->>'round_no')::int), '[]'::jsonb) from (
      select jsonb_build_object(
        'round_no', x.round_no, 'held_on', x.held_on, 'title', te.title, 'today', (x.held_on = w.day or (sd is not null and x.held_on >= sd and w.day >= sd and (x.held_on - sd) / 7 = (w.day - sd) / 7)),
        'score', r.score, 'absent', r.absent, 'correct', r.correct, 'q', jsonb_array_length(te.answers),
        'full', case when jsonb_typeof(te.points) = 'array' and jsonb_array_length(te.points) = jsonb_array_length(te.answers)
                     then coalesce(nullif((select sum(v::numeric) from jsonb_array_elements_text(te.points) p(v)), 0), 100) else 100 end,
        'avg',  (select round(avg(o.score), 1) from public.results o where o.round_id = x.id and not o.absent and o.score is not null),
        'n',    (select count(*) from public.results o where o.round_id = x.id and not o.absent and o.score is not null),
        'rank', case when not r.absent and r.score is not null then (select count(*) + 1 from public.results o where o.round_id = x.id and not o.absent and o.score > r.score) end,
        'token', case when x.held_on = w.day or (sd is not null and x.held_on >= sd and w.day >= sd and (x.held_on - sd) / 7 = (w.day - sd) / 7) then r.report_token end,
        'level', (select l.test_level from public.lesson_logs l where l.class_id = x.class_id and l.day = x.held_on)
      ) q
      from public.rounds x
      join public.tests te on te.id = x.test_id
      join public.results r on r.round_id = x.id and r.student_id = w.student_id
      where x.class_id = w.class_id and (x.held_on <= w.day or (sd is not null and x.held_on >= sd and w.day >= sd and (x.held_on - sd) / 7 = (w.day - sd) / 7))
      order by x.held_on desc, x.round_no desc limit 4
    ) z)
  );
end $$;
revoke all on function public.get_weekly_report(uuid) from public;
grant execute on function public.get_weekly_report(uuid) to anon, authenticated;


create or replace function public.get_weekly_report_list(t uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare w public.weekly_reports; sd date; lim date := (now() at time zone 'Asia/Seoul')::date;
begin
  select * into w from public.weekly_reports where token = t;
  if not found then return null; end if;
  select start_day into sd from public.classes where id = w.class_id;

  insert into public.weekly_reports (class_id, student_id, day)
  select w.class_id, w.student_id, d.day from (
    select l.day from public.lesson_logs l where l.class_id = w.class_id
    union select a.day from public.attendance a where a.class_id = w.class_id and a.student_id = w.student_id
    union select x.held_on from public.rounds x join public.results r on r.round_id = x.id and r.student_id = w.student_id where x.class_id = w.class_id
  ) d
  where d.day is not null and d.day <= lim and (sd is null or d.day >= sd)
  on conflict (class_id, student_id, day) do nothing;

  return (select coalesce(jsonb_agg(jsonb_build_object(
      'day', z.day, 'token', z.token, 'current', z.token = t,
      'week', coalesce((select l.week from public.lesson_logs l where l.class_id = w.class_id and l.day = z.day),
                       case when sd is not null and z.day >= sd then least(60, (z.day - sd) / 7 + 1) end),
      'test', exists (select 1 from public.rounds x join public.results r on r.round_id = x.id and r.student_id = w.student_id where x.class_id = w.class_id and x.held_on = z.day)
    ) order by z.day desc), '[]'::jsonb)
    from (select * from public.weekly_reports q where q.class_id = w.class_id and q.student_id = w.student_id and (q.day <= lim or q.token = t) order by q.day desc limit 40) z);
end $$;
revoke all on function public.get_weekly_report_list(uuid) from public;
grant execute on function public.get_weekly_report_list(uuid) to anon, authenticated;
