-- 018: 앱에서 알림톡·문자를 한 번에 보낼 때 결과를 발송 기록(message_log)에 남겨요.
-- 여러 번 실행해도 괜찮아요.
alter table public.message_log add column if not exists channel     text;  -- 알림톡 / 문자 (비어 있으면 예전처럼 복사·휴대폰 문자)
alter table public.message_log add column if not exists status      text;  -- accepted(접수) / delivered(도착) / failed(실패) / test(시험 모드)
alter table public.message_log add column if not exists provider_id text;  -- 솔라피 메시지 ID
alter table public.message_log add column if not exists group_id    text;  -- 솔라피 그룹 ID
alter table public.message_log add column if not exists error       text;
create index if not exists message_log_provider_idx on public.message_log (provider_id);
notify pgrst, 'reload schema';
