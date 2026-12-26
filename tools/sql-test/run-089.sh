#!/bin/sh
# 089(수업 PPT 진도) SQL 시험: 빈 로컬 PostgreSQL 에서만 돌려요. 운영 DB 에 돌리지 마세요.
#   PGTEST="host=/tmp/pg port=5499 user=postgres" sh tools/sql-test/run-089.sh
set -e
cd "$(dirname "$0")/../.."
: "${PGTEST:?빈 시험용 DB 접속 정보를 PGTEST 에 넣어 주세요}"
psql -d "$PGTEST dbname=postgres" -qc 'drop database if exists lesson089' -c 'create database lesson089'
p() { psql -d "$PGTEST dbname=lesson089" -qAt -v ON_ERROR_STOP=1 "$@"; }
p -f tools/sql-test/089_stub.sql
for n in 080_lesson_html 086_lesson_html_refresh 087_lesson_html_recheck; do p -1 -f supabase/migrations/$n.sql 2>/dev/null
# 서버가 하는 일(자료실에 한 줄 넣고 끝냄)을 흉내 내요
p -c "with m as (insert into public.materials (title, category, subject, url) select title, '수업 자료', subject, 'https://example.test/files/' || md5(code) from ops.lesson_import where material_id is null returning id, title) update ops.lesson_import l set material_id = m.id from m where m.title = l.title" -c "update ops.lesson_import set done_at = now() where done_at is null"; done
p -1 -f supabase/migrations/089_lesson_progress.sql
p -1 -f supabase/migrations/089_lesson_progress.sql 2>/dev/null   # 두 번 돌려도 안전
p -f tools/sql-test/089_test.sql 2>&1 | grep -E 'PASS|FAIL|ERROR' | sed 's/^psql:[^ ]* NOTICE: *//'
