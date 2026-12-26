create schema t; create function t.ok(n text, b boolean) returns text language sql as $$ select case when b then 'PASS ' else 'FAIL ' end || n $$;
grant usage on schema t to authenticated, anon;
set request.uid = '00000000-0000-4000-8000-000000000002'; set role authenticated;
select t.ok('조교: 71단원 보임', count(*) = 71) from public.lesson_progress();
select t.ok('만든 것 71', count(*) = 71) from public.lesson_progress() where state = 'done';
select t.ok('자료실 지금 판 19 / 예전 판 24 / 없음 28', array_agg(n order by lib) = '{19,28,24}') from (select lib, count(*) n from public.lesson_progress() group by 1) x;
with u as (update public.lesson_units set state = 'none' where subject = '화학' and code = '1-01' returning 1) select t.ok('조교는 못 고침', count(*) = 0) from u;
set request.uid = '00000000-0000-4000-8000-000000000001';
with u as (update public.lesson_units set state = 'doing', upto = 20 where subject = '화학' and code = '1-01' returning upto) select t.ok('관리자는 고침', min(upto) = 20) from u;
do $$ begin update public.lesson_units set name = 'x' where code = '1-01'; raise notice 'FAIL 이름은 못 바꿈'; exception when insufficient_privilege then raise notice 'PASS 이름은 못 바꿈'; end $$;
with u as (update public.lesson_units set state = 'done' where subject = '화학' and code = '1-01' returning upto) select t.ok('다 만듦이면 upto 비움', bool_and(upto is null)) from u;
set request.uid = '';
select t.ok('로그인 안 하면 0줄', count(*) = 0) from public.lesson_progress();
reset role; set role anon;
do $$ begin perform * from public.lesson_progress(); raise notice 'FAIL anon 막힘'; exception when insufficient_privilege then raise notice 'PASS anon 막힘'; end $$;
reset role; set request.uid = '00000000-0000-4000-8000-000000000001';
-- 새 판 올리기: 086·087 방식(done_at 비우고 새 SHA) → 서버가 끝내면 '지금 판'
update ops.lesson_import set html_sha256 = 'NEW', done_at = null where code = '화학 1-02';
select t.ok('올리는 중에는 예전 판', lib = 'old') from public.lesson_progress() where subject = '화학' and code = '1-02';
update ops.lesson_import set material_id = material_id, done_at = coalesce(done_at, now()) where code = '화학 1-02';
select t.ok('끝나면 지금 판', lib = 'new') from public.lesson_progress() where subject = '화학' and code = '1-02';
-- 서버가 다시 켜지며 옛 줄을 훑어도 '고친 판 있음'이 지워지지 않아야 함
update ops.lesson_import set done_at = coalesce(done_at, now()) where code = '화학 1-03';
select t.ok('다시 훑어도 예전 판 그대로', lib = 'old') from public.lesson_progress() where subject = '화학' and code = '1-03';
-- 처음 올리는 단원 (아직 안 만든 상태로 두고)
update public.lesson_units set state = 'none', html_sha256 = null where subject = '통합과학1' and code = '2-02';
insert into ops.lesson_import (code, subject, title, br_id, br_bytes, br_sha256, html_bytes, html_sha256) values ('통합과학1 2-02', '통합과학1', 't', 'b', 1, 'x', 1, 'S');
with m as (insert into public.materials (title, subject, url) values ('Zero. 통합과학 _ 2-02. 새 강의', '통합과학1', 'https://x/files/n') returning id)
update ops.lesson_import set material_id = (select id from m), done_at = now() where code = '통합과학1 2-02';
select t.ok('새 단원 올리면 다 만듦 + 자료실', state = 'done' and lib = 'new' and url like '%/files/n') from public.lesson_progress() where subject = '통합과학1' and code = '2-02';
-- 앱에서 직접 등록 / 비슷한 이름의 예전 pptx 는 세지 않기
insert into public.materials (title, subject, url) values ('Zero. 통합과학 2_ 원소의 주기성 _ 01_(완) _개념', '통합과학1', 'https://p'), ('Zero. 통합과학 _ 2-04. 화학 결합과 물질의 성질', '통합과학1', 'https://h');
select t.ok('예전 pptx는 안 셈, 직접 등록은 셈', array_agg(lib order by code) = '{none,new}') from public.lesson_progress() where subject = '통합과학1' and code in ('2-03', '2-04');
-- 자료실에서 지우면
delete from public.materials where id = (select material_id from ops.lesson_import where code = '화학 1-00');
select t.ok('자료를 지우면 자료실 없음', lib = 'none') from public.lesson_progress() where subject = '화학' and code = '1-00';
