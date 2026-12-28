-- 099 조교 근무 기록: 금액 대신 '몇 시부터 몇 시까지'만 적어요(정서진 2026-12-28).
-- 예전에 금액으로 적은 줄은 지우거나 바꾸지 않아요. 여러 번 실행해도 안전해요.
alter table public.staff_payroll add column if not exists start_time time;
alter table public.staff_payroll add column if not exists end_time time;
alter table public.staff_payroll alter column amount drop not null;
alter table public.staff_payroll drop constraint if exists staff_payroll_hours_check;
alter table public.staff_payroll add constraint staff_payroll_hours_check check (
  (start_time is null) = (end_time is null)
  and (end_time is null or end_time > start_time)
  and (start_time is not null or amount is not null));

-- 화면에 그대로 보이는 안내 문구를 주려고 트리거로도 확인해요. 누가 누구 것을 쓸 수 있는지는 059 의 RLS 그대로예요.
create or replace function public.staff_payroll_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare boss boolean := auth.uid() is null or public.is_admin(); hit record;
begin
  if not boss then
    if new.user_id is distinct from auth.uid() then raise exception '본인 근무만 적을 수 있어요.' using errcode = '42501'; end if;
    if tg_op = 'INSERT' then
      if new.amount is not null then raise exception '이제 금액은 적지 않고 근무 시각만 적어요. 앱을 업데이트하고 다시 적어 주세요.' using errcode = '42501'; end if;
    elsif new.amount is distinct from old.amount then raise exception '금액은 바꿀 수 없어요.' using errcode = '42501'; end if;
  end if;
  if new.start_time is null and new.end_time is null and new.amount is not null then return new; end if;
  if new.start_time is null or new.end_time is null then raise exception '시작한 시각과 끝난 시각을 모두 적어 주세요.' using errcode = '23514'; end if;
  if new.end_time <= new.start_time then raise exception '끝난 시각이 시작한 시각보다 늦어야 해요.' using errcode = '23514'; end if;
  select x.start_time as s, x.end_time as e into hit from public.staff_payroll x
    where x.user_id = new.user_id and x.day = new.day and x.id <> new.id and x.start_time < new.end_time and x.end_time > new.start_time
    order by x.start_time limit 1;
  if found then raise exception '이미 적은 시간과 겹쳐요 (% ~ %).', left(hit.s::text, 5), left(hit.e::text, 5) using errcode = '23505'; end if;
  return new;
end $$;
revoke all on function public.staff_payroll_guard() from public, anon, authenticated;
drop trigger if exists staff_payroll_guard on public.staff_payroll;
create trigger staff_payroll_guard before insert or update on public.staff_payroll for each row execute function public.staff_payroll_guard();

do $$ begin raise notice '근무 기록: 전체 %줄 · 금액으로 적은 예전 줄 %줄(그대로 둠)', (select count(*) from public.staff_payroll), (select count(*) from public.staff_payroll where amount is not null); end $$;
