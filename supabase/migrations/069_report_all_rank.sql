-- 069 성적표 링크(?r): 같은 시험지를 본 전체 학생(여러 반) 기준 석차·평균·문항별 답 (정서진 2026-12-15)
-- 반 석차와 전체 석차를 나눠 보고, 문항별 결과에 반 정답률과 전체 정답률을 같이 보여 주려고 해요.
-- 다른 학생의 이름·토큰·연락처는 돌려주지 않아요. 답안은 이름 없이 묶음으로만(기존 class_answers와 같은 방식).
create or replace function public.get_report_all(t uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (
    select r.score, r.absent, x.test_id
    from public.results r join public.rounds x on x.id = r.round_id
    where r.report_token = t
  ), pool as (
    select o.score, o.answers, x.class_id
    from public.results o join public.rounds x on x.id = o.round_id, me
    where x.test_id = me.test_id and not o.absent and o.score is not null
  )
  select jsonb_build_object(
    'n', (select count(*) from pool),
    'classes', (select count(distinct class_id) from pool),
    'avg', (select round(avg(score), 1) from pool),
    'rank', case when me.absent or me.score is null then null else (select count(*) + 1 from pool where pool.score > me.score) end,
    'answers', (select coalesce(jsonb_agg(answers), '[]'::jsonb) from pool)
  )
  from me;
$$;
revoke all on function public.get_report_all(uuid) from public;
grant execute on function public.get_report_all(uuid) to anon, authenticated;
