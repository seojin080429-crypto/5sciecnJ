# 5CIENCE 운영실 — 공통 개발 지침
시작할 때 HANDOFF.md, PROJECT_CONTEXT.md, DECISIONS.md, TASKS.md를 읽고 실제 코드와 대조한다. 최신 코드와 명시적인 사용자 결정 우선.
- 기본 브랜치 claude/project-thread-uphn8c. 사용자는 직접 커밋·푸시 선호. 시작 전 git status/fetch 및 HEAD 확인, 강제 푸시 금지.
- 직원 앱은 Tauri, 공개 리포트는 GitHub Pages, 백엔드는 Railway. 옛 Supabase에 신규 DB 변경을 적용하지 않는다.
- 기존 NAV, route(), acadGuard(), live(), myClasses(), fetchAll(), clsPicker 및 공용 CSS 재사용. 한국어 해요체와 라이트/다크 디자인 유지.
- DB는 supabase/migrations/ 다음 번호 SQL. 기존 적용 파일 변경 금지. RLS, 담당 반 제한, GRANT, anon 차단 필수. Railway 적용 기록 확인.
- 공개 저장소에 학생 정보, 연락처, 상담 내용, 리포트 토큰, 비밀 키를 넣지 않는다. 가상 데이터로 테스트. 연락처 및 상담은 관리자 제한. 실제 메시지 발송/검수는 임의 테스트 금지.
- 신규 기록은 기간별 엑셀 내보내기에 포함. 반 선택은 select[data-cls].
- JS 구문 검사, 가능한 자동 테스트, 관리자/조교 권한, 라이트/다크 화면 검증. 미실시 테스트 명시.
- 배포 시 desktop/CHANGELOG.md, desktop/src-tauri/tauri.conf.json 버전 및 서명된 릴리스 확인. 커밋과 실제 배포 구분.
- 종료 시 HANDOFF.md/TASKS.md 갱신, 합의 변경 시 DECISIONS.md 갱신.
