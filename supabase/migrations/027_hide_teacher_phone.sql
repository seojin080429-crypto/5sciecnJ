-- 027: 선생님 번호를 학부모·학생 화면에서 숨기기 (선생님 요청 2026-12-09)
-- 배포 때 api가 자동 적용해요. 여러 번 실행해도 괜찮아요.
-- 학원 정보(app_settings 'report')에 저장된 문의 번호를 지워요. 성적표·월간 리포트는 이 값을 그대로 읽어 가서
-- 화면에 안 보여도 링크 응답 안에 번호가 남아 있었어요.
update public.app_settings set value = value - 'contact', updated_at = now()
where key = 'report' and value ? 'contact';
