-- 036 할 일 연동: 구글 Tasks(각자 연결) · 선생님 노션 데이터베이스 (정서진 요청 2026-12-09)

-- 고친 시각: 노션 동기화가 바뀐 할 일만 다시 보내려고 써요
alter table public.todos add column if not exists updated_at timestamptz not null default now();
create or replace function public.todos_touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists todos_touch on public.todos;
create trigger todos_touch before update on public.todos for each row execute function public.todos_touch();
create index if not exists todos_updated on public.todos(updated_at);

-- 구글 Tasks: 앱 할 일 ↔ 내 구글 Tasks 항목 짝. 사람마다 자기 것만 봐요.
-- 할 일이 지워져도 짝은 남겨 두고, 다음 동기화 때 구글 쪽 항목을 지운 뒤 짝도 지워요.
create table if not exists public.todo_gtasks (
 todo_id uuid not null,
 user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 task_id text not null check (length(task_id) between 1 and 200),
 list_id text not null check (length(list_id) between 1 and 200),
 synced_done boolean not null default false,
 updated_at timestamptz not null default now(),
 primary key (todo_id, user_id)
);
alter table public.todo_gtasks enable row level security;
drop policy if exists todo_gtasks_own on public.todo_gtasks;
create policy todo_gtasks_own on public.todo_gtasks for all to authenticated
 using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.todo_gtasks from public, anon;
grant select, insert, update, delete on public.todo_gtasks to authenticated;
grant all on public.todo_gtasks to service_role;

-- 노션: api 서버가 할 일을 선생님 노션 데이터베이스로 보내요(화면·조교는 이 표를 못 봐요)
create schema if not exists ops;
create table if not exists ops.todo_notion (
 todo_id uuid primary key,
 page_id text not null,
 synced_at timestamptz not null default now()
);
create table if not exists ops.notion_state (
 key text primary key,
 value text not null,
 updated_at timestamptz not null default now()
);
revoke all on ops.todo_notion, ops.notion_state from public, anon, authenticated;
