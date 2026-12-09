-- 031 리포트 사진 저장: 학부모 링크(?r, ?m)에서 카드형 이미지에 넣을 추가 정보 (로그인 없이, 링크 번호로만)
-- get_report_lesson(token): 성적표 링크의 그날 수업 기록 — 출결·숙제·수업 기록·학생 피드백/목표·지난 목표, 같은 시험지 전체 수강생 평균
-- get_monthly_extra(token): 월간 리포트 링크의 그달 학습 목표 이행 건수
-- 다른 학생 이름·답안·연락처·토큰은 돌려주지 않아요. 선생님 번호도 없어요.

create or replace function public.get_report_lesson(t uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'attendance', (select a.status from public.attendance a where a.class_id = x.class_id and a.student_id = r.student_id and a.day = x.held_on),
    'homework', (select coalesce(jsonb_agg(jsonb_build_object('title', h.title, 'status', coalesce(h.status, case when h.completed then 'good' else 'missing' end)) order by h.title), '[]'::jsonb)
                 from public.homework_records h where h.class_id = x.class_id and h.student_id = r.student_id and h.day = x.held_on),
    'lesson', (select jsonb_build_object('week', l.week, 'learned', l.learned, 'next_task', l.next_task, 'notice', l.notice)
               from public.lesson_logs l where l.class_id = x.class_id and l.day = x.held_on),
    'note', (select jsonb_build_object('feedback', n.feedback, 'goal', n.goal, 'goal_status', n.goal_status)
             from public.student_learning_notes n where n.class_id = x.class_id and n.student_id = r.student_id and n.day = x.held_on),
    'prev_note', (select jsonb_build_object('day', n.day, 'goal', n.goal, 'goal_status', n.goal_status)
                  from public.student_learning_notes n
                  where n.class_id = x.class_id and n.student_id = r.student_id and n.day < x.held_on and length(trim(n.goal)) > 0
                  order by n.day desc limit 1),
    'all', (select jsonb_build_object('avg', round(avg(o.score), 1), 'n', count(*))
            from public.results o join public.rounds y on y.id = o.round_id
            where y.test_id = x.test_id and not o.absent and o.score is not null)
  )
  from public.results r join public.rounds x on x.id = r.round_id
  where r.report_token = t;
$$;
revoke all on function public.get_report_lesson(uuid) from public;
grant execute on function public.get_report_lesson(uuid) to anon, authenticated;

create or replace function public.get_monthly_extra(t uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'goals', (select count(*) from public.student_learning_notes n
              where n.class_id = m.class_id and n.student_id = m.student_id and n.day >= m.month and n.day < (m.month + interval '1 month')::date and length(trim(n.goal)) > 0),
    'goals_done', (select count(*) from public.student_learning_notes n
              where n.class_id = m.class_id and n.student_id = m.student_id and n.day >= m.month and n.day < (m.month + interval '1 month')::date and length(trim(n.goal)) > 0 and n.goal_status = 'done')
  )
  from public.monthly_reports m where m.token = t;
$$;
revoke all on function public.get_monthly_extra(uuid) from public;
grant execute on function public.get_monthly_extra(uuid) to anon, authenticated;
