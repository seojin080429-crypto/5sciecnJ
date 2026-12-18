#!/bin/sh
# 078(오답노트 개편) SQL 시험: 빈 로컬 PostgreSQL 에서만 돌려요. 운영 DB 에 돌리지 마세요.
#   PGTEST="host=/tmp/pg port=5499 user=postgres" sh tools/sql-test/run-078.sh
set -e
cd "$(dirname "$0")/../.."
: "${PGTEST:?빈 시험용 DB 접속 정보를 PGTEST 에 넣어 주세요}"
psql -d "$PGTEST dbname=postgres" -qc 'drop database if exists wrongnote078' -c 'create database wrongnote078'
p() { psql -d "$PGTEST dbname=wrongnote078" -q -v ON_ERROR_STOP=1 "$@"; }
p -f tools/sql-test/078_stub.sql
sed -n 6,14p supabase/migrations/071_bank_note_original.sql | p
p -f supabase/migrations/081_wrong_note_v2.sql 2>/dev/null
p -f tools/sql-test/078_test.sql | grep -E 'PASS|FAIL'
