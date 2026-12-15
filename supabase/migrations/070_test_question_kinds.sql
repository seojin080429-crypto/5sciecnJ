-- 070 시험지 문항별 객관식/주관식 (정서진 요청 2026-12-15: "주관식이 있다면 정답 입력의 형식이 달라져야 해")
--
-- tests.kinds (jsonb 배열, 칸 하나 = 문항 하나): 'mc' = 객관식, 'sa' = 주관식. 비어 있으면(null)
-- 앱이 정답 모양으로 짐작해요(1~2자리 숫자면 객관식, 글이면 주관식).
-- 주관식 학생 답은 O/X로 채점하고, 맞으면 results.answers 칸에 정답 글을 그대로 넣어서
-- 성적표·리포트·백업 등 기존 채점(글자 비교)은 바꿀 필요가 없어요.
-- 표 권한(RLS·GRANT)은 tests 표 그대로 따라가요.

alter table public.tests add column if not exists kinds jsonb;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tests_kinds_array') then
    alter table public.tests add constraint tests_kinds_array check (kinds is null or jsonb_typeof(kinds) = 'array');
  end if;
end $$;

comment on column public.tests.kinds is '문항별 유형 배열: mc=객관식, sa=주관식 (null이면 정답 모양으로 짐작)';
