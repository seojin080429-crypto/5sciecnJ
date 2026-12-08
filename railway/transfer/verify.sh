#!/usr/bin/env bash
# Supabase 와 Railway DB 를 비교해요: 표별 행 수, 로그인 사용자 수, RLS·정책·함수·권한 수
# transfer.sh 가 마지막에 부르고, 따로 실행해도 돼요. 하나라도 다르면 실패(exit 1)해요.
set -euo pipefail
: "${SOURCE_DATABASE_URL:?}"; : "${TARGET_DATABASE_URL:?}"
SNAP=$(cat <<'SQL'
create temp table _c(k text, v bigint) on commit drop;
do $$ declare t record; n bigint; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('select count(*) from public.%I', t.tablename) into n;
    insert into _c values ('행 수 public.' || t.tablename, n);
  end loop;
end $$;
insert into _c values
 ('행 수 auth.users',      (select count(*) from auth.users)),
 ('행 수 auth.identities', (select count(*) from auth.identities)),
 ('표 수',                 (select count(*) from pg_tables where schemaname = 'public')),
 ('RLS 켠 표',             (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity)),
 ('정책 수',               (select count(*) from pg_policies where schemaname = 'public')),
 ('함수 수',               (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public')),
 ('표 권한(anon·authenticated·service_role)', (select count(*) from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated','service_role'))),
 ('함수 실행 권한(anon)',  (select count(*) from information_schema.role_routine_grants where routine_schema = 'public' and grantee = 'anon')),
 ('auth 트리거',           (select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'auth' and not t.tgisinternal));
select k || '|' || v from _c order by k;
SQL
)
snap() { psql "$1" -X -q -At -v ON_ERROR_STOP=1 <<<"begin; $SNAP commit;" | grep '|'; }
a=$(snap "$SOURCE_DATABASE_URL"); b=$(snap "$TARGET_DATABASE_URL")
bad=0
printf '%-48s %10s %10s\n' "항목" "Supabase" "Railway"
while IFS='|' read -r k v; do
  w=$(grep -F "$k|" <<<"$b" | head -1 | cut -d'|' -f2); w=${w:-없음}
  mark=""; [[ "$v" != "$w" ]] && { mark="  ← 다름"; bad=1; }
  printf '%-48s %10s %10s%s\n' "$k" "$v" "$w" "$mark"
done <<<"$a"
if [[ $bad == 0 ]]; then echo "결과: 모두 같아요"; else echo "결과: 다른 항목이 있어요"; exit 1; fi
