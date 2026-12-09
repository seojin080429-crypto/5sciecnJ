-- 자료 하나에 단원 여러 개 (자료 등록 화면에서 단원 중복 선택)
-- units: 고른 단원들(순서대로). unit은 첫 단원으로 계속 채워서 예전 화면·정렬과 맞춰요.
alter table public.materials add column if not exists units text[];
update public.materials set units = array[unit] where units is null;
