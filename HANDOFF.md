# 운영실 사이트 인수인계 (2026-12-06)

오준석T 과학 학원 운영실 웹사이트. 관리자(정서진)·선생님·조교가 쓰는 학원 관리 도구.

## 1. 주소와 저장소
- 사이트: https://seojin080429-crypto.github.io/5sciecnJ/ (GitHub Pages)
- 저장소: `seojin080429-crypto/5sciecnJ` (공개)
- **Pages 브랜치 = `claude/project-thread-uphn8c`** (기본 브랜치). 루트 `index.html`이 곧 사이트.
- 다른 `claude/*` 브랜치(parent-reports, students-excel, project-thread-65r2ip)는 지난 작업 찌꺼기. GitHub에서 지워도 됨.

```
index.html                  사이트 전체 (HTML+CSS+JS 한 파일, 빌드 없음)
supabase/migrations/*.sql   DB 변경 (001~009, 번호 순)
supabase/functions/admin-users/  계정 관리 Edge Function
supabase/README.md          Supabase·구글 드라이브 설정 방법
```

## 2. 작업 규칙 (사용자 선호)
- **배포:** 승인 묻지 말 것. 곁가지 브랜치·PR도 만들지 말고 `claude/project-thread-uphn8c`에 바로 commit·push하면 1~2분 뒤 반영. 끝나면 결과만 알리기.
- **DB 변경:** `supabase/migrations/0NN_*.sql`로 만들고, 사용자에게 [SQL Editor](https://supabase.com/dashboard/project/yiwyuswjgfwygwfsqiqo/sql/new)에 붙여 넣어 Run 해 달라고 안내. 여러 번 실행해도 안전하게(`if not exists`, `drop policy if exists`) 작성.
- **새 표는 GRANT 필수:** 이 프로젝트는 public 표에 권한이 자동으로 안 붙음. 새 표마다 `grant select, insert, update, delete ... to authenticated; grant all ... to service_role;`. 빠지면 화면이 조용히 비거나 로그인 직후 "계정 정보를 찾지 못했어요"로 튕김.
- **엑셀:** 모든 기록은 기간 지정 엑셀로 내보낼 수 있어야 함. 새 기록 종류가 생기면 `exportView`에 시트 추가.
- **반 선택칸:** 기본 드롭다운 대신 `<select data-cls>`로 만들면 지점별 색 타일+검색 창으로 자동 바뀜(`clsPicker`).
- **디자인 v2 유지:** 다크=검푸른 `#030710` 바탕/글자 `#cce9ff`/강조 `#7fc8ff`, 라이트=`#f2faff` 바탕/글자 `#030710`/강조 `#006ddd`. 버튼·메뉴·라벨은 JetBrains Mono, 본문 Inter+Pretendard 300. 컨트롤 모서리 7px, 카드 18px. 5CIENCE 로고 유지. CSS 변수 `--accent --sky --mono --ink --line …`.
- 문구는 한국어 존댓말 "~해요"체. 참고했던 학원 관리 서비스의 이름·모양·문구는 베끼지 않음.

## 3. Supabase
- 프로젝트 ref `yiwyuswjgfwygwfsqiqo` (5scienceJ, 도쿄, Free). 웹에는 공개 키(`sb_publishable_…`)만 들어 있음. service_role 키는 절대 index.html에 넣지 말 것.
- **역할:** `profiles.role` = `admin`(전체) / `ta`(조교). 조교는 `class_staff`로 배정된 반만 봄. 실제 차단은 RLS가 함. 화면의 메뉴 숨김은 보조 수단.
- RLS 도우미 함수: `is_admin()`, `is_staff()`, `can_see_class(cid)`, `can_see_student(sid)`, `can_see_round(rid)`, `can_see_clinic(sid)`.
- 학생·학부모 **전화번호는 `student_contacts`에만** 있고 관리자 전용.

| 파일 | 내용 | 반영 |
|---|---|---|
| 001_auth_roles | profiles, branches, classes, class_staff, 역할 함수, RLS | ✅ |
| 002_short_passwords | `admin_set_password` (service_role 전용, 6자 제한 우회) | ✅ |
| 003_table_grants | 001 표 GRANT | ✅ |
| 004_materials | 자료실 `materials` | ❌ 미반영 |
| 005_students_tests_scores | students, student_contacts, enrollments, tests(answers jsonb, `\|`=복수정답), rounds, results | ✅ |
| 006_parent_reports | results.report_token·sent_at, app_settings('report'), `get_report(token)` anon 실행 | ✅ |
| 007_attendance_message_log | attendance(present/late/early/absent/excused), message_log(관리자 전용) | ✅ |
| 008_units_report_v2 | tests.units(문항별 단원), get_report v2(석차·추이) | ✅ |
| 009_clinic | clinic_sessions, clinic_bookings(booked/attended/absent/canceled) | ✅ (2026-12-06 확인) |
| 016_monthly_eval | monthly_reports(반·학생·월, 코멘트, token), `get_monthly_report(token)` anon 실행 (?m=<token>) | 실행 요청 (2026-12-07) |

## 4. 로그인과 계정
- 아이디 = 휴대폰 번호. 내부적으로 `{번호}@ta.example.com` 가짜 이메일과 비밀번호로 Supabase Auth 로그인. 이메일 확인이나 리디렉트는 안 씀.
- 계정 생성·삭제, 역할, 비밀번호 초기화, 끄기, 반 배정은 사이트 '관리자' 메뉴 → Edge Function `admin-users`(verify_jwt off, 함수 안에서 관리자 확인).
- 임시 비밀번호 기본값은 `1234`(사용자 결정). 관리자 계정: 정서진, 오준석 선생님.

## 5. index.html 구조
- supabase-js v2(CDN), SheetJS(`loadXLSX()`, 필요할 때만 로드). 바닐라 JS.
- `NAV` 배열 `[주소, 묶음, 이름, 아이콘, 역할, 준비됨]`. 준비됨이 0이면 '준비 중'.
- `route()`: `location.hash`를 `/`로 나눔. 학원 기능은 `acadGuard()`가 표가 있는지 확인한 뒤 열고, 없으면 "DB 반영을 기다리고 있어요"를 보여 줌. 화면마다 `live()`로 늦게 온 응답을 버림.
- `?r=<token>` 이 있으면 로그인 없이 성적표 페이지(`reportPage`).

| 주소 | 화면 | 주요 함수 |
|---|---|---|
| #home | 대시보드(최근 회차, 정답률 낮은 문항) | homeView, homeDashboard |
| #students | 학생 명부, 엑셀 일괄 등록 | studentsView |
| #tests | 시험지·정답(빠른 입력, 단원) | testsView, parseAns, regradeTest |
| #grades → /반 → /r/회차 | 반별 성적, 답안 입력, 문항 통계 | gradesView, classView, roundView, questionStats |
| #attend/반/날짜 | 출결 | attGate, attList, attClass |
| #clinic | 클리닉 일정·예약·참석·안내 문자 | clinicGate, clinicView |
| #scan → #scan/<반> → #scan/r/<회차> | OMR 답안지 인쇄(A4 가로 여백 없이 양면, 이름 없는 답안지만, 성명란 초성·중성·종성 마킹으로 학생 찾기, 한 장 3단 최대 60문항·넘치면 학생마다 여러 장, 쪽 번호 칸으로 합침)·사진/PDF 인식·확인·results 저장 | scanList, scanClass, scanRound, OMR(인식 엔진) |
| #sms(/회차) | 공지사항 발송(템플릿 7종: 수업 종합 리포트·월말 종합 평가 포함, 문자/복사) | smsView, NOTICE_TPL, buildNotice |
| ?m=<token> | 학부모용 월말 종합 평가(로그인 없음) | monthlyPage, monthUrl |
| #export | 기간 지정 엑셀(출결, 출결 요약, 성적, 문항별 답안, 클리닉, 문자 기록, 명부) | exportView |
| #admin | 계정·반 배정 | adminView |
| #profile | 내 정보, 라이트/다크/자동 | profileView |

공용 도구: `myClasses()`, `loadClasses()`, `pickStudents()`(반→학생 선택 창), `clsPicker`, `brColor`/`clsTag`/`classTiles`(지점 색), `fetchAll()`(1000행 넘게 페이지로 가져오기), `dialog()`, `toast()`.

**문자 발송:** 자동 발송이 없음. 휴대폰에서는 `sms:` 링크로 문자 앱을 열고, PC에서는 복사해서 보냄. 보낸 것은 `message_log`에 기록.

## 6. 남은 일
1. **자료실:** 004 실행 → `NAV`의 'files' 값 1 → 구글 드라이브 고르기를 쓰려면 `GOOGLE_CLIENT_ID`, `API_KEY`, `APP_ID` 세 값을 받아 index.html에 넣기(순서는 supabase/README.md). 사용자가 미뤄 둔 상태.
2. **카카오 알림톡·문자 자동 발송:** 보류. 솔라피 추천, 채널 @오준석과학연구소. 솔라피 키는 허용 IP가 필수인데 Supabase Edge에는 고정 IP가 없음 → Railway(고정 IP)로 옮긴 뒤 붙이기. 키 권한은 발송과 조회만.
3. **성적표 디자인:** 사용자가 예시 HTML을 보내 주기로 함. 지금은 v2(학교·이름·점수·반 평균·석차, 통계 탭).
4. **Railway 이전:** 서버를 Supabase 임시에서 Railway로.
5. **장기 목표:** 과목·단원별 문제은행, 시험지 출제 작업장(원본은 HWP).

## 7. 테스트 팁
가짜 Supabase 객체로 supabase-js를 바꿔치기해서 Playwright로 화면을 돌려 봄. 라이트·다크·폭 390px 모바일 세 가지를 보고, 콘솔 오류가 0개인지 확인.
