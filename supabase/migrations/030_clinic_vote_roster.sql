-- 030 클리닉 투표: 시간대별 응답 학생 명단 (조교에게 보내는 집계 문자용)
-- 029의 clinic_vote_counts 는 인원만 돌려줘요. 담당 반을 볼 수 있는 직원에게만 이름·응답을 돌려줘요.
create or replace function public.clinic_vote_roster(cid text, vote_day date)
returns table (student_id uuid, name text, session_id uuid, answered boolean)
language sql stable security definer set search_path = '' as $$
  select i.student_id, s.name, cs.id, i.responded_at is not null
  from ops.clinic_invites i
  join public.enrollments e on e.class_id = i.class_id and e.student_id = i.student_id
  join public.students s on s.id = i.student_id and s.active
  left join public.clinic_sessions cs on cs.id = i.session_id and cs.class_id = i.class_id and cs.day = i.day
  where public.can_see_class(cid) and i.class_id = cid and i.day = vote_day
  order by s.name, s.id;
$$;
revoke all on function public.clinic_vote_roster(text,date) from public, anon;
grant execute on function public.clinic_vote_roster(text,date) to authenticated;
