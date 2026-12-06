-- 011: 첫 로그인 비밀번호 변경 안내와 학생/학부모 연락처 중복 방지.
-- 기존 002의 관리자 비밀번호 초기화 함수와 호환. Edge Function 재배포 불필요.
begin;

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

create or replace function public.must_change_initial_password()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select (coalesce(u.raw_app_meta_data->>'ops_initial_password','false') = 'true')
      or case when u.encrypted_password like '$2%' then
        extensions.crypt('1234', u.encrypted_password) = u.encrypted_password
      else false end
    from auth.users u where u.id = auth.uid()
  ), false);
$$;
revoke all on function public.must_change_initial_password() from public, anon, authenticated;
grant execute on function public.must_change_initial_password() to authenticated;

-- 기존 중복 기록은 보존하되 신규 입력/수정에는 적용.
do $$ begin
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid='public.student_contacts'::regclass and conname='student_contacts_distinct_phone') then
    alter table public.student_contacts add constraint student_contacts_distinct_phone check (
      nullif(regexp_replace(coalesce(phone,''),'[^0-9]','','g'),'') is null
      or nullif(regexp_replace(coalesce(parent_phone,''),'[^0-9]','','g'),'') is null
      or regexp_replace(phone,'[^0-9]','','g') <> regexp_replace(parent_phone,'[^0-9]','','g')
    ) not valid;
  end if;
end $$;
commit;
