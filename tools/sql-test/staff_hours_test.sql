-- 근무 기록(099) 권한·제약 시험. run-staff-hours.sh 로만 돌려요.
\set ta '''00000000-0000-4000-8000-000000000002'''
\set ta2 '''00000000-0000-4000-8000-000000000003'''
\set boss '''00000000-0000-4000-8000-000000000001'''
create function pg_temp.t(label text, uid text, q text, want text) returns void language plpgsql as $$
declare got text; n int; begin
  perform set_config('request.uid', uid, true); execute 'set local role ' || case when uid = '' then 'anon' else 'authenticated' end;
  begin execute q; get diagnostics n = row_count; got := 'ok:' || n; exception when others then got := sqlerrm; end;
  reset role; raise notice '% % → %', case when got like want then 'PASS' else 'FAIL' end, label, got; end $$;
select pg_temp.t('조교: 자기 시간 추가', :ta, $$insert into public.staff_payroll(user_id,day,start_time,end_time) values ('00000000-0000-4000-8000-000000000002','2026-12-28','13:00','21:00')$$, 'ok:1');
select pg_temp.t('조교: user_id 생략해도 자기 것', :ta, $$insert into public.staff_payroll(day,start_time,end_time) values ('2026-12-27','08:00','11:00')$$, 'ok:1');
select pg_temp.t('조교: 금액 못 넣음(예전 앱)', :ta, $$insert into public.staff_payroll(day,amount) values ('2026-12-26',60000)$$, '이제 금액은%');
select pg_temp.t('조교: 시간+금액도 못 넣음', :ta, $$insert into public.staff_payroll(day,start_time,end_time,amount) values ('2026-12-26','08:00','11:00',1)$$, '이제 금액은%');
select pg_temp.t('조교: 나중에 금액 못 붙임', :ta, $$update public.staff_payroll set amount=1$$, '금액은 바꿀 수 없어요%');
select pg_temp.t('조교: 남의 것 추가 못 함', :ta, $$insert into public.staff_payroll(user_id,day,start_time,end_time) values ('00000000-0000-4000-8000-000000000003','2026-12-28','13:00','21:00')$$, '본인 근무만%');
select pg_temp.t('조교: 남에게 넘기지 못함', :ta, $$update public.staff_payroll set user_id='00000000-0000-4000-8000-000000000003'$$, '본인 근무만%');
select pg_temp.t('끝 = 시작 막음', :ta, $$insert into public.staff_payroll(day,start_time,end_time) values ('2026-12-26','13:00','13:00')$$, '끝난 시각이%');
select pg_temp.t('자정 넘김 막음', :ta, $$insert into public.staff_payroll(day,start_time,end_time) values ('2026-12-26','22:00','01:00')$$, '끝난 시각이%');
select pg_temp.t('한쪽만 적으면 막음', :ta, $$insert into public.staff_payroll(day,start_time) values ('2026-12-26','13:00')$$, '시작한 시각과%');
select pg_temp.t('겹치는 시간 막음', :ta, $$insert into public.staff_payroll(day,start_time,end_time) values ('2026-12-28','20:00','22:00')$$, '이미 적은 시간과 겹쳐요 (13:00 ~ 21:00)%');
select pg_temp.t('이어지는 시간은 됨', :ta, $$insert into public.staff_payroll(day,start_time,end_time) values ('2026-12-28','21:00','22:10')$$, 'ok:1');
select pg_temp.t('다른 조교는 못 봄', :ta2, $$select 1 from public.staff_payroll$$, 'ok:0');
select pg_temp.t('다른 조교는 못 지움', :ta2, $$delete from public.staff_payroll$$, 'ok:0');
select pg_temp.t('다른 조교는 같은 시간 자기 것 됨', :ta2, $$insert into public.staff_payroll(day,start_time,end_time) values ('2026-12-28','13:00','21:00')$$, 'ok:1');
select pg_temp.t('관리자: 대신 추가', :boss, $$insert into public.staff_payroll(user_id,day,start_time,end_time) values ('00000000-0000-4000-8000-000000000003','2026-12-27','13:00','14:30')$$, 'ok:1');
select pg_temp.t('관리자: 예전 앱 금액 줄은 됨', :boss, $$insert into public.staff_payroll(user_id,day,amount) values ('00000000-0000-4000-8000-000000000003','2026-12-20',5000)$$, 'ok:1');
select pg_temp.t('관리자: 빈 줄 막음', :boss, $$insert into public.staff_payroll(user_id,day) values ('00000000-0000-4000-8000-000000000003','2026-12-20')$$, '시작한 시각과%');
select pg_temp.t('관리자: 예전 금액 줄 포함 전부 보임', :boss, $$select 1 from public.staff_payroll$$, 'ok:7');
select pg_temp.t('조교: 예전 금액 줄 메모는 고칠 수 있음', :ta, $$update public.staff_payroll set note='메모' where day='2026-12-01'$$, 'ok:1');
select pg_temp.t('조교: 자기 것 지움', :ta, $$delete from public.staff_payroll where day='2026-12-27'$$, 'ok:1');
select pg_temp.t('비로그인 막음', '', $$select 1 from public.staff_payroll$$, 'permission denied%');
select case when (select amount from public.staff_payroll where day='2026-12-01') = 60000 then 'PASS' else 'FAIL' end || ' 예전 금액 줄 그대로';
