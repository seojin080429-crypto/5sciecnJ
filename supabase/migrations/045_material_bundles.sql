-- 045 자료 묶음: 시험지·답지·해설처럼 따로 올린 파일을 한 묶음으로 (정서진 요청 2026-12-09 "답지와 해설이 파일이 다른 경우가 있는데 그 둘을 묶을 수 있게")
-- 같은 bundle_id를 가진 자료가 한 묶음. 비어 있으면 묶음 없음.
alter table public.materials add column if not exists bundle_id uuid;
create index if not exists materials_bundle_idx on public.materials(bundle_id) where bundle_id is not null;
