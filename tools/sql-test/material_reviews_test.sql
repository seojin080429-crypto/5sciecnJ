create schema t; create function t.ok(n text, b boolean) returns text language sql as $$ select case when b then 'PASS ' else 'FAIL ' end || n $$;
grant usage on schema t to authenticated, anon;
\set seo '00000000-0000-4000-8000-000000000001'
\set ta '00000000-0000-4000-8000-000000000002'
\set ssam '00000000-0000-4000-8000-000000000003'
create function t.err(n text, q text, want text) returns text language plpgsql as $$ begin execute q; return 'FAIL ' || n || ' (막히지 않음)'; exception when others then return case when sqlerrm like want then 'PASS ' else 'FAIL [' || sqlerrm || '] ' end || n; end $$;
insert into public.materials (id, title, category, url) select ('10000000-0000-4000-8000-00000000000' || i)::uuid, '자료 ' || i, '수업 자료', 'https://x.test/' || i from generate_series(1, 4) i;
select t.ok('쌤 계정이 저절로 잡힘', user_id = :'ssam') from public.materials_teacher;
-- 관리자(서진)
set request.uid = :'seo'; set role authenticated;
select t.ok('서진은 쌤 계정이 아님', not public.is_lead_teacher());
select t.ok('3개 표시', public.review_ask(array['10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','99999999-0000-4000-8000-000000000003']::uuid[], '  12장 답 ') = 3);
select t.ok('모두 need, 보실 곳 저장', bool_and(state = 'need' and ask = '12장 답') and count(*) = 3) from public.material_reviews;
select t.err('서진은 확인을 못 누름', $$select public.review_answer('10000000-0000-4000-8000-000000000001','https://x.test/1','ok')$$, '선생님 계정%');
select t.err('표를 직접 못 고침', $$update public.material_reviews set state='ok'$$, 'permission denied%');
select t.err('기록을 직접 못 씀', $$insert into public.material_review_log(title,kind) values('x','ok')$$, 'permission denied%');
-- 조교
set request.uid = :'ta';
select t.ok('조교에게 표시 안 보임', count(*) = 0) from public.material_reviews;
select t.ok('조교에게 기록 안 보임', count(*) = 0) from public.material_review_log;
select t.err('조교는 표시 못 붙임', $$select public.review_ask(array['10000000-0000-4000-8000-000000000004']::uuid[])$$, '관리자만%');
select t.err('조교는 표시 못 뗌', $$select public.review_clear('10000000-0000-4000-8000-000000000001')$$, '관리자만%');
select t.err('조교는 확인 못 누름', $$select public.review_answer('10000000-0000-4000-8000-000000000001','https://x.test/1','ok')$$, '선생님 계정%');
-- 쌤
set request.uid = :'ssam';
select t.ok('쌤 계정', public.is_lead_teacher());
select t.ok('확인', public.review_answer('10000000-0000-4000-8000-000000000001','https://x.test/1','ok') = 'ok');
select t.err('고칠 점은 비울 수 없음', $$select public.review_answer('10000000-0000-4000-8000-000000000002','https://x.test/2','fix','  ')$$, '고칠 점을%');
select t.ok('고칠 점', public.review_answer('10000000-0000-4000-8000-000000000002','https://x.test/2','fix','23장 그림') = 'fix');
select t.err('표시 없는 자료', $$select public.review_answer('10000000-0000-4000-8000-000000000004','https://x.test/4','ok')$$, '확인 표시가 없는%');
select t.err('옛 주소로는 확인 안 됨', $$select public.review_answer('10000000-0000-4000-8000-000000000003','https://x.test/old','ok')$$, '그사이 새 판%');
select t.err('이상한 답', $$select public.review_answer('10000000-0000-4000-8000-000000000003','https://x.test/3','zzz')$$, '알 수 없는%');
select t.err('빈 답', $$select public.review_answer('10000000-0000-4000-8000-000000000003','https://x.test/3',null)$$, '알 수 없는%');
-- 새 판
reset role; update public.materials set url = url where true; set role authenticated;
select t.ok('주소가 그대로면 안 바뀜', string_agg(state, ',' order by material_id) = 'ok,fix,need') from public.material_reviews;
reset role; update public.materials set url = url || '-v2' where title in ('자료 1', '자료 2', '자료 3'); set role authenticated;
select t.ok('새 판이면 ok·fix만 다시 확인', string_agg(state, ',' order by material_id) = 'again,again,need') from public.material_reviews;
select t.ok('지난 고칠 점이 남음', note = '23장 그림') from public.material_reviews where material_id = '10000000-0000-4000-8000-000000000002';
select public.review_answer('10000000-0000-4000-8000-000000000002','https://x.test/2-v2','ok');
select t.ok('확인하면 고칠 점 비움', state = 'ok' and note is null and answered_at is not null) from public.material_reviews where material_id = '10000000-0000-4000-8000-000000000002';
select public.review_answer('10000000-0000-4000-8000-000000000002','https://x.test/2-v2','need');
select t.ok('확인 취소', state = 'need' and answered_at is null) from public.material_reviews where material_id = '10000000-0000-4000-8000-000000000002';
select public.review_answer('10000000-0000-4000-8000-000000000002','https://x.test/2-v2','fix','다시');
-- 서진: 다시 부탁, 떼기
set request.uid = :'seo';
select public.review_ask(array['10000000-0000-4000-8000-000000000002']::uuid[]);
select t.ok('다시 부탁하면 again', state = 'again' and note = '다시') from public.material_reviews where material_id = '10000000-0000-4000-8000-000000000002';
select t.ok('떼기', public.review_clear('10000000-0000-4000-8000-000000000001') and not public.review_clear('10000000-0000-4000-8000-000000000001'));
select t.ok('기록: 부탁 4 · 바뀜 2 · 확인 2 · 고칠 점 2 · 취소 1 · 떼기 1', (select string_agg(kind || c, ' ' order by kind) from (select kind, count(*) c from public.material_review_log group by 1) x) = 'ask4 changed2 clear1 fix2 ok2 undo1');
reset role; delete from public.materials where title = '자료 2'; set role authenticated;
select t.ok('자료를 지우면 표시는 없어지고 기록은 남음', (select count(*) from public.material_reviews) = 1 and (select count(*) from public.material_review_log where title = '자료 2' and material_id is null) > 0);
reset role; set request.uid = ''; set role anon;
select t.err('로그인 안 하면 표를 못 봄', 'select * from public.material_reviews', 'permission denied%');
select t.err('로그인 안 하면 함수를 못 씀', $$select public.review_ask(array[]::uuid[])$$, 'permission denied%');
