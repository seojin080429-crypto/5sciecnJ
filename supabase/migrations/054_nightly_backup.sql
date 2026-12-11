-- 054 매일 밤 자동 백업 (정서진·선생님 합의 2026-12-09)
-- api 서버(railway/api/backup.mjs)가 매일 밤 전체 기록 엑셀을 선생님 Google Drive '5CIENCE 백업' 폴더에 올려요.
-- ops.backup_drive: Drive 갱신 토큰(서버만 읽음, 화면·조교·관리자 화면 모두 못 봄)
-- public.backup_runs: 백업 결과(관리자만 봄)
create schema if not exists ops;
create table if not exists ops.backup_drive (
 id int primary key default 1 check (id = 1),
 refresh_token text not null,
 client_id text not null,
 client_secret text,
 email text,
 folder_id text,
 linked_by uuid,
 linked_by_name text,
 linked_at timestamptz not null default now()
);
revoke all on ops.backup_drive from public, anon, authenticated;

create table if not exists public.backup_runs (
 id bigserial primary key,
 trigger text not null default 'nightly' check (trigger in ('nightly', 'manual')),
 started_at timestamptz not null default now(),
 finished_at timestamptz,
 ok boolean,
 file_name text,
 file_link text,
 sheets int,
 row_count int,
 bytes int,
 message text
);
create index if not exists backup_runs_started_idx on public.backup_runs (started_at desc);
alter table public.backup_runs enable row level security;
revoke all on public.backup_runs from public, anon, authenticated;
grant select on public.backup_runs to authenticated;
drop policy if exists backup_runs_admin on public.backup_runs;
create policy backup_runs_admin on public.backup_runs for select to authenticated using (public.is_admin());

-- 화면용: 어느 Google 계정에 연결됐는지만 (토큰은 안 보여 줘요)
create or replace function public.backup_drive_info()
returns table (email text, linked_by_name text, linked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.email, d.linked_by_name, d.linked_at from ops.backup_drive d where public.is_admin();
$$;
revoke all on function public.backup_drive_info() from public, anon;
grant execute on function public.backup_drive_info() to authenticated;
