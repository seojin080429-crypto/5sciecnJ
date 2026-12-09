-- 033 메모장: 위쪽 막대 오른쪽 메모 버튼. 로그인한 사람마다 자기 메모만 (관리자도 남의 메모는 못 봐요)
create table if not exists public.staff_memos (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 body text not null default '' check(length(body)<=20000),
 pinned boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists staff_memos_owner_updated on public.staff_memos(owner,updated_at desc);
alter table public.staff_memos enable row level security;
drop policy if exists staff_memos_own on public.staff_memos;
create policy staff_memos_own on public.staff_memos for all to authenticated
 using (owner = auth.uid()) with check (owner = auth.uid());
revoke all on public.staff_memos from public,anon;
grant select,insert,update,delete on public.staff_memos to authenticated;
grant all on public.staff_memos to service_role;
