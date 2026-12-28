-- 103 조교 정보: 시급·은행·계좌번호·주민등록번호 (정서진 2026-12-28, 관리자만)
-- 앱이 쓰는 자동 API(PostgREST)에 안 보이는 ops 스키마에 두고, 입구 서버(railway/api/staff-private.mjs)만 읽고 써요.
-- 계좌번호·주민번호는 서버가 암호로 바꾼 글자(AES-256-GCM)만 들어와요. 열쇠는 Railway 변수 STAFF_DATA_KEY 에만 있고 DB 에는 없어요.
-- 여러 번 실행해도 안전해요.
create table if not exists ops.staff_private (
  user_id     uuid primary key references public.profiles(id) on delete cascade,   -- 계정을 지우면 같이 지워져요
  hourly_wage integer check (hourly_wage between 1 and 1000000),
  bank        text check (char_length(bank) between 1 and 30),
  account_enc text check (account_enc like 'v1.%'),   -- 암호로 바꾸지 않은 값은 DB 가 받지 않아요
  rrn_enc     text check (rrn_enc like 'v1.%'),
  updated_at  timestamptz not null default now(),
  updated_by  uuid
);
-- 누가 언제 누구 것을 봤는지·고쳤는지·지웠는지. 값은 남기지 않아요. 사람을 지워도 기록은 남게 외래 키를 걸지 않아요.
create table if not exists ops.staff_private_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor_id   uuid not null,
  actor_name text not null default '',
  user_id    uuid not null,
  user_name  text not null default '',
  action     text not null check (action in ('view', 'save', 'erase')),
  fields     text[] not null check (fields <@ array['wage', 'bank', 'account', 'rrn'])
);
create index if not exists staff_private_log_user_idx on ops.staff_private_log (user_id, at desc);
-- 처음 쓴 열쇠의 확인용 지문(열쇠를 되돌려 알아낼 수 없는 값). 열쇠가 바뀌거나 사라지면 서버가 알아채고 저장을 멈춰요.
create table if not exists ops.staff_private_key (
  id   integer primary key default 1 check (id = 1),
  kid  text not null,
  made_at timestamptz not null default now()
);
alter table ops.staff_private enable row level security;
alter table ops.staff_private_log enable row level security;
alter table ops.staff_private_key enable row level security;
revoke all on ops.staff_private, ops.staff_private_log, ops.staff_private_key from public, anon, authenticated, service_role;
do $$ begin raise notice '조교 정보: 준비됨 · 저장된 사람 %명 · 조교 권한 %', (select count(*) from ops.staff_private),
  case when has_schema_privilege('authenticated', 'ops', 'usage') or has_table_privilege('authenticated', 'ops.staff_private', 'select') then '있음(확인 필요)' else '없음' end; end $$;
