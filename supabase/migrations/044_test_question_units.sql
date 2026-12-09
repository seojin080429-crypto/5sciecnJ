-- 044 문항별 복수 단원 (정서진 요청 2026-12-10: "한 문항에 여러 단원 등록", "AI 분석 결과 가져오기")
--
-- 저장 방식
--   tests.units (008, jsonb 배열)의 칸 하나 = 문항 하나. 예전처럼 문자열 하나("몰")도 되고,
--   이제 문자열 배열(["화학 결합과 물질의 성질","물질의 전기적 성질"])도 돼요. 빈 칸('' 또는 null) = 미분류.
--   → 성적표·월간 리포트 등 기존 함수(get_report 등)는 tests.units 를 그대로 넘기므로 바꿀 필요가 없어요.
--   tests.unit_meta (새 칸, jsonb 배열): 문항별 AI 분석 정보 {concepts:[...], reason:'', review:true/false, src:'ai'} 또는 null.
--
-- N:M 표 public.test_question_units (시험지·문항 번호 ↔ 단원 이름)
--   tests.units 가 바뀔 때마다 트리거가 자동으로 다시 채워요 (앱은 직접 쓰지 않아요).
--   (시험지, 문항, 단원) 기본 키라 같은 문항에 같은 단원이 두 번 들어가지 않아요.
--   SQL 로 단원별 문항을 찾거나 집계할 때 쓰고, 정답·배점·학생 답안·채점 결과는 건드리지 않아요.

alter table public.tests add column if not exists unit_meta jsonb;

create table if not exists public.test_question_units (
  test_id  uuid not null references public.tests(id) on delete cascade,
  q_no     int  not null check (q_no > 0),
  unit     text not null check (length(btrim(unit)) > 0),
  ord      smallint not null default 1,            -- 문항 안에서 단원 순서 (1 = 대표 단원)
  primary key (test_id, q_no, unit)
);
create index if not exists test_question_units_unit_idx on public.test_question_units(unit);

-- tests.units → test_question_units 로 펼치기 (문자열/배열 모두)
create or replace function public.tests_units_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.test_question_units where test_id = new.id;
  if jsonb_typeof(new.units) = 'array' then
    insert into public.test_question_units (test_id, q_no, unit, ord)
    select new.id, q.i::int, u.name, min(u.k)::smallint
    from jsonb_array_elements(new.units) with ordinality q(v, i)
    cross join lateral (
      select btrim(e.v #>> '{}') as name, e.k
      from jsonb_array_elements(case jsonb_typeof(q.v) when 'array' then q.v when 'string' then jsonb_build_array(q.v) else '[]'::jsonb end)
           with ordinality e(v, k)
      where jsonb_typeof(e.v) = 'string'
    ) u
    where u.name <> ''
    group by q.i, u.name
    on conflict do nothing;
  end if;
  return new;
end $$;

drop trigger if exists tests_units_sync on public.tests;
create trigger tests_units_sync after insert or update of units on public.tests
  for each row execute function public.tests_units_sync();

-- 이미 있는 시험지 채우기 (예전 단일 단원 → 문항당 1줄)
update public.tests set units = units where units is not null;

alter table public.test_question_units enable row level security;
drop policy if exists test_question_units_select on public.test_question_units;
create policy test_question_units_select on public.test_question_units for select to authenticated using (public.is_staff());
revoke all on public.test_question_units from public, anon;
grant select on public.test_question_units to authenticated;
grant all on public.test_question_units to service_role;
revoke all on function public.tests_units_sync() from public, anon, authenticated;

-- 배포 로그에 지금 DB 단원표 요약을 남겨요 (외부 AI용 단원 JSON 이 실제 등록값과 같은지 확인용, 개인정보 없음)
do $$
declare s jsonb;
begin
  select value -> 'list' into s from public.app_settings where key = 'curriculum';
  raise notice '단원표(app_settings curriculum): %', coalesce(s::text, '없음 (앱 기본값 사용)');
end $$;
