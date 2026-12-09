-- 037 첫 로그인·비밀번호 초기화 뒤 새 비밀번호로 바꾸기 전에는 운영실을 못 쓰게 해요.
-- 011 에 같은 내용이 있었지만 옛 Supabase 에 적용된 적이 없고, Railway 이관 때 기준점(018)으로
-- '적용됨' 처리돼서 실제 DB 에는 없었어요. 그래서 화면의 변경 창이 한 번도 뜨지 않았어요.
-- (011 의 연락처 중복 제약은 021 에서 풀었으니 여기서는 비밀번호 부분만 다시 만들어요.)
--
-- 표시 위치: auth.users.raw_app_meta_data.ops_initial_password = true
--   app_metadata 는 본인이 고칠 수 없어서 profiles 보다 안전해요.
-- 켜지는 때: 관리자 계정 만들기·비밀번호 초기화(admin_set_password, 서버만 부름)
-- 꺼지는 때: 본인이 새 비밀번호로 바꿀 때(로그인 서버가 encrypted_password 를 바꾸면 트리거가 지움)
-- 예전 계정: 지금 비밀번호가 1234 이면 표시가 없어도 바꾸라고 해요.

create or replace function public.clear_initial_password_flag()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb) - 'ops_initial_password';
  end if;
  return new;
end $$;
revoke all on function public.clear_initial_password_flag() from public, anon, authenticated;
drop trigger if exists ops_clear_initial_password on auth.users;
create trigger ops_clear_initial_password before update of encrypted_password on auth.users
for each row execute function public.clear_initial_password_flag();

-- 비밀번호 저장 → (트리거가 표시를 지운 뒤) 표시 켜기. 두 번 나눠서 update 해요.
create or replace function public.admin_set_password(uid uuid, pw text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if length(coalesce(pw, '')) < 4 then
    raise exception '비밀번호는 4자 이상이어야 해요';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(pw, extensions.gen_salt('bf')),
         updated_at = now()
   where id = uid;
  update auth.users
     set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"ops_initial_password":true}'::jsonb
   where id = uid;
end $$;
revoke all on function public.admin_set_password(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_set_password(uuid, text) to service_role;

-- 같은 판단을 한 곳에서: 표시가 켜져 있거나 비밀번호가 아직 1234
create or replace function public.ops_needs_new_password(u auth.users)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(u.raw_app_meta_data->>'ops_initial_password', 'false') = 'true'
      or (u.encrypted_password like '$2%'
          and extensions.crypt('1234', u.encrypted_password) = u.encrypted_password);
$$;
revoke all on function public.ops_needs_new_password(auth.users) from public, anon, authenticated;

-- 로그인한 본인: 바꿔야 하나?
create or replace function public.must_change_initial_password()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select public.ops_needs_new_password(u) from auth.users u where u.id = auth.uid()), false);
$$;
revoke all on function public.must_change_initial_password() from public, anon, authenticated;
grant execute on function public.must_change_initial_password() to authenticated;

-- 관리자 화면: 아직 새 비밀번호로 안 바꾼 계정 id 목록 (관리자만)
create or replace function public.admin_password_pending()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u
   where public.is_admin() and public.ops_needs_new_password(u);
$$;
revoke all on function public.admin_password_pending() from public, anon, authenticated;
grant execute on function public.admin_password_pending() to authenticated;
