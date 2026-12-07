-- 오준석T 운영실 · 수업 주차 (주간지·출석을 '몇 주차'로)
-- SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 괜찮아요.
begin;

-- 1. 반마다 개강일: 1주차 = 개강일, 그다음 주부터 2주차, 3주차 …
alter table public.classes add column if not exists start_day date;
update public.classes c set start_day = v.d::date
from (values
  ('yt-t1a','2027-01-06'),('yt-t1b','2027-01-06'),
  ('md-cr','2027-01-07'),('md-ch','2027-01-07'),
  ('bc-cr','2027-01-08'),('bc-me','2027-01-08'),('bc-ch','2027-01-08'),('bc-ts','2027-01-02'),
  ('s16-me','2027-01-02'),('pc-ch','2027-01-02'),
  ('s16-cr','2027-01-03'),('s16-es','2027-01-03'),('s16-ch','2027-01-03')
) as v(id,d)
where c.id = v.id and c.start_day is null;

-- 2. 자료(주간지 등)의 주차
alter table public.materials add column if not exists week integer;
alter table public.materials drop constraint if exists materials_week_check;
alter table public.materials add constraint materials_week_check check (week is null or week between 1 and 60);
create index if not exists materials_class_week_idx on public.materials(class_id, week);

-- 3. 출석의 주차 (날짜는 그대로 저장, 주차를 함께 기록)
alter table public.attendance add column if not exists week integer;
alter table public.attendance drop constraint if exists attendance_week_check;
alter table public.attendance add constraint attendance_week_check check (week is null or week between 1 and 60);
create index if not exists attendance_class_week_idx on public.attendance(class_id, week);

commit;
