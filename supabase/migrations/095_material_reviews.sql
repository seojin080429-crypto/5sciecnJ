-- 쌤 확인 표시 (정서진 2026-12-27 "앞으로는 쌤한테 직접 파일들을 보내지말고 여기다가 파일을 업로드하고,
--   쌤이 확인해주셔야하는 파일들에는 표시를 하는게 어때", 시안 "2번" = 수업 PPT 화면 맨 위에 모으기)
-- material_reviews: 자료실 자료 하나 = 많아야 한 줄. 줄이 없으면 '표시 안 함'이에요.
--   need  = 쌤 확인 필요 / again = 다시 확인 필요(확인·고칠 점 뒤에 파일이 새 판으로 바뀌었거나 다시 부탁함)
--   fix   = 쌤이 고칠 점을 남김 / ok = 쌤이 확인함
-- 표시를 붙이고 떼는 것은 관리자, 확인·고칠 점은 쌤 계정(materials_teacher 한 명)만. 조교에게는 표시도 고칠 점도 안 보여요.
-- 문자·알림은 아무것도 보내지 않아요. 다시 돌려도 안전해요.
insert into public.materials_teacher (singleton, user_id)
select true, p.id from public.profiles p
where p.name = '오준석' and p.role = 'admin' and p.active
  and (select count(*) from public.profiles where name = '오준석' and role = 'admin' and active) = 1
on conflict (singleton) do nothing;

create or replace function public.is_lead_teacher()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() and exists (select 1 from public.materials_teacher where user_id = auth.uid())
$$;
revoke all on function public.is_lead_teacher() from public, anon;
grant execute on function public.is_lead_teacher() to authenticated, service_role;

create table if not exists public.material_reviews (
 material_id uuid primary key references public.materials(id) on delete cascade,
 state text not null default 'need' check (state in ('need', 'again', 'fix', 'ok')),
 ask text check (char_length(ask) <= 300),       -- 부탁할 때 적은 '보실 곳'
 note text check (char_length(note) <= 2000),    -- 쌤이 마지막으로 남긴 고칠 점(다시 확인 필요일 때도 남겨 둬요)
 asked_by uuid references public.profiles(id) on delete set null,
 asked_at timestamptz not null default now(),
 answered_at timestamptz
);
create table if not exists public.material_review_log (
 id bigint generated always as identity primary key,
 material_id uuid references public.materials(id) on delete set null,
 title text not null,
 kind text not null check (kind in ('ask', 'clear', 'ok', 'fix', 'undo', 'changed')),
 body text,
 by_name text,
 created_at timestamptz not null default now()
);
create index if not exists material_review_log_at_idx on public.material_review_log (created_at);

alter table public.material_reviews enable row level security;
alter table public.material_review_log enable row level security;
revoke all on public.material_reviews, public.material_review_log from public, anon, authenticated;
grant select on public.material_reviews, public.material_review_log to authenticated;
grant all on public.material_reviews, public.material_review_log to service_role;
drop policy if exists material_reviews_select on public.material_reviews;
create policy material_reviews_select on public.material_reviews for select to authenticated using (public.is_admin());
drop policy if exists material_review_log_select on public.material_review_log;
create policy material_review_log_select on public.material_review_log for select to authenticated using (public.is_admin());

-- 표시 붙이기(여러 개 한 번에). 이미 '쌤 확인 필요'면 '보실 곳'만 바꾸고, 답이 있던 것은 '다시 확인 필요'로.
create or replace function public.review_ask(p_ids uuid[], p_ask text default null)
returns int language plpgsql security definer set search_path = '' as $$
declare n int; a text := nullif(btrim(p_ask), '');
begin
  if not public.is_admin() then raise exception '관리자만 표시할 수 있어요' using errcode = '42501'; end if;
  if cardinality(p_ids) > 200 then raise exception '한 번에 200개까지만 표시할 수 있어요'; end if;
  with m as (select id, title from public.materials where id = any (p_ids)),
  r as (insert into public.material_reviews as x (material_id, ask, asked_by) select id, a, auth.uid() from m
    on conflict (material_id) do update set state = case when x.state = 'need' then 'need' else 'again' end,
      ask = excluded.ask, asked_by = excluded.asked_by, asked_at = now() returning material_id)
  insert into public.material_review_log (material_id, title, kind, body, by_name)
    select m.id, m.title, 'ask', a, (select name from public.profiles where id = auth.uid()) from m join r on r.material_id = m.id;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.review_clear(p_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception '관리자만 표시를 뗄 수 있어요' using errcode = '42501'; end if;
  delete from public.material_reviews where material_id = p_id;
  if not found then return false; end if;
  insert into public.material_review_log (material_id, title, kind, by_name)
    select id, title, 'clear', (select name from public.profiles where id = auth.uid()) from public.materials where id = p_id;
  return true;
end $$;

-- 쌤의 답. p_url = 쌤 화면에 보이던 파일 주소. 그사이 새 판으로 바뀌었으면 답을 받지 않아요(안 보신 판이 확인되는 것을 막아요).
create or replace function public.review_answer(p_id uuid, p_url text, p_state text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare t text; u text; c text := nullif(btrim(p_note), '');
begin
  if not public.is_lead_teacher() then raise exception '선생님 계정에서만 확인할 수 있어요' using errcode = '42501'; end if;
  if p_state is null or p_state not in ('ok', 'fix', 'need') then raise exception '알 수 없는 답이에요'; end if;
  if p_state = 'fix' and c is null then raise exception '고칠 점을 적어 주세요'; end if;
  select title, url into t, u from public.materials where id = p_id for update;
  if t is null then raise exception '자료를 찾지 못했어요'; end if;
  if u is distinct from p_url then raise exception '그사이 새 판으로 바뀌었어요. 다시 열어 봐 주세요'; end if;
  update public.material_reviews set state = p_state, note = case when p_state = 'fix' then c end,
    answered_at = case when p_state = 'need' then null else now() end where material_id = p_id;
  if not found then raise exception '확인 표시가 없는 자료예요'; end if;
  insert into public.material_review_log (material_id, title, kind, body, by_name)
    values (p_id, t, case p_state when 'need' then 'undo' else p_state end, case when p_state = 'fix' then c end, (select name from public.profiles where id = auth.uid()));
  return p_state;
end $$;
revoke all on function public.review_ask(uuid[], text), public.review_clear(uuid), public.review_answer(uuid, text, text, text) from public, anon;
grant execute on function public.review_ask(uuid[], text), public.review_clear(uuid), public.review_answer(uuid, text, text, text) to authenticated, service_role;

-- 답이 있던 자료의 파일 주소가 바뀌면(= 새 판) 다시 확인 필요로. 아직 안 보신 것은 그대로 '쌤 확인 필요'.
create or replace function public.material_reviews_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.material_reviews set state = 'again' where material_id = new.id and state in ('ok', 'fix');
  if found then insert into public.material_review_log (material_id, title, kind) values (new.id, new.title, 'changed'); end if;
  return null;
end $$;
revoke all on function public.material_reviews_changed() from public, anon, authenticated;
drop trigger if exists material_reviews_changed on public.materials;
create trigger material_reviews_changed after update of url on public.materials for each row
  when (old.url is distinct from new.url) execute function public.material_reviews_changed();

do $$ begin raise notice '쌤 확인 표시: 쌤 계정 % · 표시 %개', case when exists (select 1 from public.materials_teacher t join public.profiles p on p.id = t.user_id where p.active and p.role = 'admin') then '있음' else '없음(확인을 누를 계정이 없어요)' end, (select count(*) from public.material_reviews); end $$;
