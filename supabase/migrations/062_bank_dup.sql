-- 문제은행 중복 문제 검사 (정서진 2026-12-13: "이미 있는 문제랑 중복 문제가 있지는 않는지 검사")
-- 비슷한 정도 계산은 문제은행 프로그램(PC)이 해요. 서버에는 결과만 저장해요.
-- dup    = 이 문제와 거의 같은 기존 문제 목록 [{id, code, sim(0~100)}], 없으면 null
-- dup_ok = 사람이 '중복 아님'으로 확인함(다시 검사해도 표시 안 함)
alter table public.bank_questions add column if not exists dup jsonb;
alter table public.bank_questions add column if not exists dup_ok boolean not null default false;
create index if not exists bank_questions_dup_idx on public.bank_questions ((dup is not null)) where dup is not null and not dup_ok;
-- RLS·권한은 bank_questions 기존 정책(직원 읽기·수정, 관리자 삭제, anon 막음)을 그대로 따라요.
revoke all on public.bank_questions from anon;
