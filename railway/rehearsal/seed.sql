-- 리허설용 가짜 데이터 (실제 학생 정보 아님)
-- 지점(branches)·기본 반은 001 이 넣어 둔 것을 써요
-- 관리자 1명, 조교 1명(반 하나 배정), 꺼진 조교 1명
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email,
       extensions.crypt(pw, extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', jsonb_build_object('name', nm, 'phone', ph), now(), now(), '', '', '', ''
from (values ('11111111-1111-1111-1111-111111111111', '01000000001@ta.example.com', '1234',   '관리자가', '01000000001'),
             ('22222222-2222-2222-2222-222222222222', '01000000002@ta.example.com', 'abcd99', '조교나',   '01000000002'),
             ('33333333-3333-3333-3333-333333333333', '01000000003@ta.example.com', '1234',   '조교다',   '01000000003')
     ) v(id, email, pw, nm, ph);
insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), 'email', now(), now(), now()
from auth.users u;
update public.profiles set role = 'admin' where id = '11111111-1111-1111-1111-111111111111';
update public.profiles set active = false where id = '33333333-3333-3333-3333-333333333333';

insert into classes (id, branch_id, name, subject, active, sort, start_day) values
  ('bc-w1', 'bc', '윈터스쿨 A', '통합과학', true, 1, '2026-12-01'),
  ('ic-w1', 'md', '윈터스쿨 B', '물리', true, 2, '2026-12-02');
insert into class_staff values ('bc-w1', '22222222-2222-2222-2222-222222222222');
insert into students (id, name, school, grade)
select ('aaaaaaaa-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, '학생' || i, '가상중', '중3' from generate_series(1, 40) i;
insert into student_contacts select id, '0109999' || lpad(row_number() over ()::text, 4, '0'), '0108888' || lpad(row_number() over ()::text, 4, '0') from students;
insert into enrollments (class_id, student_id) select case when right(id::text, 2)::int % 2 = 0 then 'bc-w1' else 'ic-w1' end, id from students;
insert into tests (id, title, subject, choices, answers) values ('bbbbbbbb-0000-0000-0000-000000000001', '1주차 테스트', '통합과학', 5, '[1,2,3,4,5,1,2,3,4,5]');
insert into rounds (id, class_id, test_id, round_no, held_on) values
  ('cccccccc-0000-0000-0000-000000000001', 'bc-w1', 'bbbbbbbb-0000-0000-0000-000000000001', 1, '2026-12-03'),
  ('cccccccc-0000-0000-0000-000000000002', 'ic-w1', 'bbbbbbbb-0000-0000-0000-000000000001', 1, '2026-12-04');
insert into results (round_id, student_id, answers, correct, score, report_token)
select r.id, e.student_id, '[1,2,3,4,5,1,2,3,4,1]', 9, 90, gen_random_uuid()
from enrollments e join rounds r on r.class_id = e.class_id;
update results set report_token = 'dddddddd-0000-0000-0000-000000000001'
 where (round_id, student_id) = (select round_id, student_id from results order by student_id limit 1);
insert into attendance (class_id, student_id, day, status) select class_id, student_id, '2026-12-03', 'present' from enrollments;
insert into monthly_reports (class_id, student_id, month, comment, token)
select class_id, student_id, '2026-12-01', '잘하고 있어요', gen_random_uuid() from enrollments;
update monthly_reports set token = 'eeeeeeee-0000-0000-0000-000000000001'
 where id = (select id from monthly_reports order by student_id limit 1);
insert into app_settings (key, value) values ('report', '{"academy":"가상 학원"}') on conflict (key) do update set value = excluded.value;
insert into message_log (class_id, student_id, template, body, channel, status) select class_id, student_id, 'combo', '테스트', 'sms', 'sent' from enrollments limit 5;
