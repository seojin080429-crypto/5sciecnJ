-- 085 쌤이 공유 폴더 'ZERO. 교재'에 새로 올린 ZERO 교재 PDF 4개를 자료실에 등록 (12-19, 정서진 "zero교재가 없는게 있는데")
-- 072·076 과 같은 방식: 쌤 Drive 파일 링크만 넣어요(파일은 옮기거나 복사하지 않음). 이미 있으면 건너뛰어요.
create temp table _bulk(fid text, title text, file_name text, file_size bigint, mime_type text, category text, subject text) on commit drop;
insert into _bulk values
('1lzEwEomk4pGTjFIQ1G4nFwNbVsAkQhIe', '[★] ZERO. 통합과학1 정규 교재 _ 최종본 324p', '[★] ZERO. 통합과학1 정규 교재 _ 최종본 324p.pdf', 88912616, 'application/pdf', '수업 자료', '통합과학1'),
('1TncY6JAE1-OunYAH8wANHbIP7gNn4XIa', '[★] 통합과학1_ZERO_워크북_347제', '[★] 통합과학1_ZERO_워크북_347제.pdf', 12995338, 'application/pdf', '수업 자료', '통합과학1'),
('1cMfDAe94NEGpcnQR7QtlBpV7gSYcXKl_', 'ZERO_물질과에너지_워크북_200제_내지_88쪽', 'ZERO_물질과에너지_워크북_200제_내지_88쪽.pdf', 1927832, 'application/pdf', '수업 자료', '물질과 에너지'),
('1_K0lG2wDBMbinyVN9hMw_r3hjDEvuOrm', '[★] ZERO 일반선택 지구과학 워크북 376제 최종본 166쪽', '[★] ZERO 일반선택 지구과학 워크북 376제 최종본 166쪽.pdf', 16567066, 'application/pdf', '수업 자료', '지구과학');

insert into public.materials (title, category, class_id, url, note, subject, unit, units, unit_order, week, file_name, file_size, mime_type, bundle_id, created_by)
select b.title, b.category, null, 'https://drive.google.com/file/d/' || b.fid || '/view', 'Drive 공유 폴더에서 등록 (ZERO 교재)', b.subject, '단원 없음', '{}'::text[], 999, null,
       b.file_name, b.file_size, b.mime_type, null,
       (select p.id from public.profiles p where p.name = '정서진' and p.role = 'admin' and p.active limit 1)
from _bulk b
where not exists (select 1 from public.materials m where m.url like '%' || b.fid || '%');

do $$ declare n int; begin
  select count(*) into n from public.materials m join _bulk b on m.url like '%' || b.fid || '%';
  raise notice '085: 자료실에 있는 ZERO 교재 새 파일 % / 4개', n;
end $$;
