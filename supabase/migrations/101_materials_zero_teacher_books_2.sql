-- 101 쌤이 12-28에 주신 교사용 3권 더 (통합과학1, 화학 반응의 세계 워크북, 물질과 에너지 워크북). 정서진 "ㅇㅇ"(관리자만 보이게 올리기)
-- 100과 같은 방식: 사본은 정서진 Drive 'DB 파일/수업 자료/<과목>'에 비공개로 두고 링크만, 관리자만 보기(098).
-- 짝이 되는 학생용과 묶어요(학생용에 묶음이 없으면 새 묶음). 이미 있으면 건너뛰어요.
create temp table _bulk(fid text, title text, file_name text, file_size bigint, subject text, pair_fid text) on commit drop;
insert into _bulk values
('1V03nOpumkjhBW1VEoalK3LNWHVwV5AWb', 'ZERO 통합과학1 교사용 (2026-12-28 받은 파일)', 'ZERO_통합과학1_교사용.pdf', 120667447, '통합과학1', '1lzEwEomk4pGTjFIQ1G4nFwNbVsAkQhIe'),
('1czpqbmg6ie_i7SvgykGdrCkpgDaPVjIN', 'ZERO 화학 반응의 세계 워크북 교사용 (2026-12-28 받은 파일)', 'ZERO_화학_반응의_세계_워크북_교사용.pdf', 37104513, '화학 반응의 세계', '1rLO3gXIiDKZyUdT-l-tj4KupDoDOoFC7'),
('1YmlK8cJ-PteiAUpYUv8Q4UInq3nw-0U_', 'ZERO 물질과 에너지 워크북 교사용 (2026-12-28 받은 파일)', 'ZERO_물질과_에너지_워크북_교사용.pdf', 37842048, '물질과 에너지', '1cMfDAe94NEGpcnQR7QtlBpV7gSYcXKl_');

update public.materials m set bundle_id = gen_random_uuid()
from _bulk b where m.url like '%' || b.pair_fid || '%' and m.bundle_id is null
  and not exists (select 1 from public.materials x where x.url like '%' || b.fid || '%');

insert into public.materials (title, category, class_id, url, note, subject, unit, units, unit_order, week, file_name, file_size, mime_type, bundle_id, admin_only, created_by)
select b.title, '수업 자료', null, 'https://drive.google.com/file/d/' || b.fid || '/view', '쌤이 주신 교사용 교재 (2026-12-28)', b.subject, '단원 없음', '{}'::text[], 999, null,
       b.file_name, b.file_size, 'application/pdf',
       (select m.bundle_id from public.materials m where m.url like '%' || b.pair_fid || '%' limit 1), true,
       (select p.id from public.profiles p where p.name = '정서진' and p.role = 'admin' and p.active limit 1)
from _bulk b
where not exists (select 1 from public.materials m where m.url like '%' || b.fid || '%');

do $$ declare n int; g int; a int; t int; begin
  select count(*), count(m.bundle_id), count(*) filter (where m.admin_only) into n, g, a from public.materials m join _bulk b on m.url like '%' || b.fid || '%';
  select count(*) into t from public.materials where admin_only;
  raise notice '101: 자료실에 있는 교사용 % / 3권 · 관리자만 % · 학생용과 묶음 % · 관리자만 보기 전체 %개', n, a, g, t;
end $$;
