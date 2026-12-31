-- 105 조교 계약서 PDF (정서진 2026-12-31 "조교 주민 번호, 계좌 있는 곳에 계약서 파일 저장할 수 있게 PDF 넣는 칸", 관리자만)
-- 파일은 서버(railway/api/staff-private.mjs)가 암호로 바꾼 뒤 Drive 'DB 파일/조교 계약서(암호)'에 두고, 여기에는 이름·크기·Drive 번호만 적어요.
-- 앱이 쓰는 자동 API(PostgREST)에 안 보이는 ops 스키마예요. 여러 번 실행해도 안전해요.
create table if not exists ops.staff_contracts (
  id         uuid primary key,
  user_id    uuid not null references public.profiles(id) on delete restrict,   -- 계약서가 남아 있으면 계정 삭제를 막아요(Drive에 주인 없는 파일이 안 남게)
  name       text not null check (char_length(name) between 1 and 120),
  bytes      integer not null check (bytes between 1 and 10485760),
  sha256     text not null check (sha256 ~ '^[0-9a-f]{64}$'),   -- 원본 PDF 의 지문(꺼낼 때 대조)
  drive_id   text not null unique,
  created_at timestamptz not null default now(),
  created_by uuid
);
create index if not exists staff_contracts_user_idx on ops.staff_contracts (user_id, created_at desc);
alter table ops.staff_contracts enable row level security;
revoke all on ops.staff_contracts from public, anon, authenticated, service_role;
-- 누가 언제 넣고 받고 지웠는지도 같은 기록 표에
alter table ops.staff_private_log drop constraint if exists staff_private_log_fields_check;
alter table ops.staff_private_log add constraint staff_private_log_fields_check check (fields <@ array['wage', 'bank', 'account', 'rrn', 'contract']);
do $$ begin raise notice '조교 계약서: 준비됨 · 조교 권한 %', case when has_table_privilege('authenticated', 'ops.staff_contracts', 'select') then '있음(확인 필요)' else '없음' end; end $$;
