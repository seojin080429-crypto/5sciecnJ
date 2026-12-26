#!/bin/sh
# 092·093(난이도 1~9) SQL 시험: 빈 로컬 PostgreSQL 에서만 돌려요. 운영 DB 에 돌리지 마세요.
#   PGTEST="host=/tmp/pg port=5499 user=postgres" sh tools/sql-test/run-092.sh
set -e
cd "$(dirname "$0")/../.."
: "${PGTEST:?빈 시험용 DB 접속 정보를 PGTEST 에 넣어 주세요}"
psql -d "$PGTEST dbname=postgres" -qc 'drop database if exists level092' -c 'create database level092'
p() { psql -d "$PGTEST dbname=level092" -qAt -v ON_ERROR_STOP=1 "$@"; }
p -f tools/sql-test/092_stub.sql
for n in 046_question_bank 047_question_bank_v2 060_bank_recode; do p -1 -f supabase/migrations/$n.sql 2>/dev/null; done
p -f tools/sql-test/092_seed.sql
for i in 1 2; do for n in 092_bank_level 093_bank_level_ssam_weekly; do p -1 -f supabase/migrations/$n.sql 2>&1 | grep -v 'already exists\|does not exist' || true; done; done   # 두 번 돌려도 안전
p -f tools/sql-test/092_test.sql 2>&1 | grep -E 'PASS|FAIL|ERROR' | sed 's/^psql:[^ ]* NOTICE: *//'
