-- 114 조교에게 메뉴 네 개 열기: 시험지·정답, 상담일지, 첫 수업 설문, 기록 내보내기 (정서진 2027-01-02)
-- 상담·설문은 담당 반(can_see_class)만. 시험지 목록은 005부터 직원 모두 읽는 공용이라 그대로예요. 전화번호와 인적사항은 지금처럼 관리자만 봐요. 여러 번 실행해도 안전해요.

-- 1) 시험지: 직원이 새로 넣을 수 있어요. 고치기는 아직 아무 반도 안 쓴 것만.
--    쓴 시험지의 정답을 고치면 화면이 회차를 다시 채점하는데, 조교는 담당 반 회차만 보여서 다른 반 점수가 옛 정답 그대로 남아요. 지우기는 관리자만.
create or replace function public.tests_in_use()
returns table (test_id uuid) language sql stable security definer set search_path = '' as $$
  select distinct r.test_id from public.rounds r where public.is_staff() and r.test_id is not null;
$$;
revoke all on function public.tests_in_use() from public, anon;
grant execute on function public.tests_in_use() to authenticated, service_role;
drop policy if exists tests_staff_insert on public.tests;
create policy tests_staff_insert on public.tests for insert to authenticated with check (public.is_staff());
drop policy if exists tests_staff_update on public.tests;
create policy tests_staff_update on public.tests for update to authenticated
  using (public.is_staff() and id not in (select u.test_id from public.tests_in_use() u)) with check (public.is_staff());

-- 2) 상담일지: 담당 반 기록을 보고 새로 써요. 고치기와 지우기는 자기가 쓴 것만.
drop policy if exists consultations_staff_select on public.student_consultations;
create policy consultations_staff_select on public.student_consultations for select to authenticated using (public.can_see_class(class_id));
drop policy if exists consultations_staff_insert on public.student_consultations;
create policy consultations_staff_insert on public.student_consultations for insert to authenticated
  with check (public.can_see_class(class_id) and created_by = auth.uid()
    and exists (select 1 from public.enrollments e where e.class_id = student_consultations.class_id and e.student_id = student_consultations.student_id));
drop policy if exists consultations_staff_update on public.student_consultations;
create policy consultations_staff_update on public.student_consultations for update to authenticated
  using (public.can_see_class(class_id) and created_by = auth.uid())
  with check (public.can_see_class(class_id) and created_by = auth.uid()
    and exists (select 1 from public.enrollments e where e.class_id = student_consultations.class_id and e.student_id = student_consultations.student_id));
drop policy if exists consultations_staff_delete on public.student_consultations;
create policy consultations_staff_delete on public.student_consultations for delete to authenticated
  using (public.can_see_class(class_id) and created_by = auth.uid());

-- 3) 첫 수업 설문: 링크와 답을 보기만 해요. 답 표(survey_answers)는 그대로 관리자만 읽고, 조교는 아래 함수로만 봐요.
--    '쌤께 하고 싶은 말'은 학생 화면에 "쌤과 관리자만 봐요"라고 적혀 있어서 내용도, 적었는지도 안 줘요. 전화번호·보호자 이름은 바뀌었다는 것만 알려요.
drop policy if exists survey_links_staff on public.survey_links;
create policy survey_links_staff on public.survey_links for select to authenticated using (public.can_see_class(class_id));
create or replace function public.survey_hide(o jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(e.key, case when e.key in ('phone', 'parent_phone', 'parent_name') and coalesce(e.value #>> '{}', '') <> '' then '"(가림)"'::jsonb else e.value end), '{}'::jsonb)
  from jsonb_each(coalesce(o, '{}'::jsonb)) e;
$$;
revoke all on function public.survey_hide(jsonb) from public, anon, authenticated;
create or replace function public.survey_answers_staff()
returns table (id uuid, class_id text, student_id uuid, before jsonb, changes jsonb, hold jsonb, hold_state text, hold_by text, consent jsonb, reopened boolean, submitted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.class_id, a.student_id, public.survey_hide(a.before), public.survey_hide(a.changes), public.survey_hide(a.hold), a.hold_state, a.hold_by,
    jsonb_build_object('more', a.consent -> 'more', 'year', a.consent -> 'year'), a.reopened, a.submitted_at
  from public.survey_answers a where public.can_see_class(a.class_id);
$$;
revoke all on function public.survey_answers_staff() from public, anon;
grant execute on function public.survey_answers_staff() to authenticated, service_role;
