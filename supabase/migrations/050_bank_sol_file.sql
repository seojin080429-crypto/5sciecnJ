-- 050: 문제은행 — 문제와 해설을 따로 저장 (2026-12-12, 정서진 "문제와 해설은 분리해서 저장")
-- 문제 하나 = 문제 한글 파일(<코드>.hwpx: 본문·보기·그림) + 해설 한글 파일(<코드>_해설.hwpx: 정답·해설).
-- Drive '5CIENCE 문제은행/한글/문제/<구분>/<과목>'와 '…/한글/해설/<구분>/<과목>'에 나눠 둬요.
-- sol_drive_file_id = Drive 해설 한글 파일 id. 서버 hwpx 칸은 그대로 '문제 파일'(Drive에 올리면 지워짐).
alter table public.bank_files
  add column if not exists sol_drive_file_id text;
-- 권한·RLS는 046·047 그대로(직원만, anon 차단). 새 칸이라 grant 바뀔 것 없음.
revoke all on public.bank_files from anon;
