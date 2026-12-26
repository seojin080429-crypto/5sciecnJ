#!/bin/sh
# 쌤 확인 표시 SQL 시험: 빈 로컬 PostgreSQL 에서만 돌려요. 운영 DB 에 돌리지 마세요.
#   PGTEST="host=/tmp/pg port=5499 user=postgres" sh tools/sql-test/run-material-reviews.sh
set -e
cd "$(dirname "$0")/../.."
: "${PGTEST:?빈 시험용 DB 접속 정보를 PGTEST 에 넣어 주세요}"
psql -d "$PGTEST dbname=postgres" -qc 'drop database if exists reviewtest' -c 'create database reviewtest'
p() { psql -d "$PGTEST dbname=reviewtest" -qAt -v ON_ERROR_STOP=1 "$@"; }
p -f tools/sql-test/089_stub.sql
p -c "insert into public.profiles values ('00000000-0000-4000-8000-000000000003', '오준석', 'admin'); create table public.materials_teacher (singleton boolean primary key default true check (singleton), user_id uuid not null references public.profiles(id) on delete cascade)"
f=$(ls supabase/migrations/*_material_reviews.sql)
p -1 -f "$f"
p -1 -f "$f" 2>/dev/null   # 두 번 돌려도 안전
p -f tools/sql-test/material_reviews_test.sql 2>&1 | grep -E 'PASS|FAIL|ERROR'
