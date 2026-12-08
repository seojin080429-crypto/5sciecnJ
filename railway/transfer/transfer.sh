#!/usr/bin/env bash
# Supabase → Railway Postgres 이관 (리허설·실전 같은 스크립트)
#
# 필요한 것: pg_dump·psql 17 이상 (Dockerfile 참고). 데이터는 이 스크립트를 실행하는 곳을 거쳐 바로 옮겨지고 파일로 남지 않아요.
#
# 환경 변수
#   SOURCE_DATABASE_URL  Supabase 접속 주소 (Connect > Session pooler, 비밀번호 포함)
#   TARGET_DATABASE_URL  Railway Postgres 접속 주소 (superuser, ${{Postgres.DATABASE_URL}})
#   RESET=1              Railway 쪽 public 표와 로그인 사용자를 지우고 다시 옮겨요 (리허설을 반복할 때)
#
# 순서 (Railway 에서 로그인 서버(auth)가 한 번 켜져서 auth 표가 만들어진 뒤에 실행해요)
#   1. 대상 확인 (bootstrap·auth 표)
#   2. public 구조 복원 (Supabase 실제 DB 기준)
#   3. 로그인 사용자 auth.users·auth.identities 복사 (비밀번호 해시 그대로, 양쪽에 있는 열만)
#   4. public 데이터 복사 (트리거 끈 채로)
#   5. auth 표에 걸린 트리거 다시 만들기 (가입 시 프로필 자동 생성 등)
#   6. verify.sql 로 건수·정책·권한 비교
set -euo pipefail
: "${SOURCE_DATABASE_URL:?SOURCE_DATABASE_URL 이 필요해요}"
: "${TARGET_DATABASE_URL:?TARGET_DATABASE_URL 이 필요해요}"
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="$SOURCE_DATABASE_URL"; DST="$TARGET_DATABASE_URL"
q() { psql "$1" -v ON_ERROR_STOP=1 -X -q -At -c "$2"; }
say() { printf '\n== %s\n' "$*"; }

say "1. 대상 확인"
[[ "$(q "$DST" "select to_regclass('auth.users') is not null and to_regclass('ops.schema_migrations') is not null")" == t ]] \
  || { echo "Railway DB 에 auth.users 또는 ops 기록 표가 없어요. api(마이그레이션)와 auth 서비스를 먼저 한 번 배포해 주세요"; exit 1; }
existing=$(q "$DST" "select count(*) from pg_tables where schemaname='public'")
if [[ "$existing" != 0 ]]; then
  [[ "${RESET:-}" == 1 ]] || { echo "Railway DB 에 이미 표가 ${existing}개 있어요. 다시 옮기려면 RESET=1"; exit 1; }
  echo "RESET=1: Railway 쪽 public 과 로그인 사용자를 지워요"
  psql "$DST" -v ON_ERROR_STOP=1 -X -q <<'SQL'
drop schema public cascade;
create schema public;
grant usage on schema public to anon, authenticated, service_role;
grant create on schema public to postgres;
truncate auth.users cascade;
delete from ops.schema_migrations;
SQL
fi
echo "원본: $(q "$SRC" "select version()" | cut -d' ' -f1-2)  /  대상: $(q "$DST" "select version()" | cut -d' ' -f1-2)"

say "2. public 구조 복원"
pg_dump "$SRC" --schema=public --schema-only --no-owner --no-comments \
  | sed -E '/^CREATE SCHEMA public;$/d; /PUBLICATION/d; /^SET transaction_timeout/d' \
  | psql "$DST" -v ON_ERROR_STOP=1 -X -q

say "3. 로그인 사용자 복사"
for t in users identities; do
  # 양쪽에 다 있고, 자동 계산(generated) 열이 아닌 열만
  cols_sql="select string_agg(quote_ident(attname), ',' order by attnum) from pg_attribute
            where attrelid = 'auth.$t'::regclass and attnum > 0 and not attisdropped and attgenerated = ''"
  src_cols=$(q "$SRC" "$cols_sql"); dst_cols=$(q "$DST" "$cols_sql")
  cols=$(comm -12 <(tr ',' '\n' <<<"$src_cols" | sort) <(tr ',' '\n' <<<"$dst_cols" | sort) | paste -sd, -)
  only_src=$(comm -23 <(tr ',' '\n' <<<"$src_cols" | sort) <(tr ',' '\n' <<<"$dst_cols" | sort) | paste -sd, -)
  [[ -n "$only_src" ]] && echo "  auth.$t: Railway 쪽에 없는 열은 빼요 → $only_src"
  psql "$SRC" -X -q -c "\\copy (select $cols from auth.$t) to stdout" \
    | psql "$DST" -v ON_ERROR_STOP=1 -X -q -c "\\copy auth.$t ($cols) from stdin"
  echo "  auth.$t: $(q "$DST" "select count(*) from auth.$t")명"
done

say "4. public 데이터 복사"
pg_dump "$SRC" --schema=public --data-only --disable-triggers --no-owner \
  | sed -E '/^SET transaction_timeout/d' \
  | psql "$DST" -v ON_ERROR_STOP=1 -X -q

say "5. auth 표 트리거 다시 만들기"
q "$SRC" "select format('drop trigger if exists %I on %s; %s;', t.tgname, t.tgrelid::regclass, pg_get_triggerdef(t.oid))
          from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'auth' and not t.tgisinternal" \
  | while IFS= read -r stmt; do [[ -n "$stmt" ]] && { echo "  $stmt" | cut -c1-110; q "$DST" "$stmt"; }; done
q "$DST" "notify pgrst, 'reload schema'"

say "6. 비교"
"$HERE/verify.sh"
