-- 090 문제은행 매일 백업 (정서진 2026-12-26 "문제은행 백업해")
-- 백업 결과 표에 종류만 더해요: records = 학생 기록 엑셀(지금까지 것 모두), bank = 문제은행(railway/api/bank-backup.mjs).
-- 권한은 054 그대로(관리자만 보기, 쓰기는 서버만).
alter table public.backup_runs add column if not exists kind text not null default 'records';
do $$ begin
  alter table public.backup_runs add constraint backup_runs_kind_chk check (kind in ('records', 'bank'));
exception when duplicate_object then null; end $$;
