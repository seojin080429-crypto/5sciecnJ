#!/bin/sh
# 근무 기록(시각) SQL 시험: 빈 로컬 PostgreSQL 에서만 돌려요. 운영 DB 에 돌리지 마세요.
#   PGTEST="host=/tmp/pg port=5499 user=postgres" sh tools/sql-test/run-staff-hours.sh
set -e
cd "$(dirname "$0")/../.."
: "${PGTEST:?빈 시험용 DB 접속 정보를 PGTEST 에 넣어 주세요}"
psql -d "$PGTEST dbname=postgres" -qc 'drop database if exists hourstest' -c 'create database hourstest'
p() { psql -d "$PGTEST dbname=hourstest" -qAt -v ON_ERROR_STOP=1 "$@"; }
p -f tools/sql-test/089_stub.sql
p -c "insert into public.profiles values ('00000000-0000-4000-8000-000000000003', '다른 조교(시험)', 'ta')"
p -1 -f "$(ls supabase/migrations/*_staff_payroll.sql | tail -1)"
p -c "insert into public.staff_payroll(user_id,day,amount,note) values ('00000000-0000-4000-8000-000000000002','2026-12-01',60000,'예전 줄')"
f=$(ls supabase/migrations/*_staff_work_hours.sql)
p -1 -f "$f"
p -1 -f "$f" 2>/dev/null   # 두 번 돌려도 안전
p -f tools/sql-test/staff_hours_test.sql 2>&1 | grep -E 'PASS|FAIL|ERROR'
