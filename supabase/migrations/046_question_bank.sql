-- 046 문제은행 (정서진 요청 2026-12-10 "문제은행 시스템을 슬슬 만들자")
--
-- bank_questions: 문제 하나 = 줄 하나. 시험지 PDF·사진에서 잘라 낸 문제 그림(img, webp data URL)과
--   과목·단원(여러 개)·난이도(1 쉬움 ~ 5 어려움)·정답·해설 그림·출처를 같이 둬요.
--   그림은 DB에 바로 저장해요(문제 하나 보통 30~80KB). 목록은 그림 없이 불러오고, 화면에 보이는 문제 그림만 따로 받아요.
--   units = 단원 이름 배열(tests.units 한 칸과 같은 이름). w_mm·h_mm = 원본 종이에서 잘라 낸 크기(인쇄 때 같은 크기로).
-- tests.bank_items: 시험지 작업장에서 문제은행 문제로 만든 시험지의 문항 순서(bank_questions.id 배열).
--   문제 다시 인쇄하기, 문제별 정답률(그 시험지로 본 회차 답안)에 써요.
-- 권한은 시험지(tests)와 같아요: 직원 보기, 관리자만 등록·수정·삭제.

create table if not exists public.bank_questions (
  id             uuid primary key default gen_random_uuid(),
  subject        text,
  units          jsonb not null default '[]'::jsonb check (jsonb_typeof(units) = 'array'),
  difficulty     smallint check (difficulty between 1 and 5),
  kind           text not null default 'mc' check (kind in ('mc', 'sa')),   -- mc 객관식, sa 서술·단답형
  answer         text not null default '',                                  -- '3', 복수 정답 '2|4', 서술형은 모범답안 글
  img            text not null check (img like 'data:image/%'),
  w_mm           real,
  h_mm           real,
  num_box        jsonb,                                                     -- 그림 안 원래 문항 번호 자리 {x,y,w,h} mm (하얗게 지워 두고, 새 시험지 번호를 여기에 찍어요)
  sol_img        text check (sol_img is null or sol_img like 'data:image/%'),
  sol_w_mm       real,
  sol_h_mm       real,
  body_text      text not null default '',                                  -- PDF 글자(검색용), 스캔이면 빈 값
  tags           text[] not null default '{}',
  source         text,                                                      -- 출처 이름 (예: 2026 1학기 중간 ○○고)
  source_q       int check (source_q is null or source_q > 0),             -- 출처의 문항 번호
  source_test_id uuid references public.tests(id) on delete set null,
  material_id    uuid references public.materials(id) on delete set null,
  memo           text,
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists bank_questions_subject_idx on public.bank_questions (subject, created_at desc);
create index if not exists bank_questions_source_idx on public.bank_questions (source, source_q);
create index if not exists bank_questions_test_idx on public.bank_questions (source_test_id) where source_test_id is not null;

create or replace function public.bank_questions_touch()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists bank_questions_touch on public.bank_questions;
create trigger bank_questions_touch before update on public.bank_questions
  for each row execute function public.bank_questions_touch();

alter table public.bank_questions enable row level security;
drop policy if exists bank_questions_select on public.bank_questions;
create policy bank_questions_select on public.bank_questions for select to authenticated using (public.is_staff());
drop policy if exists bank_questions_admin on public.bank_questions;
create policy bank_questions_admin on public.bank_questions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.bank_questions from public, anon;
grant select, insert, update, delete on public.bank_questions to authenticated;
grant all on public.bank_questions to service_role;
revoke all on function public.bank_questions_touch() from public, anon, authenticated;

alter table public.tests add column if not exists bank_items jsonb
  check (bank_items is null or jsonb_typeof(bank_items) = 'array');
