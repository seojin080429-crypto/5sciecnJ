-- 096 운영실에 남은 테스트 데이터 지우기 (정서진 2026-12-28 "이제 테스트 데이터는 다 지워도 될거같아" → 세 가지를 보여 드린 뒤 "세 가지 다 지워")
-- 12-28 새벽 5시 백업으로 센 것만 지워요. 백업 뒤에 생기거나 바뀐 줄, 조건에 안 맞는 줄은 남기고 개수를 알림으로 남겨요.
--   1) 문자 발송 기록 15줄: 2026-12-12~15, 내용에 '(연습)'이 있고 진짜 학생과 이어지지 않은 것
--   2) 클리닉 1개: 2026-12-15 'ㅇㅇ', 예약 없음
--   3) 할 일 100줄: 2026-12-09~21 (12-27 뒤 할 일은 그대로)
-- 지운 줄은 ops.cleanup_backup_20261228 에 남겨요(화면·앱에서는 못 봐요). 학생·반·시험지는 건드리지 않고, 수가 달라지면 전부 되돌려요.
-- 노션 '할 일'·'클리닉' 줄은 서버 동기화가, 구글 Tasks 는 연결한 사람의 PC 앱이 뒤따라 정리해요.

create table if not exists ops.cleanup_backup_20261228 (tbl text not null, row jsonb not null, saved_at timestamptz not null default now());
revoke all on ops.cleanup_backup_20261228 from public, anon, authenticated;

do $$
declare
  cut constant timestamptz := '2026-12-27 20:00:00+00';   -- 12-28 05:00 KST (백업 직전)
  m uuid[]; c uuid[]; t uuid[]; nm int; nc int; nt int; nk int; ng int;
  s0 int; s1 int; k0 int; k1 int; x0 int; x1 int; f0 int; f1 int;
begin
  lock table public.message_log, public.clinic_sessions, public.clinic_bookings, public.todos, public.todo_checks in share row exclusive mode;

  select coalesce(array_agg(l.id), '{}') into m from public.message_log l
   where l.sent_at >= '2026-12-11 15:00:00+00' and l.sent_at < '2026-12-15 15:00:00+00'
     and l.body like '%(연습)%' and l.student_id is null;
  select coalesce(array_agg(s.id), '{}') into c from public.clinic_sessions s
   where s.day = date '2026-12-15' and s.title = 'ㅇㅇ' and s.created_at < cut
     and not exists (select 1 from public.clinic_bookings b where b.session_id = s.id)
     and not exists (select 1 from ops.clinic_invites i where i.session_id = s.id);
  select coalesce(array_agg(d.id), '{}') into t from public.todos d
   where d.day between date '2026-12-09' and date '2026-12-21' and d.created_at < cut and d.updated_at < cut
     and d.title in ('출결', '숙제 검사', '채점', '문자 발송', 'test', 'ㅇㅇ', '분필 및 스캐너 세팅', '숙제 및 복습 Test, 유인물 출력',
       '수업 시작 후 1시간 뒤 출석부 수령 및 기입', '복습 Test 채점 및 기입', '1교시 칠판 정리', '2교시 칠판 정리', '숙제 및 오답노트 배부', '근무 기록');
  raise notice '지울 것: 문자 기록 % / 15, 클리닉 % / 1, 할 일 % / 100', cardinality(m), cardinality(c), cardinality(t);
  if cardinality(m) > 15 or cardinality(c) > 1 or cardinality(t) > 100 then
    raise exception '백업에서 센 것보다 많아서 멈춰요';
  end if;

  select count(*), count(*) filter (where d.day >= date '2026-12-22') into x0, f0 from public.todos d;
  select count(*) into s0 from public.students; select count(*) into k0 from public.classes;
  select count(*) into nk from public.todo_checks where todo_id = any (t);
  select count(*) into ng from public.todo_gtasks where todo_id = any (t);

  insert into ops.cleanup_backup_20261228 (tbl, row)
    select 'message_log', to_jsonb(l) from public.message_log l where l.id = any (m)
    union all select 'clinic_sessions', to_jsonb(s) from public.clinic_sessions s where s.id = any (c)
    union all select 'todos', to_jsonb(d) from public.todos d where d.id = any (t)
    union all select 'todo_checks', to_jsonb(k) from public.todo_checks k where k.todo_id = any (t);

  delete from public.message_log where id = any (m); get diagnostics nm = row_count;
  delete from public.clinic_sessions where id = any (c); get diagnostics nc = row_count;
  delete from public.todos where id = any (t); get diagnostics nt = row_count;

  select count(*), count(*) filter (where d.day >= date '2026-12-22') into x1, f1 from public.todos d;
  select count(*) into s1 from public.students; select count(*) into k1 from public.classes;
  if s0 <> s1 or k0 <> k1 or f0 <> f1 or x0 - x1 <> nt then raise exception '지우면 안 되는 줄이 바뀌어서 되돌려요'; end if;

  raise notice '지움: 문자 기록 %, 클리닉 %, 할 일 % (사람별 체크 % 포함) · 백업 표 %줄 · 구글 Tasks 짝 %',
    nm, nc, nt, nk, (select count(*) from ops.cleanup_backup_20261228), ng;
  raise notice '남음: 문자 기록 %, 클리닉 %, 할 일 12-21까지 % · 12-22부터 %',
    (select count(*) from public.message_log), (select count(*) from public.clinic_sessions), x1 - f1, f1;
  raise notice '그대로: 학생 % (재원 %), 반 %, 시험지 %', s1, (select count(*) from public.students where active), k1, (select count(*) from public.tests);
end $$;
