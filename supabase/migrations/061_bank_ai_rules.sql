-- 061 AI에게 피드백하기(정서진 요청 2026-12-12): 사람이 AI의 잘못된 검수 지적·판단을 '틀린 지적'으로 알려 주면
-- 그 내용을 규칙으로 쌓아 다음 타이핑·검수 지시에 넣어요. 모든 PC가 같이 써요.
-- 직원(관리자·조교)은 보고 쓰기, 지우기·끄기는 관리자나 쓴 사람.
create table if not exists public.bank_ai_rules (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 created_by uuid default auth.uid() references public.profiles(id) on delete set null,
 created_name text not null default '' check (length(created_name) <= 80),
 scope text not null default 'review' check (scope in ('review','typing','all')),
 rule text not null check (length(btrim(rule)) between 2 and 600),
 example jsonb not null default '{}'::jsonb check (jsonb_typeof(example) = 'object' and pg_column_size(example) <= 20000),
 question_id uuid references public.bank_questions(id) on delete set null,
 active boolean not null default true
);
create index if not exists bank_ai_rules_active on public.bank_ai_rules(active, created_at);

create or replace function public.bank_ai_rules_fill()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.created_by := auth.uid(); end if;
    new.created_name := coalesce((select p.name from public.profiles p where p.id = new.created_by), '');
    new.created_at := now();
  else
    new.created_by := old.created_by; new.created_name := old.created_name; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists bank_ai_rules_fill on public.bank_ai_rules;
create trigger bank_ai_rules_fill before insert or update on public.bank_ai_rules
 for each row execute function public.bank_ai_rules_fill();

alter table public.bank_ai_rules enable row level security;
drop policy if exists bank_ai_rules_read on public.bank_ai_rules;
create policy bank_ai_rules_read on public.bank_ai_rules for select to authenticated using (public.is_staff());
drop policy if exists bank_ai_rules_insert on public.bank_ai_rules;
create policy bank_ai_rules_insert on public.bank_ai_rules for insert to authenticated with check (public.is_staff());
drop policy if exists bank_ai_rules_update on public.bank_ai_rules;
create policy bank_ai_rules_update on public.bank_ai_rules for update to authenticated
 using (public.is_admin() or created_by = auth.uid()) with check (public.is_admin() or created_by = auth.uid());
drop policy if exists bank_ai_rules_delete on public.bank_ai_rules;
create policy bank_ai_rules_delete on public.bank_ai_rules for delete to authenticated using (public.is_admin() or created_by = auth.uid());

revoke all on public.bank_ai_rules from public, anon;
grant select, insert, update, delete on public.bank_ai_rules to authenticated;
grant all on public.bank_ai_rules to service_role;
revoke all on function public.bank_ai_rules_fill() from public, anon;
