-- 002: 짧은 임시 비밀번호(예: 1234) 허용
-- Supabase Auth는 비밀번호를 최소 6자로 막아서, 서버(admin-users 함수)만 부를 수 있는
-- 이 함수로 비밀번호를 직접 저장해요. 브라우저(anon/로그인 사용자)는 못 불러요.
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
end $$;

revoke all on function public.admin_set_password(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_set_password(uuid, text) to service_role;
