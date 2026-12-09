# 최신 인수인계 — 2026-12-09
최신 문서 AGENTS.md, PROJECT_CONTEXT.md, DECISIONS.md, TASKS.md 우선.
- 브랜치 claude/project-thread-uphn8c. 문서 작성 전 HEAD 778aafda652095b3b0fa27336d0ef279767fe1ab.
- Claude 중단 상태(사용자 확인). 변경로그 및 화면상 v0.1.41 검수 신청 버튼, v0.1.40 A4 가로 OMR. 실제 최신 배포 및 검수 결과 확인 필요.
- Railway 백엔드 사용. DB는 Railway pre-deploy, 옛 Supabase SQL Editor 안내는 폐기. railway/README.md 참고.
- 수업 관리 및 학생 프로필 최우선. 028 SQL은 Railway production에 적용 완료. 2026-12-09 18:39:50 KST, `778aafd` 배포 로그에서 `적용 완료: 028_learning_management.sql`을 확인했어요. 운영 API에서 새 스키마와 비로그인 접근 거부를 확인했고, 로그인 역할별 RLS 검증 및 UI 구현은 남아 있어요. [Railway 배포](https://railway.com/project/37d98311-2492-45fe-84c0-f317c526621b/service/abd36f08-3c7d-42c4-9db0-0d102e21fc50?id=06e7b84d-7bfe-4a95-8630-490256250d8f) TASKS.md 순서로 개발.
- Claude 비공개 스레드 전문 접근 불가. GitHub 코드/문서, 사용자 제공 화면, ChatGPT 대화 기반. 추측 금지.
- 이전 HANDOFF 원본은 위 HEAD의 Git 이력에 보존. 이전 내용은 현행 운영과 다를 수 있음.
- 기존 UI 공통 함수 NAV, route, acadGuard, live, myClasses, loadClasses, pickStudents, clsPicker, classTiles, fetchAll, dialog, toast 재사용.
- 디자인: 다크 #030710/#cce9ff/#7fc8ff, 라이트 #f2faff/#030710/#006ddd, JetBrains Mono 및 Inter/Pretendard, 컨트롤 7px/카드 18px. 실제 CSS 우선.
- 테스트: 가짜 Supabase 객체/Playwright, 라이트/다크/390px, Railway rehearsal 확인.
