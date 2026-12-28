-- 100 쌤이 12-28에 새로 주신 ZERO 교사용 교재 2권을 자료실에 등록 (정서진 "이 두 교사용 파일 운영실에 업로드해줘")
-- 파일은 정서진 Drive 'DB 파일/수업 자료/<과목>'에 두고 링크만 넣어요. 예전 교사용은 그대로 두고, 같은 과목 교재 묶음에 넣어요.
-- 관리자만 보기(098)로 넣고, Drive 파일은 비공개 그대로예요(정서진 계정으로 '드라이브 열기').
-- 이미 있으면 건너뛰어요.
create temp table _bulk(fid text, title text, file_name text, file_size bigint, subject text, old_fid text) on commit drop;
insert into _bulk values
('1529tjRVzc1rTdfzbArA-eVjGSIWFd-zA', 'ZERO 화학 교사용 (2026-12-28 받은 파일)', 'ZERO_화학_교사용.pdf', 103797500, '화학', '1swmR1ii_skhG_ZszAYKwv4cgG5_B2znY'),
('1D2-aTuPWwkWxgZO97gwAVVGWC7aMujHR', 'ZERO 화학 반응의 세계 교사용 (2026-12-28 받은 파일)', 'ZERO_화학_반응의_세계_교사용.pdf', 93347609, '화학 반응의 세계', '1O-APZzWIYhq6HV8b6tkxZTOxybax9AuG');

insert into public.materials (title, category, class_id, url, note, subject, unit, units, unit_order, week, file_name, file_size, mime_type, bundle_id, admin_only, created_by)
select b.title, '수업 자료', null, 'https://drive.google.com/file/d/' || b.fid || '/view', '쌤이 주신 교사용 교재 (2026-12-28)', b.subject, '단원 없음', '{}'::text[], 999, null,
       b.file_name, b.file_size, 'application/pdf',
       (select m.bundle_id from public.materials m where m.url like '%' || b.old_fid || '%' limit 1), true,
       (select p.id from public.profiles p where p.name = '정서진' and p.role = 'admin' and p.active limit 1)
from _bulk b
where not exists (select 1 from public.materials m where m.url like '%' || b.fid || '%');

do $$ declare n int; g int; begin
  select count(*), count(m.bundle_id) into n, g from public.materials m join _bulk b on m.url like '%' || b.fid || '%';
  raise notice '100: 자료실에 있는 새 교사용 교재 % / 2권 · 예전 교재와 묶음 %권', n, g;
end $$;
