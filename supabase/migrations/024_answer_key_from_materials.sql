-- 시험지·답지 자료에서 정답 자동 찾기
-- materials.answer_key: 데스크톱 앱이 Drive 파일 글자에서 찾은 정답 후보
--   {"at": "...", "candidates": [{"answers": ["3","1","2|4",...], "how": "표"}], "error": null}
-- tests.material_id: 정답을 불러온 자료 (자료 목록에 '정답 등록됨' 표시)
alter table public.materials add column if not exists answer_key jsonb;
alter table public.tests add column if not exists material_id uuid references public.materials(id) on delete set null;
create index if not exists tests_material_idx on public.tests(material_id);
