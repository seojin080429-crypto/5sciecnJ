#!/bin/sh
# 관리자만 보기(098·100) SQL 시험: 빈 로컬 PostgreSQL 에서만 돌려요. 운영 DB 에 돌리지 마세요.
#   PGTEST="host=/tmp/pg port=5499 user=postgres" sh tools/sql-test/materials_admin_only_test.sh
set -e
cd "$(dirname "$0")/../.."
: "${PGTEST:?빈 시험용 DB 접속 정보를 PGTEST 에 넣어 주세요}"
psql -d "$PGTEST dbname=postgres" -qc 'drop database if exists hidetest' -c 'create database hidetest'
p() { psql -d "$PGTEST dbname=hidetest" -qAt -v ON_ERROR_STOP=1 "$@"; }
p -f tools/sql-test/089_stub.sql
p -f - <<'S'
create or replace function public.can_see_class(c text) returns boolean language sql stable as $$ select true $$;
alter table public.materials add column if not exists category text, add column if not exists note text, add column if not exists unit text, add column if not exists units text[],
 add column if not exists unit_order int, add column if not exists week int, add column if not exists file_name text, add column if not exists file_size bigint, add column if not exists mime_type text,
 add column if not exists bundle_id uuid, add column if not exists created_by uuid, add column if not exists class_id text;
alter table public.profiles add column if not exists active boolean default true;
create table if not exists public.materials_teachers(user_id uuid primary key);
create or replace function public.is_materials_teacher() returns boolean language sql stable security definer set search_path='' as $$ select public.is_admin() and exists(select 1 from public.materials_teachers where user_id=auth.uid()) $$;
insert into public.materials_teachers select id from public.profiles where role = 'admin' limit 1;
alter table public.materials enable row level security;
drop policy if exists materials_select on public.materials;
create policy materials_select on public.materials for select to authenticated using (public.is_staff() and (class_id is null or public.can_see_class(class_id)));
drop policy if exists materials_teacher_write on public.materials;
create policy materials_teacher_write on public.materials for all to authenticated using (public.is_materials_teacher()) with check (public.is_materials_teacher());
grant select, insert, update, delete on public.materials to authenticated;
S
p -1 -f supabase/migrations/080_*.sql 2>/dev/null; p -1 -f supabase/migrations/089_lesson_progress.sql 2>/dev/null
# 실제 등록 파일(072·076·085·088)의 값 줄에서 자료를 그대로 넣어요
python3 - <<'S' > /tmp/hidetest_seed.sql
import re
for n in ('072_materials_bulk_drive_share','076_materials_bulk_zero_ppt','085_materials_zero_books_4','088_materials_hwpx_2'):
    import glob
    for f in glob.glob('supabase/migrations/'+n[:3]+'_*.sql'):
        for l in open(f):
            m=re.match(r"\('([\w-]{20,})', '([^']*)', '([^']*)', (\d+), '([^']*)', '([^']*)', '([^']*)'(?:, [^,]*, '([0-9a-f-]{36})')?",l)
            if m: print("insert into public.materials(title,url,mime_type,category,subject,bundle_id) values('%s','https://drive.google.com/file/d/%s/view','%s','%s','%s',%s);"%(m[2],m[1],m[5],m[6],m[7],"'%s'"%m[8] if m[8] else 'null'))
S
p -f /tmp/hidetest_seed.sql
p -1 -f supabase/migrations/098_materials_admin_only.sql
p -1 -f supabase/migrations/100_*.sql
for n in 101 102; do p -1 -f supabase/migrations/${n}_*.sql; p -1 -f supabase/migrations/${n}_*.sql; done
p -1 -f supabase/migrations/098_materials_admin_only.sql 2>/dev/null; p -1 -f supabase/migrations/100_*.sql 2>/dev/null   # 두 번 돌려도 안전
p -c "select 'all', count(*), count(*) filter (where admin_only) from public.materials"
p -c "insert into public.materials(title,url,subject,admin_only) values('Zero. 화학 _ 1-01. 시험','https://x/1','화학',true),('Zero. 화학 _ 1-02. 시험','https://x/2','화학',false)"
for r in admin ta; do
  u=$(p -c "select id from public.profiles where role = '$r' limit 1")
  p -c "set request.uid = '$u'" -c 'set role authenticated' -c "select '$r', count(*), count(*) filter (where admin_only), count(*) filter (where title ~ '교재|워크북|교사용') from public.materials" -c "select '$r 수업 PPT 주소', count(url) from public.lesson_progress() where url is not null"
done
u=$(p -c "select id from public.profiles where role = 'ta' limit 1")
p -c "set request.uid = '$u'" -c 'set role authenticated' -c "with x as (update public.materials set admin_only = false returning 1) select '조교가 바꾼 줄', count(*) from x"
u=$(p -c "select user_id from public.materials_teachers")
p -c "set request.uid = '$u'" -c 'set role authenticated' -c "with x as (update public.materials set admin_only = false where admin_only returning 1) select '자료실 선생님이 바꾼 줄', count(*) from x"
