# 최신 인수인계 — 2026-12-09
최신 문서 AGENTS.md, PROJECT_CONTEXT.md, DECISIONS.md, TASKS.md 우선.
- 브랜치 claude/project-thread-uphn8c. 문서 작성 전 HEAD 778aafda652095b3b0fa27336d0ef279767fe1ab.
- Claude 중단 상태(사용자 확인). 변경로그 및 화면상 v0.1.41 검수 신청 버튼, v0.1.40 A4 가로 OMR. 실제 최신 배포 및 검수 결과 확인 필요.
- Railway 백엔드 사용. DB는 Railway pre-deploy, 옛 Supabase SQL Editor 안내는 폐기. railway/README.md 참고.
- 수업 관리 및 학생 프로필 최우선. 028 SQL은 Railway production에 적용 완료. 2026-12-09 18:39:50 KST, `778aafd` 배포 로그에서 `적용 완료: 028_learning_management.sql`을 확인했어요. 운영 API에서 새 스키마와 비로그인 접근 거부를 확인했고, 운영 로그인 계정을 사용한 권한 검증은 남아 있어요. [Railway 배포](https://railway.com/project/37d98311-2492-45fe-84c0-f317c526621b/service/abd36f08-3c7d-42c4-9db0-0d102e21fc50?id=06e7b84d-7bfe-4a95-8630-490256250d8f) TASKS.md 순서로 개발.
- Claude 비공개 스레드 전문 접근 불가. GitHub 코드/문서, 사용자 제공 화면, ChatGPT 대화 기반. 추측 금지.
- 이전 HANDOFF 원본은 위 HEAD의 Git 이력에 보존. 이전 내용은 현행 운영과 다를 수 있음.
- 기존 UI 공통 함수 NAV, route, acadGuard, live, myClasses, loadClasses, pickStudents, clsPicker, classTiles, fetchAll, dialog, toast 재사용.
- 디자인: 다크 #030710/#cce9ff/#7fc8ff, 라이트 #f2faff/#030710/#006ddd, JetBrains Mono 및 Inter/Pretendard, 컨트롤 7px/카드 18px. 실제 CSS 우선.
- 테스트: 가짜 Supabase 객체/Playwright, 라이트/다크/390px, Railway rehearsal 확인.

## 수업 관리 첫 화면
- 직원 앱의 수업 진행 메뉴에 수업 관리(`#lessons/<반>/<날짜>`)를 추가했어요. 반·날짜를 선택해 출결·숙제 기록 집계와 시험 회차를 보고 기존 화면으로 이동할 수 있어요.
- 수업 기록의 배운 내용·다음 과제·공지와 학생별 피드백·목표·이행 상태를 저장해요. 수정한 내용만 전송해 다른 필드를 보존하고, 저장하지 않은 입력이 있을 때 화면 이동을 확인해요.
- 관리자 기록 내보내기에 수업 기록·학생 학습 기록 시트를 추가했어요.
- 로컬 PostgreSQL(PGlite)에 028 SQL을 적용하고 가상 학생으로 관리자, 담당 조교, 미배정 조교, 비로그인 권한을 확인했어요. 로컬 DOM 검증에서 저장 실패·재시도와 미저장 입력 보호를 확인했어요.
- 운영 로그인 계정과 라이트·다크·390px 화면 확인은 남아 있어요. 학생 통합 프로필은 다음 작업이에요.

## Windows v0.1.42 및 알림톡 검수
- GitHub Actions #44가 성공했고, v0.1.42 Windows x64 설치 파일·자동 업데이트 서명 파일·latest.json 게시를 확인했어요. [릴리스](https://github.com/seojin080429-crypto/5sciecnJ/releases/tag/v0.1.42)
- 알림톡은 솔라피 콘솔에서 수동 등록해요. 기존 자동 신청은 운영 카테고리와 맞지 않아 실패했고, 자동 신청 코드 변경 및 재신청은 배포하지 않았어요. 검수 승인 상태는 수동 등록 후 확인해요.


## OMR 답안지 인식 보완
- 25문항 답안지가 50문항 회차에서 잘못 채점되는 현상을 재현했어요. 답란 배치가 일치하지 않으면 채점하지 않고 확인 안내를 보여 줘요. 새 답안지에는 전체 문항 수와 선택지 수를 코드로 인쇄해 인접 문항 수의 차이도 검사해요.
- 회전 사진에서 검은 모서리 표시를 더 잘 찾도록 조정했어요. 학생 매칭, 기존 답안 확인·수정과 저장 흐름은 기존 동작을 사용해요.
- 제공된 25문항 미리보기의 읽은 답을 육안 확인 값과 비교했고, 50문항 설정은 차단했어요. 가상 답안지에서 90°/180° 회전, 비스듬한 사진, 원근 왜곡, 그림자, 낮은 해상도, 빈 답안과 여러 쪽을 확인했어요. 실제 카메라 원본과 스캔 PDF로 설치 앱에서 재확인해요.
- Windows v0.1.43 빌드 #45가 성공했고, 설치 파일과 서명된 자동 업데이트 파일 게시를 확인했어요. [릴리스](https://github.com/seojin080429-crypto/5sciecnJ/releases/tag/v0.1.43)
