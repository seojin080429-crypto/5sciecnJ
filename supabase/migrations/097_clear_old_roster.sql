-- 097 새 명단을 올리기 전에 예전 명단 47명 지우기 (정서진 2026-12-28 "그럼 전에 있는 자료는 따 빼고,새로운 자료를 기준으로 해줘" → "47명 지워")
-- 12-28 새벽 백업의 47명과 똑같을 때만 지워요(명단 전체를 해시 하나로 대조. 이름·번호는 여기에 적지 않아요).
-- 새 명단이 이미 올라왔거나, 명단이 바뀌었거나, 한 명이라도 출결·성적·상담 같은 기록이 있으면 아무것도 지우지 않고 알림만 남겨요.
-- 연락처·수강 반은 같이 지워져요. 반·시험지·할 일은 그대로. 지운 줄은 ops.cleanup_backup_20261228 에 남겨요(앱에서는 못 봐요).
do $$
declare
  want constant text := 'edc74988bd2ab30b28c6ee078716c5a5b59882eb69a06787d0852657a5c107c0';
  got text; n int; ns int; nc int; ne int; r record; found text := ''; before jsonb; after jsonb;
begin
  lock table public.students, public.student_contacts, public.enrollments in share row exclusive mode;

  select count(*), encode(sha256(convert_to(string_agg(x.line, E'\n' order by x.line collate "C"), 'UTF8')), 'hex') into ns, got
    from (select concat_ws('|', s.name, coalesce(s.school, ''), coalesce(s.grade, ''),
            regexp_replace(coalesce(k.phone, ''), '\D', '', 'g'), regexp_replace(coalesce(k.parent_phone, ''), '\D', '', 'g')) as line
          from public.students s left join public.student_contacts k on k.student_id = s.id) x;
  select count(*) into nc from public.student_contacts; select count(*) into ne from public.enrollments;
  raise notice '지금: 학생 %, 연락처 %, 수강 % · 새벽 백업 명단과 %', ns, nc, ne, case when got = want then '같음' else '다름' end;
  if ns <> 47 or got is distinct from want or ne <> 48 then raise notice '멈춤: 명단이 백업과 달라서 아무것도 지우지 않았어요'; return; end if;

  -- 학생을 가리키는 모든 표(FK 또는 student_id 칸)에 기록이 있는지. 연락처·수강 말고 하나라도 있으면 멈춰요
  for r in
    select c.conrelid::regclass::text t, a.attname::text col from pg_catalog.pg_constraint c
      join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'public.students'::regclass
    union
    select a.attrelid::regclass::text, a.attname::text from pg_catalog.pg_attribute a join pg_catalog.pg_class k on k.oid = a.attrelid
      join pg_catalog.pg_namespace s on s.oid = k.relnamespace
     where s.nspname in ('public', 'ops') and k.relkind in ('r', 'p') and a.attname = 'student_id' and not a.attisdropped
  loop
    continue when r.t::regclass in ('public.student_contacts'::regclass, 'public.enrollments'::regclass);
    execute format('select count(*) from %s x where x.%I::text in (select id::text from public.students)', r.t, r.col) into n;
    if n > 0 then found := found || format(' %s %s', r.t, n); end if;
  end loop;
  if found <> '' then raise notice '멈춤: 학생 기록이 있어서 아무것도 지우지 않았어요 —%', found; return; end if;
  if exists (select 1 from public.students s left join public.student_contacts k on k.student_id = s.id
              where coalesce(s.memo, k.parent_name, k.parent_relation, '') <> '' or s.status <> 'active') then
    raise notice '멈춤: 메모·보호자 이름·휴원/퇴원 정보가 있어서 아무것도 지우지 않았어요'; return;
  end if;

  before := jsonb_build_object('반', (select count(*) from public.classes), '시험지', (select count(*) from public.tests), '할 일', (select count(*) from public.todos), '조교 배정', (select count(*) from public.class_staff));
  insert into ops.cleanup_backup_20261228 (tbl, row)
    select 'students', to_jsonb(s) from public.students s
    union all select 'student_contacts', to_jsonb(k) from public.student_contacts k
    union all select 'enrollments', to_jsonb(e) from public.enrollments e;
  delete from public.students; get diagnostics n = row_count;
  after := jsonb_build_object('반', (select count(*) from public.classes), '시험지', (select count(*) from public.tests), '할 일', (select count(*) from public.todos), '조교 배정', (select count(*) from public.class_staff));
  if n <> 47 or before <> after or exists (select 1 from public.students) or exists (select 1 from public.student_contacts) or exists (select 1 from public.enrollments) then
    raise exception '지운 결과가 예상과 달라서 되돌려요';
  end if;
  raise notice '지움: 학생 %, 연락처 %, 수강 % · 사본 %줄', n, nc, ne, (select count(*) from ops.cleanup_backup_20261228 where tbl in ('students', 'student_contacts', 'enrollments'));
  raise notice '남음: 학생 0 · 그대로 %', after;
end $$;
