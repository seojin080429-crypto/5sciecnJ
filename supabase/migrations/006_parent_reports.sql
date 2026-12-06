-- 오준석T 운영실 · 학부모 성적표 링크
-- SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 괜찮아요.
--
-- 학생 답안마다 추측할 수 없는 비밀 링크 번호(report_token)를 붙이고,
-- 로그인하지 않은 학부모는 그 번호로 자기 아이 성적표 하나만 볼 수 있어요 (get_report 함수).
-- 표 자체는 여전히 RLS로 막혀 있어서, 링크 없이 다른 학생 기록을 볼 방법은 없어요.

-- ============ 1. 링크 번호 · 발송 기록 ============
alter table public.results add column if not exists report_token uuid not null default gen_random_uuid();
alter table public.results add column if not exists sent_at timestamptz;
create unique index if not exists results_report_token_idx on public.results (report_token);

-- ============ 2. 성적표에 들어갈 학원 정보 (관리자만 수정) ============
create table if not exists public.app_settings (
  key        text primary key,
  value      jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
drop policy if exists app_settings_select on public.app_settings;
create policy app_settings_select on public.app_settings for select to authenticated using (public.is_staff());
drop policy if exists app_settings_admin on public.app_settings;
create policy app_settings_admin on public.app_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.app_settings to authenticated;
grant all on public.app_settings to service_role;

insert into public.app_settings (key, value) values
  ('report', '{"academy":"오준석 과학연구소","teacher":"오준석","contact":"01086109567",
               "sms":"[{학원}] {이름} 학생의 {반} {회차}회차 성적표가 나왔어요.\n점수 {점수}점 (반 평균 {평균}점)\n자세히 보기: {링크}"}')
on conflict (key) do nothing;

-- ============ 3. 학부모용 성적표 (링크 번호로 조회) ============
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
    'class',    (select coalesce(replace(b.name, '러셀 ', '') || ' ', '') || c.name
                   from public.classes c left join public.branches b on b.id = c.branch_id where c.id = rd.class_id),
    'round_no', rd.round_no,
    'held_on',  rd.held_on,
    'test',     (select jsonb_build_object('title', title, 'answers', answers, 'points', points, 'choices', choices)
                   from public.tests where id = rd.test_id),
    'absent',   r.absent,
    'answers',  r.answers,
    'correct',  r.correct,
    'score',    r.score,
    'stats',    (select jsonb_build_object('n', count(*), 'avg', round(avg(score), 1), 'max', max(score), 'min', min(score),
                                           'rank', (select count(*) + 1 from public.results x
                                                    where x.round_id = r.round_id and not x.absent and x.score > r.score))
                   from public.results where round_id = r.round_id and not absent and score is not null),
    -- 문항별 반 정답률을 위해 같은 회차 학생들의 답만 (이름 없이)
    'class_answers', (select coalesce(jsonb_agg(answers), '[]') from public.results
                       where round_id = r.round_id and not absent and score is not null),
    'history',  (select coalesce(jsonb_agg(h order by h->>'held_on', (h->>'round_no')::int), '[]') from (
                   select jsonb_build_object('round_no', x.round_no, 'held_on', x.held_on, 'title', te.title,
                            'score', me.score, 'absent', me.absent,
                            'avg', (select round(avg(y.score), 1) from public.results y where y.round_id = x.id and not y.absent and y.score is not null)) h
                   from public.rounds x
                   join public.results me on me.round_id = x.id and me.student_id = r.student_id
                   join public.tests te on te.id = x.test_id
                   where x.class_id = rd.class_id
                   order by x.held_on desc, x.round_no desc limit 12) q),
    'academy',  (select value - 'sms' from public.app_settings where key = 'report')
  ) into out;
  return out;
end $$;

-- 로그인 안 한 학부모가 함수를 부를 수 있게 (표에는 anon 권한이 없어서 이 함수로만 봐요)
grant usage on schema public to anon;
revoke all on function public.get_report(uuid) from public;
grant execute on function public.get_report(uuid) to anon, authenticated;
