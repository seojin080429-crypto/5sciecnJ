-- 문제은행 시험지(문제지) 저장 (정서진 2026-12-13: 시험지 만들기 마지막 단계 "실제로 hwp 생성 및 db에 저장")
-- 만든 시험지의 문제 목록·배점·양식·포함 항목을 저장해 두고 다시 열어 고치거나 한글 파일을 다시 만들어요.
-- 한글 파일 자체는 저장하지 않아요(문제 목록으로 언제든 다시 만들 수 있어요).
create table if not exists public.bank_papers (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_name text,
  title       text not null check (char_length(title) between 1 and 200),
  items       jsonb not null default '[]'::jsonb,   -- 문제 id 순서
  points      jsonb not null default '{}'::jsonb,   -- {문제 id: 배점}
  opts        jsonb not null default '{}'::jsonb,   -- 양식·머리 글·포함 항목
  filters     jsonb not null default '{}'::jsonb,   -- 검색 조건(다시 열 때)
  test_id     uuid,                                  -- 운영실 시험지·정답에 등록했으면 그 id
  subject     text,                                  -- 가장 많은 문제의 과목(Drive '시험지 DB/<과목>' 폴더)
  drive_file_id text,                                -- 선생님 Drive 'DB 파일/시험지 DB/<과목>/<이름>.hwpx'
  drive_synced_at timestamptz                        -- 비어 있으면 선생님 PC가 한글 파일을 만들어 올려요
);
create index if not exists bank_papers_created_idx on public.bank_papers (created_at desc);

create or replace function public.bank_papers_fill() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.created_by := auth.uid(); end if;
    new.created_name := coalesce((select p.name from public.profiles p where p.id = new.created_by), '');
    new.created_at := now();
  else
    new.created_by := old.created_by; new.created_name := old.created_name; new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists bank_papers_fill on public.bank_papers;
create trigger bank_papers_fill before insert or update on public.bank_papers for each row execute function public.bank_papers_fill();
revoke all on function public.bank_papers_fill() from public, anon, authenticated;

alter table public.bank_papers enable row level security;
drop policy if exists bank_papers_read on public.bank_papers;
create policy bank_papers_read on public.bank_papers for select to authenticated using (public.is_staff());
drop policy if exists bank_papers_insert on public.bank_papers;
create policy bank_papers_insert on public.bank_papers for insert to authenticated with check (public.is_staff());
drop policy if exists bank_papers_update on public.bank_papers;
create policy bank_papers_update on public.bank_papers for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists bank_papers_delete on public.bank_papers;
create policy bank_papers_delete on public.bank_papers for delete to authenticated using (public.is_admin() or created_by = auth.uid());
revoke all on public.bank_papers from public, anon;
grant select, insert, update, delete on public.bank_papers to authenticated;
grant all on public.bank_papers to service_role;
