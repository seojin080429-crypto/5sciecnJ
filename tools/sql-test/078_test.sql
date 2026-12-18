\set ON_ERROR_STOP 1
insert into public.students(id,name) values ('00000000-0000-0000-0000-0000000000a1','민수');
insert into public.bank_questions(id,code,category,status,img,kind,answer,units,subject,typed) values
 ('00000000-0000-0000-0000-000000000001','P1','private','done','i','mc','3','["몰 농도"]','화학','{}'),
 ('00000000-0000-0000-0000-000000000002','P2','private','done','i','mc','2','["몰 농도","물의 자동 이온화와 pH"]','화학','{}'),
 ('00000000-0000-0000-0000-000000000003','P3','private','done','i','mc','1','[]','화학','{}'),
 ('00000000-0000-0000-0000-000000000004','V1','variant','done','i','mc','4','["몰 농도"]','화학','{}'),
 ('00000000-0000-0000-0000-000000000005','V2','variant','done','i','mc','5','["몰 농도"]','화학','{}'),
 ('00000000-0000-0000-0000-000000000009','X','private','done','i','mc','5','["화학 평형"]','화학','{}');
insert into public.tests(id,bank_items) values ('00000000-0000-0000-0000-0000000000b1','["00000000-0000-0000-0000-000000000001","00000000-0000-0000-0000-000000000002","00000000-0000-0000-0000-000000000003"]');
insert into public.rounds(id,test_id) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1');
insert into public.bank_unit_guides(subject,unit,summary,pages,mistakes) values ('화학','몰 농도','몰 농도 = 용질 mol / 용액 L','교재 210~214쪽','용매 부피로 나누는 실수');
insert into public.bank_notes(id,student_id,round_id,title,token,items,checks) values ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c1','1회','00000000-0000-0000-0000-0000000000e1',
 '[{"q":"00000000-0000-0000-0000-000000000001","why":"wrong","no":3},{"q":"00000000-0000-0000-0000-000000000002","why":"wrong","no":5},{"q":"00000000-0000-0000-0000-000000000004","why":"variant","no":3}]',
 '{"0":{"a":"3","ok":true,"tries":1},"1":{"a":"1","ok":false,"tries":2},"2":{"a":"4","ok":true,"tries":1}}');
-- 1) 다시 만들기: 변형 하나 더 앞에 넣고(V2), 2번 원본은 빼고, 예전 앱처럼 checks {} 를 보냄
update public.bank_notes set items = '[{"q":"00000000-0000-0000-0000-000000000001","why":"wrong","no":3},{"q":"00000000-0000-0000-0000-000000000005","why":"variant","no":3},{"q":"00000000-0000-0000-0000-000000000004","why":"variant","no":3}]', checks = '{}' where id='00000000-0000-0000-0000-0000000000d1';
select checks from public.bank_notes;
-- 기대: {"0":P1 기록, "2":V1 기록}
select case when checks = '{"0":{"a":"3","ok":true,"tries":1},"2":{"a":"4","ok":true,"tries":1}}'::jsonb then 'PASS remap' else 'FAIL remap' end from public.bank_notes;
-- 2) 학생 채점처럼 checks 만 고치면 그대로
update public.bank_notes set checks = checks || '{"1":{"a":"5","ok":true,"tries":1}}';
select case when checks ? '1' and checks ? '0' and checks ? '2' then 'PASS checks-only' else 'FAIL checks-only' end from public.bank_notes;
-- 3) 같은 items 로 다시 저장 + checks {} → 유지
update public.bank_notes set items = items, checks = '{}';
select case when jsonb_object_keys_count = 3 then 'PASS same-items' else 'FAIL same-items' end from (select (select count(*) from jsonb_object_keys(checks)) jsonb_object_keys_count from public.bank_notes) s;
-- 4) 가이드
update public.bank_notes set items = '[{"q":"00000000-0000-0000-0000-000000000001","why":"wrong","no":3},{"q":"00000000-0000-0000-0000-000000000002","why":"wrong","no":5},{"q":"00000000-0000-0000-0000-000000000003","why":"wrong","no":7},{"q":"00000000-0000-0000-0000-000000000009","why":"similar","no":3},{"q":"00000000-0000-0000-0000-000000000004","why":"variant","no":3}]';
select case when jsonb_array_length(public.get_bank_note('00000000-0000-0000-0000-0000000000e1')->'items') = 4 then 'PASS items (private similar hidden)' else 'FAIL items' end;
select case when g->'guide'->0->>'unit' = '몰 농도' and g->'guide'->0->'nos' = '[3,5]' and g->'guide'->0->>'pages' = '교재 210~214쪽'
             and jsonb_array_length(g->'guide') = 2 and g->'guide_nounit' = '[7]' then 'PASS guide' else 'FAIL guide' end
  from (select public.get_bank_note('00000000-0000-0000-0000-0000000000e1') g) s;
