-- 073 자료실에서 반 구분 없애기 (정서진 요청 2026-12-15 "자료를 반마다 구분하는거를 없애주고")
-- 주간지도 이제 과목·주차로만 나눠요. 반마다 한 줄씩 들어가 있던 같은 파일은 한 줄만 남기고, 모든 자료의 반(class_id)을 비워요.
-- 072로 넣은 WINTER 주간지는 과목이 반 과목(예: 물질과 에너지 → 화학)으로 들어갔던 것을 파일 이름 앞 과목으로 되돌려요.

-- 1) 같은 Drive 링크·종류·주차의 주간지가 여러 줄이면 가장 먼저 넣은 줄만 남김 (시험지 연결은 남는 줄로 옮김)
with d as (
  select id, first_value(id) over (partition by category, url, week order by created_at, id) as keep_id
  from public.materials where category = '주간지'
)
update public.tests t set material_id = d.keep_id from d where t.material_id = d.id and d.id <> d.keep_id;
with d as (
  select id, first_value(id) over (partition by category, url, week order by created_at, id) as keep_id
  from public.materials where category = '주간지'
)
delete from public.materials m using d where m.id = d.id and d.id <> d.keep_id;

-- 2) 072 WINTER 주간지 과목 바로잡기 ('물질과 에너지_WINTER 주간지_3주차' → '물질과 에너지')
update public.materials set subject = split_part(title, '_WINTER', 1)
where category = '주간지' and note like 'WINTER 주간지 ·%' and position('_WINTER' in title) > 1;

-- 3) 모든 자료 반 비우기
update public.materials set class_id = null where class_id is not null;
