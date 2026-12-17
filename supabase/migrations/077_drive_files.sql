-- 077 문제은행 그림·한글, 문제 보내기 화면 사진을 Drive에만 두고 DB엔 주소만 (정서진 2026-12-18 "구글드라이브에 저장만 하고, 서버에는 주소만")
-- 이 마이그레이션은 표·칸만 만들어요. 예전 값은 지우지 않아요(비우기는 따로, 서진님 확인 뒤).
-- ops.drive_files: api 서버(railway/api/files.mjs)가 Drive에 올린 파일 목록. 서버만 읽고 써요.
--   src_* 가 있으면 '예전 DB 값의 사본'이고 verified_at 은 다시 받아 크기·sha256 이 같았던 때예요.
create schema if not exists ops;
create table if not exists ops.drive_files (
 drive_id text primary key,
 kind text not null check (kind in ('bank', 'report')),
 name text not null,
 mime text not null,
 bytes bigint not null,
 sha256 text not null,
 created_by uuid,
 created_at timestamptz not null default now(),
 src_table text,
 src_id text,
 src_col text,
 src_path text not null default '',
 verified_at timestamptz
);
create unique index if not exists drive_files_src_idx on ops.drive_files (src_table, src_id, src_col, src_path) where src_table is not null;
revoke all on ops.drive_files from public, anon, authenticated;

-- 한글 파일 주소 (hwpx 칸은 예전 값용으로 남겨 둬요)
alter table public.bank_files add column if not exists hwpx_url text;

-- 화면 사진: 예전 data: 값 말고 서버 주소(https://)도 받게
do $$
declare c text;
begin
  for c in select con.conname from pg_constraint con
    join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
    where con.conrelid = 'public.problem_reports'::regclass and con.contype = 'c' and a.attname = 'screenshot'
  loop execute format('alter table public.problem_reports drop constraint %I', c); end loop;
end $$;
alter table public.problem_reports add constraint problem_reports_screenshot_check
  check (screenshot is null or (screenshot like 'data:image/%' and length(screenshot) <= 4000000) or (screenshot ~ '^https://' and length(screenshot) <= 500));
