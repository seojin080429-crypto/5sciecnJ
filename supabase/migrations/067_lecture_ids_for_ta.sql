-- 067 인강 아이디는 조교도 봐요 (정서진 2026-12-14: "조교도 봐야해")
-- student_info는 건강·관리자 메모가 같이 있어 관리자 전용 그대로 두고,
-- 메가스터디 아이디·다른 인강 아이디 두 칸만 담당 반 학생(can_see_student) 것을 읽기 전용으로 돌려줘요.
create or replace function public.student_lecture_ids(sids uuid[] default null)
returns table (student_id uuid, megastudy_id text, other_ids text)
language sql stable security definer set search_path = '' as $$
  select i.student_id, i.megastudy_id, i.other_ids
  from public.student_info i
  where (sids is null or i.student_id = any(sids))
    and (coalesce(i.megastudy_id, '') <> '' or coalesce(i.other_ids, '') <> '')
    and public.can_see_student(i.student_id);
$$;
revoke all on function public.student_lecture_ids(uuid[]) from public, anon;
grant execute on function public.student_lecture_ids(uuid[]) to authenticated, service_role;
