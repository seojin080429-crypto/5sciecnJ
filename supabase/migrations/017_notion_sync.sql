-- 오준석T 운영실 · 노션으로 기록 보내기
-- SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 괜찮아요.
-- 노션 토큰이 들어 있어서 브라우저(로그인한 사람)에게는 아무 권한도 주지 않아요.
-- notion-sync Edge Function(service_role)만 읽고 써요.

create table if not exists public.notion_config (
  id             int primary key default 1 check (id = 1),
  token          text,
  parent_page_id text,
  page_title     text,
  page_url       text,
  databases      jsonb not null default '{}'::jsonb,   -- { "출결": { "id": "...", "url": "..." }, ... }
  updated_at     timestamptz not null default now()
);

-- 이미 보낸 줄 → 노션 페이지 (다시 보내면 새로 만들지 않고 고쳐요)
create table if not exists public.notion_sync_map (
  sheet   text not null,
  key     text not null,
  page_id text not null,
  primary key (sheet, key)
);

alter table public.notion_config   enable row level security;
alter table public.notion_sync_map enable row level security;
-- 정책 없음 = anon·authenticated는 못 봐요
revoke all on public.notion_config, public.notion_sync_map from anon, authenticated;
grant all on public.notion_config, public.notion_sync_map to service_role;
