# 프로젝트 맥락 — 2026-12-09
핵심 목적: 학생이 매 수업 지속적으로 관리받고 있음을 체감하도록 한다. 진단 → 목표 → 이행 확인 → 재평가. 매시간 학생별 종이 리포트와 학부모 온라인 리포트. 업무 자동화는 이를 위한 수단.
## 구조
- index.html: 바닐라 HTML/CSS/JS, supabase-js 호환 클라이언트. GitHub Pages 공개 리포트 ?r=성적표 토큰, ?m=월간 토큰. 직원 웹 로그인 차단.
- desktop/: Tauri Rust, prepare.mjs로 HTML 복사 및 공개 URL 치환, Windows 설치/자동 업데이트, GitHub Actions/Releases. Drive OAuth Rust 및 OS 키링, 자료실 권한 검사.
- railway/: PostgreSQL 18, GoTrue, PostgREST, API gateway. pre-deploy migrate.mjs, ops.schema_migrations. railway/README.md 참조.
- sms-server/: 솔라피 알림톡·문자, 승인 템플릿 자동 선택, 미승인시 문자. 환경 변수에 비밀값.
## 데이터/기능
profiles/branches/classes/class_staff(역할 및 반), students/enrollments/student_contacts(관리자 연락처), tests/rounds/results(정답·배점·단원·답안·성적·결시), attendance, homework_records(양호/미흡/미제출; completed는 제출 여부), school_exam_scores, clinic_sessions/bookings, lesson_logs(배운 내용·난이도), monthly_reports, message_log.
028_learning_management.sql: lesson_logs.next_task/notice, student_learning_notes(반·학생·날짜, 피드백·목표·이행 상태), student_consultations(관리자 전용). 커밋만 확인, 실제 DB 적용 미확인.
자료실 Drive 로그인/폴더 선택/공유 링크/다중 단원/텍스트 정답 추출(PDF/HWP/HWPX/DOCX, 스캔 이미지 제외). OMR 이미지/PDF, 이름 마킹, 다중 페이지, 최신 변경로그 A4 가로 여백 없는 인쇄. 스캐너 직접 연동 미확인. 장기 HWP 문제은행/시험지 작업장.
