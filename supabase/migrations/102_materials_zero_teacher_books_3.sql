-- 102 쌤이 12-28에 주신 워크북 교사용 3권 (통합과학1, 화학, 지구과학). 정서진 "워크북 세 권도 올려"
-- 100과 같은 방식: 사본은 정서진 Drive 'DB 파일/수업 자료/<과목>'에 비공개로 두고 링크만, 관리자만 보기(098).
-- 짝이 되는 학생용과 묶어요(학생용에 묶음이 없으면 새 묶음). 이미 있으면 건너뛰어요.
create temp table _bulk(fid text, title text, file_name text, file_size bigint, subject text, pair_fid text) on commit drop;
insert into _bulk values
('1CD9LpLMMSP1LsRBcyd0d-DMa1e4dhZd2', 'ZERO 통합과학1 워크북 교사용 (2026-12-28 받은 파일)', 'ZERO_통합과학1_워크북_교사용.pdf', 41165742, '통합과학1', '1TncY6JAE1-OunYAH8wANHbIP7gNn4XIa'),
('1ZiwAvfCJJa9XqIBSqRVdSywNcyJuNYc1', 'ZERO 화학 워크북 교사용 (2026-12-28 받은 파일)', 'ZERO_화학_워크북_교사용.pdf', 41294232, '화학', '1hlw7KEsMc-L5GHDmgXB1C5DE7vNFuPZc'),
('1YW35wc_xpc0OKZZ1SXaDtC7ULamEJg9g', 'ZERO 지구과학 워크북 교사용 (2026-12-28 받은 파일)', 'ZERO_지구과학_워크북_교사용.pdf', 46224747, '지구과학', '1_K0lG2wDBMbinyVN9hMw_r3hjDEvuOrm');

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
  raise notice '102: 자료실에 있는 교사용 % / 3권 · 관리자만 % · 학생용과 묶음 % · 관리자만 보기 전체 %개', n, a, g, t;
end $$;
