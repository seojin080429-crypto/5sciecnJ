#!/bin/sh
# 096 테스트 데이터 지우기 시험: 빈 로컬 PostgreSQL 에서만. PGTEST="host=/tmp/pg port=5499 user=postgres" sh tools/sql-test/096_test.sh
set -e
cd "$(dirname "$0")/../.."
: "${PGTEST:?빈 시험용 DB 접속 정보를 PGTEST 에 넣어 주세요}"
psql -d "$PGTEST dbname=postgres" -qc 'drop database if exists cleartest' -c 'create database cleartest'
p() { psql -d "$PGTEST dbname=cleartest" -qAt -v ON_ERROR_STOP=1 "$@"; }
p -f tools/sql-test/089_stub.sql
p <<'S'
create table public.branches (id text primary key, name text);
create table public.classes (id text primary key, name text, branch_id text);
create table public.students (id uuid primary key default gen_random_uuid(), name text, active boolean default true);
create table public.enrollments (class_id text, student_id uuid);
create table public.class_staff (class_id text, user_id uuid);
create table public.tests (id uuid primary key default gen_random_uuid());
create table public.rounds (id uuid primary key default gen_random_uuid(), class_id text, held_on date);
create table public.results (round_id uuid, student_id uuid, updated_at timestamptz);
create table public.homework_records (class_id text, student_id uuid, day date);
create function public.can_see_class(c text) returns boolean language sql stable as $$ select true $$;
create function public.can_see_student(s uuid) returns boolean language sql stable as $$ select true $$;
insert into public.classes values ('a','반1','x'),('b','반2','x'); insert into public.students(name) select '가상'||g from generate_series(1,47) g;
insert into public.tests select gen_random_uuid() from generate_series(1,31);
S
for n in 007 009 018 029 035 038 039 041; do p -1 -f supabase/migrations/${n}_*.sql 2>/dev/null; done
p <<'S'
-- 지울 것 15 / 1 / 100
insert into public.message_log(sent_at, body) select '2026-12-12 02:21:53+00'::timestamptz + g * interval '5 hours', '가상(연습) 학생' from generate_series(1,15) g;
insert into public.clinic_sessions(day,start_time,title,created_at) values ('2026-12-15','18:30','ㅇㅇ','2026-12-15 01:00+00');
insert into public.todos(class_id,day,title,created_at,updated_at) select 'a','2026-12-09',x,'2026-12-09','2026-12-09' from unnest(array['출결','숙제 검사','채점','문자 발송','test','ㅇㅇ']) x;
insert into public.todos(class_id,day,title,created_at,updated_at) select 'b','2026-12-09',x,'2026-12-09','2026-12-09' from unnest(array['출결','숙제 검사','채점','문자 발송']) x;
insert into public.todos(class_id,day,title,per_person,created_at,updated_at) select v.c,v.d,i->>'title',coalesce((i->>'each')::boolean,false),v.d,v.d
 from (values ('b',date '2026-12-10'),('b','2026-12-11'),('a','2026-12-12'),('b','2026-12-12'),('a','2026-12-15'),('b','2026-12-15'),('b','2026-12-18'),('a','2026-12-19'),('b','2026-12-19'),('b','2026-12-21'),('a','2026-12-27'),('a','2026-12-28'),('a','2027-01-02')) v(c,d),
      (select items from public.todo_templates order by sort limit 1) t, jsonb_array_elements(t.items) i;
select set_config('request.uid','00000000-0000-4000-8000-000000000001',false);
insert into public.todo_checks(todo_id) select id from public.todos where day='2026-12-10' and per_person;
alter table public.todos disable trigger todos_touch; update public.todos set updated_at='2026-12-10' where day='2026-12-10'; alter table public.todos enable trigger todos_touch;
-- 남겨야 할 것: 진짜 학생 문자, 예약 있는 클리닉, 백업 뒤 바뀐 할 일, 모르는 제목의 할 일
insert into public.message_log(sent_at, body, student_id) select '2026-12-13 01:00+00','(연습) 글자가 든 진짜 학생 문자', id from public.students limit 1;
insert into public.message_log(sent_at, body) values ('2026-12-13 01:00+00','진짜 문자'),('2026-12-20 01:00+00','(연습) 나중');
with s as (insert into public.clinic_sessions(day,start_time,title,created_at) values ('2026-12-15','19:30','ㅇㅇ','2026-12-15 01:00+00') returning id) insert into public.clinic_bookings(session_id,student_id) select s.id,(select id from public.students limit 1) from s;
insert into public.todos(class_id,day,title,created_at,updated_at) values ('a','2026-12-12','학부모 전화','2026-12-12','2026-12-12'),('a','2026-12-12','test','2026-12-12','2026-12-28 05:30+00');
S
f=supabase/migrations/096_clear_test_leftovers.sql
echo "-- 1번째"; p -1 -f $f 2>&1 | sed 's/^.*NOTICE: *//'
echo "-- 2번째(0이어야 해요)"; p -1 -f $f 2>&1 | grep '지움\|그대로'
p -c "select tbl, count(*) from ops.cleanup_backup_20261228 group by 1 order by 1" -c "select day, title from public.todos where day <= '2026-12-21'" -c "select has_table_privilege('authenticated','ops.cleanup_backup_20261228','select')"
