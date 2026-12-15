-- 075 월간 리포트(?m) 성적 추이 자세히 (정서진 2026-12-15 "월간은 여러 성적 추이를 좀 더 자세하게")
-- get_monthly_trend(token): 이번 달 + 앞 11개월(12개월) 동안의 (학부모가 화면 위에서 기간·통계를 골라 봐요)
--   시험별 점수·반 평균·반 석차·같은 시험지를 본 전체 학생(여러 반) 평균·석차·문항 답(단원별 정답률 변화용),
--   출결·숙제·클리닉 기록, 수업 주차(lesson_logs.week)를 돌려줘요.
-- 다른 학생의 이름·토큰·답안은 돌려주지 않아요 (평균·인원·석차 숫자만). 로그인 없이(anon) 토큰으로만 읽어요.
create or replace function public.get_monthly_trend(t uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.monthly_reports; e date; ps date;
begin
  select * into m from public.monthly_reports where token = t;
  if not found then return null; end if;
  e := (m.month + interval '1 month')::date; ps := (m.month - interval '11 month')::date;
  return jsonb_build_object(
    'from', ps,
    'tests', (select coalesce(jsonb_agg(q order by q->>'held_on', (q->>'round_no')::int), '[]'::jsonb) from (
      select jsonb_build_object(
        'round_no', x.round_no, 'held_on', x.held_on, 'title', te.title,
        'score', r.score, 'absent', r.absent,
        'full', case when jsonb_typeof(te.points) = 'array' and jsonb_array_length(te.points) = jsonb_array_length(te.answers)
                     then coalesce(nullif((select sum(v::numeric) from jsonb_array_elements_text(te.points) p(v)), 0), 100) else 100 end,
        'avg',  (select round(avg(o.score), 1) from public.results o where o.round_id = x.id and not o.absent and o.score is not null),
        'n',    (select count(*) from public.results o where o.round_id = x.id and not o.absent and o.score is not null),
        'rank', case when not r.absent and r.score is not null then (select count(*) + 1 from public.results o where o.round_id = x.id and not o.absent and o.score > r.score) end,
        'all_avg', (select round(avg(o.score), 1) from public.results o join public.rounds y on y.id = o.round_id where y.test_id = x.test_id and not o.absent and o.score is not null),
        'all_n',   (select count(*) from public.results o join public.rounds y on y.id = o.round_id where y.test_id = x.test_id and not o.absent and o.score is not null),
        'all_rank', case when not r.absent and r.score is not null then (select count(*) + 1 from public.results o join public.rounds y on y.id = o.round_id where y.test_id = x.test_id and not o.absent and o.score > r.score) end,
        'level',   (select l.test_level from public.lesson_logs l where l.class_id = x.class_id and l.day = x.held_on),
        'key',     te.answers,
        'answers', r.answers,
        'units',   te.units
      ) q
      from public.rounds x
      join public.tests te on te.id = x.test_id
      join public.results r on r.round_id = x.id and r.student_id = m.student_id
      where x.class_id = m.class_id and x.held_on >= ps and x.held_on < e
    ) z),
    'attendance', (select coalesce(jsonb_agg(jsonb_build_object('day', a.day, 'status', a.status) order by a.day), '[]'::jsonb)
                   from public.attendance a where a.class_id = m.class_id and a.student_id = m.student_id and a.day >= ps and a.day < e),
    'homework', (select coalesce(jsonb_agg(jsonb_build_object('day', h.day, 'status', coalesce(h.status, case when h.completed then 'good' else 'missing' end)) order by h.day), '[]'::jsonb)
                 from public.homework_records h where h.class_id = m.class_id and h.student_id = m.student_id and h.day >= ps and h.day < e),
    'clinic', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'status', b.status) order by c.day), '[]'::jsonb)
               from public.clinic_bookings b join public.clinic_sessions c on c.id = b.session_id
               where b.student_id = m.student_id and b.status <> 'canceled' and c.day >= ps and c.day < e),
    'weeks', (select coalesce(jsonb_agg(jsonb_build_object('day', l.day, 'week', l.week) order by l.day), '[]'::jsonb)
              from public.lesson_logs l where l.class_id = m.class_id and l.week is not null and l.day >= ps and l.day < e)
  );
end $$;
revoke all on function public.get_monthly_trend(uuid) from public;
grant execute on function public.get_monthly_trend(uuid) to anon, authenticated;
