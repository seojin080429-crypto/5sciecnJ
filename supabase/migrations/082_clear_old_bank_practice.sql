-- 082 옛 문제은행 문제·연습 데이터·시험 삼아 만든 시험지 지우기 (정서진 2026-12-19 18:31 KST "전부 다 지워")
-- 지우는 것 (12-19 09:15Z 읽기만 세기 결과와 맞는지 아래에서 확인하고, 크게 다르면 멈춰요):
--   · 문제은행 문제 718개: 쌤 주간지(memo '묶음:…')가 아니고, 지우기로 한 때(2026-12-19 09:31:12Z) 전에 만든 것
--     → 한글 파일 줄(bank_files)은 FK 로 같이 지워져요. Drive 파일과 ops.drive_files 기록은 그대로 둬요.
--   · 그 문제를 쓰는 문제지(bank_papers) 2개
--   · 연습이 아닌 시험 삼아 만든 운영실 시험지 3개: 'Test2' 2개, '지구과학_WINTER 복습Test_2주차_정답과해설' 1개 (회차·답안은 FK 로 같이)
--   · 연습 반 「통합과학(연습)」 데이터: public.clear_practice_data() (055)
-- 진짜 학생·반은 건드리지 않아요. 지운 문제은행·문제지·시험지 행은 ops.cleanup_backup_20261219 에 남겨요.
-- Railway 볼륨 백업 '문제은행 718·연습 데이터 지우기 전 2026-12-19' 도 있어요.

create table if not exists ops.cleanup_backup_20261219 (tbl text not null, row jsonb not null, saved_at timestamptz not null default now());
revoke all on ops.cleanup_backup_20261219 from public, anon, authenticated;

create temp table _q on commit drop as
  select id from public.bank_questions
  where coalesce(memo, '') not like '묶음:%' and created_at < '2026-12-19 09:31:12+00';
create temp table _p on commit drop as
  select id from public.bank_papers p
  where jsonb_typeof(p.items) = 'array'
    and exists (select 1 from jsonb_array_elements_text(p.items) x where x in (select id::text from _q));
create temp table _t on commit drop as
  select id from public.tests
  where id::text not like '5eed%' and title in ('Test2', '지구과학_WINTER 복습Test_2주차_정답과해설')
    and created_at < '2026-12-19 09:31:12+00';

do $$
declare nq int; np int; nt int; nj int;
begin
  select count(*) into nq from _q; select count(*) into np from _p; select count(*) into nt from _t;
  select count(*) into nj from public.bank_questions where coalesce(memo, '') like '묶음:%';
  raise notice '지울 것: 문제 %, 문제지 %, 시험지 % (남길 쌤 주간지 %)', nq, np, nt, nj;
  if nq not between 700 and 730 or np > 3 or nt > 3 then
    raise exception '세어 둔 개수와 많이 달라서 멈춰요 (문제 %, 문제지 %, 시험지 %)', nq, np, nt;
  end if;
  if exists (select 1 from public.rounds r join public.enrollments e on e.class_id = r.class_id
             where r.test_id in (select id from _t) and e.class_id not like 'practice-%'
               and exists (select 1 from public.results x where x.round_id = r.id and x.student_id = e.student_id and not x.absent)) then
    raise notice '시험 삼아 만든 시험지에 진짜 반 답안이 있어요 — 같이 지워요(백업 표에 남김)';
  end if;
end $$;

insert into ops.cleanup_backup_20261219 (tbl, row)
  select 'bank_questions', to_jsonb(q) from public.bank_questions q where q.id in (select id from _q)
  union all select 'bank_files', to_jsonb(f) from public.bank_files f where f.question_id in (select id from _q)
  union all select 'bank_papers', to_jsonb(p) from public.bank_papers p where p.id in (select id from _p)
  union all select 'tests', to_jsonb(t) from public.tests t where t.id in (select id from _t)
  union all select 'rounds', to_jsonb(r) from public.rounds r where r.test_id in (select id from _t)
  union all select 'results', to_jsonb(x) from public.results x where x.round_id in (select id from public.rounds where test_id in (select id from _t));

do $$
declare n_p int; n_t int; n_q int; pr jsonb;
begin
  delete from public.bank_papers where id in (select id from _p); get diagnostics n_p = row_count;
  delete from public.tests where id in (select id from _t); get diagnostics n_t = row_count;
  delete from public.bank_questions where id in (select id from _q); get diagnostics n_q = row_count;
  pr := public.clear_practice_data();
  raise notice '지움: 문제지 %, 시험지 %, 문제 %, 연습 데이터 %', n_p, n_t, n_q, pr;
  raise notice '남음: 문제 %, 한글 파일 %, 시험지 %, 학생 %',
    (select count(*) from public.bank_questions), (select count(*) from public.bank_files),
    (select count(*) from public.tests), (select count(*) from public.students);
end $$;
