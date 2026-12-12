-- 060: 문제 구분(자체↔사설)·과목을 바꾸면 문제 코드도 바꿔요 (정서진 12-12 결정 변경)
--   예: CH-T-26-0003 을 사설로 바꾸면 CH-P-26-00NN(그 머리의 다음 번호). 변형 문제(원본-V1)는 원본 새 코드를 따라 바뀌어요.
--   오답노트·시험지는 문제 id로 이어져 있고 코드는 볼 때 읽어서 그대로 이어져요. Drive 파일 이름은 앱이 한글 파일을 다시 올릴 때 바꿔요.
--   그 밖의 직접 코드 수정은 지금처럼 막아요.

create or replace function public.bank_questions_code()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  pre text; k int; oc text;
begin
  if tg_op = 'UPDATE' then
    new.updated_by := auth.uid();
    -- 원본 코드가 바뀌어 변형 코드를 따라 바꾸는 중(아래 bank_questions_recode_variants)
    if coalesce(current_setting('bank.recode', true), '') = '1' and new.category = 'variant' then return new; end if;
    if old.code is not null and new.code is distinct from old.code then new.code := old.code; end if;
    -- 변형 ↔ 자체·사설은 바꾸지 않아요(변형은 원본에 묶여 있어요)
    if (old.category = 'variant') <> (new.category = 'variant') then new.category := old.category; end if;
    if old.code is not null and new.category <> 'variant' and old.category <> 'variant'
       and (new.category is distinct from old.category or public.bank_subject_code(new.subject) <> public.bank_subject_code(old.subject)) then
      pre := public.bank_subject_code(new.subject) || '-' ||
             case new.category when 'own' then 'T' else 'P' end || '-' ||
             coalesce(substring(old.code from '^[A-Z0-9]+-[A-Z]-(\d{2})-'), lpad((coalesce(new.year, extract(year from now())::int) % 100)::text, 2, '0'));
      insert into public.bank_code_seq as s (prefix, n) values (pre, 1)
        on conflict (prefix) do update set n = s.n + 1 returning n into k;
      new.code := pre || '-' || lpad(k::text, 4, '0');
    end if;
    return new;
  end if;
  if new.category = 'variant' and new.origin_id is not null then
    select code into oc from public.bank_questions where id = new.origin_id;
  end if;
  if oc is not null then
    select coalesce(max(variant_no), 0) + 1 into k from public.bank_questions where origin_id = new.origin_id;
    new.variant_no := k;
    new.code := oc || '-V' || k;
  else
    pre := public.bank_subject_code(new.subject) || '-' ||
           case new.category when 'own' then 'T' when 'variant' then 'V' else 'P' end || '-' ||
           lpad((coalesce(new.year, extract(year from now())::int) % 100)::text, 2, '0');
    insert into public.bank_code_seq as s (prefix, n) values (pre, 1)
      on conflict (prefix) do update set n = s.n + 1 returning n into k;
    new.code := pre || '-' || lpad(k::text, 4, '0');
  end if;
  return new;
end $$;
revoke all on function public.bank_questions_code() from public, anon, authenticated;

-- 원본 코드가 바뀌면 변형 코드(원본-Vn)도 따라 바꾸고, 그 한글 파일은 Drive에 다시 올리게 표시해요
create or replace function public.bank_questions_recode_variants()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.code is distinct from old.code and new.code is not null then
    perform set_config('bank.recode', '1', true);
    update public.bank_questions v set code = new.code || '-V' || coalesce(v.variant_no, 1) where v.origin_id = new.id;
    perform set_config('bank.recode', '', true);
  end if;
  return null;
end $$;
revoke all on function public.bank_questions_recode_variants() from public, anon, authenticated;
create trigger bank_questions_recode_variants after update on public.bank_questions
  for each row execute function public.bank_questions_recode_variants();
