-- 109 직원 권한 두 가지를 서버에서도 막아요 (2027-01-01 점검)
-- ① 첫 비밀번호를 바꾸기 전에는 화면뿐 아니라 API 를 직접 불러도 기록을 못 봐요.
-- ② 리포트 줄(weekly_reports·monthly_reports)의 학생을 다른 반 학생으로 바꿔 그 학생 정보를 보는 길을 막아요.

-- ① 표시(ops_initial_password)만 봐요. 비밀번호를 대조하는 계산(bcrypt)은 느려서 줄마다 불리는 is_staff() 안에 넣으면 안 돼요.
--    그래서 지금 1234 인 예전 계정에는 여기서 한 번 표시를 달고, 앞으로는 비밀번호가 바뀔 때 트리거가 판단해요.
create or replace function public.clear_initial_password_flag()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb) - 'ops_initial_password';
    if new.encrypted_password like '$2%' and extensions.crypt('1234', new.encrypted_password) = new.encrypted_password then
      new.raw_app_meta_data := new.raw_app_meta_data || '{"ops_initial_password":true}'::jsonb;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.clear_initial_password_flag() from public, anon, authenticated;

update auth.users u
   set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || '{"ops_initial_password":true}'::jsonb
 where coalesce(u.raw_app_meta_data->>'ops_initial_password', 'false') <> 'true' and public.ops_needs_new_password(u);

create or replace function public.ops_password_ready(uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from auth.users u where u.id = uid and u.raw_app_meta_data->>'ops_initial_password' = 'true');
$$;
revoke all on function public.ops_password_ready(uuid) from public, anon, authenticated;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active) and public.ops_password_ready(auth.uid());
$$;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and active) and public.ops_password_ready(auth.uid());
$$;
create or replace function public.can_see_class(cid text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or (exists (
    select 1 from public.class_staff cs
    join public.profiles p on p.id = cs.user_id
    where cs.user_id = auth.uid() and cs.class_id = cid and p.active) and public.ops_password_ready(auth.uid()));
$$;

-- ② 앱이 고치는 칸만 열어요: 보낸 시각, 월간의 선생님 한마디. 반·학생·토큰은 만든 뒤 못 바꿔요
revoke update on public.weekly_reports from authenticated;
grant update (sent_at) on public.weekly_reports to authenticated;
revoke update on public.monthly_reports from authenticated;
grant update (comment, sent_at, updated_at) on public.monthly_reports to authenticated;
