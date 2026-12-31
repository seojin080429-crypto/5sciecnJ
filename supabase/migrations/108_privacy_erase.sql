-- 108 수강이 끝난 학생 정보 정리 (설문 동의 글의 보관 기간을 실제로 지키는 기능, 정서진 2026-12-31 "그 설문조사 계속 개발해")
-- 첫 수업 설문을 낸 학생 가운데 퇴원한 학생만 다뤄요. 저절로 지우지 않고, 관리자가 앱에서 확인하고 눌러야 지워져요. 휴원은 끝난 것이 아니에요.
--   more    수강이 끝나면 바로: 메가스터디 아이디, 선행, 쌤께 하고 싶은 말
--   contact 퇴원 3개월 뒤, 1년 보관에 동의한 학생: 연락처, 인적사항, 문자 기록의 번호 (이름·반·학교·학년·성적·상담 기록은 남겨요)
--   all     퇴원 3개월 뒤(1년 보관에 동의했으면 1년 뒤): 그 학생의 모든 기록
-- 동의가 여러 번이면 마지막에 낸 것을 따라요. 여러 번 실행해도 안전해요.
create table if not exists public.privacy_log (
 id uuid primary key default gen_random_uuid(),
 at timestamptz not null default now(),
 act text not null check (act in ('more', 'contact', 'all')),
 by_name text not null default ''
);
comment on table public.privacy_log is '언제 누가 어떤 정리를 했는지만 남겨요. 누구 것이었는지는 남기지 않아요';
alter table public.privacy_log enable row level security;
drop policy if exists privacy_log_read on public.privacy_log;
create policy privacy_log_read on public.privacy_log for select to authenticated using (public.is_admin());
revoke all on public.privacy_log from public, anon, authenticated;
grant select on public.privacy_log to authenticated;
grant all on public.privacy_log to service_role;

-- act: 지금 할 정리(없으면 null), next_act·next_on: 그다음 정리와 날짜
create or replace function public.privacy_due()
returns table (student_id uuid, name text, left_on date, year boolean, act text, next_act text, next_on date)
language plpgsql stable security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
 if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
 return query
 with p as (
  select s.id, s.name as nm, s.left_on as lo, coalesce((c.consent ->> 'year')::boolean, false) as yr,
   (s.left_on + interval '3 months')::date as m3, (s.left_on + interval '1 year')::date as y1,
   exists (select 1 from public.student_info i where i.student_id = s.id and (i.megastudy_id is not null or i.prior_study is not null))
    or exists (select 1 from public.survey_answers a where a.student_id = s.id and (a.message is not null or a.before ?| array['megastudy_id', 'prior_study'] or a.changes ?| array['megastudy_id', 'prior_study'])) as has_more,
   exists (select 1 from public.student_contacts t where t.student_id = s.id) or exists (select 1 from public.student_info i where i.student_id = s.id)
    or exists (select 1 from public.message_log m where m.student_id = s.id and m.phone is not null)
    or exists (select 1 from public.survey_answers a where a.student_id = s.id and (a.before || a.changes || a.hold) ?| array['phone', 'parent_phone', 'parent_name', 'parent_relation']) as has_contact
  from public.students s
  join lateral (select a.consent from public.survey_answers a where a.student_id = s.id order by a.submitted_at desc, a.id desc limit 1) c on true
  where s.status = 'left'
 ), q as (
  select p.*, case when p.lo is null or p.lo > d then null when p.yr and p.y1 <= d or not p.yr and p.m3 <= d then 'all' when p.m3 <= d and p.has_contact then 'contact' when p.has_more then 'more' end as now_act from p
 )
 select q.id, q.nm, q.lo, q.yr, q.now_act,
  case when q.lo is null or q.now_act = 'all' then null when q.yr and (q.m3 <= d or not q.has_contact) then 'all' when q.yr then 'contact' else 'all' end,
  case when q.lo is null or q.now_act = 'all' then null when q.yr and (q.m3 <= d or not q.has_contact) then q.y1 else q.m3 end
 from q order by (q.now_act is null), q.lo nulls first, q.nm;
end $$;

-- want 는 화면에서 본 정리예요. 그사이 다시 등록했거나 날짜가 바뀌어 다르면 아무것도 지우지 않아요
create or replace function public.privacy_erase(sid uuid, want text)
returns void language plpgsql security definer set search_path = '' as $$
declare k text; ks text[] := array['megastudy_id', 'prior_study'];
begin
 if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
 perform 1 from public.students where id = sid for update;
 select p.act into k from public.privacy_due() p where p.student_id = sid;
 if k is null or k is distinct from want then raise exception '그사이 학생 상태가 바뀌었어요. 새로고침하고 다시 확인해 주세요'; end if;
 if k = 'all' then
  delete from public.message_log where student_id = sid;   -- 학생을 지워도 남는 표라 먼저 지워요
  delete from public.students where id = sid;              -- 나머지 표는 함께 지워져요
 else
  if k = 'contact' then
   ks := ks || array['phone', 'parent_phone', 'parent_name', 'parent_relation'];
   delete from public.student_contacts where student_id = sid;
   delete from public.student_info where student_id = sid;
   update public.message_log set phone = null where student_id = sid;
  else
   update public.student_info set megastudy_id = null, prior_study = null where student_id = sid;
  end if;
  update public.survey_answers set message = null, before = before - ks, changes = changes - ks, hold = hold - ks,
   hold_state = case when hold_state = 'wait' and hold - ks = '{}'::jsonb then 'no' else hold_state end where student_id = sid;
 end if;
 insert into public.privacy_log (act, by_name) values (k, public.student_event_by());
end $$;
revoke all on function public.privacy_due(), public.privacy_erase(uuid, text) from public, anon;
grant execute on function public.privacy_due(), public.privacy_erase(uuid, text) to authenticated, service_role;
