-- 문제은행 공통 검수 (정서진 2026-12-13: "검수가 애매한 문제는 공통 검수로 넘기기 버튼… 다른 조교나 선생님도 같이 검수, 상단에 노출")
-- shared = null(아님) 또는 {by, name, at, note, notes:[{by, name, at, text}]} — 넘긴 사람·애매한 점·같이 남긴 의견
alter table public.bank_questions add column if not exists shared jsonb;
create index if not exists bank_questions_shared_idx on public.bank_questions (created_at) where shared is not null;
-- RLS·권한은 bank_questions 기존 정책(직원 읽기·수정, 관리자 삭제, anon 막음)을 그대로 따라요.
revoke all on public.bank_questions from anon;
