-- 오준석T 운영실 · 문항별 단원 + 성적표 v2 (석차 추이, 자주 틀리는 단원)
-- SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 괜찮아요.

-- 시험지 문항마다 단원 이름: ["화학 반응식","몰","몰",...]
alter table public.tests add column if not exists units jsonb;

create or replace function public.get_report(t uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r   public.results;
  rd  public.rounds;
  out jsonb;
begin
  select * into r from public.results where report_token = t;
  if not found then return null; end if;
  select * into rd from public.rounds where id = r.round_id;

  select jsonb_build_object(
    'student',  (select name from public.students where id = r.student_id),
    'school',   (select school from public.students where id = r.student_id),
    'grade',    (select grade from public.students where id = r.student_id),
    'class',    (select coalesce(replace(b.name, '러셀 ', '') || ' ', '') || c.name
                   from public.classes c left join public.branches b on b.id = c.branch_id where c.id = rd.class_id),
    'round_no', rd.round_no,
    'held_on',  rd.held_on,
    'test',     (select jsonb_build_object('title', title, 'answers', answers, 'points', points, 'choices', choices, 'units', units)
                   from public.tests where id = rd.test_id),
    'absent',   r.absent,
    'answers',  r.answers,
    'correct',  r.correct,
    'score',    r.score,
    'stats',    (select jsonb_build_object('n', count(*), 'avg', round(avg(score), 1), 'max', max(score), 'min', min(score),
                                           'rank', case when r.absent or r.score is null then null else
                                                   (select count(*) + 1 from public.results x
                                                    where x.round_id = r.round_id and not x.absent and x.score > r.score) end)
                   from public.results where round_id = r.round_id and not absent and score is not null),
    'class_answers', (select coalesce(jsonb_agg(answers), '[]') from public.results
                       where round_id = r.round_id and not absent and score is not null),
    -- 같은 반에서 이 학생이 본 회차들 (점수·석차 추이, 단원별 오답)
    'history',  (select coalesce(jsonb_agg(h order by h->>'held_on', (h->>'round_no')::int), '[]') from (
                   select jsonb_build_object(
                            'round_no', x.round_no, 'held_on', x.held_on, 'title', te.title,
                            'score', me.score, 'absent', me.absent, 'answers', me.answers,
                            'key', te.answers, 'units', te.units,
                            'avg',  (select round(avg(y.score), 1) from public.results y where y.round_id = x.id and not y.absent and y.score is not null),
                            'n',    (select count(*) from public.results y where y.round_id = x.id and not y.absent and y.score is not null),
                            'rank', case when me.absent or me.score is null then null else
                                    (select count(*) + 1 from public.results y where y.round_id = x.id and not y.absent and y.score > me.score) end) h
                   from public.rounds x
                   join public.results me on me.round_id = x.id and me.student_id = r.student_id
                   join public.tests te on te.id = x.test_id
                   where x.class_id = rd.class_id
                   order by x.held_on desc, x.round_no desc limit 20) q),
    'academy',  (select value - 'sms' from public.app_settings where key = 'report')
  ) into out;
  return out;
end $$;

revoke all on function public.get_report(uuid) from public;
grant execute on function public.get_report(uuid) to anon, authenticated;
