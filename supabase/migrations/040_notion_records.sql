-- 040 운영실 기록 → 선생님 노션 (정서진 요청 2026-12-09 "웬만한 운영실 기록은 다 옮겨두렴")
-- api 서버(notion-records.mjs)가 반·학생·수업 기록·주간 요약·시험 성적·학교 시험·클리닉·월말 평가를
-- 노션 데이터베이스로 한 방향으로 보내요. 이 표는 "어느 기록을 어느 노션 줄로 보냈는지"와 내용 지문(hash)만 기억해요.
-- 화면·조교는 이 표를 못 봐요(ops 스키마, 권한 없음).
create schema if not exists ops;
create table if not exists ops.notion_rows (
 kind text not null,
 row_key text not null,
 page_id text not null,
 hash text not null,
 synced_at timestamptz not null default now(),
 primary key (kind, row_key)
);
revoke all on ops.notion_rows from public, anon, authenticated;
