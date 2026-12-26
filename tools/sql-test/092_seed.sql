-- 옛 난이도가 있는 문제 5개, 주간지 문제 3개(하나는 사람이 이미 정함), 메모 없는 문제 1개
insert into public.bank_questions (subject, category, img, memo, difficulty) values
 ('화학','own','data:image/x','옛1',1),('화학','own','data:image/x','옛2',2),('화학','own','data:image/x','옛3',3),('화학','own','data:image/x','옛4',4),('화학','own','data:image/x','옛5',5),
 ('화학','own','data:image/x','묶음:WK-CH-01_30',null),('화학','own','data:image/x','묶음:WK-CH-01_38',null),('화학','own','data:image/x','묶음:WK-CH-01_18',2),('화학','own','data:image/x',null,null);
create table public.snap as select id, code, updated_at, updated_by from public.bank_questions;
