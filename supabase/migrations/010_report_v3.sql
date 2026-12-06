-- 010: 개인 성적표 v3. SQL Editor에서 실행 (재실행 가능).
-- 전체 통계: 같은 test_id, 학생별 가장 최근 채점 기록 1건 (현재 반 회차 기록 우선).
-- 다른 학생의 개별 답안, 이름, 연락처, 토큰은 응답에 포함하지 않음.
create or replace function public.report_exam_v3(p_round uuid, p_student uuid)
returns jsonb language sql stable set search_path = '' as $$
with me as (
 select r.*, x.test_id, x.round_no, x.held_on, x.class_id, te.title, te.answers as key, te.points, te.units, te.choices
 from public.results r join public.rounds x on x.id=r.round_id join public.tests te on te.id=x.test_id
 where r.round_id=p_round and r.student_id=p_student
), cohort as (
 select distinct on (r.student_id) r.student_id,r.answers,r.score
 from public.results r join public.rounds x on x.id=r.round_id join me m on m.test_id=x.test_id
 where not r.absent and r.score is not null
 order by r.student_id, (r.round_id=p_round) desc, x.held_on desc, r.updated_at desc, r.round_id
), classmates as (
 select r.answers,r.score from public.results r where r.round_id=p_round and not r.absent and r.score is not null
), maxpoints as (
 select case when jsonb_typeof(m.points)='array' then
   case when jsonb_array_length(m.points)=jsonb_array_length(m.key) then
     coalesce(nullif((select sum(v::numeric) from jsonb_array_elements_text(m.points) p(v)),0),100)
   else 100 end else 100 end as full from me m
), q as (
 select k.ord, 
 (select round(100.0*count(*) filter(where coalesce(c.answers->>(k.ord::int-1),'') <> '' and (c.answers->>(k.ord::int-1))=any(string_to_array(k.val,'|')))/nullif(count(*),0),1) from classmates c) as class_rate,
 (select round(100.0*count(*) filter(where coalesce(c.answers->>(k.ord::int-1),'') <> '' and (c.answers->>(k.ord::int-1))=any(string_to_array(k.val,'|')))/nullif(count(*),0),1) from cohort c) as total_rate
 from me m cross join lateral jsonb_array_elements_text(m.key) with ordinality k(val,ord)
)
select jsonb_build_object(
 'round_no',m.round_no,'held_on',m.held_on,'title',m.title,'test',jsonb_build_object('title',m.title,'answers',m.key,'points',m.points,'units',m.units,'choices',m.choices),
 'score',m.score,'absent',m.absent,'answers',m.answers,'correct',m.correct,'key',m.key,'units',m.units,
 'stats',jsonb_build_object('n',(select count(*) from classmates),'avg',(select round(avg(score),1) from classmates),
 'rank',case when not m.absent and m.score is not null then (select count(*)+1 from classmates where score>m.score) end,
 'total_n',(select count(*) from cohort),'total_avg',(select round(avg(score),1) from cohort),
 'total_rank',case when not m.absent and m.score is not null then (select count(*)+1 from cohort where score>m.score) end),
 'class_rates',(select coalesce(jsonb_agg(class_rate order by ord),'[]'::jsonb) from q),
 'total_rates',(select coalesce(jsonb_agg(total_rate order by ord),'[]'::jsonb) from q),
 'distribution',(select jsonb_agg((select count(*) from cohort c where greatest(0,least(9,floor(c.score*10/nullif(mp.full,0))::int))=b.i) order by b.i) from generate_series(0,9) b(i)),
 'full',mp.full
) from me m cross join maxpoints mp;
$$;
revoke all on function public.report_exam_v3(uuid,uuid) from public, anon, authenticated;

create or replace function public.get_report(t uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.results; rd public.rounds; out jsonb;
begin
 select * into r from public.results where report_token=t;
 if not found then return null; end if;
 select * into rd from public.rounds where id=r.round_id;
 select public.report_exam_v3(r.round_id,r.student_id) || jsonb_build_object(
 'student',(select name from public.students where id=r.student_id),
 'school',(select school from public.students where id=r.student_id),
 'grade',(select grade from public.students where id=r.student_id),
 'class',(select coalesce(replace(b.name,'러셀 ','')||' ','')||c.name from public.classes c left join public.branches b on b.id=c.branch_id where c.id=rd.class_id),
 'history',(select coalesce(jsonb_agg(h order by h->>'held_on',(h->>'round_no')::int),'[]'::jsonb) from (
   select public.report_exam_v3(x.id,r.student_id) h
   from public.rounds x join public.results me on me.round_id=x.id and me.student_id=r.student_id
   where x.class_id=rd.class_id and (me.sent_at is not null or x.id=rd.id)
   order by (x.id=rd.id) desc,x.held_on desc,x.round_no desc limit 20
 ) q),
 'academy',(select value-'sms' from public.app_settings where key='report')
 ) into out;
 return out;
end $$;
revoke all on function public.get_report(uuid) from public;
grant execute on function public.get_report(uuid) to anon, authenticated;
