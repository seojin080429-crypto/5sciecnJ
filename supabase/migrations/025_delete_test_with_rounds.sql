-- 시험지를 지우면 그 시험지로 본 회차와 학생 답안도 같이 지워지게
-- (전에는 on delete restrict 라서 회차가 하나라도 있으면 시험지를 지울 수 없었어요)
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.rounds'::regclass and contype = 'f'
             and confrelid = 'public.tests'::regclass
  loop
    execute format('alter table public.rounds drop constraint %I', c);
  end loop;
end $$;
alter table public.rounds add constraint rounds_test_id_fkey
  foreign key (test_id) references public.tests(id) on delete cascade;
