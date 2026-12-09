-- 043 클리닉 투표 자동 문자 (정서진 요청 2026-12-10: "매 수업시간마다 문자가 나가는 형식")
-- 반마다 수업 요일·보낼 시각을 정해 두면, 발송 서버(sms)가 5분마다 확인해서
-- 그 수업 시각에 그 반의 다음 클리닉(7일 안) 투표 링크를 학생·학부모에게 문자로 보내요.
create table if not exists public.clinic_vote_auto (
  class_id   text primary key references public.classes(id) on delete cascade on update cascade,
  enabled    boolean not null default true,
  weekdays   smallint[] not null default '{}',          -- 0=일 … 6=토 (한국 시간)
  send_time  time not null default '18:30',             -- 이 시각부터 2시간 안에 한 번 보내요
  target     text not null default 'both' check (target in ('both', 'parent', 'student')),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.clinic_vote_auto enable row level security;
drop policy if exists clinic_vote_auto_admin on public.clinic_vote_auto;
create policy clinic_vote_auto_admin on public.clinic_vote_auto for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.clinic_vote_auto from public, anon;
grant select, insert, update, delete on public.clinic_vote_auto to authenticated;

-- 수업 하나에 한 번만 보내도록 남기는 기록
create table if not exists ops.clinic_vote_auto_runs (
  class_id   text not null references public.classes(id) on delete cascade on update cascade,
  lesson_day date not null,
  clinic_day date,
  sent       int not null default 0,
  failed     int not null default 0,
  note       text,
  at         timestamptz not null default now(),
  primary key (class_id, lesson_day)
);
revoke all on ops.clinic_vote_auto_runs from public, anon, authenticated;

-- 관리자 화면에서 최근 자동 발송 결과 보기
create or replace function public.clinic_vote_auto_recent(cid text default null)
returns table (class_id text, lesson_day date, clinic_day date, sent int, failed int, note text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.class_id, r.lesson_day, r.clinic_day, r.sent, r.failed, r.note, r.at
  from ops.clinic_vote_auto_runs r
  where public.is_admin() and (cid is null or r.class_id = cid)
  order by r.at desc limit 30;
$$;
revoke all on function public.clinic_vote_auto_recent(text) from public, anon;
grant execute on function public.clinic_vote_auto_recent(text) to authenticated;
