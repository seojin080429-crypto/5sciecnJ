-- 071: 오답노트 = ① 원본 풀어보기(틀린 시험 문제 원본 + 뒤에 해설) ② 관련 문제 더 풀어보기 (2026-12-15 정서진)
--  "오답노트를 들어가면 틀린 문제들이 원본 풀어보기가 있게, 뒤에는 틀린 문제들의 해설, 관련 문제 더 풀어보기 탭"
--  - 틀린 원본(why = 'wrong')은 그 학생이 이미 받아서 푼 그 회차 시험지(tests.bank_items)의 문제일 때만 돌려줘요.
--    그래서 사설 원본이어도 그 시험을 본 학생 본인에게만 다시 보여요. 관련 문제(변형·비슷한·심화)는 전처럼 자체·변형·확인 끝만.
--  - 해설 그림(sol_img)도 같이 돌려줘요.
create or replace function public.bank_note_q_ok(n public.bank_notes, it jsonb, q public.bank_questions)
returns boolean language sql stable security definer set search_path = '' as $$
  select q.img is not null and (
    (q.category in ('own', 'variant') and q.status = 'done')
    or (it->>'why' = 'wrong' and exists (
          select 1 from public.rounds r join public.tests t on t.id = r.test_id
           where r.id = n.round_id and jsonb_typeof(t.bank_items) = 'array' and t.bank_items ? q.id::text)));
$$;
revoke all on function public.bank_note_q_ok(public.bank_notes, jsonb, public.bank_questions) from public, anon;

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
          'sol_img', q.sol_img, 'sol_w_mm', q.sol_w_mm,
          'kind', q.kind, 'choices', coalesce(jsonb_array_length(case when jsonb_typeof(q.typed->'choices') = 'array' then q.typed->'choices' end), 0),
          'answer', q.answer, 'explain', coalesce(q.typed->>'explain', ''), 'units', q.units, 'subject', q.subject)
        order by it.ord)
      from jsonb_array_elements(n.items) with ordinality as it(value, ord)
      join public.bank_questions q on q.id = (it.value->>'q')::uuid
      where public.bank_note_q_ok(n, it.value, q)
    ), '[]'::jsonb)
  ) into out;
  return out;
end $$;
revoke all on function public.get_bank_note(uuid) from public;
grant execute on function public.get_bank_note(uuid) to anon, authenticated;

create or replace function public.check_bank_note(t uuid, i int, a text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n public.bank_notes; q public.bank_questions; ok boolean; prev jsonb;
begin
  if a is null or length(a) > 40 or i is null or i < 0 then return null; end if;
  select * into n from public.bank_notes where token = t;
  if not found or i >= jsonb_array_length(n.items) then return null; end if;
  select * into q from public.bank_questions where id = (n.items->i->>'q')::uuid;
  if not found or not public.bank_note_q_ok(n, n.items->i, q) then return null; end if;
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
