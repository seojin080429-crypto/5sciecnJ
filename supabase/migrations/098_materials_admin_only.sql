-- 098 쌤 정규교재·워크북은 관리자만 보기 (정서진 2026-12-28 "쌤 정규교재와 워크북은 비공개 처리하자 / 운영자한테만 보이게 해줘")
-- materials.admin_only = true 인 줄은 조교 계정에 아예 안 내려가요(RLS). 화면 버전과 상관없이 바로 적용돼요.
-- 등록·수정·삭제 권한(materials_teacher_write, 자료실 선생님)은 그대로예요. Drive 파일의 공유 설정은 바꾸지 않아요.
alter table public.materials add column if not exists admin_only boolean not null default false;

drop policy if exists materials_select on public.materials;
create policy materials_select on public.materials for select to authenticated
using (public.is_staff() and (class_id is null or public.can_see_class(class_id)) and (not admin_only or public.is_admin()));

-- 수업 PPT 진도는 security definer 라서 RLS를 안 거쳐요. 관리자만 보기로 바꾼 자료의 주소는 조교에게 비워서 보내요(089와 나머지는 같음).
create or replace function public.lesson_progress()
returns table (subject text, code text, big text, name text, pages text, state text, upto int, slides int, updated_at timestamptz, lib text, url text)
language sql stable security definer set search_path = '' as $$
  select u.subject, u.code, u.big, u.name, u.pages, u.state, u.upto, u.slides, u.updated_at,
    case when m.id is not null then
           case when l.done_at is not null and (u.html_sha256 is null or l.html_sha256 = u.html_sha256) then 'new' else 'old' end
         when h.id is not null then 'new'      -- 앱에서 직접 등록한 경우(제목 'Zero. 과목 _ 코드. 이름')
         else 'none' end,
    case when coalesce(m.admin_only, h.admin_only, false) and not public.is_admin() then null else coalesce(m.url, h.url) end   -- 관리자만 보기 자료는 조교에게 주소를 안 줘요
  from public.lesson_units u
  left join ops.lesson_import l on l.code = u.subject || ' ' || u.code
  left join public.materials m on m.id = l.material_id
  left join lateral (
    select x.id, x.url, x.admin_only from public.materials x
    where m.id is null and x.subject = u.subject and x.title ~ ('^Zero\. .+ _ ' || u.code || '\. ')
    order by x.created_at desc limit 1) h on true
  where public.is_staff()
  order by u.subject, u.code
$$;
revoke all on function public.lesson_progress() from public, anon;
grant execute on function public.lesson_progress() to authenticated, service_role;

create temp table _hide(fid text) on commit drop;
insert into _hide values
 ('1O-APZzWIYhq6HV8b6tkxZTOxybax9AuG'),
 ('1rLO3gXIiDKZyUdT-l-tj4KupDoDOoFC7'),
 ('10ea08NhvXVy4hWpSd2q_Q6TpsIlkNLpY'),
 ('1hlw7KEsMc-L5GHDmgXB1C5DE7vNFuPZc'),
 ('1swmR1ii_skhG_ZszAYKwv4cgG5_B2znY'),
 ('1CscadQ-SaxX7ZgNnn_fJ3drMoFLEybtL'),
 ('1TYbR77X2aIa5XmfAVwNe9Ctn52lucVFM'),
 ('1s9E7E8QLEyEBQtQ23uQqASViHLHEHWZH'),
 ('1fuzbkOcaUFuuKXcLMSUJ8MtRoH8HhNLQ'),
 ('1NjcRNnk3BNzYVyeYyw0TYUSlgSkoeYTk'),
 ('1rtFRGu-U6EjoXJmUXQG45RoNQJJmkyq_'),
 ('1nJFX3wW3fVbqoiyrICUuSM1Xzt9aVbz5'),
 ('1lzEwEomk4pGTjFIQ1G4nFwNbVsAkQhIe'),
 ('1TncY6JAE1-OunYAH8wANHbIP7gNn4XIa'),
 ('1cMfDAe94NEGpcnQR7QtlBpV7gSYcXKl_'),
 ('1_K0lG2wDBMbinyVN9hMw_r3hjDEvuOrm'),
 ('1u5xqkg-_Py35VZr8f3fMMcO6jUBffY26'),
 ('1fpw7tVAIrxDM1xxJk4tlW5w8fAQLTcsG');
update public.materials m set admin_only = true
where not m.admin_only and (
  exists (select 1 from _hide h where m.url like '%' || replace(h.fid, '_', '\_') || '%')
  -- 앱에서 직접 등록한 ZERO 교재·워크북이 있으면 같이
  or (m.category = '수업 자료' and m.title ~* 'zero' and m.title ~ '(교재|워크북|교사용|개념완성편|수정본|수정내역)' and coalesce(m.mime_type, '') !~ '(presentation|html)'));

do $$ declare n int; k int; r record; begin
  select count(*) into n from public.materials where admin_only;
  select count(*) into k from _hide h where exists (select 1 from public.materials m where m.admin_only and m.url like '%' || h.fid || '%');
  raise notice '098: 관리자만 보기 %개 (목록 % / 18)', n, k;
  for r in select m.title from public.materials m where m.admin_only and not exists (select 1 from _hide h where m.url like '%' || h.fid || '%') loop
    raise notice '098: 목록 밖에서 더 가린 것: %', r.title; end loop;
  for r in select m.title from public.materials m where not m.admin_only and m.category in ('수업 자료', '기타', '숙제', '양식') and coalesce(m.mime_type, '') !~ '(presentation|html)' order by 1 loop
    raise notice '098: 조교에게 그대로 보이는 수업 자료: %', r.title; end loop;
end $$;
