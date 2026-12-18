-- 078: 오답노트 개편 (2026-12-18 정서진)
--  "애들이 시험을 틀리면은 오답노트에다가 틀린 문제 원본들이 싹 담겨 있고 거기다가 그 틀린 문제 변형들이 그대로 담겨 있고
--   마지막에 학습 가이드를 추가로 담는 걸 원하거든"
--  1) 다시 만들기·다시 저장해도 학생이 푼 기록(checks)을 지우지 않아요. items 가 바뀌면 같은 문제(q)의 기록을
--     새 순서 번호로 옮기고, 빠진 문제의 기록만 없어져요. 예전 문제은행 앱이 checks: {} 를 보내도 서버가 지켜요.
--  2) 학습 가이드: 단원(중단원)마다 개념 요약 · 교재 쪽 · 자주 하는 실수. 직원이 문제은행 '학습 가이드'에서 써요(AI 안 씀).
--     학생 링크(get_bank_note)는 틀린 원본 문제의 단원만 골라 마지막에 보여 줘요. 단원이 없는 틀린 문제는 번호만 따로 돌려줘요.
--  3) 유사 문제 태그: 046 의 bank_questions.tags 를 그대로 써요. '개념:…', '유형:…' 꼴 (문제은행_등록준비/태그기준.md).
--  파일 번호: 077 은 claude/bank-files-drive 브랜치(아직 안 합침)가 써서 078 로 해요. migrate.mjs 는 파일 이름으로 기록해서 겹쳐도 괜찮아요.

-- 1) 푼 기록 옮기기 -----------------------------------------------------------------------------
create or replace function public.bank_note_remap_checks(old_items jsonb, new_items jsonb, old_checks jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg((n.ord - 1)::text, old_checks -> ((o.ord - 1)::text)), '{}'::jsonb)
    from jsonb_array_elements(case when jsonb_typeof(new_items) = 'array' then new_items else '[]'::jsonb end) with ordinality as n(v, ord)
    cross join lateral (
      select x.ord from jsonb_array_elements(case when jsonb_typeof(old_items) = 'array' then old_items else '[]'::jsonb end) with ordinality as x(v, ord)
       where x.v->>'q' = n.v->>'q' order by x.ord limit 1) o
   where coalesce(old_checks, '{}'::jsonb) ? ((o.ord - 1)::text);
$$;
revoke all on function public.bank_note_remap_checks(jsonb, jsonb, jsonb) from public, anon;

create or replace function public.bank_notes_keep_checks()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- items 를 고치는 저장(다시 만들기·다시 저장)일 때만 돌아요. 학생 채점(check_bank_note)은 checks 만 고쳐서 안 돌아요.
  new.checks := public.bank_note_remap_checks(old.items, new.items, old.checks);
  return new;
end $$;
revoke all on function public.bank_notes_keep_checks() from public, anon, authenticated;
drop trigger if exists bank_notes_keep_checks on public.bank_notes;
create trigger bank_notes_keep_checks before update of items on public.bank_notes
  for each row execute function public.bank_notes_keep_checks();

-- 2) 학습 가이드 ---------------------------------------------------------------------------------
create table if not exists public.bank_unit_guides (
  subject    text not null,
  unit       text not null,
  summary    text not null default '' check (char_length(summary) <= 4000),
  pages      text not null default '' check (char_length(pages) <= 200),
  mistakes   text not null default '' check (char_length(mistakes) <= 4000),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (subject, unit)
);
alter table public.bank_unit_guides enable row level security;
drop policy if exists bank_unit_guides_select on public.bank_unit_guides;
create policy bank_unit_guides_select on public.bank_unit_guides for select to authenticated using (public.is_staff());
drop policy if exists bank_unit_guides_write on public.bank_unit_guides;
create policy bank_unit_guides_write on public.bank_unit_guides for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
revoke all on public.bank_unit_guides from public, anon;
grant select, insert, update, delete on public.bank_unit_guides to authenticated;
grant all on public.bank_unit_guides to service_role;

-- 학생 링크: 071 그대로 + guide (틀린 원본의 단원별 가이드) + guide_nounit (단원 없는 틀린 문제 번호)
create or replace function public.get_bank_note(t uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n public.bank_notes; out jsonb;
begin
  select * into n from public.bank_notes where token = t;
  if not found then return null; end if;
  update public.bank_notes set opened_at = coalesce(opened_at, now()) where id = n.id;
  with w as (   -- 학생 링크에 실제로 보이는 틀린 원본만
    select it.value->'no' as no, it.ord, q.subject, q.units
      from jsonb_array_elements(n.items) with ordinality as it(value, ord)
      join public.bank_questions q on q.id = (it.value->>'q')::uuid
     where it.value->>'why' = 'wrong' and public.bank_note_q_ok(n, it.value, q)
  ), wu as (
    select w.subject, u.unit, min(w.ord) as first, jsonb_agg(w.no order by w.ord) as nos
      from w cross join lateral jsonb_array_elements_text(case when jsonb_typeof(w.units) = 'array' then w.units else '[]'::jsonb end) as u(unit)
     group by w.subject, u.unit
  )
  select jsonb_build_object(
    'title', n.title,
    'name', (select s.name from public.students s where s.id = n.student_id),
    'created_at', n.created_at,
    'academy', (select value - 'sms' from public.app_settings where key = 'report'),
    'checks', n.checks,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
          'i', it.ord - 1, 'code', q.code, 'why', it.value->>'why', 'no', it.value->'no', 'img', q.img, 'w_mm', q.w_mm, 'h_mm', q.h_mm,
          'sol_img', q.sol_img, 'sol_w_mm', q.sol_w_mm,
          'kind', q.kind, 'choices', coalesce(jsonb_array_length(case when jsonb_typeof(q.typed->'choices') = 'array' then q.typed->'choices' end), 0),
          'answer', q.answer, 'explain', coalesce(q.typed->>'explain', ''), 'units', q.units, 'subject', q.subject)
        order by it.ord)
      from jsonb_array_elements(n.items) with ordinality as it(value, ord)
      join public.bank_questions q on q.id = (it.value->>'q')::uuid
      where public.bank_note_q_ok(n, it.value, q)
    ), '[]'::jsonb),
    'guide', coalesce((
      select jsonb_agg(jsonb_build_object('subject', wu.subject, 'unit', wu.unit, 'nos', wu.nos,
               'summary', coalesce(g.summary, ''), 'pages', coalesce(g.pages, ''), 'mistakes', coalesce(g.mistakes, ''))
             order by wu.first, wu.unit)
        from wu left join public.bank_unit_guides g on g.subject = wu.subject and g.unit = wu.unit
    ), '[]'::jsonb),
    'guide_nounit', coalesce((
      select jsonb_agg(w.no order by w.ord) from w
       where jsonb_typeof(w.units) is distinct from 'array' or jsonb_array_length(w.units) = 0
    ), '[]'::jsonb)
  ) into out;
  return out;
end $$;
revoke all on function public.get_bank_note(uuid) from public;
grant execute on function public.get_bank_note(uuid) to anon, authenticated;
