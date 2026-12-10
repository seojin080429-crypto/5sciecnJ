-- 047 문제은행 2단계: 별도 프로그램 '5CIENCE 문제은행' (정서진 2026-12-10 계획 확정)
--
-- 바뀌는 점
--   - 선생님·조교 모두 문제를 올리고 고쳐요. 삭제는 관리자(선생님)만.
--   - 문제마다 고유 코드(EBS처럼): 과목-구분-연도-일련번호. 예) IS1-T-26-0123
--       과목: 통합과학1 IS1, 통합과학2 IS2, 화학 CH, 물질과 에너지 ME, 화학 반응의 세계 CR, 지구과학 ES, 그 밖 GN
--       구분: T 선생님 자체, P 사설, V 사설 변형
--       변형 문제는 원본 코드 뒤에 -V1, -V2 … (예: CH-P-26-0007-V2)
--     코드는 저장할 때 서버가 붙이고, 한번 붙으면 바뀌지 않아요(과목을 고쳐도 그대로).
--   - 구분(category): own 자체 / private 사설(학원 안에서만) / variant 사설 변형(origin_id = 원본 문제)
--   - 문제 정보 추가: year 연도, school 학교, feature 문제 특징. 서술형은 기존 kind = 'sa'.
--   - typed: AI가 타이핑한 문제(본문·보기·수식) JSON, review: 검수 결과 {level: ok|yellow|red, items:[…]}
--   - status: draft(타이핑·검수 중) / done(확인 끝)
--   - 문제 그림(img)은 이제 없어도 돼요(기존 한글 파일에서 옮긴 문제).
-- bank_files: 문제 하나 = 한글(HWPX) 파일 하나. 파일 내용(base64)은 DB에 두고,
--   선생님 PC(Drive 연결)의 문제은행 프로그램이 Drive '5CIENCE 문제은행/<구분>/<과목>' 폴더로 동기화해요(drive_file_id).
--   조교 PC는 Drive 연결 없이도 저장할 수 있어요.

alter table public.bank_questions
  add column if not exists code        text,
  add column if not exists category    text not null default 'private',
  add column if not exists origin_id   uuid references public.bank_questions(id) on delete set null,
  add column if not exists variant_no  int,
  add column if not exists year        smallint,
  add column if not exists school      text,
  add column if not exists feature     text,
  add column if not exists typed       jsonb,
  add column if not exists review      jsonb,
  add column if not exists status      text not null default 'done',
  add column if not exists updated_by  uuid;
alter table public.bank_questions alter column img drop not null;
do $$ begin
  alter table public.bank_questions add constraint bank_questions_category_chk check (category in ('own', 'private', 'variant'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.bank_questions add constraint bank_questions_status_chk check (status in ('draft', 'done'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.bank_questions add constraint bank_questions_year_chk check (year is null or year between 1990 and 2100);
exception when duplicate_object then null; end $$;
create unique index if not exists bank_questions_code_key on public.bank_questions (code);
create index if not exists bank_questions_origin_idx on public.bank_questions (origin_id) where origin_id is not null;
create index if not exists bank_questions_cat_idx on public.bank_questions (category, subject);

-- 일련번호 (접두어별)
create table if not exists public.bank_code_seq (
  prefix text primary key,
  n      int  not null default 0
);
alter table public.bank_code_seq enable row level security;
revoke all on public.bank_code_seq from public, anon, authenticated;
grant all on public.bank_code_seq to service_role;

create or replace function public.bank_subject_code(s text)
returns text language sql immutable set search_path = '' as $$
  select case regexp_replace(coalesce(s, ''), '\s', '', 'g')
    when '통합과학1' then 'IS1' when '통합과학2' then 'IS2' when '화학' then 'CH'
    when '물질과에너지' then 'ME' when '화학반응의세계' then 'CR' when '지구과학' then 'ES'
    else 'GN' end
$$;

create or replace function public.bank_questions_code()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  pre text; k int; oc text;
begin
  if tg_op = 'UPDATE' then
    if old.code is not null and new.code is distinct from old.code then new.code := old.code; end if;
    new.updated_by := auth.uid();
    return new;
  end if;
  if new.category = 'variant' and new.origin_id is not null then
    select code into oc from public.bank_questions where id = new.origin_id;
  end if;
  if oc is not null then
    select coalesce(max(variant_no), 0) + 1 into k from public.bank_questions where origin_id = new.origin_id;
    new.variant_no := k;
    new.code := oc || '-V' || k;
  else
    pre := public.bank_subject_code(new.subject) || '-' ||
           case new.category when 'own' then 'T' when 'variant' then 'V' else 'P' end || '-' ||
           lpad((coalesce(new.year, extract(year from now())::int) % 100)::text, 2, '0');
    insert into public.bank_code_seq as s (prefix, n) values (pre, 1)
      on conflict (prefix) do update set n = s.n + 1 returning n into k;
    new.code := pre || '-' || lpad(k::text, 4, '0');
  end if;
  return new;
end $$;
drop trigger if exists bank_questions_code on public.bank_questions;
create trigger bank_questions_code before insert or update on public.bank_questions
  for each row execute function public.bank_questions_code();
revoke all on function public.bank_questions_code() from public, anon, authenticated;

-- 이미 있는 문제(046 첫 버전)에도 코드 붙이기
do $$ declare r record; pre text; k int; begin
  for r in select id, subject, category, year, created_at from public.bank_questions where code is null order by created_at, source, source_q loop
    pre := public.bank_subject_code(r.subject) || '-' || case r.category when 'own' then 'T' when 'variant' then 'V' else 'P' end || '-' ||
           lpad((coalesce(r.year, extract(year from r.created_at)::int) % 100)::text, 2, '0');
    insert into public.bank_code_seq as s (prefix, n) values (pre, 1) on conflict (prefix) do update set n = s.n + 1 returning n into k;
    update public.bank_questions set code = pre || '-' || lpad(k::text, 4, '0') where id = r.id;
  end loop;
end $$;

-- 권한: 직원 모두 보기·올리기·고치기, 삭제는 관리자만
drop policy if exists bank_questions_admin on public.bank_questions;
drop policy if exists bank_questions_insert on public.bank_questions;
create policy bank_questions_insert on public.bank_questions for insert to authenticated with check (public.is_staff());
drop policy if exists bank_questions_update on public.bank_questions;
create policy bank_questions_update on public.bank_questions for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists bank_questions_delete on public.bank_questions;
create policy bank_questions_delete on public.bank_questions for delete to authenticated using (public.is_admin());

-- 한글 파일
create table if not exists public.bank_files (
  question_id     uuid primary key references public.bank_questions(id) on delete cascade,
  hwpx            text not null,                -- HWPX 파일 base64
  size            int  not null default 0,
  updated_at      timestamptz not null default now(),
  updated_by      uuid default auth.uid(),
  drive_file_id   text,
  drive_synced_at timestamptz                   -- updated_at 보다 이르면 다시 올려야 해요
);
create index if not exists bank_files_sync_idx on public.bank_files (updated_at) where drive_synced_at is null;
alter table public.bank_files enable row level security;
drop policy if exists bank_files_select on public.bank_files;
create policy bank_files_select on public.bank_files for select to authenticated using (public.is_staff());
drop policy if exists bank_files_insert on public.bank_files;
create policy bank_files_insert on public.bank_files for insert to authenticated with check (public.is_staff());
drop policy if exists bank_files_update on public.bank_files;
create policy bank_files_update on public.bank_files for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists bank_files_delete on public.bank_files;
create policy bank_files_delete on public.bank_files for delete to authenticated using (public.is_admin());
revoke all on public.bank_files from public, anon;
grant select, insert, update, delete on public.bank_files to authenticated;
grant all on public.bank_files to service_role;
