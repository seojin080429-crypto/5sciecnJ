-- 036 클리닉 '담당' 고르기: 직원이면 누구나 켜진 조교·선생님 이름을 볼 수 있게 (번호 등 다른 정보는 안 줘요)
-- profiles는 본인·관리자만 읽을 수 있어서 조교 화면에서는 다른 조교 이름 목록을 못 받았어요.
create or replace function public.clinic_staff_choices(cid text default null)
returns table (name text, role text, on_class boolean)
language sql stable security definer set search_path = '' as $$
  select p.name, p.role,
    coalesce(cid is not null and exists (select 1 from public.class_staff cs where cs.class_id = cid and cs.user_id = p.id), false)
  from public.profiles p
  where public.is_staff() and p.active and p.role in ('admin', 'ta') and coalesce(btrim(p.name), '') <> ''
  order by 3 desc, case p.role when 'ta' then 0 else 1 end, p.name;
$$;
revoke all on function public.clinic_staff_choices(text) from public, anon;
grant execute on function public.clinic_staff_choices(text) to authenticated;
