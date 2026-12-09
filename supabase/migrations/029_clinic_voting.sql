-- 학생별 링크를 발급하고, 최종 응답을 시간대별로 집계해요.
create table if not exists ops.clinic_invites (
  class_id text not null references public.classes(id) on delete cascade on update cascade,
  day date not null,
  student_id uuid not null references public.students(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  session_id uuid references public.clinic_sessions(id) on delete set null,
  responded_at timestamptz,
  primary key (class_id, day, student_id)
);
revoke all on ops.clinic_invites from public, anon, authenticated;

create or replace function public.clinic_vote_links(cid text, vote_day date)
returns table (student_id uuid, name text, token uuid)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_see_class(cid) or vote_day is null then
    raise exception '클리닉 투표를 관리할 권한이 없어요' using errcode = '42501';
  end if;
  if vote_day < (now() at time zone 'Asia/Seoul')::date then
    raise exception '지난 클리닉 일정에는 투표 링크를 만들 수 없어요';
  end if;
  if not exists (select 1 from public.clinic_sessions c where c.class_id = cid and c.day = vote_day) then
    raise exception '해당 날짜에 이 반의 클리닉 시간대를 먼저 등록해 주세요';
  end if;
  insert into ops.clinic_invites (class_id, day, student_id)
    select e.class_id, vote_day, e.student_id
    from public.enrollments e join public.students s on s.id = e.student_id
    where e.class_id = cid and s.active
    on conflict on constraint clinic_invites_pkey do nothing;
  return query select i.student_id, s.name, i.token
  from ops.clinic_invites i join public.students s on s.id = i.student_id
  join public.enrollments e on e.class_id = i.class_id and e.student_id = i.student_id
  where i.class_id = cid and i.day = vote_day and s.active order by s.name, s.id;
end $$;

create or replace function public.get_clinic_vote(t uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'day', i.day, 'class_name', c.name,
    'answered', i.responded_at is not null,
    'session', selected.id,
    'slots', coalesce((
      select jsonb_agg(jsonb_build_object('id', cs.id, 'name', cs.title, 'start', to_char(cs.start_time,'HH24:MI'),
        'end', to_char(cs.end_time,'HH24:MI'), 'place', cs.place) order by cs.start_time, cs.id)
      from public.clinic_sessions cs where cs.class_id = i.class_id and cs.day = i.day
    ), '[]'::jsonb)
  )
  from ops.clinic_invites i join public.classes c on c.id = i.class_id
  join public.enrollments e on e.class_id = i.class_id and e.student_id = i.student_id
  join public.students s on s.id = i.student_id and s.active
  left join public.clinic_sessions selected on selected.id = i.session_id and selected.class_id = i.class_id and selected.day = i.day
  where i.token = t and i.day >= (now() at time zone 'Asia/Seoul')::date;
$$;

create or replace function public.submit_clinic_vote(t uuid, slot uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update ops.clinic_invites i
    set session_id = slot, responded_at = now()
    where i.token = t and i.day >= (now() at time zone 'Asia/Seoul')::date
      and exists (select 1 from public.enrollments e join public.students s on s.id = e.student_id
        where e.class_id = i.class_id and e.student_id = i.student_id and s.active)
      and (slot is null or exists (select 1 from public.clinic_sessions cs
        where cs.id = slot and cs.class_id = i.class_id and cs.day = i.day));
  return found;
end $$;

create or replace function public.clinic_vote_counts(cid text, vote_day date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('invited', count(*), 'answered', count(i.responded_at),
    'declined', count(*) filter (where i.responded_at is not null and cs.id is null),
    'slots', coalesce(jsonb_agg(cs.id) filter (where cs.id is not null), '[]'::jsonb))
  from ops.clinic_invites i
  join public.enrollments e on e.class_id = i.class_id and e.student_id = i.student_id
  join public.students s on s.id = i.student_id and s.active
  left join public.clinic_sessions cs on cs.id = i.session_id and cs.class_id = i.class_id and cs.day = i.day
  where public.can_see_class(cid) and i.class_id = cid and i.day = vote_day;
$$;

revoke all on function public.clinic_vote_links(text,date), public.clinic_vote_counts(text,date),
  public.get_clinic_vote(uuid), public.submit_clinic_vote(uuid,uuid) from public, anon;
grant execute on function public.clinic_vote_links(text,date), public.clinic_vote_counts(text,date) to authenticated;
grant execute on function public.get_clinic_vote(uuid), public.submit_clinic_vote(uuid,uuid) to anon, authenticated;
