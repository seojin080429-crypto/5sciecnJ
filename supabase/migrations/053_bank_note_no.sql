-- 053: 오답노트 링크(?n=)에 '시험 몇 번 문제에서 나온 문제인지' 같이 보내기 (2026-12-12, 오답노트 흐름 점검)
-- 문제은행 프로그램이 bank_notes.items 에 no(시험 문항 번호)를 넣어요. 예전 노트는 no 가 없어서 화면에 안 나와요.
-- 나머지는 048 과 같아요: 사설 원본·확인 전 문제는 빼고, 로그인 없이 그 토큰의 노트만 읽어요.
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
          'code', q.code, 'why', it.value->>'why', 'no', it.value->'no', 'img', q.img, 'w_mm', q.w_mm, 'h_mm', q.h_mm,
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
