# 최신 인수인계 — 2026-12-09
- **공지 미리보기 자리와 긴 확인 창 고침 (0.1.110, DB 변경 없음, 2027-01-02, 대표 요청)**: 학생 전달사항 목록(0.1.107)의 `.nt` 스타일이 공지 발송 화면의 `.nt`를 덮어 미리보기가 세로 가운데로 밀려 있었음. 전달사항 쪽을 `.nt-list .nt`로 좁힘. dialog()의 글만 있는 창은 `.modal.ask`로 높이를 화면 안에 묶고 글만 스크롤(업데이트 창 단추가 화면 밖으로 밀리던 것).
- **배운 내용 자동저장 고침 (0.1.109, DB 변경 없음, 2027-01-02, 감사에서 나옴)**: saveLesson이 값을 700ms 뒤에 읽어, 그사이 날짜·반을 바꾸면 앞 수업 기록이 덮일 수 있었음. 반·날짜마다 값을 바로 잡아 두고(lessonWait), 다른 수업을 부르기 전에 flushLesson으로 먼저 저장. 불러오기 전이나 실패했을 때는 st.lessonKey가 비어 저장하지 않음. 시험: tools/test-safe-input.mjs.
- **공지 템플릿 두 개 숨김 (0.1.109, DB 변경 없음, 2027-01-02, 대표 요청)**: 월말 종합 평가(monthly)·시험 결과 안내(test)를 smsView TPL_OFF로 목록에서만 뺌. 코드와 예전 발송 기록·링크는 그대로. 회차 화면 '시험 결과 보내기'(#sms/<회차>)는 수업 종합 리포트를 그 회차와 시험 날짜로 엶. 월간 리포트의 선생님 한마디는 종합 리포트에서 월간 링크를 골랐을 때 '한마디' 단추로 적음(관리자만).
- **공지 발송 미리보기가 명단을 따라감 (0.1.109, DB 변경 없음, 2027-01-02, 대표 요청)**: index.html smsView의 followPreview. 명단을 내린 만큼에 맞는 줄의 학생으로 미리보기를 바꾸고 그 줄을 칠함(.nrow.on). 폭 980px 이하에서는 미리보기가 명단 아래에 있어 따라가지 않음. 긴 글은 미리보기 칸 안에서 스크롤.
- **조교에게 메뉴 네 개 열기 (0.1.109, DB 114, 2027-01-02, 대표 결정)**: 시험지·정답, 상담일지, 첫 수업 설문, 기록 내보내기를 ta 도 봄. 상담·설문·내보내기는 담당 반만. 시험지 목록과 정답은 반 구분이 없는 공용이라 전체가 보임(채점에 쓰느라 DB 005부터 직원 모두 읽을 수 있었음). 시험지는 조교가 새로 넣고 아직 안 쓴 것만 고침(쓴 시험지는 tests_in_use()로 서버에서 막음: 정답을 바꾸면 화면이 회차를 다시 채점하는데 조교는 다른 반 회차가 안 보여 점수가 어긋남), 삭제는 관리자. 상담은 담당 반 것을 보고 쓰며 고치기·삭제는 자기 것만. 설문은 보기와 링크 복사만, survey_answers_staff()로 번호·보호자 이름은 「(가림)」, 「쌤께 하고 싶은 말」은 아예 안 줌(학생 화면에 쌤과 관리자만 본다고 적혀 있음). 내보내기는 번호·보호자·문자 발송 기록·근무·이력·백업 없음(월말·주차별 리포트의 보낸 시각은 조교도 리포트 화면에서 보는 값이라 그대로 있음). 주차별 리포트·학생 이력·쌤 확인 기록만 고르면 '하나 이상 골라 주세요'로 막히던 것도 고침. 시험: tools/test-staff-menus.mjs(권한), tools/test-consult.mjs(화면). 113은 다른 작업(수업 HTML 0102)이 씀. 다음 DB 번호는 115.
- **숙제 이행도 기준 적음 (0.1.109, DB 변경 없음, 2027-01-02, 대표 결정)**: 80% 이상 했으면 양호, 80%보다 적으면 미흡, 아예 안 냈으면 미제출. index.html HW_RULE 한 곳에 두고 숙제 검사 목록·반 화면, 월간 기록의 숙제 입력 칸이 같이 씀. 튜토리얼 글도 고침. 판정은 지금처럼 사람이 누름(자동 계산 아님). 학부모에게 가는 글에는 기준을 넣지 않음.
- **알림톡 실패 때 문자 대체 끔 (2027-01-02, 대표 결정)**: 발송 서버 한 줄(disableSms: true)은 daca1ef로 먼저 반영함, 화면 표시와 once.mjs 쪽은 0.1.109와 함께. sms-server가 늘 disableSms: true로 보냄(앱이 보낸 값은 무시, 옛 앱도 같이 적용). 앱은 '안 보내짐'과 이름을 보여 줌(failNames, 클리닉 투표는 showFails: 최근 7일 기록의 결과 확인). 결과에서 실패로 확인되면 once.mjs의 기억을 지워 바로 다시 보낼 수 있음. 승인된 알림톡이 없는 템플릿을 처음부터 문자로 보내는 것은 그대로.
- **점검에서 나온 것 고침 (0.1.109, DB 109, 2027-01-01)**: 공용 함수 guardEdits(저장 안 한 입력 지키기: 메뉴 이동·창 닫기), busyVeil(화면 잠그기), hasUnsaved. 새 입력 화면은 guardEdits 를 쓰면 돼요. 주관식 틀림 표시는 정답이 X 인 문항만 '✗'로 저장(saMark), 이미 맞은 답은 다시 읽지 않음(saFix). 발송 화면 loadRound 는 차례로 실행하고 st.loading·st.loadErr 일 때 보내기를 잠금. sms-server/once.mjs 가 같은 사람·같은 내용을 10분(결과 모름은 30분) 동안 다시 안 보냄(서버 메모리라 서버가 다시 켜지거나 여러 대로 늘리면 못 막음. 그때는 화면의 '보냈는지 확인 못 함' 경고만 남음). 응답의 dup·unknown 은 화면이 씀. DB 109: is_staff·is_admin·can_see_class 가 첫 비밀번호 표시(ops_initial_password)를 봄, 반영 순서는 DB 109 먼저(Railway 가 배포 전에 적용), 그다음 api·sms-server. 리포트 표는 앱이 고치는 칸만 UPDATE 허용. 리포트 표에 앱이 고칠 칸을 늘리면 칸 권한(GRANT)도 같이 늘려야 해요. 출시 워크플로는 desktop/boot-check.mjs 가 통과해야 설치 파일을 만듦. 시험: tools/test-safe-input.mjs, tools/test-staff-guard.mjs, sms-server/test.mjs·test-class.mjs. 안 해 본 것: Rust 컴파일(cargo 없음), OMR 사진을 올린 뒤의 이동 경고, 실제 앱 창, 실제 발송.
- **수강이 끝난 학생 정보 정리 (0.1.108, DB 108, 2026-12-31)**: 설문 화면 아래 eraseCard. privacy_due()가 설문을 낸 퇴원 학생만 골라 more/contact/all 단계를 정하고, privacy_erase(sid, want)가 서버에서 한 번 더 확인하고 지움. 저절로 지우지 않음. privacy_log에는 시각·종류·누른 사람만 남김. Drive 백업 엑셀과 솔라피 기록은 안 지워짐. 설문을 안 낸 학생은 다루지 않음. 시험: tools/test-consult.mjs.
- **학생 전달사항 (0.1.107, DB 107, 2026-12-31)**: index.html noticeCard를 출결(#att-notice)과 수업 관리(#lesson-notice)가 같이 씀. 표 student_notices, can_see_class 권한, 적은·전한 사람은 트리거가 채움. 전하지 못한 것은 날짜와 상관없이 그 반의 모든 날짜에 보임. 다른 반 수업에 빠진 학생이면 '전해 줄 수업'의 반에 적음. 시험: tools/test-consult.mjs.
- **첫 수업 설문 고침 (2027-01-01, DB 변경 없음, 0.1.109보다 먼저 따로 반영)**: 보호자 이름을 묻지 않음(명부의 이름은 그대로 둠), 보호자 휴대전화+관계를 한 줄에, '아이디가 없어요'를 누르면 안내. 링크가 열려 있으면 학생이 스스로 다시 냄: 예전 답은 reopened=true, 확인 안 한 hold는 새 답으로 이어지고 하고 싶은 말은 비우면 이어짐. 열쇠에 마지막 답 id가 들어가 두 번 눌러도 하나만 받음. 학생 화면은 railway/api/survey.mjs·survey-page.mjs 두 파일뿐이라 109나 새 앱 없이 먼저 반영할 수 있음. index.html의 '앞서 낸 것'은 0.1.109와 함께. 남은 것: 보호자 번호는 확인 뒤, 관계는 바로 바뀌어서 번호를 '그대로 두기'하면 관계만 바뀐 채 남음(survey_hold를 고치는 DB 변경이 필요, 다음 번호 110).
- **첫 수업 설문 (0.1.107, DB 106, 2026-12-31)**: 관리자 화면 `#survey`(index.html surveyView), 학생 화면 `/s/<16자>`(railway/api/survey.mjs·survey-page.mjs). 이름+학생/보호자 번호로 들어감(명단은 안 보여 줌), 번호·보호자 이름은 가림, 틀린 횟수 제한은 서버 메모리. 이름·반·두 전화번호는 hold → `survey_hold()`로 관리자가 반영, '반'은 표시만 되고 수강 반은 직접 옮김. 나이는 묻지 않음(학원에 만 14세부터 등록, 대표 12-31). 명부 생일이 14세 미만일 때만 막음. 번호 소유 확인(문자 인증)은 없음. 받는 곳·문의처는 링크를 만들 때 적음. 보관 기간은 survey.mjs consentText에 고정(선택 정보는 수강 끝나면 바로, 연락처 3개월, 성적·상담은 동의하면 1년). 지우기는 DB 108. 시험: tools/test-survey.mjs, test-consult.mjs(설문 화면 포함).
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



## 조교 계약서 PDF·첫 수업 상담 (v0.1.106, DB 105, Claude 2026-12-31)
- 정서진: "조교 주민 번호, 계좌 있는 곳에 계약서 파일 저장할 수 있게 PDF 넣는 칸 만들기", "첫 수업 상담 일지 기능 한번 더 확인하기".
- 계약서: `POST /staff-private/contract-{add,get,del}`(관리자만). 서버가 AES-256-GCM(STAFF_DATA_KEY)으로 바꿔 Drive 'DB 파일/조교 계약서(암호)'에 두고 ops.staff_contracts 에는 이름·크기·지문·Drive 번호만. Drive에서 직접 열면 안 읽혀요. 열쇠를 잃으면 계약서도 못 살려요. '모두 지우기'로는 안 지워져요.
- 상담일지: 주제 '첫 수업 상담', 적던 중 창 밖·Esc로 안 닫힘, 날짜 없는 후속 조치도 남음으로 셈.
- 계약서가 남은 계정은 못 지워요(DB on delete restrict, 화면 안내). 지우다가 DB가 실패하면 줄이 남고 다시 누르면 돼요. 넣다가 저장 여부를 모르게 끊기거나 Drive 정리도 안 되면 암호 파일이 남고 로그에 `<계약서 id>.bin`이 찍혀요. 바로 지우지 말 것: 늦게 저장됐을 수 있어요. 하루 뒤 ops.staff_contracts 에서 그 id 와 Drive 파일 번호(drive_id)를 찾아, 둘 다 없을 때만 휴지통으로.
- 시험: tools/test-staff-contract.mjs 34개, tools/test-staff-info.mjs 27개, tools/test-consult.mjs 23개. 로컬 시험 DB와 가짜 Drive예요. 실제 Drive로는 아직 안 해 봤어요.

## 수업 PPT 통합본과 강의별 69개를 수정0101 판으로 (DB 112, Claude 2027-01-02, 배포 결과는 서버 로그 '수업 HTML 가져오기 끝'과 '통합본'으로 확인)
- 정서진: "운영실 자료실의 수업 PPT도 수정0101로 바꾸고 서버에 반영할까요?" → "ㅇㅇ". 밝은 면 위 글자를 검은 글자+흰 테두리로, 화학 줄바꿈·정렬·NOF 모형, 통합본에서 화학 1-00 다음은 1-02(1-01 은 목록에서 열 수 있음), OT 의 '내신 과탐 1타' 빼기.
- 파일: Drive 'DB 파일/수업 자료/강의별 압축본_01-01_수정' 69개, '통합본/…_8차_수정0101.html.br'. 통합본 SHA-256 은 6f4c7788…. 옛 판은 그대로 있어요.
- 바꾸기 전 줄: ops.lesson_backup_20270102. 짧은 주소(/ppt/…)는 그대로예요.
- 나누기: `python3 tools/lesson-ppt/split_bundle.py 통합본.html <sha256> 결과폴더`. 시험: `SQLF=112_lesson_html_0101.sql … tools/test-lesson-v8.mjs`.
- 110 백업표(0101)와 섞지 말 것. 109 는 아직이고 나중에 들어가도 돼요. 다음 DB 번호는 113.

## 주간지·복습Test PDF 22개를 고친 판으로 (DB 111, Claude 2027-01-01)
- 정서진: "깨진거 다 복구" → "새 파일로 올리고 반영해". 겹친 분수·끊긴 지수·깨진 해설·겹친 그래프 글자와 지구과학 복습Test 6주차 9번 보기 ②(단양 → 울릉도·독도)를 고쳤어요. 정답은 안 바뀌어요.
- 새 파일: Drive 공유 폴더 '주간지·복습Test 수정본 (2027-01-01)'. 공유 범위는 원래 폴더와 같아요. 옛 파일은 그대로 있어요.
- 자료실 줄(id)은 그대로이고 url·file_size 만 바뀌어 시험지 연결이 이어져요. 바꾸기 전 줄: ops.materials_backup_20270101(되돌리는 문장은 111 안에 있어요).
- 072·084 에는 옛 파일 번호가 남아 있어요(기록이라 고치지 않음).
- 111 은 109 보다 먼저 들어가도 돼요.

## 강의별 수업 PPT를 8차로 (DB 110, Claude 2027-01-01, 배포 결과는 서버 로그 '수업 HTML 가져오기 끝'으로 확인)
- 정서진: "수업 ppt에 반영이 최신으로 안된듯" → "바꿔". 12-30에 고친 8차는 통합본에만 있었고 강의별 71개는 12-21~27 판이었어요.
- 통합본 8차를 tools/lesson-ppt/split_bundle.py 로 69개로 나눠 강의별 자료실 줄에 이어요(배포 뒤 서버가 함. 로그가 '69/69 · 새로 올림 69 · 새 판으로 바꿈 69 · 실패 0' 이면 끝. 줄은 그대로, 주소만 새 파일). 물질과 에너지·화학 반응의 세계 1-00 은 8차에서 1-01 에 합쳐져서 옛 줄을 그대로 뒀어요.
- 압축본: Drive 'DB 파일/수업 자료/강의별 압축본_12-30_8차'. 바꾸기 전 줄: ops.lesson_backup_20270101. 옛 .html 과 그 주소는 그대로 열려요(올리기가 실패해도 옛 판이 열림).
- 강의별 화면도 '수정' 저장(내려받기)이 되게 sandbox 에 allow-downloads 를 더했어요(통합본과 같음). 서버 파일은 안 바뀌어요.
- 서버는 이제 못 가져온 강의(done_at 이 빈 줄)가 있으면 켤 때 저절로 가져와요. LESSON_IMPORT_ON_START 를 켤 필요가 없어요.
- **통합본을 새로 올리면 강의별도 같이 나눠 올려야 해요.** 시험: tools/test-lesson-v8.mjs 20개, 크롬에서 2,287장 내용·배치 비교.
- 109(조교 권한, 0.1.109)는 아직이에요. 적용은 파일 이름으로 기록해서 110 뒤에 109 가 들어가도 돼요.

## 수업 PPT 통합본 짧은 주소 (DB 104, 서버 files.mjs, Claude 2026-12-31)
- 정서진: "운영실에 준석쌤 html 최신버전으로 올려두기", "강의실 컴퓨터나 노트북에서 … 어플 설치 안하고", "준석쌤 통합 html을 배포하는걸 추천해".
- 자료실 '2027 윈터 수업 PPT 통합본 (전 과목)' 한 줄 → `https://<api 주소>/ppt/<8자>`. 로그인 없이 주소를 아는 사람이 열어요(강의별 `/files/<id>`와 같은 수준). 8자는 DB가 무작위로 만들고 공개 저장소에는 적지 않아요.
- 파일은 Drive 'DB 파일/수업 자료/통합본'의 brotli 압축본 하나(51.5MB, 풀면 82MB). 서버가 SHA-256 을 대조하고 압축된 채로 보내요. 이 Drive 파일을 지우면 안 열려요. 브라우저가 받아 둔 판과 같으면 304.
- 새 판 올리기: 압축본을 같은 폴더에 두고, 다음 번호 SQL에서 ops.lesson_import code '통합본'의 br_id·br_bytes·br_sha256·html_bytes·html_sha256 만 바꿔요. 주소는 그대로이고 자료실 줄의 ?v= 가 바뀌어 '다시 확인 필요'가 떠요.
- 순서: Railway 가 배포 전에(pre-deploy) 104 를 먼저 적용해요. 104 없이 새 서버만 켜면 수업 HTML 가져오기가 실패해요(short 칸).
- 떼어 놓은 화면(sandbox)이라 '수정' 저장은 내려받기로만 되고 서버 파일은 안 바뀌어요. 인터넷이 없는 강의실은 USB 파일로.
- 시험: tools/test-ppt-link.mjs 17개(가짜 Drive), 8차 원본으로 헤드리스 크롬에서 첫 화면·OT·통합과학1·화학 넘기기·전체 화면.

## 조교 정보: 시급·은행·계좌번호·주민번호 (v0.1.105, DB 103, 서버 staff-private.mjs, Claude 2026-12-28)
- 정서진: "운영실에서 운영자 기능으로 조교들 시급을 입력하게 해주고 조교 정보에서 조교들 계좌번호랑 은행,주민번호 적게 해줘". 관리자 메뉴 `#staff`(조교 묶음).
- 저장: ops.staff_private(자동 API 에 안 보이는 스키마, anon·authenticated·service_role 권한 없음). 앱은 `POST /staff-private/{list,save,reveal,erase,log}`로만 오가고, 서버가 매번 is_admin()과 첫 비밀번호 변경 여부를 확인해요. 조교는 본인 것도 403.
- 계좌번호·주민번호는 서버가 AES-256-GCM 으로 바꿔 넣어요(사람·칸 이름을 AAD 로 묶음). DB 는 암호 모양(v1.…)이 아닌 값을 거절해요. 목록에는 계좌 뒤 4자리와 주민번호 유무만.
- 열쇠: Railway 프로젝트 공유 변수 STAFF_DATA_KEY(16진수 64자), api 는 `${{shared.STAFF_DATA_KEY}}`로 참조. api 서비스를 지우고 다시 만들어도 남아요. DB(ops.staff_private_key)에는 되돌릴 수 없는 지문만 있어서, 열쇠가 바뀌면 서버가 저장·보기를 멈추고 로그에 '처음과 다름'을 남겨요. 열쇠를 잃으면 저장된 번호는 못 살려요: 모두 지우고 다시 적으면 새 열쇠로 시작해요. 이 변수를 바꾸거나 지우지 말 것.
- 기록: ops.staff_private_log(본 것·고친 것·지운 것, 값 없음, 사람을 지워도 남음). 기록을 못 남기면 값도 안 줘요. 접속기록 보관 기준 때문에 2년은 지우지 말 것.
- 일부러 안 넣은 곳: 기록 내보내기 엑셀, 밤 백업, 노션, problem_reports 사진(shared/problem-report.js 가 data-secret 자리를 뺌). 새 내보내기를 만들 때도 넣지 말 것. DB 통째 덤프·볼륨 백업에는 암호로 바뀐 글자와 시급·은행 이름이 들어가요.
- 시급 × 시간 금액은 부탁받지 않아 만들지 않음. 개인정보처리방침 초안의 '계좌번호·주민번호를 넣는 칸은 없어요' 문장은 올리기 전에 고쳐야 해요.
- 시험: tools/sql-test/run-staff-private.sh(빈 로컬 PG16 에 001~103 + 진짜 server.mjs, 36), tools/test-staff-info.mjs(jsdom + 같은 서버, 22). 실제 브라우저·운영 로그인 화면은 확인 안 함.

## 쌤 정규교재·워크북은 관리자만 보기 + 새 교사용 2권 (DB 098·100, Claude 2026-12-28)
- 정서진: "쌤 정규교재와 워크북은 비공개 처리하자 / 운영자한테만 보이게 해줘". ZERO 정규교재·교사용·워크북·수정본 18개.
- 098: materials.admin_only(기본 false) + materials_select RLS에 `not admin_only or is_admin()`. 조교에게는 줄 자체가 안 내려가요(목록·검색·묶음·미리보기 모두). lesson_progress()도 관리자만 보기 자료의 주소는 조교에게 null. 앱 버전과 상관없이 적용.
- 화면(index.html): 자료 카드에 '관리자만' 표시, 자료실 선생님은 '관리자만 보기 / 조교에게 보이기' 버튼. 웹은 바로, PC 앱은 다음 릴리스부터.
- 100: 쌤이 12-28에 주신 화학·화학 반응의 세계 교사용 2권을 관리자만 보기로 등록(예전 교사용과 같은 묶음, 예전 것은 그대로). 사본은 정서진 Drive 'DB 파일/수업 자료/<과목>', 비공개.
- 101: 통합과학1, 화학 반응의 세계 워크북, 물질과 에너지 워크북 교사용 3권도 같은 방식(정서진 "ㅇㅇ"). 학생용과 묶음.
- 102: 통합과학1·화학·지구과학 워크북 교사용 3권도 같은 방식(정서진 "워크북 세 권도 올려").
- 안 바꾼 것: Drive 파일 공유 설정. 예전 교재 파일은 링크를 아는 사람이면 열려요.
- 검증: tools/sql-test/materials_admin_only_test.sh(관리자·조교 줄 수, 조교 수정 0줄), jsdom으로 관리자·조교 자료 목록.

## 예전 명단 47명 지우기 (DB 097, 서버만, Claude 2026-12-28)
- 정서진: 새 명단(엑셀)을 기준으로 하려고 "47명 지워". 새벽 백업 명단과 해시가 같고 학생 기록이 하나도 없을 때만 지움(아니면 '멈춤' 알림만 남기고 아무것도 안 함). 연락처·수강도 같이. 사본은 ops.cleanup_backup_20261228.
- 주의: 학생 명부 화면을 지우기 전에 열어 둔 앱은 예전 47명을 기억하고 있어서, 화면을 새로 연 뒤에 엑셀을 올려야 함(안 그러면 '이미 있는 학생'으로 잡혀 중간에 오류).

## 남은 테스트 데이터 지우기 (DB 096, 서버만, Claude 2026-12-28)
- 정서진: "이제 테스트 데이터는 다 지워도 될거같아" → 세 가지를 보고 "세 가지 다 지워". '(연습)' 문자 기록 15줄(12-12~15), 예약 없는 'ㅇㅇ' 클리닉 1개(12-15), 할 일 100줄(12-09~21).
- 백업(12-28 05:00) 뒤에 생기거나 바뀐 줄은 남김. 지운 줄은 ops.cleanup_backup_20261228(앱에서 못 봄). 결과 개수는 배포 로그 '알림(096…)'.
- 할 일은 서버가 만들지 않음. 앱에서 '오늘' 수업 관리 화면을 열 때만 그날 체크리스트가 생겨서, 지난 날짜는 다시 생기지 않음(즐겨찾기를 직접 누르면 생김).
- 시험: tools/sql-test/096_test.sh (로컬 PG16, 가짜 데이터).

## 쌤 확인 표시 (0.1.103, DB 095_material_reviews, Claude 2026-12-27, 정서진 12-28 "운영실에 넣기"로 출시. 095 적용 12-28 14:15 "쌤 계정 있음", PC 앱 v0.1.103 윈도우·맥 14:48 완료)
- 정서진: "앞으로는 쌤한테 직접 파일들을 보내지말고 여기다가 파일을 업로드하고, 쌤이 확인해주셔야하는 파일들에는 표시를 하는게 어때", 시안 "2번"(맨 위에 모으기).
- material_reviews(자료 하나 = 한 줄, need/again/fix/ok), material_review_log(기록). 쓰기는 RPC만: review_ask·review_clear(관리자), review_answer(쌤 계정 = materials_teacher 한 명, is_lead_teacher()). 조교에게는 안 보임(RLS).
- materials.url 이 바뀌면(새 판) 트리거가 ok·fix 를 again 으로. 답할 때 화면에 있던 url 을 같이 보내서, 그사이 바뀐 판은 확인되지 않음. Drive 계정을 옮기며 url 을 한꺼번에 바꾸면 확인된 것이 모두 again 이 되니, 그때는 트리거를 잠깐 끌 것.
- 아직 안 올린 '기간 지난 기록 지우기' 패치도 앱 버전을 0.1.103으로 적어 뒀으니, 그건 다음 번호로 올릴 것.
- 화면: index.html 'RV'/rvLoad/rvCard/rvAct. 수업 PPT(제목 'Zero. 과목 _ 코드. 이름')는 #ppt 맨 위, 나머지는 #files 맨 위, 홈 카드와 왼쪽 메뉴 숫자. 문자·알림은 보내지 않음.
- 시험: tools/sql-test/run-material-reviews.sh, tools/test-material-reviews.mjs(jsdom + 로컬 PG). 실제 브라우저·운영 로그인 화면은 확인 안 함.

## 문제은행 매일 백업 (DB 090, 서버만, Claude 2026-12-26)
- 정서진: "문제은행 백업해". 학생 기록 엑셀이 끝난 뒤 문제은행을 따로 저장(railway/api/bank-backup.mjs), 되돌리기는 restore-bank.mjs. 방법은 railway/README.md '문제은행 백업'.
- 090: backup_runs.kind('records' | 'bank'). '오늘 했나'를 종류마다 따로 셈. '지금 백업하기'도 문제은행까지(뒤에서 이어서).
- 화면: 밤 백업 카드에 '마지막 문제은행 백업' 한 줄(웹은 바로, PC 앱은 다음 버전부터. 지금 PC 앱도 아래 표에는 문제은행 줄이 보임).
- 검증: 로컬 PG16에 001~090, 가짜 문제 8,156개로 한쪽 실패·재시도·빈 DB 되돌리기(모든 표 해시 같음) 확인. 운영 로그인 화면은 확인 안 함.

## 수업 PPT 진도 (#ppt, DB 089, v0.1.102, Claude 2026-12-26, 배포됨: 089 적용 12-26 10:13)
- 정서진: "운영실에 수업용 ppt 어디까지 만든건지 알려주는 척도가 있으면 좋을거같아, 교재기준 몇p까지 작업이 된건지, 어디단원들이 작업이 된건지".
- 메뉴 수업 준비 → 수업 PPT 진도(관리자·조교 보기, 고치기는 관리자). 과목마다 '만든 것'과 '자료실' 막대를 따로, 아래에 단원별 교재 쪽·상태·열기.
- 089 lesson_units(교재 단원 = 한 줄, 파일 없음) + lesson_progress() RPC. 자료실 상태는 저장하지 않고 ops.lesson_import·materials에서 계산: new(지금 판)/old(그 뒤 고친 판 있음, SHA-256 다름)/none.
- 저절로 바뀌는 것: 서버의 수업 HTML 가져오기가 끝나면(done_at 이 채워지는 순간) 트리거가 그 단원을 '다 만듦'·지금 판으로. 앱에서 'Zero. 과목 _ 코드. 이름' 제목으로 직접 등록해도 자료실에 있는 것으로 셈.
- PPT를 새로 만들거나 고쳤는데 아직 안 올렸을 때: `python3 -I tools/lesson-ppt/progress.py <PPT 폴더>` 출력(SQL)을 다음 번호 마이그레이션으로. 새 교재는 tools/lesson-ppt/units.json에 단원·쪽을 먼저 넣기.
- 094(12-27): 정서진 "운영실에 수업 ppt가 안 올라왔나봐,그거 업로드들 해줘". 없던 28강은 새 줄, 고친 24강은 같은 자료실 줄에 새 파일. 27MB 강의가 있어 수업 HTML만 40MB까지(그림·한글은 그대로 20MB). 결과는 서버 로그 '수업 HTML 가져오기 끝'.
- 처음 값: 교재 5권 71단원 모두 만듦. 자료실 43개(지금 판 19, 고친 판 대기 24), 없음 28개. 교재 PDF 쪽마다 글을 PPT와 맞춰 봐서 본문 쪽 빠짐 없음(빈 Note·속표지·정답 쪽 제외).
- 검증: tools/sql-test/run-089.sh(로컬 PG16, 권한·트리거·두 번 실행), jsdom + 가짜 서버로 관리자·조교·DB 반영 전 화면. 실제 브라우저·운영 로그인 화면은 확인 안 함.

## 문제은행 그림·한글·화면 사진을 Drive에만 (브랜치 claude/bank-files-drive, DB 077, Claude 2026-12-18, 아직 배포 안 함)
- 정서진 규칙: "그림같은거 다 구글드라이브에 저장만 하고, 서버에는 주소만". 학원 계정 Drive 'DB 파일' 폴더.
- 서버 api `files.mjs`: 밤 백업과 같은 Drive 연결(ops.backup_drive)로 올리고 받아요. `POST /files`(직원, 그림·한글만) → `https://…/files/<Drive id>` 주소. `GET /files/<id>`는 문제 그림은 누구나(주소를 아는 사람), 화면 사진은 관리자만. 서버 메모리 64MB 캐시.
- 예전 값 복사: `POST /files/copy`(관리자) — DB 원본은 그대로 두고 Drive에 올린 뒤 다시 받아 크기·sha256 대조, `ops.drive_files.verified_at`. `GET /files/copy` = 진행 상황 + 칸별 '비울 수 있는' 개수·크기(scope).
- 077: ops.drive_files, bank_files.hwpx_url, problem_reports.screenshot에 https 주소 허용. 예전 값 비우기·VACUUM FULL은 없음(서진님 확인 뒤 따로).
- 문제은행 앱: 저장 전에 img·sol_img·typed.figs를 Drive 주소로(offloadRow), 한글은 hwpx_url, 주소 그림은 asDataUrl로 받아 한글·AI에 써요. CSP img-src에 api 주소 추가 → 문제은행 앱 새로 빌드해야 그림이 보여요.
- 주의: 서버 Drive 연결이 없으면 문제 저장이 '연결해 주세요' 오류로 멈춰요. 2026-12-18 09:21 서진님 개인 Gmail로 연결됨("구글 드라이브는 일단 내 계정으로 하고 나중에 옮기는 식으로"). Google 앱이 테스트 모드라 7일쯤 뒤 연결이 풀릴 수 있어요.
- 배포(2026-12-18, 서진님 통화 "그거는 일단 반영을 하고"): Railway 변수 FILES_COPY_ON_START=1 → 서버 시작 20초 뒤 복사 시작, 로그에 'Drive 복사 진행/끝', 'Drive 사본 확인' 숫자. 복사가 끝나면 변수를 지워요. 비우기·VACUUM FULL은 따로 확인.

## ZERO 수업 PPT·교재 Drive 링크 추가 등록 (DB 076, Claude 2026-12-18)
- 정서진: "운영실에 쌤 자료실에 있는 자료들 다 올리자" → 072에서 빠진 것 등록 "진행해". 파일은 Drive에 두고 자료실에는 링크만(정서진 규칙: 파일·그림은 Google Drive, 서버에는 주소만).
- 076: ZERO PPT 68개(지구과학 27·통합과학1 21·화학 20) + ZERO 교재 PDF 6개(지구과학 정규 교재·교사용 묶음, 물질과 에너지 개념완성편, 화학 워크북 346제, 화학 수정본[검수 필요]·수정내역 묶음). 종류 '수업 자료', 단원 '단원 없음', class_id null. 같은 Drive 파일이 있으면 건너뜀.
- 지구과학 정규 교재 342쪽은 같은 파일이 두 폴더에 있어 '지구과학 ZERO.' 것만. 표지·목차·휴지통 폴더·잠긴 완자 원본은 뺌.
- 검증: 로컬 PG16 최소 표로 두 번 실행(74줄 → 두 번째 0줄, 이미 있는 링크 건너뜀). 운영 적용은 배포 로그 '적용 완료: 076_…'로 확인.

## 월간 리포트 성적 추이 골라 보기 (v0.1.100, DB 075, Claude 2026-12-15)
- 정서진: "월간은 여러 성적 추이를 좀 더 자세하게", "보고 싶은 통계들을 선택해서… 언제부터 언제까지를 위에서 정하고 보는 거지".
- 075 get_monthly_trend(token) anon: 리포트 달 포함 12개월 시험(반 평균·석차, 같은 test_id 전체 평균·석차, 문항 답·단원)·출결·숙제·클리닉·lesson_logs 주차. 다른 학생 이름·답안은 안 돌려줌.
- monthlyPage: 히어로 아래 #mtCard(monthTrendCard). 기간 select(12개월)+최근 3/6/12개월, 단위 월별/주차별(lesson_logs.week, 없으면 월요일 주)/시험별, 통계 칩 TREND_METRICS(localStorage rp.trend.v1에 저장). multiChart(여러 줄), 표, 단원×묶음 정답률. 075 없으면 get_monthly_report 값으로 대신.
- 요약 카드(monthShotCard): 두 달 이상 점수가 있으면 '월별 성적 추이'(TM.months 최근 6개월 평균·반 평균, 반 내 위치 변화).
- 검증: 가짜 sb + Playwright(라이트·다크·390px, 월별·주차별·시험별, 075 없음 대체). 로컬 Postgres 16에서 075 함수 실행 확인. 실제 서버·실데이터 확인은 안 함.
## 시험 성적표를 주간 리포트로 합치기 + 다른 주차 리포트 목록 (v0.1.99, DB 074, Claude 2026-12-15)
- 정서진: 시험 성적표(?r)와 주간 리포트(?w)를 따로 둘 필요 없다 → "주간리포트로 합치자". 이어서 "자세히 보기 밑에 전주차 리포트 보기 링크".
- weeklyPage: 그 주 시험 토큰으로 loadReportData(get_report+get_report_all, 캐시) → 히어로 6칸(점수·반/전체 석차·틀린 문항·출결·숙제)+틀린 번호, 요약 탭 주간 리포트/성적표/약점 복습, weekShotCard에 '이번 주 테스트'(정오표·오답 표). 자세히 보기 안에 reportPage(tok, el, {embed:true})로 문항별 결과·통계.
- reportPage는 ?r 예전 링크용으로 그대로(#rp-extra/#rp-note id → .rp-extra-box/.rp-note-box).
- 074: get_weekly_report_list(token) anon — 같은 반·학생의 수업일(lesson_logs·출결·시험, 오늘까지) weekly_reports 행 만들고 목록 반환. get_weekly_report 재정의: 같은 주차(start_day 기준) 시험도 today=true+토큰.
- 발송: 링크 고르기에서 '시험 성적표' 없앰(combo week/month, test 템플릿은 그 회차 held_on의 주간 리포트, 행 없으면 ?r). 
- 검증: 가짜 rpc + Playwright 400px(요약·성적표·약점 탭, 자세히, 다른 주차 목록). 실데이터·다크·실기기 확인 안 함.

## 자료실 반 구분 없애기·주차별 나누기 (v0.1.98, DB 073, Claude 2026-12-15)
- 정서진: "자료를 반마다 구분하는거를 없애주고", 복습 Test가 '단원 없음' 한 묶음에 주차가 섞여 나오던 것 "주차가 구분이 안돼있는거야 고쳐".
- 073: 같은 링크 주간지 중복 줄 하나만 남김(tests.material_id 옮김), 072 주간지 과목을 파일 이름 앞 과목으로, 모든 materials.class_id = null.
- filesView: 수업 거르기 없앰, 과목/단원/주차 거르기(주간지는 단원 칸 숨김). 묶음 제목 = 과목 / 단원(단원 없음이고 주차 있으면 생략) / N주차, 정렬 과목→단원 순서→주차→종류→제목(숫자 순). 카드의 '모든 반' 표시 없앰. 등록·수정: 주간지도 과목 입력+주차, class_id null, 반마다 등록(mcSel) 안 씀.
- 검증: tools/tutorial-video mock Playwright(관리자, 시험지·주간지 탭, 주간지 수정 저장).

## 자료 삭제 후 스크롤 위치 유지 (v0.1.97, Claude 2026-12-15)
- filesView(main, keep): 삭제·묶기·묶음에서 빼기 뒤 reload()가 거르기(종류·과목·단원·수업·주차·검색)와 window.scrollY를 넘겨 '불러오는 중' 없이 다시 그리고 같은 자리로 스크롤. '수정' 링크 클릭 때 MAT_KEEP에 저장 → route가 #files-new/<id>에서 #files로 돌아올 때만 복원.
- 가짜 sb + Playwright로 확인(1500px 스크롤·'수업 자료'·검색어 유지). 실제 로그인 화면 테스트는 안 함.

## Drive 공유 폴더 자료 한꺼번에 등록 (DB 072, Claude 2026-12-15)
- 정서진: "구글 드라이브 공유 폴더에 오준석t 수업 관련 자료들 한번 싹 자료 등록". 폴더 '오준석T 수업 관련 자료 공유'(선생님 소유, 정서진에게 공유).
- 072: 135개 파일(WINTER 주간지 36·복습 Test 31·정답과해설 31, 완자·완자기출픽·자이스토리·기출픽 교재와 정답, ZERO 정규 교재·교사용·워크북, 기출픽 PPT 3). 같은 Drive 파일이 이미 있으면 건너뜀. 주간지는 과목 반마다(통합과학1=과목, 나머지=반 이름), 없으면 모든 반. 복습 Test+해설, 교재+정답은 bundle_id.
- 뺀 것: 표지·zip·hwpx 원본·내지 배경 PNG·txt, 잠긴 원본(_unlocked만), 휴지통 폴더(ZERO 물질과 에너지 본책), 빈 폴더(MIRO·BARO·PPT·필기노트). 정답 자동 찾기는 앱 등록 때만 돌아서 이 자료들은 answer_key 없음.

## 수업 종합 리포트 복습 테스트 = 수업 주차에 맞는 것만 (v0.1.95, Claude 2026-12-15)
- 정서진: "날짜를 클릭하면 맞지 않는 시험지는 자동으로 선택 안 되게, 10주차 수업에 11주차 시험이 선택되면 안 됨".
- #sms combo: roundFits(r) = held_on이 수업 날짜와 같거나 weekOf(반, held_on) === weekOf(반, 날짜). autoCround는 같은 날 → 같은 주차 순, 없으면 '넣지 않음'. 날짜 바꾸면 croundSet 초기화(직접 고른 회차도 다시 맞춤). croundOpts()가 '이 수업 주차에 본 시험'/'다른 주차 시험 (날짜가 안 맞아요)' optgroup으로 나눔(다른 주차도 직접 고를 수는 있음).
- 검증: tools/tutorial-video mock Playwright(오늘·지난주·다른 요일·시험 없는 주). 실제 서버 미확인.

## 시험지 주관식 문항 (v0.1.93, DB 070, Claude 2026-12-15)
- 정서진: "주관식이 있다면 정답 입력 형식이 달라져야 해", 답 입력 화면 정답은 "답지처럼 객관식은 표, 주관식은 오른쪽에 따로".
- 070 tests.kinds jsonb('mc'|'sa' 배열). null이면 qKinds()가 정답 모양으로 짐작(1~2자리 숫자·복수정답이면 객관식, 글이면 주관식).
- 편집기: 칸마다 객/주 버튼(data-kd), '주관식 문항 번호'(saq), quick 입력은 주관식 있으면 객관식 칸에만.
- 답 입력(roundView): 객관식 문자열 + 주관식 O/X 문자열(data-sa). saMark(): 맞으면 정답 글(첫 번째 대안)을 results.answers에 저장, 틀리면 'X' → 리포트·백업·SQL은 글자 비교 그대로. 정답 고치면 regradeTest(t, old)가 saFix로 예전 정답으로 맞은 답을 새 정답으로 옮김.
- keySheet(t): 객관식 10개씩 번호/①② 표 + 오른쪽 주관식 목록. roundView·OMR 확인 표에 씀. statBlock은 주관식 문항에 맞힌 비율 막대 하나.
- 문제은행 registerTest가 kinds도 넣음(bank 다음 릴리스에 포함, 버전 안 올림).
- 검증: tools/tutorial-video mock으로 관리자 라이트·다크 Playwright(편집·저장·답 입력·다시 열기). 부분 점수(서술형 배점 일부)는 아직 없음.

## 성적표 반·전체 석차, 문항별 전체 정답률, 정답률 구간 코멘트 (DB 069, Claude 2026-12-15)
- 069 get_report_all(token) anon: 같은 시험지(test_id)를 본 전체 학생 n·반 수·평균·석차·답안 묶음(이름 없이). reportPage가 get_report와 같이 불러 d.all에 넣음(없으면 반 기준만).
- ?r 자세히: 반 석차·전체 석차 칸 분리, 문항별 결과 '반 %/전체 %'. 카드: 성적표 KPI에 반 석차·전체 석차, 오답 표 반·전체 정답률, 약점 카드 문항마다 전체 %.
- rateTier(rate): 90↑ 꼭 복습 / 75↑·60↑ 기본 확인(문구 다름) / 40↑ 유형 적용 / 20↑ 심화 적용 / 그 아래 고난도. 69%를 '반 대부분'이라 하던 문제 수정.
- 검증: 로컬 Postgres로 069 함수, 가짜 RPC Playwright. 운영 배포 로그 확인 남음.

## 학부모 리포트 첫 화면 = 카드형 요약 (Claude 2026-12-15, 앱 버전 그대로)
- 정서진: 리포트 링크(?r ?w ?m)를 열면 '사진으로 다운로드' 카드와 같은 모양이 먼저 보이고, 카드 오른쪽 위 '자세히 보기'로 예전 자세한 리포트. index.html rpSummary(app,{root,cards})가 기존 화면(.rp-in → .rp-det, 숨김) 앞에 .rp-sum을 넣고 shot*Card HTML을 '.shot m'(세로형)으로 화면 폭에 맞춰 그대로 그림(CSS .rp-sum …). ?r은 성적표/학습 리포트/약점 복습 탭(결시면 성적표 탭 없음, 틀린 문항 없으면 약점 탭 없음). 자세히 보기는 history.pushState라 뒤로 가기로 카드 복귀, 자세한 화면엔 '‹ 요약 카드로'. 카드 아래 '사진으로 저장'은 보고 있는 카드를 바로 저장.
- 운영실 '학부모 화면 미리보기'(root 있음)도 카드부터 보임(앱은 다음 릴리스 때 반영). DB 변경 없음.
- 검증: 가짜 RPC로 Playwright 390px 라이트·다크, 1280px. 실데이터·실기기 확인은 남음.

## 학생 명부 반별 보기 (v0.1.92, Claude 2026-12-15)
- 관리자 studentsView·조교 staffStudentsView 둘 다 '목록/반별' 토글(stViewSeg·stViewBind, localStorage 'st-view'). 반별은 stGroupRows가 반 머리줄(접기 ST_FOLD)+같은 줄 HTML로 그림. 반 순서 stClsOrder(지점 sort→반 sort). 두 반 듣는 학생은 반마다 나옴. 관리자는 '반 없음' 묶음과 '+ 이 반에 학생 추가'. 거르기(검색·상태·학년·주의)는 그대로 적용. DB 변경 없음.
- 검증: tools/tutorial-video mock으로 관리자(라이트)·조교(다크) Playwright. 운영 데이터 확인은 남음.

## 자료 등록 단원 선택사항 (v0.1.91, Claude 2026-12-14)
- 단원 안 고르면 unit='단원 없음'(MAT_NOUNIT), units=[], unit_order=999. 과목은 원래 자유 입력(datalist)이라 안내 문구만 바꿈. DB 변경 없음.

## 자료 종류 '사설 문제집' (v0.1.90, Claude 2026-12-14)
- index.html MAT_CATS에 추가만 함. materials.category는 자유 text라 DB 변경 없음. 문제은행(bank/)의 own/private/variant 분류는 별개라 건드리지 않음.

## 상담일지·학생 인적사항 (v0.1.89, DB 066, Claude 2026-12-14)
- student_consultations에 target(student/parent/both)·method(meet/phone/message/online)·topic·counselor(트리거가 로그인한 사람 이름)·follow_up·follow_on·follow_done·updated_at 추가. 예전 기록은 칸이 빈 채로 보임. 권한은 028 그대로(관리자만).
- student_info(student_id PK): megastudy_id, other_ids, birthday, gender, track, electives, goal, other_academy, siblings, referral, parent2_name/relation/phone, health, note. 관리자 전용 RLS. 인강 아이디 두 칸만 067 RPC student_lecture_ids(sids)로 담당 반 조교도 읽음(정서진 12-14 "조교도 봐야해"): 조교 명부 '메가스터디 아이디' 칸·프로필 위쪽. index.html INFO_F 목록 하나로 입력칸·표시·내보내기를 만듦(항목 추가 시 INFO_F + SQL 칸 + backup.mjs).
- 화면: 새 메뉴 #consults(consultsView), 공용 consultModal·consultCard·consultActions·studentInfoModal. 프로필에 '인적사항'·'상담일지' 섹션, 명부 수정 폼 '인적사항' 펼침. has066()로 DB 반영 전에는 예전 방식으로 보임.
- 검증: 로컬 Postgres 16에 028 상담 표 + 066 두 번 적용(트리거·제약), 가짜 데이터 Playwright(tools/tutorial-video mock, 관리자, 라이트·다크). 조교 계정·운영 데이터 확인은 남음.

## 진짜 반 테스트 데이터 정리 (DB 064·065, Claude 2026-12-13)
- 064 = 반별 기록 수 조사(읽기만, 배포 로그 알림). 065 = '테스트학생###' 240명, bc-ts의 직원·예시 이름 학생(홍길동·직원 이름), 진짜 반 수업 기록, 'test' 클리닉, 회차 없는 '테스트1' 시험지, 그 학생들 문자 기록 삭제. 연습 반(practice-*)·5eed 데이터와 목동(md-ch·md-cr) 실명 학생은 남김.
- 지운 행 전부 ops.cleanup_backup_20261213(tbl, row jsonb)에 있음. Railway 볼륨 백업 before-test-data-cleanup-2026-12-13.

## 학생 관리 자세히 (v0.1.85, DB 058, Claude 2026-12-12)
- students.status(active 재원/paused 휴원/left 퇴원)·enrolled_on·left_on·pause_until. 기존 active는 트리거로 status와 맞춤(active = 재원일 때만) → 휴원·퇴원은 출결·성적·숙제 명단에서 빠짐. 예전 코드가 active만 바꿔도 status가 따라감.
- 상태 변경은 RPC set_student_status(sid,new_status,on_day,reason,until_day) 관리자 전용, 사유와 함께 student_events에 남김. student_events(등록·상태·학교/학년·반 들어감/빠짐 자동 + 메모) 관리자만(사유가 민감할 수 있어 조교 제외). student_contacts.parent_name·parent_relation(관리자 전용 표).
- 화면: 명부(관리자) KPI(재원·휴원·이번 달 등록/퇴원·주의), 상태·학년 거르기, 정렬, 주의 학생만, '상태' 창. 조교 명부도 상태·주의 표시. 주의 기준 = 최근 4주 결석 2↑, 숙제 미제출 2↑(미흡 포함 3↑), 최근 시험이 이전 3회 평균보다 15점↓, 휴원 복귀 예정일 지남 (index.html studentAlertsFrom). 프로필에 상태·주의·관리자 '학생 이력' 섹션·엑셀 '학생 이력' 시트.
- 기록 내보내기·밤 백업: '학생 명부' 칸 늘림, '학생 이력' 시트.
- 검증: 로컬 Postgres에 001~058 적용해 트리거·RPC·RLS(조교 0건·anon 거부)·밤 백업 시트 확인, 가짜 데이터 Playwright(관리자·조교, 라이트·다크·390px). 운영 계정 확인·Railway 058 적용 로그는 남음.

## 공지사항 발송 쉽게 + 학부모 화면 미리보기 (v0.1.84, Claude 2026-12-12)
- #sms 맨 위 한 문장 요약(#ntflow, 4단계에도 #ntflow2). 1단계 '무엇을 보낼까요?' = 성적·리포트(combo·monthly·test)/안내(notice·hw·clinic·lesson) 두 묶음. 받는 사람은 라디오(#ntgt). combo의 과정명·난이도는 '더 보기'.
- 성적표 링크 고르기(#nlink, st.link, localStorage '5c-sms-link'): combo=주차(기본)·월간·시험(복습 테스트 골랐을 때), lesson=주차·월간, monthly=월간, test=시험. 값 키 '보낼링크'·'보낼코드'·'링크이름'. ALIM_TPL의 combo·lesson 리포트링크/리포트코드가 이걸 써요(변수 이름은 그대로). 보낸 뒤 sent_at은 고른 종류(weekly_reports/monthly_reports)에.
- '학부모 화면 미리보기'(openPreview): 학생별 문자·알림톡(카카오 모양+버튼)과 성적표 화면을 나란히. weeklyPage/monthlyPage/reportPage(tok, root)로 운영실 창 안에 그려요(앱 CSP frame-src 변경 없음). 사진 저장 버튼은 숨김.
- 검증: 가짜 데이터(tools/tutorial-video mock 응용)·가짜 발송 서버로 라이트/다크/390px, 알림톡 버튼·링크 바꾸기. 실제 발송·실데이터 미리보기는 안 함. 승인 '주간 피드백 2' 본문 '■ 월간 리포트 보기' 문구는 고른 링크와 상관없이 그대로(재검수 필요).

## 주차별 리포트 (v0.1.82, DB 056, Claude 2026-12-12)
- 정서진: 수업 종합 리포트에는 월간이 아니라 주차별 리포트. combo·lesson 템플릿의 리포트링크 = 주간링크 = PUBLIC_BASE?w=<weekly_reports.token> (반·학생·수업 날짜마다 한 줄, 발송 화면이 자동 생성, 보내면 sent_at). 리포트코드 = 주간코드.
- weeklyPage(index.html): get_weekly_report(token) anon — 그날 출결·숙제·수업 기록(배운 내용·다음 과제·공지)·학생 피드백/목표·지난 목표, 지난 1주 클리닉, 최근 테스트 4회(오늘 시험은 ?r 성적표 버튼). 선생님 번호 없음.
- 월말 종합 평가(monthly)는 그대로 ?m. 기록 내보내기·매일 밤 백업에 '주차별 리포트' 시트.

## 연습용 가상 데이터 (DB 051 → 055, Claude 2026-12-12)
- 연습 전용 반 '통합과학(연습)'(러셀 부천, id practice-bc-ts, 개강 2026-10-24 토)에 가상 학생 16명 `이름(연습)`, 1~8주차(10/24~12/12) 복습 테스트 8회·문항별 답·출결·숙제·수업 기록·목표/피드백·수요일 클리닉·10~12월 월말 평가·내신. 연락처 없음(발송 안 됨). id는 모두 5eed로 시작.
- 051은 진짜 반 bc-ts의 1~2월(개강 2027-01-02 기준)로 넣어 12월 리포트에 안 잡혀서 055에서 지우고 연습 반으로 옮김. bc-ts는 원래 상태(테스트학생001~020 등)로 돌아감.
- 노션 동기화는 practice- 반과 5eed 기록을 뺌(notion-records.mjs dropPractice). 지우기: 새 마이그레이션에 `select public.clear_practice_data();`(연습 반까지). 자세한 건 supabase/practice/README.md.

## 조교 교육 영상 (v0.1.77, Claude 2026-12-11)
- 튜토리얼 탭 위쪽에 '영상으로 배우기' 8편(할 일·출결·숙제·시험 답 입력·수업 기록·클리닉·자료·급여, 24~43초). 카드를 누르면 창에서 재생, 이전/다음, 다 보면 ✓(localStorage '5cience-vid-done'). 조교는 볼 수 있는 메뉴의 영상만, 관리자는 전부.
- 영상 파일은 tutorial/videos/(GitHub Pages에서 재생, 앱은 CSP media-src 추가). 만드는 도구는 tools/tutorial-video/(가짜 데이터 mock + Playwright 녹화 + ffmpeg), README 참고. 화면이 크게 바뀌면 다시 녹화.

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

## 출결·클리닉·OMR·리포트
- 출결의 반 선택과 주차 달력을 사용해요. 모두 출석 또는 미출석 인원만 체크를 선택하고 변경한 기록을 저장 버튼으로 반영해요. 기존 결석·지각은 미출석 인원만 체크 모드에서 유지해요.
- 029는 담당 반과 날짜의 학생별 클리닉 참여 링크를 발급해요. 학생은 공개 링크로 시간대 하나 또는 불참을 고르고 수정할 수 있어요. 직원은 시간대별 예상 인원, 불참, 미응답 집계를 복사할 수 있어요. 주간 자동 안내와 조교 대상 자동 문자는 아직 연결하지 않았어요.
- OMR은 이름 없는 A5 가로 용지를 A4 세로 한 면에 위아래로 인쇄해요. 정렬된 A4 스캔은 각 반쪽을 따로 읽고, 기존 낱장도 읽어요. 보기 번호 밖의 정답이 등록된 문항은 별도 입력란에서 답을 넣고 기존 배점으로 합산해요.
- 리포트는 반을 고른 다음 '리포트 기간' 캘린더에서 시작 수업 → 끝 수업을 골라요(v0.1.49, 아래 참고).
- 사용자 결정으로 개인 성적표 PC 지원은 이번 범위에서 제외했어요. 선생님 번호는 사용자 확인으로 해결됐어요.

## 공지사항 발송 · 알림톡 구성 맞춤 (Claude, 2026-12-09)
- 솔라피 수동 등록 구성(공지사항, 클리닉 보강 안내, 과제 안내, 수업 리포트, 주간 피드백 2 검수 중 / 주간 피드백 승인)에 맞춰 앱 템플릿을 정리했어요. 준비물 안내를 없애고 공지사항(제목·내용, {이름}·{반} 치환)을 추가했어요.
- 알림톡 연결은 index.html ALIM_TPL(솔라피 템플릿 이름 → 앱 템플릿·변수). 발송 서버 /templates가 승인(APPROVED)된 것만 돌려주므로 검수 중 템플릿은 승인되는 대로 자동 전환돼요. 연결 안 된 템플릿은 문자로 자동 발송, 카드에 '알림톡/문자' 표시.
- 월말 종합 평가·시험 결과 안내·자유 형식은 알림톡 템플릿이 없어 문자로 보내요.
- 앱의 '알림톡 검수 신청' 버튼은 뺐어요(수동 등록 결정). 서버 /templates/review 코드는 남아 있지만 앱에서 부르지 않아요.
- 검증: JS 구문, 가짜 솔라피·가짜 API로 공지사항 알림톡/문자 미리보기와 카드 표시. 실제 승인 후 변수 이름 일치는 미확인.
- v0.1.61(12-09): 본문에 리포트 코드 칸이 있는 옛 승인 템플릿('주간 피드백')도 다시 써요. alimFromApproved가 hideCode를 붙이고 fillAlim이 그 칸에 ALIM_CODE_HIDDEN('아래 버튼을 눌러 확인해 주세요')을 넣어요. 코드는 버튼 링크에만. '주간 피드백 2'(rank 2)가 승인되면 자동으로 그쪽을 써요.

## 클리닉 투표 문자 발송 (Claude, 2026-12-09, v0.1.46)
- #clinic '학생 참여 투표' 창: 관리자는 '투표 링크 보내기'로 학생·학부모(선택)에게 학생별 링크 문자를 바로 또는 예약(datetime-local, 한국 시각) 발송. 기본 예약 = 클리닉 전날 18시. 선생님 번호는 본문에 없음.
- '시간대별 집계·조교 문자': 030 clinic_vote_roster(이름·응답)로 시간대별 명단, 불참·미응답 이름. 관리자는 조교(profiles role=ta, 번호 있음)를 골라 문자 발송, 반 담당(class_staff)·그날 클리닉 담당자(staff_name)는 미리 체크. 030이 없으면 clinic_vote_counts로 인원만.
- 발송 서버 /send가 scheduledDate(ISO)를 받아 솔라피 send-many/detail에 넘김(1분~30일 밖은 400). 테스트 12개 통과.
- 기록은 message_log(template '클리닉 투표'/'클리닉 집계', 예약은 status 'scheduled').
- 검증: JS 구문, Playwright 가짜 API로 발송·예약·조교 문자·공개 투표 화면(390px), PGlite로 029+030 권한. 실제 발송·운영 로그인 확인은 안 함.

## 튜토리얼 갱신 (Claude, 2026-12-09, v0.1.47)
- index.html의 TOURS 배열이 튜토리얼 내용이에요. 단계 {go, el 후보, t, d, try, p, opt, open}. go의 {c}는 지금 보던 반 또는 내가 볼 수 있는 첫 반으로 바뀌어요. open은 대상이 없을 때 누르는 '추가' 버튼(저장 없음)만 쓰세요.
- 새 화면·버튼을 만들면 TOURS의 해당 투어 단계도 같이 고쳐 주세요. 위쪽 막대 ? 버튼(tourHere)은 화면 주소 첫 부분과 같은 id의 투어를 열어요.
- 검증: 가짜 API·가짜 Tauri로 관리자 86단계·조교 전 단계 대상 찾기, ? 버튼(출결 반 화면·시험지·수업 관리), 라이트·다크·390px 확인. 실제 설치 앱에서 직접 넘겨 보기는 미확인.

- 발신번호(12-09): 솔라피에는 선생님 개인 번호만 등록돼 있고 서버 SOLAPI_SENDER(업무용)는 미등록. 정서진 결정으로 실험 기간엔 등록된 번호로 대신 보내요(sms-server 자동, SOLAPI_SENDER_FALLBACK=0이면 끔). 업무용 번호를 솔라피에 등록하면 자동으로 그 번호로 돌아가요. 앱에는 가린 번호와 안내만 보여요.
- 알림톡 본문 맞춤(12-09): 정서진이 솔라피에 넣은 본문(공지사항·클리닉 보강 안내·과제 안내·수업 리포트·주간 피드백 2)과 앱 문자/미리보기 문구를 똑같이 맞췄어요(NOTICE_TPL body). 변수 연결은 ALIM_TPL. 수업 리포트·주간 피드백 2의 '성적표 확인하기' 버튼은 #{리포트링크} = 그 달 월말 리포트 링크로 가정, 승인 후 /templates로 실제 버튼 변수 확인 필요.

## 리포트 사진으로 다운로드 (Claude, 2026-12-09, DB 031)
- 학부모 링크 성적표(?r)·월간 리포트(?m) 위에 '사진으로 다운로드' 버튼. ?r은 주간 성적표·개인 학습 리포트·개인별 약점 집중 복습 중 하나를 고르고, ?m은 월간 리포트 한 장. 1200px 카드형 PNG(항상 라이트), 파일 이름 5CIENCE_<종류>_<날짜>.png(학생 이름 안 넣음).
- index.html `SHOT_CSS`·`shotFrame`·`shotScoreCard`·`shotLearnCard`·`shotWeakCard`·`monthShotCard`·`reportShotMenu`. html2canvas 1.4.1을 누를 때만 jsdelivr(실패 시 unpkg)에서 불러와요.
- html2canvas는 본 문서 body에 숨긴 div로 글자 기준선을 재요. 사이트의 `img{display:block}`·body line-height 때문에 글자가 아래로 밀려서 `body>div[style*="visibility: hidden"]` 규칙으로 되돌려요(SHOT_CSS). 지우지 말 것.
- 저장(2026-12-09 수정, 삼성 크롬에서 공유 창만 떠 한 번에 저장 안 된다는 사용자 확인): 안드로이드·PC는 '사진 저장' = a[download] 바로 내려받기, 공유는 따로 '공유하기' 버튼. 아이폰(카카오 밖)만 '사진 저장' = 공유 시트(이미지 저장). 카카오톡 인앱은 길게 눌러 저장 안내 + 'kakaotalk://web/openExternal' 버튼.
- 모양: 휴대폰은 세로형(폭 640, 카드 한 줄로 쌓기, `.shot.m`, 2.5배) 기본, PC는 가로형(1200). 저장 창에서 세로형/가로형 바꿀 수 있어요.
- 031_report_image.sql: get_report_lesson(token)(그날 출결·숙제·수업 기록·학생 피드백/목표·지난 목표, 같은 시험지 전체 평균), get_monthly_extra(token)(그달 학습 목표 완료 수). anon 실행. 031이 없으면 get_report_extra로 대신해요.
- 없는 데이터: 약점 문제 '본문'(문제은행 없음) → 틀린 문항 번호·내 답/정답·반 정답률·같은 단원 누적 오답으로 대신. '잘한 점/보완할 점'은 단원별 정오로 자동 문장. 목표가 없으면 오답 기반 추천 목표.
- 검증: JS 구문, Playwright 가짜 데이터(PC·아이폰 카카오 UA·다크·결시·031 없음·빈 월), PGlite로 031 함수·재실행·anon 권한. Railway 031 적용 완료 로그 확인(2026-12-09 21:19 KST, 커밋 1e46c7d). 실제 휴대폰·카카오톡 저장 확인은 아직.

## 리포트 기간을 수업 캘린더에서 고르기 (Claude, 2026-12-09, v0.1.49)
- 정서진 의도: "캘린더에 그 반 수업만 ○○ 수업 N주차로 떠서 며칠부터 며칠까지 정하는 것". #reports(monthlyReportView)의 수업 select(#mr-lesson)를 버튼 #mr-range로 바꿨어요.
- `lessonRangeDays(cid, 기록일)` = 개강일(015 start_day)부터 매주 같은 요일(오늘·마지막 기록 + 8주까지) ∪ lesson_logs·attendance·rounds 기록일. `openLessonRange(btn,{cid,days,recorded,from,end,onPick})`가 기존 날짜 캘린더(dp-* CSS) 모양으로 그 반 수업만 보여 주고 나머지 날은 비활성. 첫 클릭 시작, 둘째 클릭 끝(순서 뒤집히면 자동 교환), 지난 수업·이번 달·전체 빠른 버튼. 기본값은 마지막 기록 수업 하나.
- 휴대폰(640px 미만)은 아래 시트, 칸에 'N주차'가 작게 보여요.
- 월말 종합 평가(#sms monthly, 달 단위)와 수업 종합 리포트(하루)는 그대로 둬요.
- 검증: JS 구문, Playwright 가짜 API로 PC·다크·390px에서 반 선택→기간 고르기→리포트 다시 집계. Windows v0.1.49 릴리스(설치 파일·서명·latest.json) 게시 확인. 실제 운영 데이터·설치 앱 확인은 아직.

## 학부모 링크 주소 이전 (Claude, 2026-12-09, v0.1.50)
- 학부모 링크(?r 수업 리포트, ?m 월간 리포트, ?clinic 클리닉 투표)는 `index.html`의 `PUBLIC_BASE` = https://5cience-report.up.railway.app/ 로 만들어요. 웹(github.io)·앱(tauri.localhost) 어디서 만들어도 같은 주소. `desktop/prepare.mjs`는 이제 주소를 바꾸지 않고 정의만 확인해요.
- Railway 서비스 `report`(저장소 루트에서 `report-server/Dockerfile` 빌드, 루트 index.html을 그대로 서빙, Referrer-Policy no-referrer). 감시 경로 index.html·report-server/**. 테스트 `node --test report-server/test.mjs`.
- 예전 github.io 링크는 index.html 맨 앞 스크립트가 ?r/?m/?clinic 이 있으면 새 주소로 넘겨요(GitHub Pages는 계속 켜 둬야 함).
- 알림톡 버튼은 `https://#{리포트링크}`라 도메인 제약 없음. 앱 CSP 변경 불필요(새 주소는 화면만, API는 그대로 api 서비스).

## 클리닉 투표 '시간대 없음' 오류 (Claude, 2026-12-09, v0.1.51, DB 032)
- 원인: 029·030 함수와 앱이 class_id = 반 인 시간대만 봐서, '모든 반'(class_id null) 일정만 있는 날이나 시간대 없는 날짜(투표 창 기본값이 첫 반·오늘)에 오류.
- 032: 투표 함수 5개가 class_id null 시간대도 포함. 앱: 기본 반 = 가장 가까운 클리닉이 있는 반, 시간대 없으면 다음 클리닉 날짜 버튼과 '이 날짜에 시간대 만들기'(새 클리닉 폼, 반·날짜 채움, 저장 후 다시 실행).
- 검증: PGlite로 032(모든 반 시간대 투표·권한), Playwright 가짜 API로 시간대 없음→만들기→링크 흐름.
- Railway report 배포 성공(커밋 0679805), Windows v0.1.50 릴리스 게시 확인. [릴리스](https://github.com/seojin080429-crypto/5sciecnJ/releases/tag/v0.1.50) 실제 휴대폰에서 새 주소 열기는 사용자 확인 필요(이 환경은 railway.app 접속이 막혀 직접 못 열어 봄).

## 메모장 (Claude, 2026-12-09, v0.1.52, DB 033)
- 위쪽 막대 ? 버튼 옆 메모 버튼(#memo-btn) → 오른쪽 패널(#memo-pane, app 안에 붙어 화면 이동해도 유지). index.html `MEMO`/memoToggle·memoDraw·memoFlush.
- 033 staff_memos(owner=auth.uid() 기본값, body ≤20000자, pinned, created_at/updated_at). RLS = 자기 메모만(관리자 포함), anon 차단.
- 쓰는 대로 0.7초 뒤 자동 저장, 닫기·목록·창 닫기 때 바로 저장, 실패 시 4초 뒤 재시도. 빈 메모는 목록으로 돌아가거나 닫으면 지워요. 첫 줄 = 제목, 검색, 고정, 삭제(확인 창).
- 개인 메모라 기록 내보내기(엑셀)에는 넣지 않았어요(DECISIONS 참고). 튜토리얼 홈 투어에 메모 단계 추가.
- 검증: JS 구문, PGlite로 033 권한(남의 메모 읽기·수정·삭제·가로채기 차단, anon 거부), Playwright 가짜 API로 열기·쓰기·자동 저장·화면 이동 유지·빈 메모 정리·닫기, 라이트·다크·390px. 운영 로그인 계정 확인은 안 함.
- Railway 배포 로그 `적용 완료: 033_staff_memos.sql` 확인, Windows v0.1.52 설치 파일·서명·latest.json 게시 확인. [릴리스](https://github.com/seojin080429-crypto/5sciecnJ/releases/tag/v0.1.52)

## 클리닉 투표 30분 단위 참여 시간 (Claude, 2026-12-09, v0.1.53, DB 034)
- 정서진 요청: 클리닉 18:30~22:00이면 학생이 30분 단위로 오는·가는 시각을 고름, 투표 화면에 '예상 인원용, 더 있거나 먼저 가도 됨' 안내.
- 034: ops.clinic_invites from_time/to_time, submit_clinic_vote(t, slot, from_t, to_t)(시간대 안·30분 단위 또는 시간대 시작/끝 시각만), get_clinic_vote가 from/to 반환, clinic_vote_roster가 from_time/to_time 반환(재생성). 2인자 submit는 남겨 둠(034 전 화면 호환).
- 앱 집계: 시간대마다 30분 칸별 인원 + 학생별 시간. 번호 충돌 주의: 033은 메모장(staff_memos)이 먼저 씀.
- 검증: PGlite로 029~034(범위·30분·순서 검사, 재실행), Playwright 가짜 API로 투표 화면(390px)·집계·문자 미리보기.

## 수업 관리 ↔ 출결 오가기 (Claude, 2026-12-09, v0.1.54)
- 수업 관리의 '출결' 버튼(#lesson-attend)을 누르면 sessionStorage 'ops-lesson-back'에 {cid, day, hash}를 남겨요. 출결 반 화면(attClass)은 바로 앞 화면이 그 수업 관리이거나 같은 반 출결 안에서만 옮긴 경우에만 '‹ 수업 관리' 링크와 '수업 관리로 돌아가기' 버튼을 보여 주고, 아니면 기록을 지우고 원래 '‹ 반 목록'을 보여요.
- 돌아가기는 goBackTo(hash): 바로 앞 기록이면 history.back(), 아니면 주소 이동. route()가 ROUTE_PREV/ROUTE_NOW를 기록해요.
- lessonsView는 주소를 #lessons/<반>/<날짜>로 맞추고(replaceState) 'ops-lesson-last'에 기억해서, 메뉴로 #lessons만 열어도 마지막 반·날짜가 열려요.
- 마우스 4·5번 버튼(mouseup)을 history.back/forward로 연결했어요(WebView2 기본 동작과 겹치지 않게 preventDefault).
- 검증: JS 구문, 가짜 API Playwright로 위쪽 링크·돌아가기 버튼·브라우저 뒤로·마우스 뒤로·주차 이동 뒤 돌아가기·메뉴 재진입·출결 목록에서 들어오면 원래 링크. 실제 설치 앱의 마우스 버튼은 미확인.
- 수업 관리 주차 표시(v0.1.54): #lesson-week에 lessonName(반, weekOf) 수업. 개강 전·개강일 없음 안내, 관리자는 #lesson-start로 classes.start_day 바로 수정. 개강일 계산이 안 되면 그날 lesson_logs.week나 attendance.week를 '기록된 주차'로 보여요. 날짜 입력에 data-cal-cls 추가. 015에서 영통 등 여러 반 개강일이 2027-01로 들어가 있어 12월 수업은 '개강 전'으로 나올 수 있음.

## 할 일(To-do) (Claude, 2026-12-09, v0.1.55, DB 035)
- 위쪽 막대 #todo-btn(메모 버튼 왼쪽) → 오른쪽 #todo-pane. 메모장과 같은 자리라 하나만 열려요. index.html TODO/todoToggle/todoLoad/todoDraw/todoFetch/todoApply/todoEditTemplates/todoLessonCard.
- 035: public.todos(반·날짜, title, auto, done_at/done_by/done_by_name/done_auto, RLS can_see_class), public.todo_templates(즐겨찾기 묶음, 읽기 직원·쓰기 관리자, 기본 '수업관리 To-do' 출결·숙제 검사·채점·문자 발송), 트리거 todos_stamp가 끝낸 사람 이름을 서버에서 채움, todo_auto_status(cid,d)가 출결·숙제·채점·발송 개수(message_log는 관리자 전용이라 개수만).
- 자동 체크: 출결 = 수강생 전원 기록, 숙제 검사 = 출석한 학생 수만큼 숙제 기록, 채점 = 그날 회차 전부 결과 있음, 문자 발송 = 그날 그 반 발송 1건 이상. 할 일 창·수업 관리 카드를 열 때 계산해 체크(해제는 자동으로 안 함).
- 수업 관리에 '이 수업 할 일' 카드(#lesson-todo), 기록 내보내기 '할 일' 시트, 튜토리얼 단계 추가.
- 검증: PGlite로 035 권한(조교 담당 반만, 즐겨찾기 쓰기 관리자만, 끝낸 사람 위조 불가, 비담당 auto_status null), Playwright 가짜 API로 관리자·조교, 라이트·다크·390px. 운영 로그인 확인은 안 함.

## 앱 인라인 스타일·새 클리닉 창·투표 알림톡 (Claude, 2026-12-09, v0.1.56)
- 원인: Tauri가 style-src에 nonce를 넣어 'unsafe-inline'이 무시됨 → 앱에서 모든 style="..." 속성(예: .row 열 너비, 버튼 오른쪽 정렬)이 막혀 있었음. tauri.conf.json security.dangerousDisableAssetCspModification: ["style-src"]로 style-src만 Tauri 수정 끔. 앱 빌드 결과로 확인 필요.
- 새 클리닉 창: .row.cf-when(2fr 1fr 1fr)·cf-more 클래스, 시작·끝은 halfHours() 30분 select.
- 투표 알림톡: ALIM_TPL '클리닉 참여 투표' → app 'clinicvote'. sendPanel이 /templates에서 승인 확인 후 channel ata(변수 지점·수업명·학생명·클리닉날짜·시간대·투표링크(https:// 뺀 주소), 버튼 https://#{투표링크}), 없으면 문자. 검수 신청안 /mnt/project-files/alimtalk/클리닉참여투표_검수신청.md, sms-server/alimtalk-templates.mjs에도 추가.
- (v0.1.57, DB 036) 새 클리닉 '담당' = select. clinic_staff_choices(cid) 이름·역할·이 반 담당 여부만(직원 누구나), 이 반 담당 조교 → 조교 → 선생님 순. 저장은 기존 staff_name 텍스트. 집계 문자 수신자 미리 체크는 staff_name=profiles.name 매칭.

## 첫 로그인 비밀번호 변경 강제 (Claude, 2026-12-09, v0.1.58, DB 037)
- 원인: 화면의 변경 창(showInitialPasswordGate)과 011 SQL은 있었지만 011이 옛 Supabase에 적용된 적이 없고 Railway 기준점(018)으로 '적용됨' 처리돼 DB에 함수가 없었어요. boot()는 함수가 없으면(PGRST202) 조용히 넘어가서 창이 한 번도 안 떴어요.
- 037_force_password_change.sql이 비밀번호 부분만 다시 만들어요: 표시는 auth.users.raw_app_meta_data.ops_initial_password(본인이 못 고침). admin_set_password(계정 만들기·초기화)가 켜고, 본인이 로그인 서버로 비밀번호를 바꾸면 트리거가 지워요. 비밀번호가 아직 1234인 예전 계정도 바꾸게 해요(ops_needs_new_password). admin_password_pending()은 관리자 목록의 '비번 변경 전' 표시용.
- 새 비밀번호 규칙: 6자 이상(로그인 서버 최소), 1234·본인 번호·같은 숫자 반복·연속 숫자 금지, 지금 비밀번호와 같으면 서버가 거부. 관리자가 정하는 임시 비밀번호는 예전처럼 4자 이상.
- 막는 곳은 앱 화면(boot에서 변경 전엔 shell을 안 그림). API 자체를 막지는 않아요.
- 검증: PGlite로 037(기존 1234 계정, 초기화 후 표시, 본인 변경 후 해제, 관리자/조교/anon 권한, 재실행), Playwright로 변경 창 규칙·오류 문구(390px 라이트). 운영 Railway 적용 로그·실제 로그인 확인은 배포 후.

## 할 일 → Google Tasks·노션 (Claude, 2026-12-09, v0.1.59, DB 038)
- Google Tasks: desktop/src-tauri/src/gtasks.rs (Drive와 같은 OAuth 클라이언트, 범위 tasks만, 키링 서비스 kr.fivecience.desktop.google-tasks, 관리자·조교 모두). 명령 gtasks_status/connect/cancel/disconnect/call(경로는 /users/@me/lists, /lists/{id}/tasks[/{id}]만). 동기화 규칙은 index.html gtSync: '5CIENCE 할 일' 목록, 지난 7일~30일 뒤, 완료 양방향(todo_gtasks.synced_done 기준), 앱 삭제 → Google 삭제, Google에서 만든 항목은 앱으로 안 옴. 3분마다·할 일 변경 1.5초 뒤·창 열 때.
- Google Cloud: Tasks API 켜기, 동의 화면에 tasks 범위, 테스트 모드면 연결할 조교 Google 계정을 시험 사용자로 추가해야 함.
- 노션: railway/api/notion-todos.mjs, api 서버가 1분마다 ops.todo_notion 기준으로 바뀐 할 일만 보냄(todos.updated_at). 변수 NOTION_TOKEN·NOTION_TODO_PAGE(railway/README.md). 처음 한 번 페이지 안에 데이터베이스 생성.
- 검증: cargo test 15개(가짜 Google), PGlite+가짜 노션으로 생성·수정·보관, Playwright 가짜 Tauri로 연결·양방향 완료·삭제. 실제 Google·노션 연결은 미확인.

## 숙제 검사 화면·수업 관리 시험지 고르기 (Claude, 2026-12-09, v0.1.60)
- #homework(반 타일) → #homework/<반>/<날짜>: hwList/hwClass. homework_records(013, 키 class_id+student_id+day+title, 019 status good/poor/missing, completed=미제출만 false)에 upsert. 메모 칸 없음. 숙제 이름 기본값 = 그날 기록된 이름 → 지난 lesson_logs.next_task 첫 줄 → '숙제'. 그날 숙제가 여러 개면 위 칩으로 전환.
- 수업 관리 → 출결/숙제 검사 돌아가기는 lessonBackFor(page, cid)로 공통 처리.
- NAV 순서: 수업 관리, 출결, 숙제 검사, 반별 성적, 클리닉, OMR 채점. TOURS에 homework 투어와 수업 관리 '시험지 고르기' 단계 추가.
- 수업 관리 시험지: #lesson-test-pick 검색 팝업(tests 전체, 그 날짜 시험 먼저, 초성 검색) → 성적/OMR 버튼이 그 반·날짜 회차를 열고 없으면 openRound로 생성.
- 검증: JS 구문, 가짜 API Playwright로 메뉴 순서·검색·회차 생성·숙제 저장 payload·돌아가기·브라우저 뒤로·라이트/다크/390px. 운영 계정·조교 권한(homework_records RLS)은 미확인.

## 수업 업무 체크리스트 (Claude, 2026-12-09, v0.1.63, DB 039)
- 039: 기본 즐겨찾기 '수업관리 To-do'를 정서진이 정한 9개 업무로 교체(출석부=attend, 숙제 검사=homework, 복습 Test 채점=grade, 근무 기록=each). todos.per_person + public.todo_checks(사람별 체크, 이름·시각 서버가 채움). 그 반 담당 조교(class_staff) 전원이 체크하면 트리거가 done_at·'전원 N명'을 씀(담당이 없으면 1명). per_person은 done_at 직접 수정 무시(todos_stamp 교체).
- 화면: #lesson-todo = '수업 업무 체크리스트'(todoRows/todoBind 공용, 창과 같은 줄). 오늘 날짜를 열고 할 일이 없으면 첫 즐겨찾기로 자동 생성(TODO_MADE). Google Tasks는 per_person이면 '내 체크'로 맞춤, 노션 '완료한 사람'은 체크한 사람·시각 목록.
- 검증: PGlite 039 권한·집계, Playwright 가짜 API(조교 라이트·관리자 다크 390px), Google Tasks 가짜 흐름 재확인.

## 노션 운영실 기록 · 할 일 완료한 사람 (Claude, 2026-12-09, DB 040·041)
- api 서버 notion-records.mjs: '5CIENCE 운영' 노션 페이지 아래 '5CIENCE 운영실 기록' 페이지 + 분야별 DB 10개(반·학생·수업 기록·출결·숙제 검사·주간 요약·시험 성적·학교 시험·클리닉·월말 평가)로 3분마다 한 방향 동기화. 바뀐 줄만(ops.notion_rows hash). 연락처·토큰·학생 메모·상담·문자 기록·급여 제외. 새 기록 종류를 노션에 넣으려면 KINDS(모양)·Q(쿼리)·buildRows(줄 만들기)에 더하면 돼요(속성은 다음 시작 때 노션에 자동 추가).
- 041: 할 일 '완료한 사람'에 '자동' 대신 실제 계정 이름. 자동 체크는 그 반·날짜 기록을 마지막으로 남긴 계정(출결 attendance.updated_by, 숙제 homework_records.updated_by, 채점 results.updated_by, 문자 message_log.sent_by), 모르면 체크한 앱의 로그인 계정. 세 표에 updated_by 갱신 트리거(stamp_updated_by) 추가, 기존 '자동' 행도 고침.
- 검증: PGlite 가상 데이터로 041 트리거·기존 행 고침, 가짜 노션 API로 DB 10개 생성·줄 내용·변화 없을 때 0건·수정/삭제 반영·민감 값 미포함 확인. 실제 노션 반영은 배포 후 로그로 확인.

## 클리닉이 '초기화'되던 문제 (Claude, 2026-12-09, v0.1.66)
- 원인: 클리닉은 Railway DB(clinic_sessions)에 정상 저장돼 있었어요. 목록이 `day >= 오늘`만 불러와서, 자정(KST)이 지나면 그날 클리닉이 숨겨져 사라진 것처럼 보였어요. API HTTP 로그에 DELETE 없음, 15:16 UTC에도 행 존재 확인.
- 수정: 기본으로 최근 14일 + 앞으로 일정을 불러오고, 지난 일정은 아래 '지난 클리닉'(최근 날짜부터)으로 보여요. 토글 '90일 전 일정까지 보기'는 localStorage 'cln-past'로 기억해요.

## 클리닉 투표 매 수업 자동 문자 (Claude, 2026-12-10 KST, v0.1.68, DB 043)
- 정서진: "매 수업시간마다 문자가 나가는 형식". 클리닉 > 학생 참여 투표 > '매 수업 자동 문자'(관리자): 반별 켜기·수업 요일(기본=개강일 요일)·보낼 시각(30분 단위)·받는 사람 → public.clinic_vote_auto(관리자 RLS).
- 발송 서버(sms) sms-server/clinic-auto.mjs가 5분마다: 켜진 반의 요일·시각(+2시간 안)이면 ops.clinic_vote_auto_runs(class_id, lesson_day)로 한 번만 잡고, 오늘~7일 안 다음 클리닉(모든 반 포함) 투표 링크(ops.clinic_invites)를 아직 투표 안 한 학생에게 문자. message_log template '클리닉 투표(자동)'. 결과는 clinic_vote_auto_recent(cid).
- sms 서비스에 DATABASE_URL=${{Postgres.DATABASE_URL}} 필요(없으면 꺼짐), package.json에 pg. CLINIC_AUTO=0이면 끔. 발송 서버 health가 ready·problem 없을 때만 보냄.
- 검증: PGlite로 043+029+034와 clinic-auto tick(요일·시각 창, 한 번만, 클리닉 없음, 실패 기록), Playwright 가짜 API로 설정 창. 실제 문자는 안 보냄. 문자(SMS)는 솔라피 발신번호 등록 전이면 실패해요(12-09 로그 1062).

## 문항별 복수 단원 · AI 분석 결과 가져오기 (Claude, 2026-12-10, v0.1.71, DB 044)
- DB 044_test_question_units.sql: tests.unit_meta(jsonb, 문항별 {src,concepts,reason,review}), N:M 표 test_question_units(test_id,q_no,unit,ord; PK로 중복 방지, tests.units 변경 시 트리거가 다시 채움, 직원 읽기만, anon 차단). 기존 시험지 백필. migrate.mjs가 마이그레이션 NOTICE를 배포 로그에 찍어요(044는 DB 단원표를 로그에 남김).
- 화면(시험지·정답 편집기): 문항 카드에 단원 태그(×로 빼기, 이름/번호 입력+Enter로 더하기, 중복 막음), 미분류 빨간 점선·'미분류만 보기', 검수 필요 주황 표시, 단원 칩·'단원 한 번에 넣기'는 덧붙이기. 'AI 분석 결과 가져오기' 창: 붙여넣기 → aiUnitsCheck(과목·문항 수·번호 중복/누락·단원 번호 범위·필드 형식·units_version) → 미리보기 표에서 고치기 → 기존 시험지는 units·unit_meta만 저장, 새 시험지는 편집기에 넣고 저장. 단원만 바뀌면 다시 채점하지 않아요.
- 과목·단원: '단원 JSON 받기'(전체)·과목별 'JSON'. 형식은 index.html curExportJson/curSubjectJson.
- 통계 반영: qUnitsOf/unitTally/isWeakUnit 공용 함수. 성적표(?r) 문항 단원·자주 틀리는 단원, 사진 카드 3종, 월간 리포트(?m)·월간 사진, 직원 리포트 단원 통계(판단 열)·오답률 TOP5, 노션 동기화 단원 글자.
- 테스트: node로 aiUnitsCheck·집계 단위 테스트, PGlite로 044 적용·재실행·트리거·삭제 cascade, Playwright(가짜 Supabase)로 편집기 태그·AI 가져오기 오류/미리보기/저장 내용(정답 안 바뀜)·단원 JSON 다운로드, 라이트/다크, ?r 성적표 복수 단원 표시. 운영 로그인 계정 실사용·390px·월간 리포트 화면은 미확인.

## 문제은행 · 시험지 작업장 (Claude, 2026-12-10, v0.1.74, DB 046)
- 메뉴 #bank(문제은행), #bank/cut(문제 자르기), #exam(시험지 작업장). 관리자 전용(NAV). 코드는 index.html의 '문제은행 (#bank) · 시험지 작업장 (#exam)' 블록과 CSS '문제은행 · 시험지 작업장'.
- 046_question_bank.sql: bank_questions(그림 data URL, w_mm·h_mm, num_box, sol_img, body_text, source·source_q·source_test_id·material_id 등), tests.bank_items. 목록은 그림 없이 BANK_COLS로 받고 그림은 bankImgs()로 20개씩 따로 받아요.
- Rust 명령 drive_file_bytes(자료실 선생님만, PDF·그림·Google 문서→PDF, 60MB 한도)를 추가했어요. 자르기 화면의 '자료 목록에서 열기'가 써요.
- 자동 인식(bankDetect): pdf.js 글자 위치에서 줄 맨 앞 번호를 찾고, 1씩 이어지는 가장 긴 번호 줄을 문항으로 봐요. 2단이면 가운데 세로줄을 빼고 왼쪽 단 글자 끝까지 잘라요. 자르기는 mm당 7화소(≈178dpi), 같은 번호 칸 여러 개는 위아래로 이어 붙여요.
- 인쇄는 A4 mm 배치(examPages) + body.bank-printing 인쇄 CSS. 인쇄 창의 'PDF로 저장'으로 PDF를 받아요.
- 검증: 가짜 Supabase·Playwright로 가상 2단 영어 시험지(12문항)·해설 PDF에서 자동 인식 12/12, 정답·단원 연결, 해설 붙이기, 사진 수동 칸, 작업장 담기·배점·미리보기·PDF 출력(4쪽), 시험지 등록을 라이트·다크에서 확인. Rust는 이 환경에 GTK가 없어 cargo check를 못 했고 Actions 빌드로 확인해요. 실제 한글 시험지 PDF, 운영 DB 권한, 390px 화면은 미확인.

## 문제은행 프로그램 bank/ (Claude, 2026-12-10, 0.2.0, DB 047·048)
- 별도 Tauri 앱: bank/ (화면 index.html + core·cut·ai·render·views1·views2.js, 디자인 design-tokens.css(--qb-*)·app.css). Rust bank/src-tauri: drive.rs·extract.rs는 desktop 것을 #[path]로 같이 쓰고(drive.rs에 put_bytes 추가), ai.rs = AI 프로그램 실행·Gemini 키·그림 API. prepare.mjs가 node_modules에서 supabase-js·pdf.js·rhwp·Pretendard를 dist/vendor로 복사(CDN 안 씀).
- 한글 파일: hwpx.js(쓰기·읽기·zip), hwpx-skel.js(python-hwpx Skeleton.hwpx), eqdata.js+eqmeasure.js(수식 크기, python-hwpx와 41개 식 값 일치 확인). 문제 내용 형식 typed = {stem, choices, answer, explain, figs[{orig,gen,use,w_mm,h_mm,desc}]}, 수식 $…$, 그림 [[그림N]].
- DB 047: bank_questions에 code(트리거)·category·origin_id·variant_no·year·school·feature·typed·review·status(draft/done), img nullable, 직원 insert/update·관리자 delete. bank_files(question_id, hwpx base64, drive_file_id, drive_synced_at=null이면 다시 올림). DB 048: bank_notes(token, items) + get_bank_note(t) (anon, own·variant·done만).
- 운영실 index.html: ?n=<token> 오답노트 공개 화면(notePage), 기록 내보내기 '오답노트' 시트.
- 릴리스: .github/workflows/bank-release.yml (prerelease bank-v<버전>, latest.json을 bank-latest에 덮어씀). 버전은 bank/src-tauri/tauri.conf.json·Cargo.toml·package.json, 바뀐 점 bank/CHANGELOG.md.
- 검증: 가짜 Supabase·가짜 AI 응답·Playwright로 PDF 12문항 자동 칸→타이핑→빨강/노랑 검수→고침 적용→확인 끝(HWPX·Drive 올리기 호출)→찾기·담기→시험지 HWPX(rhwp 4쪽·python-hwpx 열림)→시험지 등록→변형(-V1)→오답노트→교재 꺼내기→HWPX 옮기기(24문단 문제)를 라이트·다크에서 확인. PGlite로 046~048 두 번 적용·코드·get_bank_note(사설·확인 전 제외) 확인. cargo check(bank·desktop) 통과(Linux, Windows 전용 코드는 Actions 빌드로 확인).
- 0.2.2(12-11): 그림 다시 그리기 = AI 프로그램에 그림+redrawPrompt → SVG 답 → svgClean(script·foreignObject·image·on*·바깥 href/url 제거) → svgPng(흰 바탕, 2배, 최대 2400px). 답이 NO_SVG면 genError '사진 같은 그림…'로 원본 유지. 담당은 PREF.drawer. Gemini API 키·gkey_*·gemini_image 명령 삭제. AI 설치는 ai_install(tool): PowerShell 숨김 실행 — claude = irm claude.ai/install.ps1, gemini = irm antigravity.google/cli/install.ps1 (agy, Gemini CLI 무료 계정 대체판), codex = registry.npmjs.org의 @openai/codex@<최신>-win32-x64 tgz를 %LOCALAPPDATA%\5cience-bank\tools\codex에 tar로 풂. ai_login(tool) = 새 콘솔 창으로 실행(codex는 login). which()가 agy·.local\bin·tools 폴더도 찾고, gemini는 agy 먼저.
- 0.2.3(12-11): 맥 버전. bank-release.yml이 windows-latest(nsis) → macos-latest(universal-apple-darwin, app+dmg) 차례로(max-parallel 1, latest.json에 windows-x86_64·darwin-aarch64·darwin-x86_64). 아이콘은 prepare.mjs가 icon.png(512)도 만들어요. 맥 서명 없음(ad-hoc "-"). drive.rs KeyringVault를 맥에도 켬(bank Cargo.toml에 keyring apple-native). ai.rs: search_dirs()(맥은 /opt/homebrew/bin·/usr/local/bin·~/.local/bin 등, Finder로 연 앱은 PATH가 짧음)·child_path()로 자식 PATH 보강, 설치 스크립트는 맥 bash(curl … install.sh | bash), Codex는 Rust가 npm 저장소에서 플랫폼 묶음을 받아 sha512 확인 후 tar로 풂(Linux에서 실제 설치·실행 확인), 맥 로그인은 osascript로 터미널 열기.
- 0.2.4(12-11, DB 049): bank_questions.source_kind('exam'|'workbook')·book_page, bank_files.hwpx nullable·img_file_id·sol_file_id. driveSyncQuiet(views1.js)가 HWPX + 원본 그림(png면 `<코드>_문제.png`·`_해설.png`)을 같은 Drive 폴더에 올린 뒤 bank_files.hwpx=null, bank_questions.img/sol_img를 webp(0.85) 미리보기로 바꿔요. 한글 파일 받기는 서버 사본이 없으면 typed로 다시 만들어요. typed 안 그림(figs)은 편집·시험지 만들기용이라 DB에 남아요.
- 0.2.5(12-11): 실제 학원 화학 모의고사 PDF 3개(B4, 2단, 글자가 대부분 윤곽선이라 pdf.js 글자 없음)로 확인 → 25/25 문항 칸 찾음. bankDetect: 왼쪽 단은 항상 가운데(mid-1)까지, 오른쪽 단은 좌우 여백 대칭(symR)까지, 글자 줄이 단 너비 75% 미만이면(guessed) 단 마지막 문제는 쪽 아래까지 잡고 open 표시 → bankCrop이 bankTrimBottom(18mm 빈칸에서 자름)·bankEdgeRule(가장자리 4mm 세로줄 지움). 남은 것: 단을 넘어가는 문제는 손으로 이어 붙이기, 쪽 번호 상자가 마지막 문제 칸에 들어갈 수 있음.
- 0.2.6(12-11): 로그인 표시·대체. Rust ai_auth(tool): claude `auth status`(JSON loggedIn·email 등), codex `login status`(종료 코드), agy `usage --json`(25초, 로그인 안 됐으면 브라우저가 뜰 수 있어 설정 열 때 자동 확인 안 하고 '확인'·로그인 후 창 focus 때만), 예전 gemini CLI는 ~/.gemini/oauth_creds.json. agy -p에 --print-timeout. ai.js: aiRun이 인증 오류면 한 번 다시 시도 후 AI_LOGIN에 넣고 loginMsg(설정 → 로그인) 오류, aiTypeOne은 고른 담당 → 다른 로그인된 AI 순서로 대신, Gemini 호출은 하나씩(AI_LOCK, 동시 실행 시 인증 꼬임 사례). 로그인 상태 캐시 localStorage '5cience-bank-ai-auth'.
- 0.2.7(12-11): ai.js SCOPE(고등 교육과정) 모든 프롬프트에, reviewPrompt는 옮겨 친 차이만, normAns(③→3)·sameAns. aiReview → mergeReview(skipped·issuesBy) → answerCheck: answer 항목이 노랑이면 다른 aiReady AI가 solvePrompt(문제 그림만)로 풀어 it.solves, 모두 고침과 같으면 red+agree, 원래 답과 같으면 disputed='orig'. 화면 reviewHtml(views1)이 AI별 결과 줄. 편집 칸 rendWrap(lineHtml(ln,false))로 수식 결과 모양, 누르면 textarea. render.js eqFontFix: rhwp가 수식을 HancomEQN PUA(E000 A–Z, E0E5 a–z, E034–E03C 1–9, E03D 0, E046 −, E047 =, E048 + …)와 수학용 그리스(1D6E2~)로 그려 한컴 글꼴 없는 PC에서 □ → 보통 글자로 바꿈. 미리보기는 svgFitContent로 글 있는 곳만 viewBox 자르고 확대(HWP_ZOOM). 설정 모델 select(MODEL_LIST, Gemini는 Rust ai_models → `agy models` 출력에서 slug 고르기 parse_models). PDF 작업 JOBS(여러 작업, SLOT 2개 공유), 확인 기다리는 문제 일괄 확인 끝. Drive 경로 drivePath('한글'|'그림'), 그림은 JPG, driveRelayout이 drive_move(drive.rs move_file)로 옛 파일 한 번 옮김(localStorage 5cience-bank-drive-layout=2).
- 0.2.8(12-12): 문제집 모드. bankDetect(pages, kind, {wb}) = 세 자리 번호(001) 줄 앞 큰 글자, 번호 오른쪽 하·중·상 → box.level(2·3·4), 'A' 표시가 있는 소제목 줄 → 앞 칸은 그 위에서 끊고 다음 칸 box.section. bankStripBlue(파랑 색상각 185~250°, 채도) → itemImages(views1): 파란 점이 많으면 지운 그림 = 문제 img, 원래 그림 = sol_img, typingPrompt({wb, blue, hint}) + ○× 소문항(kind ox → DB kind sa, typed.ox, answer '(1)× (2)○'). aiFindBoxes(ai.js, 'AI로 칸 찾기') = 쪽 그림(최대 1600px) → items{n,bbox,level,section}. agy 파일 쓰기 권한 거부 → -p 문구에 '파일 만들지 말고 답에 바로', redraw는 다른 AI로 이어 그리기.
- 0.2.9(12-12): core.js unitNo/unitLabel/unitsText(대단원 로마 숫자-순번), typed.unit_ai·unit_reason(typingPrompt unit_reason).
- 0.2.10(12-12): 사용량 한도. ai.js isQuotaErr(usage limit·rate limit·quota·429 등) → quotaSet(풀리는 시각 파싱 'try again in 2h 5m'·'resets at 5pm'·ISO, 모르면 1시간, localStorage 5cience-bank-ai-quota) → aiReady에서 빠짐. AI_FALLBACK = claude → codex → gemini(정서진 12-12). aiReview는 못 쓰는 검수 AI를 다른 AI로 바꿔 넣고 skipped에 이유.
- 0.2.11(12-12, DB 050 bank_files.sol_drive_file_id): 문제·해설 파일 분리. render.js buildProblemHwpx(withAnswer false)·buildSolHwpx(buildHwpx solOnly). 서버 hwpx 칸 = 문제 파일. driveSyncQuiet가 문제 → 한글/문제, 해설(질문에서 다시 만듦) → 한글/해설. driveRelayout v3(localStorage 5cience-bank-drive-layout=3)이 이미 올린 문제를 다시 만들어 올리고 그림은 그림 폴더로.
- 미확인: 실제 CLI 출력 형식(agy -p --output-format json 그림 @첨부, Codex exec), 설치 스크립트가 숨김 창에서 끝까지 도는지, SVG 다시 그리기 품질, 실제 한글 프로그램에서 수식·그림 모양, 실제 HWP 변환, 운영 DB 권한.
- 릴리스 완료(12-10): bank-v0.2.1 (설치 파일 5CIENCE-Bank_0.2.1_x64-setup.exe, prerelease), bank-latest/latest.json 갱신, 운영실 releases/latest는 그대로 v0.1.74. productName은 영어(5CIENCE-Bank)여야 해요: 한글 이름이면 GitHub가 파일 이름을 바꿔 latest.json이 안 올라가요(0.2.0이 그랬음, 0.2.0 릴리스는 쓰지 않음). DB 047·048 Railway 적용 확인(17:48 UTC).

- 0.2.23(12-12): DB 060 bank_questions_code 트리거 교체 — UPDATE에서 구분/과목(bank_subject_code) 바뀌면 새 코드(연도 두 자리 유지), 변형↔비변형 바꾸기 막음. AFTER UPDATE 트리거 bank_questions_recode_variants 가 원본-Vn 따라 바꿈(set_config('bank.recode') 로 변형 쪽 코드 보호 풀기). 'after update of code' 는 BEFORE 트리거가 바꾼 코드엔 안 걸려서 그냥 after update. 로컬 Postgres 16으로 검증. 앱: rewriteAfterRecode(ids) 가 확인 끝 문제+변형 writeHwpx → Drive put 이 새 이름·폴더로. 0.2.22: 한글 옮기기 #out 이 로그아웃 버튼 id와 겹쳐 결과가 메뉴에 그려지던 것 → 로그아웃 id=logout.
- 0.2.24(12-12): 〈보기〉 테두리 상자. hwpx.js bogiSplit(lines) 가 '<보기>' 줄과 ㄱ·ㄴ·ㄷ(+이어지는 줄)을 묶고, questionParas 가 1×1 표(borderFill 3 = 0.12mm 실선, treatAsChar, 높이는 최소값 — 렌더러·한글이 키움, 너비 = 단 너비−200)로 넣음. 표 안 제목 '< 보 기 >' 가운데, 항목 CHOICE 들여쓰기. render.js typedHtml 도 .bogi 상자. 기존 파일은 driveRelayout LAYOUT_KEY '4' 로 선생님 PC가 한 번 다시 만듦. rhwp 미리보기로 1·2단 확인, 실제 한글에서 열어 보기는 못 함.
- 0.2.25(12-12): 한글 옮기기를 작업 창으로 — views1.js makeHwpWork(wid)(kind 'hwp', WORKS 공유, 왼쪽 문제 카드 '옮길 모양'/'원본 한글'(rhwp svg img), 고치기 textarea, 오른쪽 구분·출처종류·과목·연도·상태+목록), readHwpFiles(files, say). VIEWS.import 는 빈 hwp 작업 창을 열고 VIEWS.add 를 그림, showWork 가 머리글을 종류에 맞춤, PDF 빈 창의 #tohwp 로 바꾸기. hwpx.js read(): 수식 script 의 줄바꿈 뒤 ====/족보닷컴류 워터마크를 cleanEq 로 자르고(줄바꿈은 띄어쓰기로), 본문 줄의 워터마크·==== 줄도 버림, doc.watermark=true 면 구분 기본 '사설'+안내. render.js eqHtml 에 rarrow 등 화살표, RM 수식은 .eq.rm(기울임 없음).
- 0.2.26(12-12): 미주 형식 한글 문제 파일(정서진이 준 족보닷컴 '산화와 환원' 01~04, 각 50문항; 공개 저장소에 넣지 않음). hwpx.js read(): noteOf(p) = 문단 안 endNote/footNote → {num(미주 번호), answer([정답] 뒤 동그라미 숫자→'1,2'), explain([해설])}; 미주가 하나라도 있으면 doc.qs 로 미주 문단마다 문제를 나눔(본문 '1)' 무시, 앞머리 버림, 'zb' 지움). paraText: 'N.jpg' 원본 이름의 작은(≤1500) 그림 → ①~⑨ 글자, 흰 글씨(textColor FFFFFF) 수식 건너뜀, endNote 안 들어감, hp:t 안 lineBreak→줄바꿈·tab/nbSpace→띄어쓰기, 사용자 영역 글자→•. render.js eqHtml: 태그 밖 띄어쓰기 지움(~ 는 nbsp, ` 는 thin), +·= 앞뒤 thin space(첨자 안 제외), BOX{} 네모, rmH 처럼 붙은 rm 제거. 200문제·정답 200개·워터마크 0 확인(로컬 Playwright, 서버 저장 안 함).
- 0.2.27(12-12): 한글 옮기기 저장 때 그림 다시 그리기 기본(정서진). makeHwpWork 의 #redraw(기본 PREF.redraw), DESK+drawerTool 일 때 bigFig(≥12mm) 그림을 slotTake 로 2개씩 미리 redraw → 번호 순서로 saveQuestion. redrawPrompt 에 로고·URL·무단 배포 문구·도장·QR·테두리 빼기 규칙 강화. 가짜 AI로 실제 파일 199문제 저장·그림 84개 처리 확인.
- 0.2.28(12-12): 한글 옮기기 단원 자동(정서진). ai.js guessUnitFromText(text)(unitCore 로 와/과/및/반응 빼고 과목·대단원·소단원 이름 포함 비교) + aiUnitsBatch(subject, qs)(25개씩 unitBatchPrompt, 텍스트만, PREF.typist→AI_FALLBACK). makeHwpWork autoUnits(fromName): 파일 이름+첫 두 줄로 과목 투표·단원, 그다음 DESK면 파일별 AI → x.units/x.unitSrc, 카드 .qunits, 탭 상태 '단원 n/m', 과목 바꾸면 다시. 저장은 unitBusy 기다린 뒤 units(과목 단원만) 넣음. 실제 파일 4개+가짜 AI로 과목 통합과학2·Ⅰ-3 산화·환원 반응 확인.
- 0.2.29(12-12): 선생님 시험지 양식 = Miro 모의고사 PDF(정서진 제공, 공개 저장소에 넣지 않음). render.js miroHead()/buildHwpx opts.form='miro'(views2 PAPER.form 기본, sub·period·area·subj·copyright). hwpx.js build(doc): head(1단 머리 문단) 뒤 첫 본문 문단에 colPr 2단, paper 'A3'(여백 20/20/12/12mm), scale 1.1(SC: charPr 높이·수식 baseUnit), colGap 8mm, footer(footerXml: autoNum PAGE / TOTAL_PAGE + 저작권 RIGHT). 새 charPr 10~15, paraPr 22 RIGHT·23 PLAIN·24 NOTE, borderFill 4(위 굵은 줄)·5(없음)·6(회색). gridXml(g) 일반 표, choiceGrid: textW 로 선지 폭 재서 3·2·1개씩(colChars: Miro 31, A4 2단 19, 1단 41). 그림만 있는 줄 CENTER. rhwp 는 표 행 높이를 글 높이로만 그려 미리보기에선 선지 줄 간격이 좁아 보임. 실제 한글에서 열어 보기는 사용자 확인 필요.
- 0.2.20(12-12): 정서진이 준 실제 문제집 PDF(기출픽 고등지구과학 교사용 176쪽, Drive 파일·저장소에 넣지 않음)로 점검: 28초에 683칸(문제 644개 1~644 연속, 공통 지문 39칸). 고친 것: 소제목 띠 조건에 '다음 왼쪽 줄이 없거나 공통 지문 표시', 'x0 < left+12', 파란 줄 아님(inkBlue) 추가, 표시 없는 지문 대체 규칙은 뺌(그래프 아래를 다음 문제에 붙이는 오류). 단 맨 위 문제 위 [a~b] 지문 찾기. 왼쪽 단만 번호가 있고 오른쪽 단에 글이 있으면 right=symR. inkDown 은 85% 넘게 잉크인 세로줄 무시.
- 0.2.18(12-12): cut.js inkDown — 다음 번호가 없는 문제(단 마지막)는 글자 끝(inCol) 아래를 P.canvas 픽셀로 내려가며 잉크 줄을 따라가고 8mm 빈 줄에서 멈춤(가운데 세로줄은 좌우 2mm 빼서 안 셈). 사용자 실제 시험지 16번(보기 아래쪽·선지 빠짐)·20번(발문 한 줄만) 제보. 가짜 시험지(선지를 PNG로)에서 12.9mm → 44.9mm 확인.
- 0.2.17(12-12): views1 VIEWS.add 는 작업 창 껍데기(#wtabs·#wkhost)만 그리고, 작업마다 makeWork() 가 만든 DOM(root)을 WORKS 에 들고 있다가 붙였다 뗌(캔버스·칸·입력 그대로). makeWork 안의 $/$$ 는 root 안에서만 찾음(뒤에서 도는 AI 칸 찾기가 다른 창 요소를 건드리지 않게). drawJob·drawRows 가 drawTabs 호출. cutter 의 hashchange 때 keydown 해제는 뺌(isConnected 로 막음). 메모리에만 있어 프로그램을 끄면 사라짐(정서진 결정 '안 살림').
- 0.2.16(12-12): cut.js linesIn 이 줄 글을 x 순으로 붙임(전엔 y 순이라 오른쪽 그래프 눈금이 앞에 와서 '[010~011]' 정규식 실패 → 실제 문제집에서 지문 누락). passOf: 공백 지우고 [ ]［］【】( ) · ~∼～〜-–—− 허용. 소제목 띠 아래~다음 번호 사이 내용이 있고 표시가 없으면 다음 문제 지문으로(passages a=b=nx.n). 지문 칸 pa/pb/first → 화면 .bx.pass 라벨. views1 #aistop: Promise.race 로 바로 멈춤(돌던 CLI 결과는 버림).
- 0.2.15(12-12): views2.js editSources — 문제 찾기 카드 체크(QSEL) → 출처 한꺼번에 바꾸기(빈 칸=그대로). 구분 변경은 own↔private만(variant 제외), 코드 불변(트리거가 막음, 정서진에게 알림). 구분 바뀐 확인 끝 문제는 writeHwpx 다시 → driveSyncQuiet 가 올린 뒤 기존 파일 4개를 drive_move 로 현재 폴더로 옮김(같은 폴더면 그대로, 과목·구분 변경 모두 대응).
- 0.2.14(12-12): cut.js 문제집 모드 — `PASS` 정규식으로 '[a~b]' 공통 지문 줄을 찾아 앞 문제 칸을 그 위에서 자르고, 지문 칸을 a..b 각 번호에 `passage:true` 칸으로 붙임(같은 번호 칸은 위→아래로 이어 붙임). 위아래가 비어 있는 짧은 줄(2~20자, 문장 끝·선지·ㄱ 등 아님)은 소제목 띠로 보고 칸에서 빼고 다음 문제 section 으로. 선지(①~⑤, (1)) 마지막 줄보다 위에서 자르지 않음. 'A' 배지는 본문 글자 높이 중앙값×1.25 이상만. ai.js answerCheck 뒤 debatePrompt: 지적한 AI+직접 푼 AI의 답이 갈리면 서로 답·풀이를 주고 다시 풀게 함(최대 2번), it.rounds·it.settled 로 화면에 조율 과정 표시.
- 0.2.30(12-13, 정서진 '타이핑 걸어놓고 컴퓨터 끄거나 노트북 닫고 싶어'): ① 잠자기 막기 src-tauri/src/awake.rs keep_awake(on, lid) — 윈도 SetThreadExecutionState(전용 스레드), lid면 powercfg LIDACTION AC=0 후 끝나면 원래 값(JS localStorage 5cience-bank-lid-old에 저장, 갑자기 꺼지면 다음 켤 때 lid_restore). 맥 caffeinate -i -s -w <pid>, lid면 osascript 관리자 암호로 pmset disablesleep 1 + /tmp/5cience-bank-awake 깃발 없어지거나 앱 죽으면 20초 안에 0. JS awakeHold()(참조 수)·PREF.lid(기본 켬). ② 이어하기 views1 runTyping: 1단계 모든 문제를 draft로 먼저 insert(review={level:'none',pending:{pc,wb,blue,hint,tries}}), 2단계 타이핑해 update. 실패면 tries+1(3번까지). 켤 때 resumeTyping(): created_by=나·typed null·pending.pc=이 PC(localStorage 5cience-bank-pc)인 문제를 저장된 img로 aiTypeOne. revTag가 '타이핑 기다림/실패' 표시. 실제 AI·윈도/맥 덮개 동작은 이 환경에서 못 해 봄(rustc로 윈도·맥 타깃 컴파일만 확인).
- 0.2.31(12-13, 정서진 '600문제… 중간에 끊을 수 있어야'): PDF 작업 jobPause/jobResume(작업 목록 버튼), 멈춘 id는 localStorage 5cience-bank-paused → 켤 때 resumeTyping이 '멈춘 작업'으로만 보여 줌. runTyping 1단계 저장 뒤 typeQueue(job)가 DB에서 한 문제씩 img를 받아 타이핑(PDF 쪽 그림 버림). 한글 옮기기: 열 때 같은 source(파일 이름)+source_q가 있으면 저장됨 표시·건너뜀, 저장 중 '잠시 멈춤'(#hstop, stopReq), awakeHold. 실제 AI·600문제 실행은 이 환경에서 못 해 봄.
- 0.2.32(12-13): ① 맥 자동 업데이트가 끊기던 원인 = bank-release.yml이 윈도 차례에 bank-latest/latest.json을 윈도만 있는 걸로 덮어써서, 맥 차례가 끝나기 전·취소된 뒤엔 맥이 '새 버전 없음'. 이제 'Copy latest.json to bank-latest'는 macos 차례에서만(맥 차례 tauri-action이 윈도 항목과 합친 latest.json). 앱은 30분마다 checkUpdate. ② AI에게 피드백하기: DB 061 bank_ai_rules(scope review/typing/all, rule, example, question_id, active; 직원 읽기·쓰기, 지우기는 관리자·작성자). views1 '틀린 지적'(data-nofix) → 지적 지우고 review.feedback에 기록 + 규칙 insert. ai.js aiRulesLoad(5분 캐시)·rulesText를 reviewPrompt·typingPrompt 끝에 넣음. 설정 'AI에게 알려 준 규칙' 카드(보기·추가·지우기). 검수 지시에 공통 지문 묶음 번호 지적 금지. ③ 시험지 양식 miro4 = A4 Miro 비슷(paper A4F, scale 0.95, headScale 0.72).
- 0.2.33(12-13, 선생님 PC 309·310번 'codex에서 답을 받지 못했어요 · WARNING: This thread is configured to ask a human for approval'): ai.rs codex exec에 -c approval_policy="never" -c approvals_reviewer="auto_review"(sandbox read-only 유지). 빈 답 오류는 WARNING 문단 빼고 끝 300자. aiTypeOne은 일반 오류에도 다음 AI로 넘김(모두 실패하면 첫 오류). 작업 목록 '실패한 n문제 다시'(jobRetry), resumeTyping은 승인 오류로 실패한 문제는 tries 무시하고 다시.
- 0.2.35에 합쳐 나감(0.2.34 릴리스 취소). 중복 검사(12-13, 정서진 '이미 있는 문제랑 중복 검사'): DB 062 bank_questions.dup jsonb [{id,code,sim}]·dup_ok. views1 dupNorm(한글·영문·숫자만)→3글자 조각 Dice ≥0.85(길이비 0.6 미만·25자 미만 제외, 원본-변형·같은 원본 변형끼리 제외). saveQuestion에서 body_text 있으면 dupCheckOne(10분 캐시 DUP_IDX). 문제 찾기 '전체 중복 검사' dupScanAll(조각 1/8 표본 역색인으로 후보만 비교)·'중복 의심만' 필터. 문제 화면 #dupbox '중복 아님'(dup_ok)·'이 문제 지우기'.
- 0.2.35(12-13): ① 공통 검수(DB 063 bank_questions.shared jsonb {by,name,at,note,notes[]}): 문제 화면 #shgo/#shbox(의견 #shadd, 끝 #shend → null), 확인 기다리는 문제 맨 위 표(shared 있는 문제, 상태 상관없이), 홈 배너, 메뉴 '공통 n'(NAV_BADGE.shared). ② 시험지 자동 고르기(views2 #af): 과목 → 단원별 수([data-unit], 쓸 수 있는 수 표시)·단원 상관없이·난이도별 수(남은 몫 큰 난이도 먼저, 모자라면 가까운 난이도)·형식·구분·중복 의심 빼기·서술형 뒤로·순서. PAPER.auto 저장. ③ 배점 PAPER.points{id:점}, showPts → hwpx questionParas opts.pts ' [n점]', registerTest는 적은 배점 + 나머지는 100점 남은 몫 균등.
- 0.2.36(12-13, 정서진 'dmg도 앱 안 꺼도 업데이트 뜨게'): checkUpdate 10분마다 + window focus/visibilitychange(3분 간격), 새 버전 처음 찾으면 토스트 한 번. 설치는 버튼 눌러야(자동 재시작 없음). 이 기능은 0.2.36을 한 번 설치한 뒤부터 동작(0.2.32~35는 30분마다).
- 0.2.37(12-13, 정서진 '시험지는 문제 제목과 번호가 넘어가는 일이 없어야… 반드시 문제와 같은 칸'): hwpx paraPr 25~30 = 기존 0·20~24의 keepWithNext·keepLines 판, 문단 p.keep. render.js buildHwpx는 문제마다 마지막 문단 빼고 keep + QR[첫,끝]. 2단이면 fitColumns: rhwp로 열어 getCursorRect(0, 머리 문단 수+i, off)로 첫·끝 문단의 쪽·단(x > 쪽 너비/2) 비교, 다르면 첫 문단에 colBreak 넣고 다시 만들기(첫 문단이 이미 단 맨 위면 건너뜀). rhwp는 keepWithNext를 단 넘김에 안 지켜서 실제 배치로 맞춤.
- 0.2.38(12-13, 정서진 시험지 만들기 절차·DB 폴더): views3.js(새 파일, index.html에 추가)가 VIEWS.paper를 맡음(views2 옛 시험지 화면 삭제). #paper/1 검색(PAPER.f: cats·subject·units·sources·y1·y2·kinds·diffs·ex{nounit,noexp,noans,variant,passage(본문 380자↑),dup}·q, 카드 pwCard, 자동 고르기 pwAuto) → #paper/2 편집(배점·dedup·정렬) → #paper/3 출제(PW_FORMS 양식 카드, PAPER.inc 포함 항목 → pwOptsOf → buildHwpx, 미리보기 앞 12문제). render.js qMeta(코드·출처·난이도 줄), showDate, quick(빠른 정답 표). DB 065 bank_papers(title·items·points·opts·filters·test_id·subject·drive_file_id·drive_synced_at, 직원 읽기·쓰기, 지우기는 관리자·작성자). registerTest(items,{quiet}) → test id. Drive: DRIVE_ROOT 'DB 파일', drivePath = DB 파일/문제 DB/<과목>/한글|그림, paperPath = DB 파일/시험지 DB/<과목>/한글, LAYOUT_KEY '5'로 기존 파일 다시 만들며 옮김, drivePapers()가 drive_synced_at 빈 시험지를 선생님 PC에서 만들어 올림.
- 0.2.39(12-13): ① 검색 아래 #pcx가 "지금 검색 결과 a + 전에 다른 조건으로 고른 b"를 보여 줌(PAPER.items는 localStorage라 검색·과목이 바뀌어도 남음 → 정서진이 57 vs 87로 헷갈림). #pckeep = 검색 결과에 없는 고른 문제 빼기. 들어올 때 PW_ALL(확인 끝난 문제)에 없는 id는 PAPER.items에서 지움. 같은 0.2.39에 목표 문항 수: PAPER.f.goal(필터와 함께 bank_papers.filters에 저장), 왼쪽 name=goal·20/25/30, #pcg·#pcgm, 자동 고르기 '단원 상관없이' 칸 미리 채움(autoFill), 다르면 편집 넘어갈 때 확인.
- PC를 아예 꺼도 돌게 하려면 서버(Railway)에서 AI를 돌려야 함: 구독 로그인(Claude/ChatGPT/Gemini CLI)은 개인 일상 사용 전제라 서버 자동화는 회색지대 → API 키(종량) 필요. 정서진에게 고르게 물음(12-13).
## 운영실 앱 맥 버전 (v0.1.75, 2026-12-11)
- desktop-release.yml을 문제은행처럼 Windows → 맥(universal dmg, ad-hoc 서명) 차례 matrix로 바꿈. 같은 v<버전> 릴리스의 latest.json에 darwin 항목이 합쳐져 맥도 자동 업데이트.
- 맥 키체인: Cargo.toml에 keyring apple-native, gtasks.rs도 Windows·맥 둘 다 keyring(drive.rs는 이미 둘 다). prepare.mjs가 맥 아이콘 icon.png(512)도 만듦. 끌어다 놓기·파일 고르기는 Tauri 공용이라 맥에서도 같은 코드.
- 웹 로그인 안내·download.html에 맥 버튼(최신 릴리스의 .dmg 자동 조회)과 우클릭→열기 안내 추가. 맥 실제 설치·Drive 연결은 사용자 확인 필요.

## 운영실에서 문제은행·시험지 작업장 화면 빼기 (Claude, 2026-12-12 KST, v0.1.76)
- index.html의 '문제은행 (#bank) · 시험지 작업장 (#exam)' JS 블록(bankDetect·bankCutView·examView 등)과 CSS '문제은행 · 시험지 작업장'(.bk-*·.bp-*·#bank-print)을 지웠어요. 필요하면 v0.1.75 커밋(89b675f) 이력에서 찾을 수 있어요.
- NAV 'bank'(관리자·조교)는 bankLaunchView: 앱이면 '문제은행 열기'(Rust bank_open) + '내려받기'(bank_download), 웹이면 bank 릴리스 목록 링크. #exam 주소는 #bank로 넘겨요.
- Rust desktop/src-tauri/src/bankapp.rs: Windows %LOCALAPPDATA%·Program Files의 5CIENCE-Bank\5cience-bank.exe, 맥 /Applications·~/Applications의 5CIENCE-Bank.app을 찾아 실행. 내려받기는 bank-latest/latest.json의 version으로 bank-v<버전>/5CIENCE-Bank_<버전>_x64-setup.exe(맥 _universal.dmg)를 기본 브라우저로 열고, 못 읽으면 릴리스 목록.
- 그대로 둔 것: bank_* 표·함수(DB 046~049), tests.bank_items, 오답노트 ?n= 화면(notePage), 기록 내보내기 '오답노트' 시트, Rust drive_file_bytes(지금은 쓰는 화면 없음), ICON.bank·ICON.exam.
- 검증: JS 구문 검사, Playwright로 문제은행 화면 라이트·다크(가짜 앱 invoke: 없음 → 내려받기 0.2.7 안내), bankapp.rs를 Linux·Windows·맥 대상 cargo check(표준 라이브러리 부분). 전체 desktop cargo check는 이 환경에 GTK가 없어 Actions 빌드로 확인. 실제 PC에서 프로그램 열기는 미확인.


## 앱 안 '문제 보내기' (Claude, 2026-12-12, 운영실 v0.1.79 · DB 052)
- 공용 파일 shared/problem-report.js + shared/modern-screenshot.js(MIT 4.7.0, 화면을 DOM으로 그려 사진). 두 앱이 다른 스크립트보다 먼저 불러서 오류(window error·unhandledrejection·console.error/warn·fetch 4xx/5xx 주소는 ?앞까지·toast 글자·화면 이동)를 최근 60개 모아 둬요. desktop/prepare.mjs·bank/prepare.mjs가 dist/shared/로 복사, Pages는 저장소 루트 shared/를 그대로 써요.
- 운영실: 위쪽 막대 깃발(#report-btn), TOURS basic에 단계 추가. 관리자 메뉴 '받은 문제'(#issues, #issues/<id>): 상태(새 문제/확인 중/해결, 열면 자동 확인 중), 관리자 메모, 지우기, 'AI에 붙여넣을 글 복사', 사진 복사. 새 문제 수는 메뉴 배지.
- 문제은행: 왼쪽 아래 '⚑ 문제 보내기'(core.js shell). 버전은 올리지 않음 → 다음 문제은행 릴리스에 같이 나가요.
- DB 052 public.problem_reports: 직원 insert만(트리거가 reporter·이름·status 강제), select/update/delete는 관리자만, anon 차단. 사진은 JPEG data URL(≤4MB) 칸에. 노션 notion-records.mjs kind 'issues' = '받은 문제' DB(사진 제외).
- 검증: PGlite로 052 권한(조교 보내기 O·조회 X·이름 위조 X·꺼진 계정 X·anon X·관리자 조회/수정/삭제), Playwright 가짜 API로 운영실 관리자·조교·라이트/다크·390px, 문제은행 안쪽 스크롤 사진. 실제 WebView2/WKWebView 사진 품질과 운영 로그인은 미확인. 기간별 엑셀 내보내기엔 넣지 않음(학원 기록 아님).
## 학생 통합 프로필 (Claude, 2026-12-12, v0.1.78)
- 주소 `#students/<학생id>` → `studentProfileView`. 학생 명부(관리자·조교), 반별 성적 회차 화면, 수업 관리 학생별 피드백에서 이름 링크(`spLink`)로 들어가요. DB 변경 없음(기존 RLS 사용: 조교는 can_see_class 범위, student_contacts·student_consultations·message_log는 관리자만). 화면에서도 조교는 담당 반(myClasses)으로 한 번 더 걸러요.
- 한 번에 모두 불러오고(학생 반의 회차 전체+그 회차 결과 전체 → 반 평균·석차·반 정답률), 기간(SP_STATE: 이번 달·최근 3개월 기본·올해·전체·직접)과 반 전환은 다시 그리기만 해요.
- 내용: KPI(테스트 평균 100점 환산·반 평균 차, 반 내 상위 %, 출석률, 숙제 양호율, 클리닉 참석, 약한 단원), 성적 추이(lineChart 최근 12회)·회차 표·학교 시험, 단원별 오답률(unitTally·isWeakUnit)·회차별 틀린 문항·보낸 오답노트, 출결(출석 외만 목록), 숙제, 클리닉, 수업 기록(lesson_logs.learned + student_learning_notes), 관리자 상담 기록 추가·삭제, 발송 내역.
- '엑셀로 내려받기' = 지금 기간·반의 시트(성적·오답 문항·단원별·출결·숙제·클리닉·수업 기록·학교 시험, 관리자는 상담·발송 내역). 기록 내보내기에 '상담 기록' 시트 추가.
- 검증: JS 구문, Playwright 가짜 API(관리자 라이트·다크 1280, 조교 390)로 링크·필터·상담 추가·엑셀 시트 10개·없는 학생 잠금·조교에게 번호/상담/다른 반 숨김 확인. 운영 데이터·설치 앱 확인은 아직.

## 오답노트 흐름 점검 (Claude, 2026-12-12, 운영실 v0.1.80 · 문제은행 0.2.13 · DB 053)
- 끝까지 확인: 이 컴퓨터에 Railway와 같은 구성(railway/rehearsal compose의 dst-db·GoTrue·PostgREST·api + 001~053 마이그레이션, 010 제외)을 띄우고 가짜 직원 2명·가짜 학생 5명·문제 11개(자체·사설·변형, 확인 끝/전)로 Playwright 실행: 문제은행 찾기→담기→시험지·정답 등록 → 운영실(조교) 반별 성적 답 입력·저장 → 문제은행(조교) 오답노트 만들기 → ?n= 링크를 휴대폰(라이트·다크)에서 열기 → 운영실(관리자) 공지사항 발송 시험 결과 안내 미리보기. 끊기는 곳 없음.
- 고친 것: 다시 만들면 기존 토큰을 그대로 넣어 보낸 링크 유지(전엔 delete→insert로 새 토큰), 비슷한 문제 중복 제외 후 개수 세기·이번 시험 문제 제외, '반에서 많이 틀린'은 2명 이상·30% 이상, items에 no(시험 문항 번호) 저장 → DB 053 get_bank_note가 no 반환 → 화면 '시험 3번 변형', 제목 중복 '오답노트' 제거, 링크 모두 복사, 변형 없어 빠진 문항 표시. 운영실 시험 결과 안내 템플릿에 {오답노트} 값·문단(st.notes, bank_items 있는 시험만 bank_notes 조회), 알림톡 변수 '오답노트'.
- 로컬 재현 방법: `sudo dockerd &` → compose에 비밀번호 24자 이상 덮어쓰기 파일 → migrate(bootstrap) → dst-auth → 마이그레이션 psql 적용 → dst-rest·api. 화면은 Playwright route로 *.up.railway.app → localhost:18080, anon 키 바꿔치기, jsdelivr supabase-js는 bank/node_modules 것으로, 운영실은 window.__TAURI__ 가짜로.
- 남은 것(사용자 판단): 다 맞은 학생 심화 노트, 학생 화면 문제 코드 숨기기, 성적표(?r)에서 오답노트로 가는 링크, 학생이 다시 푼 결과 기록, 운영실 회차 화면에서 바로 만들기, 서술형·○× 답 채점 형식.

## 2026-12-12 매일 밤 자동 백업 (v0.1.81, DB 054)
- 서버: railway/api/backup.mjs(시트 만들기·Drive 올리기·10분마다 '오늘 해야 하나' 확인), xlsx.mjs(의존성 없는 엑셀 작성기). server.mjs 에 POST /backup/run, POST·DELETE /backup/drive-link (관리자 JWT만).
- 토큰: ops.backup_drive(한 줄, 화면 접근 불가). 앱 Rust drive_backup_link 가 자료실 선생님 PC 의 Drive 갱신 토큰·클라이언트 ID를 서버로 보냄. 앱에서 Drive '연결 해제'를 누르면 Google 허락이 통째로 끝나 밤 백업도 멈춤 → 카드에서 다시 연결.
- 변수(선택): BACKUP=0 끄기, BACKUP_HOUR(기본 5, 한국 시각 — 정서진 12-12 "매일 새벽 5시"). 하루 실패 3번까지, 1시간 간격 재시도.
- 노션: notion-records.mjs '반' DB에 수업 수·마지막 수업·누적 출석률·숙제 완료율·시험 평균·최근 주차 요약 칸 추가(주간 요약 DB 는 원래 있음).
- 시험: 로컬 PG16에 001~054 적용 + 리허설 seed 로 시트 16개 생성, openpyxl·LibreOffice로 열림 확인, 관리자 200/조교 403/비로그인 401, cargo test 17개 통과. 앱 화면 라이트/다크 실제 확인은 못 함.

## 오답노트 심화·체크·성적표 연결 (Claude, 2026-12-12, 운영실 v0.1.83 · 문제은행 0.2.19 · DB 057)
- 정서진 결정: 다 맞은 학생은 심화 문제, 문제 코드는 학생에게 보여도 됨, 성적표→오답노트 버튼, 학생 체크 가능, 오답노트 만들기는 문제은행에서만, 서술형·○× 채점 형식 확인은 나중에.
- DB 057: bank_notes.checks(jsonb, 순서 번호→{a, ok, tries, first_ok, at}), check_bank_note(t, i, a) anon(서버가 채점, bank_ans_norm), get_bank_note에 i·kind·choices·checks, get_report_note(결과 토큰)→노트 토큰, bank_notes update 정책·컬럼 grant(title, items, checks).
- 문제은행 views2.js: pickFor 다 맞은 학생 'challenge'(opt.chal), 다시 만들기 = update(체크 초기화) + 새 학생만 insert(예전 delete→insert는 토큰 섞인 insert가 null 토큰 오류 + 기존 노트 삭제 버그였음). 각 줄 푼 문제·맞음 표시.
- 운영실 index.html: notePage 답 고르기(객관식 ①~, 단답 입력)·요약, reportPage #rp-note 버튼, 내보내기 오답노트 시트 푼/맞은 칸.
- 검증: 로컬 Railway 구성 + Playwright(휴대폰 라이트·다크): 심화 3문제, 틀림→맞음 기록·새로고침 유지, 성적표 버튼 두 종류, 다시 만들기 토큰 유지, 문제은행 표 체크 표시. 서술형 답 입력은 화면만 확인(실제 서술형 문항 없음).

## 운영실 전체 점검 (v0.1.86, DB 059, Claude 2026-12-12)
- 방법: `railway/rehearsal/rehearse.sh`(docker)로 Railway와 같은 구성(Postgres·GoTrue·PostgREST·api)을 띄우면 001~최신 마이그레이션과 연습 반 데이터(055)가 들어가요. 화면은 index.html의 SUPABASE_URL만 localhost:18080으로 바꿔 서빙하고, Playwright에 가짜 `window.__TAURI__`를 넣어 로그인(관리자 01000000001). 바깥 주소(발송 서버 등)는 전부 막고 했어요. compose의 비밀번호가 24자 검사에 걸려 길게 바꿨어요.
- 운영 API 오류 기록(Railway http 로그, 4xx 경로별)도 같이 봤어요: staff_payroll 404(12-11, 맥에서 11번), results HEAD 400(시험지 삭제 경고의 개수 세기 — results에 id 칸이 없음), 나머지는 옛 기록(must_change 404는 037 전, clinic_vote_links 400은 032 전).
- 고친 것: 059 staff_payroll(012 그대로, 여러 번 실행 안전), 시험지 삭제 경고 개수(select round_id), 이름 동그라미 글자 괄호 빼기(initial), 미리보기 예시 링크 '…' 인코딩(linkTok), 주차 리포트 ?w '사진으로 다운로드'(weekShotCard, ?r·?m과 같은 shotFrame), 사진 그래프 첫 점 여백.
- 써 보고 문제없던 것: 수업 관리 저장, 출결·숙제 저장, 반별 성적·회차 답 입력 화면, 학생 프로필, 리포트(반별·개별), ?w·?r·?m 화면과 사진 저장, 클리닉 목록, 메모 자동 저장, 할 일 창, 문제 보내기(받은 문제 저장), 튜토리얼 영상 카드 8개, 조교 계정 메뉴·내 급여 기록. 실제 문자·알림톡 발송, 설치 앱(Windows·맥), 실제 휴대폰 사진 저장은 안 했어요.

## 휴대폰에서 운영실 쓰기 (Claude, 2026-12-12, v0.1.87)
- index.html: MOBILE_WEB(휴대폰·태블릿 브라우저)이면 appOnlyPage 대신 로그인 화면. PC 브라우저는 그대로 앱 안내(휴대폰 안내 한 줄 추가).
- 홈 화면 추가: 루트 manifest.webmanifest + icons/app-180·192·512.png(앱 아이콘과 같은 모양, #030710 바탕), apple-touch-icon·apple-mobile-web-app 메타(상태 막대 black). 서비스 워커는 안 씀(캐시로 옛 화면이 남는 문제 피함).
- CSS '휴대폰' 블록: 833px 이하 .layout minmax(0,1fr)(넓은 시간표가 페이지를 밀던 문제), main 여백, 640px 이하 제목·모달 높이. 표 칸 이름: tableLabels() MutationObserver가 .tbl(mr-tbl 제외) 칸에 thead 이름을 data-ml로 붙이고 760px 이하에서만 보임.
- 문제은행 메뉴: 휴대폰은 안내만.
- 검증: rehearse.sh 로컬 Railway 구성 + Playwright iPhone 13(390px) 관리자 라이트·조교 다크로 홈·출결·숙제·반별 성적·회차 답 입력·학생 명부·학생 프로필·수업 관리·클리닉·리포트·공지·할 일·자료·문제은행·시험지·내보내기 — 페이지 가로 넘침 0. PC 1280 브라우저는 앱 안내 유지 확인. 실제 휴대폰·실제 저장 동작은 사용자 확인 필요.
- 릴리스(12-12): Claude가 Actions 'Desktop release' #77을 직접 실행(workflow_dispatch API 통과). Windows·맥 둘 다 성공, releases/latest = v0.1.87(exe·dmg·서명·latest.json에 windows/darwin 항목). [릴리스](https://github.com/seojin080429-crypto/5sciecnJ/releases/tag/v0.1.87)

## 오답노트 원본 풀어보기·관련 문제 탭 (Claude, 2026-12-15, 문제은행 0.2.41 · DB 071)
- 정서진 요청: 회차 화면 학생 줄에 '오답노트 만들기' 버튼 → 학생 한 명 오답노트 만들기 페이지(`#wrong/<회차>/<학생>`, bank/views2.js `wrongNoteMake`). ① 원본 풀어보기 = 틀린 시험 문제 원본(학생 답·정답) + 그 뒤 해설(sol_img·typed.explain), ② 관련 문제 더 풀어보기 = 변형·비슷한·반 오답률·심화 후보를 그림으로 보고 체크. 저장은 bank_notes 같은 줄 update(토큰 유지)/insert.
- items의 why='wrong'은 이제 시험 원본(사설 포함)도 넣음. DB 071 `bank_note_q_ok`: 자체·변형 확인 끝 또는 (why=wrong 이고 그 노트 회차 시험지 tests.bank_items 안의 문제)만 get_bank_note·check_bank_note가 돌려줌 → 사설 원본은 그 시험 본 학생 링크에만. get_bank_note가 sol_img·sol_w_mm도 돌려줌.
- 학생 링크(index.html notePage): 탭 '원본 풀어보기'(문제 → '해설' 묶음) / '관련 문제 더 풀어보기'(문제마다 정답·해설 접기). 다 맞은 학생은 관련 탭이 먼저.
- 비슷한 문제 후보에서 이번 시험 문제의 변형(origin_id가 시험 문제)은 뺌(다른 틀린 문제의 변형이 '비슷한 문제'로 묶이던 것).
- 확인: 로컬 PG16에 최소 표 + 071 적용(사설 원본: 시험 안=보임, 시험 밖=숨김, 채점 OK), Playwright로 학생 링크(휴대폰 라이트)·문제은행 화면(가짜 REST) 확인. 실제 Railway 데이터·다크 모드·조교 계정은 못 봄.

## 맥 앱 업데이트 때 Drive 연결·로그인 풀림 (브랜치 claude/desktop-drive-token-file, 2026-12-18)

- 원인: 맥 설치 파일이 임시 서명(signingIdentity "-")이라 버전마다 서명이 바뀌고, 키체인이 새 버전에 예전 Drive 갱신 토큰을 내주지 않았어요.
- 고친 것: 맥에서 Drive 갱신 토큰을 `~/Library/Application Support/kr.fivecience.desktop/tokens/google-drive/`에 AES-256-GCM으로 암호화해 둬요(src/token_file.rs, 폴더 0700·파일 0600, 키는 맥 하드웨어 UUID + 설치별 무작위 값 + 계정). 파일이 없으면 예전 키체인 값을 계정마다 한 번만 읽어 옮겨요. Windows는 그대로 자격 증명 관리자.
- 함께: 업데이트 설치 중에는 운영실 로그인 자동 갱신을 멈추고, 설치 뒤 1.5초 기다렸다 다시 켜요. 시작할 때 인터넷 일시 오류면 로그아웃하지 않고 다시 확인해요(index.html boot/bootRetry).
- 같이 바꾼 것: 할 일(Google Tasks) 연결(gtasks.rs, tokens/google-tasks)과 문제은행 앱의 Drive 연결(bank, 같은 drive.rs를 씀, ~/Library/Application Support/kr.fivecience.bank/tokens)도 같은 방식이에요. 키체인을 쓰던 저장값은 이 세 가지뿐이었어요. 문제은행 앱도 다시 빌드해야 적용돼요.
- 서명 고정(선택): 자체 서명 코드 서명 인증서를 한 번 만들어 .p12를 GitHub Secrets에 넣고, desktop-release.yml 맥 job에서 임시 키체인에 가져온 뒤 tauri.conf.json `bundle.macOS.signingIdentity`를 그 인증서 이름으로 바꾸면 버전이 바뀌어도 서명이 같아져요(무료, 첫 실행 경고는 그대로). 경고까지 없애려면 Apple Developer ID(연 $99)로 서명·공증.
- 배포 전 확인: 새 버전을 한 번 설치하면 그때 키체인 허용 창이 한 번 뜰 수 있어요(옮겨 오기). 거절하면 Drive만 한 번 다시 연결하면 되고, 그다음 업데이트부터는 유지돼요.

## 오답노트 개편 (브랜치 claude/wrong-note-v2, 2026-12-18, 배포 안 함)

정서진: "틀린 문제 원본들이 싹 담겨 있고 … 틀린 문제 변형들이 그대로 담겨 있고 마지막에 학습 가이드", "틀린 문제가 있어도 유사 문제를 알 수 없지 않나?"

- 푼 기록: 다시 만들기·다시 저장해도 학생이 푼 기록(checks)을 같은 문제의 새 순서로 옮겨요. 서버 트리거(DB 081 `bank_notes_keep_checks`)와 문제은행 앱(`remapChecks`) 둘 다. 예전 앱이 `checks: {}`를 보내도 서버가 지켜요. 빠진 문제 기록만 없어져요.
- 짜임: 학생 링크 탭 ① 원본 풀어보기(+해설) ② 관련 문제(변형 먼저, 그다음 비슷한·반 오답·심화) ③ 학습 가이드. 변형은 기본 "모두", 최대 개수는 비슷한·반 오답 문제만 세요.
- 학습 가이드: 표 `bank_unit_guides(subject, unit, summary, pages, mistakes)`. 문제은행 메뉴 '학습 가이드'와 오답노트 만들기 ③ 탭에서 직원이 써요(AI 안 씀). `get_bank_note`가 틀린 원본의 단원만 `guide`로, 단원 없는 틀린 문항 번호는 `guide_nounit`으로 돌려줘요. 가이드는 저장 즉시 모든 학생 링크에 반영(스냅숏 아님).
- 비슷한 문제: `simScore` (bank/core.js). 같은 과목 필수, 같은 단원 +3, 같은 개념 태그 +2씩, 같은 유형 태그 +2씩, 난이도 차 −1씩, 단원·개념 하나는 같아야 후보. 태그는 `bank_questions.tags`의 `개념:…`/`유형:…`, 문제 화면에 입력 칸. 기준: /mnt/project-files/문제은행_등록준비/태그기준.md.
- 시험: `node tools/test-wrong-note.mjs`, `PGTEST=… sh tools/sql-test/run-078.sh` (빈 로컬 PostgreSQL).
- 배포 순서: 합치면 Railway가 081을 먼저 적용(서버) → Pages가 학생 링크(index.html) 반영 → 문제은행 앱 0.2.44 빌드해야 메뉴·태그 칸이 생겨요. 처음 078로 만들었다가 077·079·080 뒤라 081로 옮겼어요.

## 확인 기다리는 문제: 모두 고르기 (브랜치 claude/bank-select-all, 2026-12-24, 문제은행 0.2.45, 출시 안 함)

- 원인: bank/views1.js VIEWS.review가 고르기 이벤트를 `main.querySelector('.card')`(첫 번째 카드)에 걸었어요. 공통 검수 문제가 있으면(0.2.35부터) 첫 카드가 공통 검수 카드라 아래 목록의 #ckall·[data-ck]·#okpick이 안 움직였어요. 이제 목록 카드 #waitbox에 직접 걸어요.
- 모두 고르기 = 화면에 불러온 문제만(확인 전 문제를 넣은 순서로 최대 500개). 더 있으면 #morenote로 알려요.
- '고른 문제 확인 끝'은 고른 문제를 전부 done으로 바꾸고 한글 파일을 하나씩 만들어요. 앱에 done → draft로 되돌리는 버튼이 없어서 확인 창에 적었어요. 저장하는 동안에는 다시 누를 수 없어요.
- 시험: `xvfb-run -a node tools/test-review-select.mjs` (WebKitWebDriver, 가짜 문제만). 실제 데이터·맥 앱에서는 안 눌러 봤어요.
- 출시: 기본 브랜치에 합치고 Actions 'Question bank release' 실행 → PC마다 왼쪽 아래 'v0.2.45 설치'. 서버(railway/api, supabase/migrations)는 안 바뀌어서 Railway 재배포 없음.

## 시험지 만들기: 하·중·상 문제 수로 자동 고르기 (2026-12-24, 문제은행 0.2.46, 정서진 "0.2.46 내줘"로 출시)

- 정서진(12-24): "내가 문제를 하나하나 선택할 수도 있지만 자동선택도 있어야해 … 난이도를 뭐 하 몇문제 중 몇문제 상 몇문제 이렇게 나눠서". 예전 자동 고르기(0.2.38)는 왼쪽 맨 아래 접힌 칸이었고, 난이도 수만 적으면 '문항 수를 적어 주세요'로 안 됐고, 문제집의 하·상(2·4로 저장)이 1·5 칸으로는 안 골라졌어요. 새 칸이 그 자리를 대신해요.
- 화면: #paper/1 위쪽 .pwmode(직접/자동, PAPER.mode). 자동이면 #auto 카드(pwAuto)와 아래 목록 = 고른 문제. 적은 수는 PAPER.auto {e,m,h,any,u:{단원:수}}, 바로 전에 자동으로 고른 문제는 PAPER.autoIds(다시 고르기가 이것만 바꿈). 왼쪽 난이도 거르기는 자동일 때 숨기고 안 봐요.
- 묶음: 하 = 1·2, 중 = 3, 상 = 4·5 (bank/pick.js lvOf). 난이도 없는 문제는 '중'으로 치지 않아요.
- 계산: pick.js autoPick = 난이도 → 문제 → 단원 최대 흐름. 중복 검사에 걸린 짝·글자 85% 이상 같은 문제·원본과 변형은 같이 안 넣어요.
- 다른 문제로: pwSwap(같은 과목·난이도 묶음·형식, 같은 단원 먼저). 배점은 옮겨 가요.
- 확인 끝난 문제만 골라요(예전과 같음). 확인 전 문제 수는 카드에 알려 줘요.
- 남은 일: 난이도 칸이 빈 문제가 많아요. 등록 자료 기준 쌤 주간지 2,265문제와 물질과 에너지 완자 439문제(1개 빼고)는 비어 있어요. 지구과학 기출픽은 581문제 중 522문제가 책의 하·중·상, EBSi 기출은 배점으로 채운 값이에요.
- 시험: `xvfb-run -a node tools/test-auto-pick.mjs` (PART=calc 계산만, PART=ui 화면만). 실제 데이터·맥 앱에서는 안 눌러 봤어요.
- 출시: 기본 브랜치에 합치고 Actions 'Question bank release' 실행 → PC마다 왼쪽 아래 'v0.2.46 설치'. 서버는 안 바뀌어요.

## 맥 '업데이트를 설치하지 못했어요' (2026-12-25, 문제은행 0.2.47, 정서진 "0.2.47 내기"로 출시)

- 정서진(12-25): "업데이트 하려는데 왜 자꾸 이러냐". 0.2.46 맥 파일·서명·latest.json은 이상 없음(내려받아 공개 키로 확인).
- 이 문구는 설치 단계의 모든 오류를 가렸어요. 서진님 맥(v0.2.43)에서는 관리자 암호 창이 뜨고, 암호를 넣어도 실패했어요.
- 업데이터(tauri-plugin-updater 2.14.1) 코드로 확인: 암호 창은 프로그램 파일을 옮기다 '권한 없음'이 났을 때만 떠요. 설치 디스크나 AppTranslocation처럼 읽기 전용인 자리면 암호 창 없이 실패하니, 그 경우는 아니에요.
- 짐작(맥에서 확인 못 함): macOS '앱 관리' 보호. 관리자 암호로도 못 넘고, 개발자 서명이 없는 앱(임시 서명 "-")은 자기 자신을 바꾸는 것도 막힐 수 있어요. 그렇다면 다음 버전도 스스로 업데이트하지 못해요. 다른 가능성: 암호 뒤에 도는 osascript 명령 자체의 실패.
- 고친 것: src/update_why.rs(오류별 이유 + 원래 오류 글), core.js updateFailed(이유 창 + '설치 파일 받기' → dmg/exe).
- 근본 해결은 고정 서명: Apple 개발자 인증서(연 $99, 공증까지) 또는 자체 서명 인증서. 정하지 않음.
- 시험: update_why.rs 단위 시험(오류 종류만 흉내 낸 가짜 업데이터), node tools/test-update-fail.mjs(가짜 앱 명령). 앱 전체 빌드와 맥에서는 안 해 봤어요.

## 표 선지 (2026-12-26, 문제은행 0.2.48, 정서진 "올리고 바꿔"로 출시)
- 저장: `typed.choices` 는 그대로 문자열 배열이고 칸은 ` | ` 로 나눔. 표일 때만 `typed.choice_table = { head: [열 제목…], line: true|false }` 가 붙음(true 테두리 표, false 제목 밑줄 표). `$…$` 안의 `|` 는 칸 나눔이 아님. 서버·DB 는 바뀐 것 없음.
- 읽는 곳: 모두 `Hwpx.choiceTable(q)` 하나로 판단(`bank/hwpx.js`). 칸 수가 안 맞으면 null 이고 전처럼 글로 나옴.
- 0.2.47 이하 앱은 열 제목을 못 보여 줌 → 앱을 먼저 올리고 모든 PC 가 업데이트한 뒤에 문제를 바꿀 것.
- 실제 rhwp 0.9.2 로 표 선지 329개를 그려 확인: A3 시험지·문제 파일에서 칸 안 줄바꿈 0, A4 2단에서만 긴 글 44칸이 두 줄. 칸 폭은 `chW`(함초롬바탕 실측). 같이 고친 것: `eqFontFix` 의 그리스 글자(PUA E085~E0B4)와 `<` 글자 그대로 나가던 것.
- 시험: `node tools/test-choice-table.mjs` (jsdom 이 있으면 `JSDOM_DIR=` 로 편집 화면까지).
- 이미 들어간 표 선지 329개는 저장소 밖 도구(fix_tables.py)로 서진님이 직접 바꿔요. 사람이 고친 문제는 건너뛰고 `undo` 로 되돌려요. 출시 때는 아직 안 돌렸어요.

## 문제은행 로그인 풀림 (문제은행 0.2.50, Claude 2026-12-27, 정서진 "올리기"로 출시)
- 정서진: "이거 왜 이렇게 나오냐고"(설정에 Google Drive 칸이 없음). 12-26 22:29, 12-27 00:47 두 번.
- 서버 원인: PostgREST 14.1의 알려진 오류. 한동안 요청이 없다가 온 첫 요청에서 옛 시각을 봐서, 방금 갱신한 토큰을 'JWT issued at future'(PGRST303, 401)로 돌려보냄. 14.17(#5159)·14.18(#5196)에서 고쳐짐. 운영 로그의 401 본문 79바이트가 이 오류와 같음. 서버는 안 바꿈(올리려면 Railway rest 이미지와 railway/README.md·rehearsal/compose.yml).
- 앱 원인: boot()가 켤 때 세 번 한꺼번에 돌고, 하나만 실패해도 signOut, 늦게 끝난 boot가 빈 shell()을 그림.
- 고침(bank/core.js): 확인은 한 번에 하나(boot/bootCheck), 잠깐 실패는 showHold로 막고 다시, 로그아웃은 PGRST116·꺼진 계정·첫 비밀번호·로그인 서버가 끝났다고 할 때만(sessionDead). sbFetch가 '미래 로그인' 401을 조금 뒤 다시 보냄(저장 포함). 쓰는 중 401은 sessionDoubt가 확인.
- 운영실(index.html)은 안 고침: 프로필 401은 bootRetry로 버티지만, must_change_initial_password가 401이면 아직 로그아웃하고 is_materials_teacher 실패는 말없이 false. 저장도 다시 안 보냄.
- 시험: `node tools/test-login-hold.mjs`(jsdom, 가짜 서버 27가지. 옛 판은 BANK_DIR로 돌리면 사고가 재현됨). 진짜 supabase-js·맥 앱·운영 로그인으로는 확인 안 함.

## 난이도 1~9 (2026-12-26, 문제은행 0.2.49 · DB 092·093, 정서진 "넣기"로 출시)
- 준석쌤: 1~9가 낫다고 하심, 6 = 중상, 7부터 상, 상은 50문제에 3문제쯤. 기준 글은 `bank/ai.js` LEVEL_RULE.
- DB 092: 새 칸 `bank_questions.level`(1~9). 옛 칸 `difficulty`(1~5)는 옛 앱·PC 저장 도구용으로 남기고 트리거 `bank_questions_level`이 두 칸을 맞춤. 그래서 옛 앱과 새 앱을 섞어 써도 하·중·상이 같음. 앱은 level만 읽고 씀.
- DB 093: 쌤 주간지·복습 Test 2,265문제(메모 '묶음:<번호>')의 비어 있는 난이도만 채움. 고친 시각·사람은 안 바뀜.
- 문제지에 저장된 난이도 거르기: 옛 `diffs`는 읽을 때 `lv`(1~9)로 바꿈(views3.js pfLoad).
- EBSi 기출은 배점으로 넣은 값이라 절반이 상(8). 새 기준으로 다시 매기지 않음(정하지 않음).
- 091은 아직 안 올린 '기간 지난 기록 지우기'가 쓰는 번호라 비워 둠.
- 시험: `sh tools/sql-test/run-092.sh`(빈 로컬 DB), `node tools/test-level.mjs`, `PART=calc node tools/test-auto-pick.mjs`. 실제 앱 화면은 안 눌러 봄.

## 조교 근무 기록: 금액 대신 시각만 (v0.1.104, DB 099, Claude 2026-12-28)
- 정서진: "근무정산에는 조교들은 본인 근무를 몇시부터 몇시까지 했는지만 적게 해줘, 짜피 시급은 쌤이 아실테니까".
- 099: staff_payroll 에 start_time·end_time, amount 는 비워도 됨. 예전 금액 줄은 지우거나 바꾸지 않음(화면에 '시각 없음 · 예전 금액'). 트리거 staff_payroll_guard 가 조교의 금액 쓰기, 끝 ≤ 시작(자정 넘김 포함), 같은 날 겹치는 시간을 막고 안내 문구를 줌. 읽기·쓰기 범위는 059 RLS 그대로.
- 예전 앱(0.1.103까지)의 조교 화면에서 금액으로 저장하면 '앱을 업데이트하고 다시 적어 주세요'가 떠요. 관리자 예전 앱은 새 줄이 0원으로 보여요.
- 화면: payrollView + wkMin/wkText/wkSum/wkSheets. 근무 정산에 조교별 합계 표. 엑셀·기록 내보내기·밤 백업에 '근무 기록', '조교별 근무 합계' 시트.
- 튜토리얼 영상 'worklog'는 금액을 넣는 옛 화면이라 목록에서 뺐어요(mp4 파일은 그대로). 새 대본은 tools/tutorial-video/scripts.mjs 에 있고, 다시 찍으면 TUT_VIDEOS 와 tutorial/videos/index.json 에 되돌려 넣으면 돼요.
- 시험: tools/sql-test/run-staff-hours.sh(23), tools/test-staff-hours.mjs(jsdom + 로컬 PG, 23). 실제 브라우저·운영 로그인 화면은 확인 안 함.

## 조교 공지사항 발송 (v0.1.104, 발송 서버 1.1.0, DB 변경 없음, Claude 2026-12-28, 정서진 "조교한테도 열어줘")
- 조교 앱에는 번호가 오지 않아요. 앱은 반·학생 id·받는 사람만 `POST /class/send`로 보내고, 서버(sms-server/class-send.mjs)가 DATABASE_URL로 접속해 그 사람의 claims를 넣고 `can_see_class`(RLS와 같은 함수)·계정 켜짐·첫 비밀번호 바꿨는지를 확인한 뒤 번호를 찾아 보내고 message_log(sent_by = 조교)까지 적어요.
- 요청에 번호(to·phone)가 있으면 400, 담당 아닌 반이거나 그 반 학생이 아닌 사람이 하나라도 있으면 403이고 아무에게도 안 보내요. 알림톡 기록 본문은 승인 템플릿에 변수를 채워 서버가 만들어요. 응답·오류 문구의 번호는 가려요.
- `GET /class/contacts`는 번호가 있는지만, `GET /class/status`는 자기가 보낸 묶음만. `GET /templates`는 조교도 읽기 가능. `/send`·`/status`·`/templates/review`는 관리자만 그대로예요.
- 화면(smsView의 TA): 학원 정보·복사·휴대폰 문자·코멘트 버튼 숨김, 반 고르기는 myClasses()만(pickStudents only). 클리닉 '투표 링크 보내기'·자동 문자·학생 프로필 발송 내역은 열지 않았어요.
- 시험: `PGTEST=postgres://…127.0.0.1 node sms-server/test-class.mjs`(18), `NODE_MODULES=… PGTEST=…/<001~ 적용한 빈 DB> node tools/test-class-send.mjs`(30). 모두 가짜 솔라피. 실제 조교 로그인 화면과 실제 발송은 확인 안 함.
- 아직 안 올린 '기간 지난 기록 지우기'(DB 091)는 앱 버전을 이 다음 번호로 써야 해요.
