-- 017: OMR 답안지에 칠한 전화번호 뒤 8자리로 학생 찾기
-- 학생 전화번호(student_contacts)는 관리자만 볼 수 있어서, 조교는 번호를 직접 못 보고
-- "이 회차 반 학생 중 뒤 8자리가 같은 학생 id"만 돌려받아요. 번호 자체는 돌려주지 않아요.
create or replace function public.omr_match_phones(p_round uuid, p_tails text[])
returns table(tail text, student_id uuid)
language sql stable security definer set search_path = '' as $$
  select right(regexp_replace(c.phone, '\D', '', 'g'), 8) as tail, c.student_id
  from public.rounds r
  join public.enrollments e on e.class_id = r.class_id
  join public.student_contacts c on c.student_id = e.student_id
  where r.id = p_round
    and public.can_see_round(p_round)
    and coalesce(array_length(p_tails, 1), 0) <= 300
    and right(regexp_replace(c.phone, '\D', '', 'g'), 8) = any(p_tails);
$$;
revoke all on function public.omr_match_phones(uuid, text[]) from public, anon;
grant execute on function public.omr_match_phones(uuid, text[]) to authenticated, service_role;
