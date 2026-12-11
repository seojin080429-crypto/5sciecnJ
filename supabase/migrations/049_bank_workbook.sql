-- 049: 문제은행 — 내신 문제집 출처, 한글 파일은 Drive에만 (2026-12-11)
-- 1) 출처 종류: exam(시험지) / workbook(내신 문제집). 문제집은 source = 문제집 이름, book_page = 쪽.
-- 2) 문제 파일은 Drive에(정서진 12-11 "한글과 그림 모두 drive에"): 선생님 PC가 한글(HWPX)과 원본 문제·해설 그림을
--    Drive '5CIENCE 문제은행/<구분>/<과목>'에 올린 뒤, 서버의 한글 사본은 지우고(null) 그림은 가벼운 미리보기(webp)로 바꿔요.
--    미리보기는 찾기 화면·조교 PC·오답노트 링크에서 써요. img_file_id·sol_file_id = Drive 원본 그림 파일 id.
alter table public.bank_questions
  add column if not exists source_kind text not null default 'exam',
  add column if not exists book_page   text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'bank_questions_source_kind_chk') then
    alter table public.bank_questions add constraint bank_questions_source_kind_chk check (source_kind in ('exam', 'workbook'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'bank_questions_book_page_len') then
    alter table public.bank_questions add constraint bank_questions_book_page_len check (book_page is null or char_length(book_page) <= 40);
  end if;
end $$;
alter table public.bank_files alter column hwpx drop not null;
alter table public.bank_files
  add column if not exists img_file_id text,
  add column if not exists sol_file_id text;
-- 권한·RLS는 046·047 그대로(직원만, anon 차단). 새 칸이라 grant 바뀔 것 없음.
revoke all on public.bank_questions from anon;
revoke all on public.bank_files from anon;
