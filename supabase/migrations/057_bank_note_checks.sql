-- 057: 오답노트 체크·성적표 연결 (2026-12-12 정서진 "체크가능하게 해줘", "성적표링크에서 오답노트로 넘어가는 버튼 좋다")
--  1) 학생이 오답노트(?n=) 문제마다 답을 골라 채점해 봐요. 결과는 bank_notes.checks 에 남고 직원이 문제은행에서 봐요.
--     checks = { "<items 순서 번호(0부터)>": { "a": 고른 답, "ok": 맞음, "tries": 시도 수, "at": 시각 } }
--  2) 성적표(?r=결과 토큰)에서 같은 학생·회차의 오답노트 링크를 찾아요 (get_report_note).
--  사설 원본·확인 전 문제는 048·053 과 같이 밖으로 안 나가요. anon 은 토큰으로만 읽고 쓰고, 표에는 직접 못 닿아요.
alter table public.bank_notes add column if not exists checks jsonb not null default '{}'::jsonb;
alter table public.bank_notes drop constraint if exists bank_notes_checks_obj;
alter table public.bank_notes add constraint bank_notes_checks_obj check (jsonb_typeof(checks) = 'object');

-- 답 비교용: 공백 없애고 ①~⑨ → 1~9
create or replace function public.bank_ans_norm(a text)
returns text language sql immutable set search_path = '' as $$
  select translate(regexp_replace(lower(coalesce(a, '')), '\s', '', 'g'), '①②③④⑤⑥⑦⑧⑨', '123456789');
$$;
revoke all on function public.bank_ans_norm(text) from public, anon;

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
    'checks', n.checks,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
          'i', it.ord - 1, 'code', q.code, 'why', it.value->>'why', 'no', it.value->'no', 'img', q.img, 'w_mm', q.w_mm, 'h_mm', q.h_mm,
          'kind', q.kind, 'choices', coalesce(jsonb_array_length(case when jsonb_typeof(q.typed->'choices') = 'array' then q.typed->'choices' end), 0),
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

-- 학생이 고른 답 채점·기록. 돌려주는 값: { ok, answer }
create or replace function public.check_bank_note(t uuid, i int, a text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n public.bank_notes; q public.bank_questions; ok boolean; prev jsonb;
begin
  if a is null or length(a) > 40 or i is null or i < 0 then return null; end if;
  select * into n from public.bank_notes where token = t;
  if not found or i >= jsonb_array_length(n.items) then return null; end if;
  select * into q from public.bank_questions
   where id = (n.items->i->>'q')::uuid and category in ('own', 'variant') and status = 'done';
  if not found then return null; end if;
  ok := public.bank_ans_norm(a) <> '' and (
    exists (select 1 from unnest(string_to_array(q.answer, '|')) k where public.bank_ans_norm(k) = public.bank_ans_norm(a))
    or (select string_agg(x, ',' order by x) from unnest(string_to_array(public.bank_ans_norm(a), ',')) x)
       = (select string_agg(x, ',' order by x) from unnest(string_to_array(public.bank_ans_norm(q.answer), ',')) x));
  prev := n.checks->(i::text);
  update public.bank_notes set checks = checks || jsonb_build_object(i::text, jsonb_build_object(
      'a', a, 'ok', ok, 'tries', coalesce((prev->>'tries')::int, 0) + 1, 'first_ok', coalesce((prev->>'first_ok')::boolean, ok), 'at', now()))
   where id = n.id;
  return jsonb_build_object('ok', ok, 'answer', q.answer);
end $$;
revoke all on function public.check_bank_note(uuid, int, text) from public;
grant execute on function public.check_bank_note(uuid, int, text) to anon, authenticated;

-- 성적표 토큰 → 같은 학생·회차 오답노트 토큰 (없으면 null)
create or replace function public.get_report_note(t uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select b.token from public.results r
    join public.bank_notes b on b.student_id = r.student_id and b.round_id = r.round_id
   where r.report_token = t
   order by b.created_at desc limit 1;
$$;
revoke all on function public.get_report_note(uuid) from public;
grant execute on function public.get_report_note(uuid) to anon, authenticated;

-- 오답노트 다시 만들기는 지우고 새로 넣지 않고 같은 줄을 고쳐요(링크 토큰 유지, 중간에 실패해도 노트가 안 사라지게)
drop policy if exists bank_notes_update on public.bank_notes;
create policy bank_notes_update on public.bank_notes for update to authenticated
  using (public.is_staff() and public.can_see_student(student_id)) with check (public.is_staff() and public.can_see_student(student_id));
grant update (title, items, checks) on public.bank_notes to authenticated;
