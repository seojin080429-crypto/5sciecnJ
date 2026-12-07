-- 오준석T 운영실 · 노션으로 기록 보내기 + 자동 올리기
-- Supabase SQL Editor에 이 파일 내용을 통째로 붙여 넣고 Run. 여러 번 실행해도 괜찮아요.
-- (notion-sync 함수 코드(index.ts)는 여기가 아니라 Edge Functions 화면에 넣어요)
-- 노션 토큰이 들어 있어서 브라우저(로그인한 사람)에게는 아무 권한도 주지 않아요.
-- notion-sync Edge Function(service_role)만 읽고 써요.

-- ============ 1. 설정 · 보낸 줄 기록 · 대기열 ============
create table if not exists public.notion_config (
  id             int primary key default 1 check (id = 1),
  token          text,
  parent_page_id text,
  page_title     text,
  page_url       text,
  databases      jsonb not null default '{}'::jsonb,   -- { "출결": { "id": "...", "url": "..." }, ... }
  updated_at     timestamptz not null default now()
);
alter table public.notion_config add column if not exists auto        boolean not null default false;
alter table public.notion_config add column if not exists cron_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
alter table public.notion_config add column if not exists sync_lock   timestamptz;
alter table public.notion_config add column if not exists last_sync   timestamptz;
alter table public.notion_config add column if not exists last_result jsonb;
insert into public.notion_config (id) values (1) on conflict (id) do nothing;

-- 이미 보낸 줄 → 노션 페이지 (다시 보내면 새로 만들지 않고 고쳐요)
create table if not exists public.notion_sync_map (
  sheet   text not null,
  key     text not null,
  page_id text not null,
  primary key (sheet, key)
);

-- 자동 올리기 대기열: 기록이 저장·삭제되면 여기에 쌓이고, 5분마다 노션에 반영돼요
create table if not exists public.notion_queue (
  id      bigserial primary key,
  sheet   text not null,
  key     text not null,
  deleted boolean not null default false,
  tries   int not null default 0,
  at      timestamptz not null default now(),
  unique (sheet, key)
);

alter table public.notion_config   enable row level security;
alter table public.notion_sync_map enable row level security;
alter table public.notion_queue    enable row level security;
-- 정책 없음 = anon·authenticated는 못 봐요
revoke all on public.notion_config, public.notion_sync_map, public.notion_queue from anon, authenticated;
grant all on public.notion_config, public.notion_sync_map, public.notion_queue to service_role;
grant usage, select on sequence public.notion_queue_id_seq to service_role;

-- ============ 2. 기록이 바뀌면 대기열에 넣기 ============
create or replace function public.notion_key(tbl text, j jsonb) returns text language sql immutable as $$
  select case tbl
    when 'attendance'         then (j->>'class_id') || '|' || (j->>'student_id') || '|' || (j->>'day')
    when 'results'            then (j->>'round_id') || '|' || (j->>'student_id')
    when 'homework_records'   then (j->>'class_id') || '|' || (j->>'student_id') || '|' || (j->>'day') || '|' || (j->>'title')
    when 'school_exam_scores' then (j->>'id')
    when 'clinic_bookings'    then (j->>'session_id') || '|' || (j->>'student_id')
    when 'message_log'        then (j->>'id')
  end $$;

create or replace function public.notion_enqueue() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  s text := case TG_TABLE_NAME
    when 'attendance' then '출결' when 'results' then '성적' when 'homework_records' then '숙제 이행 기록'
    when 'school_exam_scores' then '내신 성적' when 'clinic_bookings' then '클리닉' when 'message_log' then '문자 발송 기록' end;
  k_old text; k_new text;
begin
  if not exists (select 1 from notion_config where id = 1 and auto and token is not null) then return null; end if;
  if TG_OP <> 'INSERT' then k_old := notion_key(TG_TABLE_NAME, to_jsonb(OLD)); end if;
  if TG_OP <> 'DELETE' then k_new := notion_key(TG_TABLE_NAME, to_jsonb(NEW)); end if;
  if k_old is not null and k_old is distinct from k_new then
    insert into notion_queue (sheet, key, deleted) values (s, k_old, true)
      on conflict (sheet, key) do update set deleted = true, tries = 0, at = now();
  end if;
  if k_new is not null then
    insert into notion_queue (sheet, key, deleted) values (s, k_new, false)
      on conflict (sheet, key) do update set deleted = false, tries = 0, at = now();
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['attendance','results','homework_records','school_exam_scores','clinic_bookings','message_log'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists notion_enqueue on public.%I', t);
      execute format('create trigger notion_enqueue after insert or update or delete on public.%I for each row execute function public.notion_enqueue()', t);
    end if;
  end loop;
end $$;

-- 자동 올리기를 켤 때 '지금까지 기록도 함께' 고르면 전부 대기열에 넣어요 (함수만 불러요)
create or replace function public.notion_enqueue_all() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; m int; t text; s text;
begin
  foreach t in array array['attendance','results','homework_records','school_exam_scores','clinic_bookings','message_log'] loop
    continue when to_regclass('public.' || t) is null;
    s := case t when 'attendance' then '출결' when 'results' then '성적' when 'homework_records' then '숙제 이행 기록'
      when 'school_exam_scores' then '내신 성적' when 'clinic_bookings' then '클리닉' else '문자 발송 기록' end;
    execute format($q$insert into notion_queue (sheet, key) select %L, notion_key(%L, to_jsonb(x)) from public.%I x
      on conflict (sheet, key) do update set deleted = false, tries = 0, at = now()$q$, s, t, t);
    get diagnostics m = row_count; n := n + m;
  end loop;
  return n;
end $$;
revoke all on function public.notion_enqueue_all() from public, anon, authenticated;
grant execute on function public.notion_enqueue_all() to service_role;

-- ============ 3. 5분마다 notion-sync 함수 부르기 (pg_cron + pg_net) ============
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('notion-auto-sync') where exists (select 1 from cron.job where jobname = 'notion-auto-sync');
select cron.schedule('notion-auto-sync', '*/5 * * * *', $job$
  select net.http_post(
    url     := 'https://yiwyuswjgfwygwfsqiqo.supabase.co/functions/v1/notion-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', c.cron_secret),
    body    := '{"action":"auto"}'::jsonb,
    timeout_milliseconds := 120000)
  from public.notion_config c
  where c.id = 1 and c.auto and c.token is not null and exists (select 1 from public.notion_queue)
$job$);
