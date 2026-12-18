-- 079 문제은행 그림 칸(img·sol_img)이 Drive 주소도 받게 (077 다음, 정서진 2026-12-18 "구글드라이브에 저장만 하고, 서버에는 주소만")
-- 046의 칸 제한(img like 'data:image/%')이 남아 있으면 앱이 그림을 /files 주소로 바꿔 저장할 때 모두 실패해요.
-- 예전 data: 값은 그대로 두고(지우지 않아요), 서버 주소(https://…/files/<id>, 500자까지)도 받게만 바꿔요.
do $$
declare c text;
begin
  for c in select con.conname from pg_constraint con
    join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
    where con.conrelid = 'public.bank_questions'::regclass and con.contype = 'c' and a.attname in ('img', 'sol_img')
  loop execute format('alter table public.bank_questions drop constraint %I', c); end loop;
end $$;
alter table public.bank_questions add constraint bank_questions_img_check
  check (img is null or img like 'data:image/%' or (img ~ '^https://' and length(img) <= 500));
alter table public.bank_questions add constraint bank_questions_sol_img_check
  check (sol_img is null or sol_img like 'data:image/%' or (sol_img ~ '^https://' and length(sol_img) <= 500));
