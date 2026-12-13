-- 065 다른 반 테스트 데이터 지우기 (정서진 2026-12-13: "다른 반에 있는 테스트 데이터들은 모두 삭제, 통합과학(연습)만 남겨도 될 거 같아")
-- 064 조사 결과(배포 로그)를 보고 확실한 테스트만 지워요. 연습 반(practice-*)·연습 데이터(5eed*)는 건드리지 않아요.
--   · 이름이 '테스트학생###'인 학생 (진짜 반 12곳, 개강 전)
--   · 통합과학(bc-ts)에 넣어 둔 직원·예시 이름 학생(홍길동, 직원 이름) — 개강(2027-01-02) 전 시험 발송용
--   · 진짜 반의 수업 기록(개강 전 날짜·미리 쓴 날짜), 'test' 클리닉, 회차 없는 '테스트1' 시험지
--   · 위 학생에게 간 문자 기록
-- 목동 반(md-ch, md-cr)의 실명 학생 48명은 실제 명부로 보고 남겨요.
-- 지운 행은 모두 ops.cleanup_backup_20261213 (표 이름, 행 jsonb)에 남겨요. Railway 볼륨 백업 before-test-data-cleanup-2026-12-13 도 있어요.
-- 학생을 지우면 반 배정·연락처·출결·숙제·성적·월말/주간 리포트·피드백·상담·클리닉 예약·이력은 FK cascade 로 같이 지워져요.

create table if not exists ops.cleanup_backup_20261213 (tbl text not null, row jsonb not null, saved_at timestamptz not null default now());
revoke all on ops.cleanup_backup_20261213 from public, anon, authenticated;

create temp table _t_students on commit drop as
select st.id from public.students st
where st.id::text not like '5eed%'
  and not exists (select 1 from public.enrollments e where e.student_id = st.id and e.class_id like 'practice-%')
  and (st.name ~ '^테스트학생[0-9]+$'
       or (st.name in ('홍길동', '정서진', '오준석', '박범준')
           and exists (select 1 from public.enrollments e where e.student_id = st.id and e.class_id = 'bc-ts')
           and not exists (select 1 from public.enrollments e where e.student_id = st.id and e.class_id <> 'bc-ts')));

do $$ declare n int; begin
  select count(*) into n from _t_students;
  raise notice '지울 학생: %명', n;
  if n > 300 then raise exception '지울 학생이 너무 많아요(%명) — 멈춰요', n; end if;
end $$;

-- 백업 (학생과 cascade 로 지워질 기록 전부)
insert into ops.cleanup_backup_20261213 (tbl, row)
select 'students', to_jsonb(x) from public.students x where x.id in (select id from _t_students)
union all select 'student_contacts', to_jsonb(x) from public.student_contacts x where x.student_id in (select id from _t_students)
union all select 'enrollments', to_jsonb(x) from public.enrollments x where x.student_id in (select id from _t_students)
union all select 'attendance', to_jsonb(x) from public.attendance x where x.student_id in (select id from _t_students)
union all select 'homework_records', to_jsonb(x) from public.homework_records x where x.student_id in (select id from _t_students)
union all select 'results', to_jsonb(x) from public.results x where x.student_id in (select id from _t_students)
union all select 'school_exam_scores', to_jsonb(x) from public.school_exam_scores x where x.student_id in (select id from _t_students)
union all select 'monthly_reports', to_jsonb(x) from public.monthly_reports x where x.student_id in (select id from _t_students)
union all select 'weekly_reports', to_jsonb(x) from public.weekly_reports x where x.student_id in (select id from _t_students)
union all select 'student_learning_notes', to_jsonb(x) from public.student_learning_notes x where x.student_id in (select id from _t_students)
union all select 'student_consultations', to_jsonb(x) from public.student_consultations x where x.student_id in (select id from _t_students)
union all select 'clinic_bookings', to_jsonb(x) from public.clinic_bookings x where x.student_id in (select id from _t_students)
union all select 'student_events', to_jsonb(x) from public.student_events x where x.student_id in (select id from _t_students)
union all select 'message_log', to_jsonb(x) from public.message_log x where x.student_id in (select id from _t_students)
union all select 'lesson_logs', to_jsonb(x) from public.lesson_logs x where x.class_id not like 'practice-%'
  and not exists (select 1 from ops.practice_lessons p where p.class_id = x.class_id and p.day = x.day)
union all select 'clinic_sessions', to_jsonb(x) from public.clinic_sessions x where x.id::text not like '5eed%' and x.title = 'test' and x.class_id not like 'practice-%'
union all select 'tests', to_jsonb(x) from public.tests x where x.id::text not like '5eed%' and x.title = '테스트1'
  and not exists (select 1 from public.rounds r where r.test_id = x.id);

-- 지우기
do $$ declare n_msg int; n_les int; n_cl int; n_test int; n_st int; begin
  delete from public.message_log where student_id in (select id from _t_students); get diagnostics n_msg = row_count;
  delete from public.lesson_logs x where x.class_id not like 'practice-%'
    and not exists (select 1 from ops.practice_lessons p where p.class_id = x.class_id and p.day = x.day); get diagnostics n_les = row_count;
  delete from public.clinic_sessions x where x.id::text not like '5eed%' and x.title = 'test' and x.class_id not like 'practice-%'; get diagnostics n_cl = row_count;
  delete from public.tests x where x.id::text not like '5eed%' and x.title = '테스트1'
    and not exists (select 1 from public.rounds r where r.test_id = x.id); get diagnostics n_test = row_count;
  delete from public.students where id in (select id from _t_students); get diagnostics n_st = row_count;
  raise notice '지움: 학생 %명, 문자 기록 %건, 수업 기록 %건, 클리닉 %건, 시험지 %개', n_st, n_msg, n_les, n_cl, n_test;
  raise notice '백업 행: %', (select count(*) from ops.cleanup_backup_20261213);
end $$;

-- 남은 것 확인 (연습 반 제외)
do $$ declare c record; begin
  for c in select cl.id, cl.name from public.classes cl where cl.id not like 'practice-%' order by cl.branch_id, cl.sort, cl.id loop
    raise notice '남음 [%] % : 학생 %, 출결 %, 숙제 %, 수업기록 %, 월말 %, 주간 %',
      c.id, c.name,
      (select count(*) from public.enrollments e where e.class_id = c.id),
      (select count(*) from public.attendance a where a.class_id = c.id),
      (select count(*) from public.homework_records h where h.class_id = c.id),
      (select count(*) from public.lesson_logs l where l.class_id = c.id),
      (select count(*) from public.monthly_reports m where m.class_id = c.id),
      (select count(*) from public.weekly_reports w where w.class_id = c.id);
  end loop;
  raise notice '남은 문자 기록(연습 제외 전체): %건', (select count(*) from public.message_log where class_id is null or class_id not like 'practice-%');
end $$;
