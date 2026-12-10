-- 048 오답노트 링크 (5CIENCE 문제은행 프로그램, 정서진 2026-12-10 계획)
-- 시험(회차) 뒤 학생마다 틀린 문제의 변형·비슷한 문제를 모아 링크로 보내요.
--   - 사설 원본(category = 'private')은 절대 밖으로 나가지 않아요: get_bank_note 가 own·variant 이고 확인 끝(done)인 문제만 돌려줘요.
--   - 링크 = 리포트 서버 주소 ?n=<token>. 로그인 없이 그 토큰의 노트만 읽어요.
--   items: [{q: 문제 id, why: wrong|variant|similar|hot, of: 기준이 된 시험 문제 id}]

create table if not exists public.bank_notes (
  id          uuid primary key default gen_random_uuid(),
  token       uuid not null unique default gen_random_uuid(),
  student_id  uuid not null references public.students(id) on delete cascade,
  round_id    uuid references public.rounds(id) on delete set null,
  title       text not null default '',
  items       jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  opened_at   timestamptz
);
create index if not exists bank_notes_round_idx on public.bank_notes (round_id);
create index if not exists bank_notes_student_idx on public.bank_notes (student_id, created_at desc);
alter table public.bank_notes enable row level security;
-- 직원은 볼 수 있는 학생(담당 반)의 노트만
drop policy if exists bank_notes_select on public.bank_notes;
create policy bank_notes_select on public.bank_notes for select to authenticated using (public.is_staff() and public.can_see_student(student_id));
drop policy if exists bank_notes_insert on public.bank_notes;
create policy bank_notes_insert on public.bank_notes for insert to authenticated with check (public.is_staff() and public.can_see_student(student_id));
drop policy if exists bank_notes_delete on public.bank_notes;
create policy bank_notes_delete on public.bank_notes for delete to authenticated using (public.is_staff() and public.can_see_student(student_id));
revoke all on public.bank_notes from public, anon;
grant select, insert, delete on public.bank_notes to authenticated;
grant all on public.bank_notes to service_role;

create or replace function public.get_bank_note(t uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n public.bank_notes; out jsonb;
begin
  select * into n from public.bank_notes where token = t;
  if not found then return null; end if;
  update public.bank_notes set opened_at = coalesce(opened_at, now()) where id = n.id;
  select jsonb_build_object(
    'title', n.title,
    'name', (select s.name from public.students s where s.id = n.student_id),
    'created_at', n.created_at,
    'academy', (select value - 'sms' from public.app_settings where key = 'report'),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
          'code', q.code, 'why', it.value->>'why', 'img', q.img, 'w_mm', q.w_mm, 'h_mm', q.h_mm,
          'answer', q.answer, 'explain', coalesce(q.typed->>'explain', ''), 'units', q.units, 'subject', q.subject)
        order by it.ord)
      from jsonb_array_elements(n.items) with ordinality as it(value, ord)
      join public.bank_questions q on q.id = (it.value->>'q')::uuid
      where q.category in ('own', 'variant') and q.status = 'done' and q.img is not null
    ), '[]'::jsonb)
  ) into out;
  return out;
end $$;
revoke all on function public.get_bank_note(uuid) from public;
grant execute on function public.get_bank_note(uuid) to anon, authenticated;
