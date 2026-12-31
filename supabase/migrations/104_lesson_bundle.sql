-- 104 전 과목 수업 PPT 통합본을 자료실에 (정서진 2026-12-31 "운영실에 준석쌤 html 최신버전으로 올려두기", "준석쌤 통합 html을 배포하는걸 추천해")
--   · 강의실 컴퓨터·노트북에서 앱 설치 없이 크롬·엣지로 여는 짧은 고정 주소: 서버의 /ppt/<short>
--   · short 는 여기(공개 저장소)에 적지 않고 DB에서 무작위로 만들어요. 자료실의 '2027 윈터 수업 PPT 통합본' 링크로 봐요.
--   · 파일은 Drive 'DB 파일/수업 자료/통합본'의 압축본(.br) 하나. DB에는 주소와 SHA-256 만 있어요.
--   · 새 판을 올릴 때: 다음 번호 SQL에서 code '통합본' 줄의 br_id·br_bytes·br_sha256·html_bytes·html_sha256 만 바꿔요. 주소는 그대로예요.
alter table ops.lesson_import add column if not exists short text;
create unique index if not exists lesson_import_short on ops.lesson_import(short) where short is not null;

insert into ops.lesson_import (code, subject, title, br_id, br_bytes, br_sha256, html_bytes, html_sha256, short)
select '통합본', '전 과목', '2027 윈터 수업 PPT 통합본 (전 과목)', '1lJuTfPYUgfJG1d0P9R9dEHomNhBPFI9J',
  51504426, '0c202015b6c948b8a79ffab5280111ee210b720019dc24a2ac49763322653d8c',
  82039557, 'acaf6b8efde50c4e638cea33e8a65342627f84f649177a9b919ef58bb347acaa',
  (select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + get_byte(b.v, i) % 31, 1), '' order by i)
     from (select sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')) v) b, generate_series(0, 7) i)
on conflict (code) do nothing;

do $$ begin
  if not exists (select 1 from ops.lesson_import where code = '통합본' and short ~ '^[a-z2-9]{8}$') then raise exception '통합본 줄이 이상해요'; end if;
end $$;
