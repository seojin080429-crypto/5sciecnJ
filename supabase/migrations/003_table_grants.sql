-- 새 Supabase 프로젝트는 public 테이블 권한이 자동으로 안 붙음. RLS 정책이 실제 접근을 막음.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.profiles, public.branches, public.classes, public.class_staff to authenticated;
grant all on public.profiles, public.branches, public.classes, public.class_staff to service_role;
