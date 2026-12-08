#!/usr/bin/env bash
# 로컬 리허설 전체: 가짜 Supabase 만들기 → Railway 구성 띄우기 → 이관 → 비교 → 화면과 같은 호출로 확인
# 필요: docker compose, node 22. 처음부터 다시 하려면 그냥 다시 실행해요 (컨테이너를 지우고 시작).
set -euo pipefail
cd "$(dirname "$0")"
ROOT=../..
dc() { docker compose "$@"; }
step() { printf '\n######## %s\n' "$*"; }

step "0. 초기화"
dc --profile dst --profile job down -v --remove-orphans >/dev/null 2>&1 || true
dc up -d --wait src-db dst-db

step "1. 가짜 Supabase (src): 로그인 서버 + 실제 DB 에 있는 마이그레이션 + 가짜 데이터"
dc exec -T src-db psql -U supabase_admin -d postgres -q -c "alter user supabase_auth_admin with password 'srcpw'"
dc up -d src-auth
until dc exec -T src-db psql -U postgres -At -c "select to_regclass('auth.identities') is not null" | grep -q t; do sleep 1; done
sleep 3
# 실제 Supabase DB(2026-12-08 확인)에 들어 있는 것만: 010·011·012 는 없음
for f in 001 002 003 004 005 006 007 008 009 013 014 015 016 018; do
  dc exec -T src-db psql -U postgres -v ON_ERROR_STOP=1 -q -o /dev/null < $ROOT/supabase/migrations/${f}_*.sql
done
dc exec -T src-db psql -U postgres -v ON_ERROR_STOP=1 -q -o /dev/null < seed.sql

step "2. Railway 구성 (dst): 배포 전 마이그레이션(bootstrap) → 로그인 서버·API 서버·입구 서버"
dc --profile job build -q transfer
dc --profile job run --rm migrate
dc --profile dst up -d dst-auth dst-rest
until dc exec -T dst-db psql -U postgres -d railway -At -c "select to_regclass('auth.identities') is not null" | grep -q t; do sleep 1; done
sleep 3

step "3. 이관 (transfer.sh, RESET=1)"
dc --profile job run --rm transfer

step "4. 배포 다시 (기준점 018 기록 + 새 마이그레이션 없음 확인) 후 입구 서버 시작"
dc --profile job run --rm migrate
dc --profile dst restart dst-rest >/dev/null
dc up -d --force-recreate api
until curl -sf localhost:18080/health >/dev/null; do sleep 1; done

step "5. 화면과 같은 호출로 확인 (supabase-js)"
node e2e.mjs
