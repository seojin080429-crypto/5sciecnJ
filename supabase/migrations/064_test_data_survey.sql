-- 064 테스트 데이터 조사 (읽기만, 아무것도 바꾸지 않아요) — 정서진 2026-12-13
-- "다른 반에 있는 테스트 데이터 모두 삭제, 통합과학(연습)만 남기기" 요청 전에
-- 연습 반(practice-*)·연습 데이터(5eed*)를 뺀 반별 학생·기록 수를 배포 로그(알림)에 남겨요.
-- 지우기는 이 결과를 보고 다음 번호 마이그레이션에서 해요.
do $$
declare
  c record; s record; t record;
  line text;
begin
  raise notice '=== 반 목록 (연습 반 제외) ===';
  for c in
    select cl.id, cl.name, cl.branch_id, cl.active, cl.start_day
    from public.classes cl where cl.id not like 'practice-%' order by cl.branch_id, cl.sort, cl.id
  loop
    raise notice '[반] % | % | 지점 % | active % | 개강 % | 학생 % | 회차 % | 결과 % | 출결 % | 숙제 % | 수업기록 % | 피드백 % | 상담 % | 내신 % | 월말 % | 주간 % | 클리닉 % | 문자 %',
      c.id, c.name, c.branch_id, c.active, c.start_day,
      (select count(*) from public.enrollments e where e.class_id = c.id and e.student_id::text not like '5eed%'),
      (select count(*) from public.rounds r where r.class_id = c.id and r.id::text not like '5eed%'),
      (select count(*) from public.results x join public.rounds r on r.id = x.round_id where r.class_id = c.id and r.id::text not like '5eed%'),
      (select count(*) from public.attendance a where a.class_id = c.id and a.student_id::text not like '5eed%'),
      (select count(*) from public.homework_records h where h.class_id = c.id and h.student_id::text not like '5eed%'),
      (select count(*) from public.lesson_logs l where l.class_id = c.id),
      (select count(*) from public.student_learning_notes n where n.class_id = c.id and n.student_id::text not like '5eed%'),
      (select count(*) from public.student_consultations n where n.class_id = c.id and n.student_id::text not like '5eed%'),
      (select count(*) from public.school_exam_scores n where n.class_id = c.id and n.student_id::text not like '5eed%'),
      (select count(*) from public.monthly_reports n where n.class_id = c.id and n.student_id::text not like '5eed%'),
      (select count(*) from public.weekly_reports n where n.class_id = c.id and n.student_id::text not like '5eed%'),
      (select count(*) from public.clinic_sessions n where n.class_id = c.id and n.id::text not like '5eed%'),
      (select count(*) from public.message_log n where n.class_id = c.id);
    -- 학생 이름(연락처 유무·결과 수)
    select string_agg(format('%s%s%s', st.name,
             case when ct.phone is not null or ct.parent_phone is not null then '☎' else '' end,
             case when not st.active then '(비활성)' else '' end), ', ' order by st.name)
      into line
      from public.enrollments e join public.students st on st.id = e.student_id
      left join public.student_contacts ct on ct.student_id = st.id
      where e.class_id = c.id and st.id::text not like '5eed%';
    raise notice '   학생: %', coalesce(line, '(없음)');
    select string_agg(format('%s회 %s "%s"', r.round_no, r.held_on, ts.title), ' / ' order by r.round_no)
      into line
      from public.rounds r join public.tests ts on ts.id = r.test_id
      where r.class_id = c.id and r.id::text not like '5eed%';
    raise notice '   회차: %', coalesce(line, '(없음)');
    select string_agg(format('%s', l.day), ',' order by l.day) into line
      from public.lesson_logs l where l.class_id = c.id
      and not exists (select 1 from ops.practice_lessons p where p.class_id = l.class_id and p.day = l.day);
    raise notice '   수업기록 날짜: %', coalesce(line, '(없음)');
    select string_agg(format('%s', d), ',' order by d) into line
      from (select distinct a.day d from public.attendance a where a.class_id = c.id and a.student_id::text not like '5eed%') q;
    raise notice '   출결 날짜: %', coalesce(line, '(없음)');
  end loop;

  select string_agg(format('%s%s', st.name, case when ct.phone is not null or ct.parent_phone is not null then '☎' else '' end), ', ' order by st.name)
    into line
    from public.students st left join public.student_contacts ct on ct.student_id = st.id
    where st.id::text not like '5eed%' and not exists (select 1 from public.enrollments e where e.student_id = st.id);
  raise notice '=== 반 없는 학생: %', coalesce(line, '(없음)');

  select string_agg(format('"%s"(%s)', ts.title, ts.created_at::date), ' / ' order by ts.created_at)
    into line
    from public.tests ts where ts.id::text not like '5eed%' and not exists (select 1 from public.rounds r where r.test_id = ts.id);
  raise notice '=== 회차 없는 시험지: %', coalesce(line, '(없음)');

  select string_agg(format('%s %s "%s"', cs.day, coalesce(cs.class_id, '모든 반'), cs.title), ' / ' order by cs.day)
    into line
    from public.clinic_sessions cs where cs.id::text not like '5eed%' and (cs.class_id is null or cs.class_id not like 'practice-%');
  raise notice '=== 클리닉: %', coalesce(line, '(없음)');
  raise notice '=== 학생 전체(연습 제외): %명, 문자 기록 전체: %건',
    (select count(*) from public.students where id::text not like '5eed%'),
    (select count(*) from public.message_log);
end $$;
