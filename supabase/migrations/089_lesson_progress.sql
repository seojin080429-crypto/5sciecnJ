-- 089 수업 PPT 진도 (정서진 2026-12-26 "운영실에 수업용 ppt 어디까지 만든건지 알려주는 척도가 있으면 좋을거같아,
--   교재기준 몇p까지 작업이 된건지,어디단원들이 작업이 된건지")
-- lesson_units: 교재 단원 하나 = 한 줄. 교재 쪽(pages, 인쇄된 쪽 번호)과 만든 상태(state)만 적어요. 파일은 넣지 않아요.
-- '만든 것'과 '자료실에 올린 것'은 다른 상태라 따로 봐요. 자료실 상태는 저장하지 않고 lesson_progress()가 그때그때 계산해요.
--   new  = 자료실에 있고 지금 판과 같음 / old = 자료실에 있지만 그 뒤에 고친 판이 있음 / none = 자료실에 아직 없음
-- 자료실 올리기(ops.lesson_import)가 끝나면 트리거가 그 단원을 '다 만듦'·지금 판으로 바꿔요. 다시 돌려도 안전해요.
create table if not exists public.lesson_units (
 subject text not null,
 code text not null check (code ~ '^\d-\d\d$'),
 big text not null,
 name text not null,
 pages text not null check (pages ~ '^\d+(-\d+)?(,\d+(-\d+)?)*$'),
 state text not null default 'none' check (state in ('none', 'doing', 'done')),
 upto int check (upto > 0),
 slides int,
 html_sha256 text,
 updated_at timestamptz not null default now(),
 updated_by uuid,
 primary key (subject, code)
);
alter table public.lesson_units enable row level security;
revoke all on public.lesson_units from public, anon, authenticated;
grant select on public.lesson_units to authenticated;
grant update (state, upto) on public.lesson_units to authenticated;
grant all on public.lesson_units to service_role;
drop policy if exists lesson_units_select on public.lesson_units;
create policy lesson_units_select on public.lesson_units for select to authenticated using (public.is_staff());
drop policy if exists lesson_units_update on public.lesson_units;
create policy lesson_units_update on public.lesson_units for update to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.lesson_units_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.state <> 'doing' then new.upto := null; end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;
revoke all on function public.lesson_units_touch() from public, anon, authenticated;
drop trigger if exists lesson_units_touch on public.lesson_units;
create trigger lesson_units_touch before update on public.lesson_units for each row execute function public.lesson_units_touch();

-- 자료실 올리기가 끝난 순간(done_at 이 비었다가 채워질 때)만. 서버가 켜질 때 옛 줄을 다시 훑는 것에는 반응하지 않아요.
create or replace function ops.lesson_import_progress() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.lesson_units u set state = 'done', html_sha256 = new.html_sha256 where u.subject || ' ' || u.code = new.code;
  return null;
end $$;
revoke all on function ops.lesson_import_progress() from public, anon, authenticated;
drop trigger if exists lesson_import_progress on ops.lesson_import;
create trigger lesson_import_progress after update of done_at on ops.lesson_import for each row
  when (old.done_at is null and new.done_at is not null) execute function ops.lesson_import_progress();

create or replace function public.lesson_progress()
returns table (subject text, code text, big text, name text, pages text, state text, upto int, slides int, updated_at timestamptz, lib text, url text)
language sql stable security definer set search_path = '' as $$
  select u.subject, u.code, u.big, u.name, u.pages, u.state, u.upto, u.slides, u.updated_at,
    case when m.id is not null then
           case when l.done_at is not null and (u.html_sha256 is null or l.html_sha256 = u.html_sha256) then 'new' else 'old' end
         when h.id is not null then 'new'      -- 앱에서 직접 등록한 경우(제목 'Zero. 과목 _ 코드. 이름')
         else 'none' end,
    coalesce(m.url, h.url)
  from public.lesson_units u
  left join ops.lesson_import l on l.code = u.subject || ' ' || u.code
  left join public.materials m on m.id = l.material_id
  left join lateral (
    select x.id, x.url from public.materials x
    where m.id is null and x.subject = u.subject and x.title ~ ('^Zero\. .+ _ ' || u.code || '\. ')
    order by x.created_at desc limit 1) h on true
  where public.is_staff()
  order by u.subject, u.code
$$;
revoke all on function public.lesson_progress() from public, anon;
grant execute on function public.lesson_progress() to authenticated, service_role;

-- 교재 5권 71단원 (교재 차례·본문 쪽과 만든 파일을 맞춰 본 값, tools/lesson-ppt/progress.py 로 만듦)
insert into public.lesson_units (subject, code, big, name, pages, state, slides, html_sha256) values
('화학', '1-00', 'Ⅰ. 화학의 언어', '화학의 기초', '6-10', 'done', 14, 'ed7f5cef4f7bf9d9f8cf2de5b5a32b6009bf9e6c5a02b6fc93a72860100935b7'),
('화학', '1-01', 'Ⅰ. 화학의 언어', '화학의 유용성', '12-34', 'done', 61, '26ec79a4f901b2034ebfad66b615608dad00aae9ecce16a3f963671269fe4495'),
('화학', '1-02', 'Ⅰ. 화학의 언어', '몰과 화학식량', '36-66', 'done', 58, '4beab8bf5c3bb0f7329544ba63ef45426d2ec8fd751c3e0d188a344a882ed9af'),
('화학', '1-03', 'Ⅰ. 화학의 언어', '화학 반응식과 양적 관계', '68-100', 'done', 54, 'f400fbe754d1b8ede39d7a0282a7949e33c01895874496341a1984afa7b74c6c'),
('화학', '2-01', 'Ⅱ. 물질의 구조와 성질', '화학 결합과 결합의 극성', '106-135', 'done', 60, 'baad4f22837da5d597e294f632f99df55ec46c0d1f4be9a2202944e0883a81bb'),
('화학', '2-02', 'Ⅱ. 물질의 구조와 성질', '분자의 구조와 성질', '136-163', 'done', 53, 'f84d0526e60683fed8fb8f2b129e588a8c67fd9694d7c77ea129d46c1dc749f6'),
('화학', '3-01', 'Ⅲ. 화학 평형', '화학 평형', '166-184', 'done', 38, 'cef4dbe3640b7755cf6f1e30a302800d1f0b5fa1d7d311c507d488705df7327b'),
('화학', '3-02', 'Ⅲ. 화학 평형', '평형 상수', '186-213', 'done', 44, '3ba199fdc243c6a23581e0f6fc0cca72f5349264e9c7115febd5b8bb6e1a326c'),
('화학', '3-03', 'Ⅲ. 화학 평형', '평형 이동', '214-261', 'done', 69, 'dd9f92094b1b23e6618f56c54b679b3de4b35708e251464e0e464ee1779afee7'),
('화학', '4-01', 'Ⅳ. 역동적인 화학 반응', '용액의 농도', '264-283', 'done', 41, '70b4a36d3e9b55f7d5218bafaa97860ef7cdf4a1c220825defc3a3fe19565406'),
('화학', '4-02', 'Ⅳ. 역동적인 화학 반응', '물의 자동 이온화와 pH', '284-299', 'done', 26, '7ca6c38638a07de3719fdd0f232cc19e2a6b186939ba60bec3a5be6edb7e44a8'),
('화학', '4-03', 'Ⅳ. 역동적인 화학 반응', '중화 반응', '300-324', 'done', 43, '8c636dd4b7c01a45f487facab005c9171603446413489dbd109a53bedadc7c4b'),
('지구과학', '1-00', 'Ⅰ. 대기와 해양의 상호 작용', '지구과학의 기초', '6-8', 'done', 9, 'eae7f9fcce1b35e02dfd3a96dcef071c4edc7e344ef850de81fd717344c30c63'),
('지구과학', '1-01', 'Ⅰ. 대기와 해양의 상호 작용', '해수의 성질', '10-30', 'done', 46, 'd883e1ad9f664358d92f74858de3b244f968eea2cec60fb112eae355c0f2fea8'),
('지구과학', '1-02', 'Ⅰ. 대기와 해양의 상호 작용', '해수의 순환', '32-47', 'done', 36, '2d4d179fee454bd9cffb727b7177a9360a82fa1d4c5f2985b45fc16eb30df9d4'),
('지구과학', '1-03', 'Ⅰ. 대기와 해양의 상호 작용', '기압과 날씨 변화', '48-70', 'done', 46, '49cb982167c7f557358226bfc83dbbb899fcc00d55f95df737326c92e620cbae'),
('지구과학', '1-04', 'Ⅰ. 대기와 해양의 상호 작용', '태풍과 우리나라 주요 악기상', '72-86', 'done', 40, 'b2e578b9951ad909ca8b8d78e3750d6789d7a319a1175285fef3be2b73cfc813'),
('지구과학', '1-05', 'Ⅰ. 대기와 해양의 상호 작용', '엘니뇨와 라니냐', '88-105', 'done', 36, '5779b92d931e915a7b0477efb76f75942eaa2fcbc8db9fb688ff0aa690ecf2cb'),
('지구과학', '1-06', 'Ⅰ. 대기와 해양의 상호 작용', '지구 기후 변화', '106-127', 'done', 52, 'd33693ac9f2abec2a8590a4d022d7edcc9821b361245678ea80c90eadfb9ba0d'),
('지구과학', '2-01', 'Ⅱ. 지구의 역사와 한반도의 암석', '지층의 형성 순서와 나이', '130-149', 'done', 41, '0f6bfcb7357a55871a48293de624f18592c55b30887ada25832377a63bcef344'),
('지구과학', '2-02', 'Ⅱ. 지구의 역사와 한반도의 암석', '퇴적암과 퇴적 구조', '150-163', 'done', 30, '20639e88f345d09e58c52084710a3743f5dafb16f9727e0d649363ef1cebbce1'),
('지구과학', '2-03', 'Ⅱ. 지구의 역사와 한반도의 암석', '지질 시대의 환경과 생물', '164-181', 'done', 41, 'fcf24f5fafddb7ef59978f139e6cd3d4f2ae7a4f5cffc247f9001ab19556d236'),
('지구과학', '2-04', 'Ⅱ. 지구의 역사와 한반도의 암석', '마그마와 화성암', '182-192', 'done', 32, '36ac72ce25e3058c813062386e769dbb8cd9d20437f1d913855bdb4300ab0220'),
('지구과학', '2-05', 'Ⅱ. 지구의 역사와 한반도의 암석', '변성 작용과 변성암', '194-210', 'done', 35, 'fe4644e9ff4df1d808ffb5347e4197d58520aaaaa1ea7285d5f8cb5039bb76d3'),
('지구과학', '2-06', 'Ⅱ. 지구의 역사와 한반도의 암석', '우리나라의 국가지질공원', '212-223', 'done', 28, '058f3f6d53381942f280ee4ce18794e3f1fdd17d36b00392e3f5ec209cd0589a'),
('지구과학', '3-01', 'Ⅲ. 태양계 천체와 별과 우주의 진화', '태양계 행성의 겉보기 운동', '226-241', 'done', 34, 'f16fcabdaf7e92a182ac906929f30cd3ac73077ef2347767b49b4599e496b171'),
('지구과학', '3-02', 'Ⅲ. 태양계 천체와 별과 우주의 진화', '식현상', '242-255', 'done', 36, 'ff04b35fb06bbf421a5287422f8c6dfe3a45bd7cc9e6308531c9f24315258fd8'),
('지구과학', '3-03', 'Ⅲ. 태양계 천체와 별과 우주의 진화', '별의 분광형과 물리량', '256-269', 'done', 33, '29e4058d012fdc22a11a681018a0652b7de4a11789a2229be22adf999a9ad286'),
('지구과학', '3-04', 'Ⅲ. 태양계 천체와 별과 우주의 진화', 'H-R도와 별의 진화', '270-287', 'done', 42, '503304811ce9c9a54c749ab726c2a780e65637f39a9d98f27b53abe38b4b828d'),
('지구과학', '3-05', 'Ⅲ. 태양계 천체와 별과 우주의 진화', '외부 은하', '288-295', 'done', 25, '3c3637b75373b01671ab61bb6cfc4ac9878e94f0a8e02c43c843457e361f438c'),
('지구과학', '3-06', 'Ⅲ. 태양계 천체와 별과 우주의 진화', '우주의 팽창과 진화', '296-310', 'done', 37, '2d29229f9f7a89f99937247020cd1da6cd0924d8f61eae632dfce7d2b237b861'),
('통합과학1', '1-01', 'Ⅰ. 과학의 기초', '과학의 기본량', '6-15', 'done', 21, 'f9c8c63c4b3d96842fe976dfd965a5d8ed9b5e7e690cba9baaea6b1509030d71'),
('통합과학1', '1-02', 'Ⅰ. 과학의 기초', '측정 표준과 정보', '16-28', 'done', 29, '4f47131800583941ea9d3c39ffc5f31595f47d309261eb2aaa2499c5b5b6ca80'),
('통합과학1', '2-01', 'Ⅱ. 자연의 구성 원소', '우주 초기 원소의 생성', '32-51', 'done', 49, '8f32fe3b8832341815304f46ba147a9c90f9f17ffea20ba320f1a15a65c3e5e6'),
('통합과학1', '2-02', 'Ⅱ. 자연의 구성 원소', '지구와 생명체를 구성하는 원소의 생성', '52-73', 'done', 51, '0c93002641e8960515e7b169445b74a806d5ff0752aa1f089c241a7f0dcea592'),
('통합과학1', '2-03', 'Ⅱ. 자연의 구성 원소', '원소의 주기성', '74-99', 'done', 56, '0818e24586ff56bc8b3ed42fb728cf91f48d90e763e72658f8f0484b68d3a008'),
('통합과학1', '2-04', 'Ⅱ. 자연의 구성 원소', '화학 결합과 물질의 성질', '100-123', 'done', 48, '5578d181def8283101bd01b3c37d916291065aa5690b980960bba4e2575e3c03'),
('통합과학1', '2-05', 'Ⅱ. 자연의 구성 원소', '지각과 생명체 구성 물질의 규칙성 (1)', '124-137', 'done', 32, '0989c99c000f8377a834f2a1db6f2ee590dc215572b0e48f190d0148679a3a02'),
('통합과학1', '2-06', 'Ⅱ. 자연의 구성 원소', '지각과 생명체 구성 물질의 규칙성 (2)', '138-151', 'done', 29, 'b84114e9781655318625793399d7213881ffb59f8c18141b927857c482de7aab'),
('통합과학1', '2-07', 'Ⅱ. 자연의 구성 원소', '물질의 전기적 성질', '152-166', 'done', 35, '3f0bff22f183d6d5c8be1bb67bf9525d07e6a840d5f9040b2c174941e6299c18'),
('통합과학1', '3-01', 'Ⅲ. 시스템과 상호작용', '지구시스템의 구성과 상호작용', '170-193', 'done', 55, 'd07898d5bb8d82e5c418d53e6103496ab12da3cf80cd2f7a08176d6ab6953f0c'),
('통합과학1', '3-02', 'Ⅲ. 시스템과 상호작용', '지권의 변화와 영향', '194-211', 'done', 43, '9f316c4aea9951f9fa222f390d765b3a0039f9051f456cb80eebf746fa7a56eb'),
('통합과학1', '3-03', 'Ⅲ. 시스템과 상호작용', '중력을 받는 물체의 운동', '212-230', 'done', 39, 'aad3ca1ea31b8f47b1091da85399946ac5e20c2c2c9d631e003fc0edc4efa2c6'),
('통합과학1', '3-04', 'Ⅲ. 시스템과 상호작용', '운동과 충돌', '232-247', 'done', 37, '1382b8aef1852b318f0424633496ce2546f99e2cdcef3d374f5bcdd2abec3b71'),
('통합과학1', '3-05', 'Ⅲ. 시스템과 상호작용', '생명 시스템의 기본 단위', '248-268', 'done', 50, '9d68cfa4958905a3b5c45e1f7a522afab14df7f9eff19116ef2fa2455f8fcfcc'),
('통합과학1', '3-06', 'Ⅲ. 시스템과 상호작용', '생명 시스템에서의 화학 반응', '270-283', 'done', 32, 'a41e13f9ae177b7b871b2a4f1fd15155645c32f44ed3cfc36d85528ac8bb53a9'),
('통합과학1', '3-07', 'Ⅲ. 시스템과 상호작용', '생명 시스템에서 정보의 흐름', '284-300', 'done', 39, '7df1e5fd71b0e37654523032ae52e5159c4e18e7fd63b6d1001c2ca0b850b14b'),
('물질과 에너지', '1-00', 'Ⅰ. 물질의 세 가지 상태', '화학 기본 개념 정리', '6-9', 'done', 14, 'c588a5364b35c4071ba5a4238fcd545efaabf8f7d96073f9781b6ceeab39e530'),
('물질과 에너지', '1-01', 'Ⅰ. 물질의 세 가지 상태', '기체', '10-38', 'done', 46, 'a65551fe66b46c3d25ad6cef49b4d8cb1a9b91c1778c956c7d38306b811f1190'),
('물질과 에너지', '1-02', 'Ⅰ. 물질의 세 가지 상태', '액체', '42-56', 'done', 31, 'd071d4816c74090870b59e283e34c5bf066d454ab443e9a03c39124584e3514f'),
('물질과 에너지', '1-03', 'Ⅰ. 물질의 세 가지 상태', '고체', '60-69', 'done', 22, 'd9b306e4b1e7710fab0a800629e2f60112eab6397dcf2ece148ea9bb592729a0'),
('물질과 에너지', '2-01', 'Ⅱ. 용액의 성질', '물의 성질', '76-85', 'done', 26, 'a02acfc48b9bda8decda916febed551fac598973da1c3af59caafb632c603981'),
('물질과 에너지', '2-02', 'Ⅱ. 용액의 성질', '용액의 끓는점과 어는점', '88-91,96-105', 'done', 37, 'e4ff7a9a179254fc1c2aa0aa39da9f69f48cf5eaed1f0870bb0758a75da83142'),
('물질과 에너지', '2-03', 'Ⅱ. 용액의 성질', '삼투 현상', '92-93,99,102', 'done', 9, '4bf80beac0d9cd0961316b0cd34f6722e12c71a06a63911a73f1c4854b192123'),
('물질과 에너지', '3-01', 'Ⅲ. 화학 변화의 자발성', '반응 엔탈피와 열화학 반응식', '112-115,120-121,125', 'done', 23, 'cbe5dbd8def45e1d8188376c3209a36bfcf84126ed00844478a32643de1bc5d1'),
('물질과 에너지', '3-02', 'Ⅲ. 화학 변화의 자발성', '헤스 법칙', '116-117,122-125', 'done', 14, 'fbff968fd84bc966428a6fbf3fbdeb3cccd9fa5385cc4426cf0b28034db28100'),
('물질과 에너지', '3-03', 'Ⅲ. 화학 변화의 자발성', '화학 변화의 자발성', '128-139', 'done', 22, 'eb0703feee9bd3cbd74132056619c3b9f1dfade2a12c512bb869fbd7484b89f2'),
('물질과 에너지', '4-01', 'Ⅳ. 반응 속도', '반응 속도', '146-150,160-163', 'done', 23, '7146b88382b13600a866db9e7af8adfd4b483404a35040b4660443e9d34199c1'),
('물질과 에너지', '4-02', 'Ⅳ. 반응 속도', '유효 충돌과 활성화 에너지', '152,162', 'done', 6, '318e3171abf6bf05bfa2a46741dd3fba559a3591e9b42ada2f778a4b14cc69c4'),
('물질과 에너지', '4-03', 'Ⅳ. 반응 속도', '반응 속도에 영향을 주는 요인', '154-160,163-165', 'done', 21, '960d81d6f1203706242f6bf355b29dc0c6e8a5f3de5813df10a337387d8c2fc8'),
('화학 반응의 세계', '1-00', 'Ⅰ. 산 염기 평형', '화학 기본 개념 정리', '6-12', 'done', 25, '088f556bc884ba308903e707e5d9bd9aa57c2f053adcb7463d9ea9e54be5c2fa'),
('화학 반응의 세계', '1-01', 'Ⅰ. 산 염기 평형', '산과 염기', '14-44', 'done', 51, '70e4c0989311c4226acce15465b0f2b8fd2ff88817017ad6f413d9459cf8b302'),
('화학 반응의 세계', '1-02', 'Ⅰ. 산 염기 평형', '중화 적정 곡선', '48-50,62,66', 'done', 13, '7168e39e63ca68044a42baadfb0a384d7a7a2092223dd1955bc58cd43fe26435'),
('화학 반응의 세계', '1-03', 'Ⅰ. 산 염기 평형', '염의 가수 분해', '52-53,60-71', 'done', 19, '73affa5355d7806b065178a5fcd55db736f36f0ac5fbbafc8a5d4888a6557332'),
('화학 반응의 세계', '1-04', 'Ⅰ. 산 염기 평형', '완충 작용', '54-57,67-73', 'done', 17, 'ad5c427b1750ae774e81f158f3dd6e971ce863c5c4f9ef0878622f5861f812f4'),
('화학 반응의 세계', '2-01', 'Ⅱ. 산화 환원 반응', '산화 환원 반응', '80-99', 'done', 38, '9c393aac4e03fbba660704fe0a38473c9c92b82c33f037f763501881ad910fe2'),
('화학 반응의 세계', '2-02', 'Ⅱ. 산화 환원 반응', '화학 전지', '102-105,110-117', 'done', 30, 'cd41793ddd6c84acf373ce9e0c2b1c72f6750037c1f78d58066c7a91c17398ce'),
('화학 반응의 세계', '2-03', 'Ⅱ. 산화 환원 반응', '전기 분해', '106-107,118-123', 'done', 18, '9e8063ffe520fb02ba6ae1f442dd48a67bb794f66e3dd0e697599b13a7f4a45b'),
('화학 반응의 세계', '3-01', 'Ⅲ. 탄소 화합물과 반응', '탄소 화합물', '128-133,150-155', 'done', 30, 'c95d9d78dc63963c8b2a07db31f326d412afc3d71b08f1a52c0c257ea53a71c7'),
('화학 반응의 세계', '3-02', 'Ⅲ. 탄소 화합물과 반응', '고분자 화합물', '134-143,156-167', 'done', 53, '7bc4d432eb878a08494a969966b3c60899bed046518108532d24ebcf550ec0c5'),
('화학 반응의 세계', '3-03', 'Ⅲ. 탄소 화합물과 반응', '탄소 화합물의 유용성', '144-147,168-174', 'done', 28, '8b9f10e1a40497dca123ed4de78fc44f0aca9cbb6333da82e4451474d0cc9e2f')
on conflict (subject, code) do update set big = excluded.big, name = excluded.name, pages = excluded.pages,
  state = case when excluded.state = 'done' then 'done' else lesson_units.state end,
  slides = coalesce(excluded.slides, lesson_units.slides), html_sha256 = coalesce(excluded.html_sha256, lesson_units.html_sha256);

do $$ declare r record; begin
  for r in select u.subject, count(*) n, count(*) filter (where u.state = 'done') made, count(m.id) lib
    from public.lesson_units u left join ops.lesson_import l on l.code = u.subject || ' ' || u.code left join public.materials m on m.id = l.material_id
    group by 1 order by 1 loop raise notice '089: % 단원 % · 만든 것 % · 자료실 %', r.subject, r.n, r.made, r.lib; end loop;
end $$;
