-- 088 쌤 공유 폴더 'ZERO. 교재'의 한글(hwpx) 완성본 2개를 자료실에 등록 (12-24, 정서진 "한글파일만 올려")
-- 085 와 같은 방식: 쌤 Drive 파일 링크만 넣어요(파일은 옮기거나 복사하지 않음). 이미 있으면 건너뛰어요.
-- 제작중·문제 남음·고쳐야함 같은 날짜별 초안 8개는 넣지 않았어요.
create temp table _bulk(fid text, title text, file_name text, file_size bigint, mime_type text, category text, subject text) on commit drop;
insert into _bulk values
('1u5xqkg-_Py35VZr8f3fMMcO6jUBffY26', 'ZERO. 일반선택 화학 워크북 300제 (한글)', 'ZERO. 일반선택 화학 워크북 300제.hwpx', 151507847, 'application/vnd.hancom.hwpx', '수업 자료', '화학'),
('1fpw7tVAIrxDM1xxJk4tlW5w8fAQLTcsG', '[★] ZERO 화학 반응의 세계 수정본 (한글)', '[★] ZERO 화학 반응의 세계 수정본.hwpx', 25686796, 'application/vnd.hancom.hwpx', '수업 자료', '화학 반응의 세계');

insert into public.materials (title, category, class_id, url, note, subject, unit, units, unit_order, week, file_name, file_size, mime_type, bundle_id, created_by)
select b.title, b.category, null, 'https://drive.google.com/file/d/' || b.fid || '/view', 'Drive 공유 폴더에서 등록 (ZERO 교재 한글 원본)', b.subject, '단원 없음', '{}'::text[], 999, null,
       b.file_name, b.file_size, b.mime_type, null,
       (select p.id from public.profiles p where p.name = '정서진' and p.role = 'admin' and p.active limit 1)
from _bulk b
where not exists (select 1 from public.materials m where m.url like '%' || b.fid || '%');

do $$ declare n int; begin
  select count(*) into n from public.materials m join _bulk b on m.url like '%' || b.fid || '%';
  raise notice '088: 자료실에 있는 ZERO 한글 파일 % / 2개', n;
end $$;
