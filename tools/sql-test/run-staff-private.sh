#!/bin/sh
# 조교 정보(103) 시험: 빈 로컬 PostgreSQL 에 001~지금까지를 모두 깔고, 진짜 입구 서버(server.mjs)를 띄워 확인해요. 운영 DB 에 돌리지 마세요.
# 값은 모두 지어낸 것이에요. railway/api 에서 npm ci 를 먼저 해 두세요.
#   PGTEST="postgres://postgres@127.0.0.1:5499" sh tools/sql-test/run-staff-private.sh
set -e
cd "$(dirname "$0")/../.."
: "${PGTEST:?빈 시험용 DB 서버 주소를 PGTEST 에 넣어 주세요}"
psql "$PGTEST/postgres" -qc 'drop database if exists stafftest' -c 'create database stafftest'
D="$PGTEST/stafftest"; p() { psql "$D" -qAt -v ON_ERROR_STOP=1 "$@"; }
sed "s/{{AUTHENTICATOR_PASSWORD}}/'test'/; s/{{AUTH_DB_PASSWORD}}/'test'/" railway/api/bootstrap.sql | p 2>/dev/null
# 로그인 서버(GoTrue)가 만드는 표 가운데 마이그레이션이 쓰는 칸만
p <<'SQL'
create table auth.users (id uuid primary key default gen_random_uuid(), email text, encrypted_password text, raw_user_meta_data jsonb, raw_app_meta_data jsonb, created_at timestamptz default now(), updated_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role' $$;
grant execute on all functions in schema auth to public;
SQL
for f in supabase/migrations/*.sql; do case "$f" in *010_report_v3*|*082_clear_old*|*103_staff_private*) continue;; esac; p -1 -f "$f" >/dev/null 2>/tmp/mig.err || { echo "적용 실패: $f"; cat /tmp/mig.err; exit 1; }; done
f=supabase/migrations/103_staff_private.sql
p -1 -f "$f"; p -1 -f "$f" 2>/dev/null   # 두 번 돌려도 안전
DATABASE_URL="$D" node tools/test-staff-private-api.mjs
