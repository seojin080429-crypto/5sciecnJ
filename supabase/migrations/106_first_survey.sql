-- 106 첫 수업 설문 (정서진 2026-12-31: "첫 수업 끝나면 학생들한테 설문용 링크갈거야 … 반별로 링크는 다르게 … 제출을 누르면 우리 어플에 자동으로 반영되게")
-- 1) survey_links: 반마다 링크 하나(무작위 16자). 마감일이 지나거나 닫으면 안 열려요. 받는 곳과 문의처는 만들 때 꼭 적어요. 보관 기간은 survey.mjs 의 동의 글에 있어요.
-- 2) survey_answers: 학생이 낸 답. 바뀌기 전 값(before)과 동의한 내용을 함께 남겨요. 넣는 것은 입구 서버(railway/api/survey.mjs)만 해요.
-- 3) 이름·반·학생 번호·보호자 번호를 고친 것은 바로 바꾸지 않고 hold 에 두었다가 관리자가 확인하면(survey_hold) 바뀌어요.
--    보호자 번호는 성적·출결 안내가 가고, 두 번호는 설문에 들어올 때 본인 확인에도 써서 혼자 바꿀 수 없게 해요. 반은 표시만 되고 수강 반은 명부에서 직접 옮겨요.
-- 4) student_info.prior_study(선행) 칸. 관리자만. 여러 번 실행해도 안전해요.
alter table public.student_info add column if not exists prior_study text;
do $$ begin
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.student_info'::regclass and conname = 'student_info_prior_len') then
    alter table public.student_info add constraint student_info_prior_len check (length(coalesce(prior_study, '')) <= 300);
  end if;
end $$;

create table if not exists public.survey_links (
  id         uuid primary key default gen_random_uuid(),
  class_id   text not null references public.classes(id) on delete cascade on update cascade,
  token      text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16) check (token ~ '^[0-9a-f]{16}$'),
  owner_text text not null check (length(trim(owner_text)) between 2 and 60),       -- 정보를 받는 곳. 동의 글에 들어가요
  ask_text   text not null check (length(trim(ask_text)) between 4 and 60),         -- 문의처. 동의 글에 들어가요
  open       boolean not null default true,
  closes_on  date not null default ((now() at time zone 'Asia/Seoul')::date + 14),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists survey_links_one_open on public.survey_links (class_id) where open;

create table if not exists public.survey_answers (
  id           uuid primary key default gen_random_uuid(),
  link_id      uuid not null references public.survey_links(id) on delete cascade,
  class_id     text not null references public.classes(id) on delete cascade on update cascade,
  student_id   uuid not null references public.students(id) on delete cascade,
  before       jsonb not null default '{}',
  changes      jsonb not null default '{}',   -- 바로 반영한 것 {칸: 새 값}
  hold         jsonb not null default '{}',   -- 관리자가 확인할 것 {칸: 새 값}
  hold_state   text check (hold_state in ('wait', 'ok', 'no')),
  hold_by      text not null default '',
  message      text check (length(message) <= 1000),
  consent      jsonb not null,                -- {need, more, year, owner, ask, text}. year = 성적·상담 기록 1년 보관 동의
  reopened     boolean not null default false,
  submitted_at timestamptz not null default now()
);
-- 링크를 새로 만들어도 한 반에서 한 번만. 다시 받으려면 survey_reopen
create unique index if not exists survey_answers_once on public.survey_answers (class_id, student_id) where not reopened;
create index if not exists survey_answers_student on public.survey_answers (student_id, submitted_at desc);

alter table public.survey_links enable row level security;
alter table public.survey_answers enable row level security;
drop policy if exists survey_links_admin on public.survey_links;
create policy survey_links_admin on public.survey_links for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists survey_answers_admin on public.survey_answers;
create policy survey_answers_admin on public.survey_answers for select to authenticated using (public.is_admin());
revoke all on public.survey_links, public.survey_answers from public, anon, authenticated;
grant select on public.survey_links, public.survey_answers to authenticated;
grant insert (class_id, owner_text, ask_text, closes_on), update (open, closes_on) on public.survey_links to authenticated;
grant all on public.survey_links, public.survey_answers to service_role;

-- 확인할 것 반영(take=true) 또는 그대로 두기(false)
create or replace function public.survey_hold(aid uuid, take boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare a public.survey_answers; cur text; ct public.student_contacts; p1 text; p2 text;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into a from public.survey_answers where id = aid for update;
  if not found or a.hold_state is distinct from 'wait' then raise exception '이미 처리한 내용이에요'; end if;
  perform 1 from public.students where id = a.student_id for update;
  if take and (a.hold ? 'parent_phone' or a.hold ? 'phone') then
    select * into ct from public.student_contacts where student_id = a.student_id for update;
    if (a.hold ? 'phone' and coalesce(ct.phone, '') <> coalesce(a.before ->> 'phone', '')) or (a.hold ? 'parent_phone' and coalesce(ct.parent_phone, '') <> coalesce(a.before ->> 'parent_phone', '')) then
      raise exception '그사이 번호가 바뀌었어요. 학생 명부에서 직접 확인해 주세요'; end if;
    p1 := coalesce(a.hold ->> 'phone', ct.phone); p2 := coalesce(a.hold ->> 'parent_phone', ct.parent_phone);
    if regexp_replace(p1, '\D', '', 'g') = regexp_replace(p2, '\D', '', 'g') then raise exception '반영하면 학생 번호와 보호자 번호가 같아져요. 학생 명부에서 직접 확인해 주세요'; end if;
    insert into public.student_contacts (student_id, phone, parent_phone) values (a.student_id, p1, p2)
      on conflict (student_id) do update set phone = excluded.phone, parent_phone = excluded.parent_phone;
  end if;
  if take and a.hold ? 'name' then
    select name into cur from public.students where id = a.student_id;
    if cur is distinct from a.before ->> 'name' then raise exception '그사이 이름이 바뀌었어요. 학생 명부에서 직접 확인해 주세요'; end if;
    update public.students set name = a.hold ->> 'name' where id = a.student_id;
  end if;
  update public.survey_answers set hold_state = case when take then 'ok' else 'no' end, hold_by = public.student_event_by() where id = aid;
  return case when take then 'ok' else 'no' end;
end $$;
-- 다시 받기: 예전 답은 남기고, 학생이 한 번 더 낼 수 있게 해요
create or replace function public.survey_reopen(aid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if not exists (select 1 from public.survey_answers a join public.survey_links l on l.class_id = a.class_id where a.id = aid and l.open and l.closes_on >= (now() at time zone 'Asia/Seoul')::date) then
    raise exception '이 반에 열려 있는 링크가 없어요. 링크를 먼저 만든 뒤 눌러 주세요'; end if;
  update public.survey_answers set reopened = true, hold_state = case when hold_state = 'wait' then 'no' else hold_state end where id = aid and not reopened;
end $$;
revoke all on function public.survey_hold(uuid, boolean), public.survey_reopen(uuid) from public, anon;
grant execute on function public.survey_hold(uuid, boolean), public.survey_reopen(uuid) to authenticated, service_role;
