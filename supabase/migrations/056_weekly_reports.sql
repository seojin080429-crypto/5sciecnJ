-- 056 주차별(수업별) 리포트: 학부모 링크 ?w=<token> (정서진 2026-12-12: 수업 종합 리포트에는 월간이 아니라 그 주차 리포트가 들어가야)
-- weekly_reports: 반·학생·수업 날짜마다 한 줄 (링크 토큰·보낸 시각). 수업 종합 리포트/수업 리포트를 보낼 때 앱이 만들어요.
-- get_weekly_report(token): 로그인 없이 그날 수업의 배운 내용·공지·출결·숙제·복습 테스트(있으면)·선생님 피드백/목표,
--   지난 1주 클리닉, 최근 테스트 4회 추이를 돌려줘요. 시험이 없는 주에도 의미 있게 보여요.
-- 다른 학생 이름·답안·연락처는 돌려주지 않아요 (반 평균·석차만). 선생님 번호도 없어요.

create table if not exists public.weekly_reports (
  id         uuid primary key default gen_random_uuid(),
  class_id   text not null references public.classes(id) on delete cascade on update cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  day        date not null,
  token      uuid not null default gen_random_uuid() unique,
  sent_at    timestamptz,
  created_at timestamptz not null default now(),
  unique (class_id, student_id, day)
);
create index if not exists weekly_reports_day on public.weekly_reports (day, class_id);
alter table public.weekly_reports enable row level security;

drop policy if exists wr_read on public.weekly_reports;
create policy wr_read on public.weekly_reports for select to authenticated using (public.can_see_class(class_id));
drop policy if exists wr_insert on public.weekly_reports;
create policy wr_insert on public.weekly_reports for insert to authenticated
  with check (public.can_see_class(class_id) and exists (select 1 from public.enrollments e where e.class_id = weekly_reports.class_id and e.student_id = weekly_reports.student_id));
drop policy if exists wr_update on public.weekly_reports;
create policy wr_update on public.weekly_reports for update to authenticated
  using (public.can_see_class(class_id)) with check (public.can_see_class(class_id));
drop policy if exists wr_delete on public.weekly_reports;
create policy wr_delete on public.weekly_reports for delete to authenticated using (public.is_admin());

revoke all on public.weekly_reports from public, anon;
grant select, insert, update, delete on public.weekly_reports to authenticated;
grant all on public.weekly_reports to service_role;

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
    -- 이 수업 날짜까지 최근 테스트 4회 (오늘 본 시험은 today=true)
    'tests', (select coalesce(jsonb_agg(q order by q->>'held_on', (q->>'round_no')::int), '[]'::jsonb) from (
      select jsonb_build_object(
        'round_no', x.round_no, 'held_on', x.held_on, 'title', te.title, 'today', x.held_on = w.day,
        'score', r.score, 'absent', r.absent, 'correct', r.correct, 'q', jsonb_array_length(te.answers),
        'full', case when jsonb_typeof(te.points) = 'array' and jsonb_array_length(te.points) = jsonb_array_length(te.answers)
                     then coalesce(nullif((select sum(v::numeric) from jsonb_array_elements_text(te.points) p(v)), 0), 100) else 100 end,
        'avg',  (select round(avg(o.score), 1) from public.results o where o.round_id = x.id and not o.absent and o.score is not null),
        'n',    (select count(*) from public.results o where o.round_id = x.id and not o.absent and o.score is not null),
        'rank', case when not r.absent and r.score is not null then (select count(*) + 1 from public.results o where o.round_id = x.id and not o.absent and o.score > r.score) end,
        'token', case when x.held_on = w.day then r.report_token end,
        'level', (select l.test_level from public.lesson_logs l where l.class_id = x.class_id and l.day = x.held_on)
      ) q
      from public.rounds x
      join public.tests te on te.id = x.test_id
      join public.results r on r.round_id = x.id and r.student_id = w.student_id
      where x.class_id = w.class_id and x.held_on <= w.day
      order by x.held_on desc, x.round_no desc limit 4
    ) z)
  );
end $$;
revoke all on function public.get_weekly_report(uuid) from public;
grant execute on function public.get_weekly_report(uuid) to anon, authenticated;
