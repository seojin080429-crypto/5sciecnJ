-- 034 클리닉 투표: 시간대 안에서 30분 단위로 참여 시작·끝 시각을 골라요 (정서진 요청 2026-12-09)
-- 예) 18:30~22:00 클리닉 → 학생이 19:00~20:30 처럼 골라요. 예상 인원 집계용이에요.
alter table ops.clinic_invites add column if not exists from_time time;
alter table ops.clinic_invites add column if not exists to_time time;

-- 고른 시간대의 시작·끝 안에서 30분 단위(또는 시간대의 시작·끝 시각)만 받아요. 시각을 비우면 시간대 전체로 저장해요.
create or replace function public.submit_clinic_vote(t uuid, slot uuid, from_t time, to_t time)
returns boolean language plpgsql security definer set search_path = '' as $$
declare cs public.clinic_sessions; f time; e time;
begin
  if slot is not null then
    select c.* into cs from public.clinic_sessions c join ops.clinic_invites i on i.token = t
      where c.id = slot and (c.class_id = i.class_id or c.class_id is null) and c.day = i.day;
    if not found then return false; end if;
    f := coalesce(from_t, cs.start_time); e := coalesce(to_t, cs.end_time);
    if f < cs.start_time or (cs.end_time is not null and e is not null and e > cs.end_time)
       or (e is not null and e <= f)
       or (extract(minute from f)::int % 30 <> 0 and f <> cs.start_time)
       or (e is not null and extract(minute from e)::int % 30 <> 0 and e is distinct from cs.end_time) then
      return false;
    end if;
  end if;
  update ops.clinic_invites i
    set session_id = slot, from_time = case when slot is null then null else f end, to_time = case when slot is null then null else e end, responded_at = now()
    where i.token = t and i.day >= (now() at time zone 'Asia/Seoul')::date
      and exists (select 1 from public.enrollments en join public.students s on s.id = en.student_id
        where en.class_id = i.class_id and en.student_id = i.student_id and s.active);
  return found;
end $$;

create or replace function public.get_clinic_vote(t uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'day', i.day, 'class_name', c.name,
    'answered', i.responded_at is not null,
    'session', selected.id,
    'from', to_char(i.from_time, 'HH24:MI'), 'to', to_char(i.to_time, 'HH24:MI'),
    'slots', coalesce((
      select jsonb_agg(jsonb_build_object('id', cs.id, 'name', cs.title, 'start', to_char(cs.start_time,'HH24:MI'),
        'end', to_char(cs.end_time,'HH24:MI'), 'place', cs.place) order by cs.start_time, cs.id)
      from public.clinic_sessions cs where (cs.class_id = i.class_id or cs.class_id is null) and cs.day = i.day
    ), '[]'::jsonb)
  )
  from ops.clinic_invites i join public.classes c on c.id = i.class_id
  join public.enrollments e on e.class_id = i.class_id and e.student_id = i.student_id
  join public.students s on s.id = i.student_id and s.active
  left join public.clinic_sessions selected on selected.id = i.session_id and (selected.class_id = i.class_id or selected.class_id is null) and selected.day = i.day
  where i.token = t and i.day >= (now() at time zone 'Asia/Seoul')::date;
$$;

-- 반환 열이 바뀌어서 지우고 다시 만들어요
drop function if exists public.clinic_vote_roster(text, date);
create function public.clinic_vote_roster(cid text, vote_day date)
returns table (student_id uuid, name text, session_id uuid, answered boolean, from_time text, to_time text)
language sql stable security definer set search_path = '' as $$
  select i.student_id, s.name, cs.id, i.responded_at is not null,
    to_char(coalesce(i.from_time, cs.start_time), 'HH24:MI'), to_char(coalesce(i.to_time, cs.end_time), 'HH24:MI')
  from ops.clinic_invites i
  join public.enrollments e on e.class_id = i.class_id and e.student_id = i.student_id
  join public.students s on s.id = i.student_id and s.active
  left join public.clinic_sessions cs on cs.id = i.session_id and (cs.class_id = i.class_id or cs.class_id is null) and cs.day = i.day
  where public.can_see_class(cid) and i.class_id = cid and i.day = vote_day
  order by s.name, s.id;
$$;

revoke all on function public.submit_clinic_vote(uuid,uuid,time,time), public.clinic_vote_roster(text,date), public.get_clinic_vote(uuid) from public, anon;
grant execute on function public.clinic_vote_roster(text,date) to authenticated;
grant execute on function public.get_clinic_vote(uuid), public.submit_clinic_vote(uuid,uuid,time,time) to anon, authenticated;
