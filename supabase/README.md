# 운영실 1단계: 로그인·권한 설정 방법

## 들어 있는 것
- `migrations/001_auth_roles.sql`: 계정(profiles), 역할(admin/ta), 지점·반, 조교↔반 배정, RLS 정책. 지금 사이트의 지점·반 13개도 같이 들어가요.
- `functions/admin-users/index.ts`: 관리자만 부를 수 있는 조교 계정 함수(만들기, 비밀번호 재설정, 끄기/켜기, 반 배정, 삭제).
- `web/index.html`: 로그인 화면, 역할별 메뉴, 관리자용 '관리자' 탭. 나머지 메뉴는 아직 빈 자리예요.

## 권한 규칙
- **관리자**: 모든 메뉴, 모든 반.
- **조교**: 홈, 자료실, 양식 인쇄, 출결·성적 입력, OMR 채점, 근무 기록만 보여요. 학생 데이터는 **배정된 반만** 볼 수 있어요(`can_see_class()`로 DB에서 막아요).
- 조교가 자기 역할을 관리자로 바꾸거나 스스로 반을 배정하는 건 DB가 거부해요.
- 메뉴 목록은 `web/index.html`의 `NAV`에서 바꾸면 돼요.

## 설정 순서 (10분 정도)
1. supabase.com에서 새 프로젝트를 만들어요(지역은 Seoul 추천).
2. **SQL Editor**에 `001_auth_roles.sql`을 통째로 붙여 넣고 Run.
3. **Authentication > Sign In / Providers > Email**: 'Confirm email'은 끄고, 'Allow new users to sign up'도 꺼요. 계정은 관리자만 만들 거라서요.
4. **본인 관리자 계정 만들기**: Authentication > Users > Add user > Create new user
   - Email: `01012345678@ta.example.com` (본인 번호, 숫자만)
   - Password: 원하는 비밀번호, 'Auto confirm' 체크
   - 그다음 SQL Editor에서 실행:
     `update public.profiles set role='admin', name='정서진', phone='01012345678' where id=(select id from auth.users where email='01012345678@ta.example.com');`
5. **Edge Function 배포** (Supabase CLI):
   `supabase functions deploy admin-users --no-verify-jwt`
   (대시보드의 Edge Functions > Deploy a new function에서 코드를 붙여 넣어도 돼요. 이 경우 'Verify JWT'는 꺼 주세요. 호출한 사람이 관리자인지는 함수 안에서 확인해요.)
6. `web/index.html` 위쪽의 `SUPABASE_URL`, `SUPABASE_KEY`에 Project Settings > API의 URL과 **publishable(또는 anon) 키**를 넣어요. secret 키는 절대 넣으면 안 돼요.
7. 파일을 브라우저로 열고 본인 번호로 로그인 → '관리자' 탭에서 조교 계정을 만들고 반을 배정해요.

## 참고
- `ta.example.com`은 메일이 가지 않는 예약 도메인이에요. 번호를 로그인 ID로 쓰려고 붙인 형식일 뿐이에요. 바꾸려면 SQL 안내, 함수, 웹 화면 세 곳을 똑같이 바꿔야 해요.
- 조교가 비밀번호를 잊으면 관리자가 '비밀번호 초기화' 버튼으로 새로 정해 줘요(문자 비용 없음).
- '끄기'를 누르면 그 계정은 로그인 자체가 막혀요.
- Railway로 옮길 때도 이 구조는 그대로 써요. Supabase Auth를 계속 쓰거나, 테이블과 정책만 Railway Postgres로 옮기면 돼요.

## 자료실 구글 드라이브 연동 (데스크톱 앱)
웹용 Google Picker(클라이언트 ID·API 키 직접 입력) 방식은 폐기했어요. 이제 5CIENCE 데스크톱 앱(Tauri)이 Google 공식 설치형 앱 방식으로 연결해요. 설정과 빌드 방법은 `desktop/README.md`를 보세요.

## 노션으로 기록 보내기
'기록 내보내기' 화면의 **노션으로 보내기**가 쓰는 부분이에요. 노션 토큰은 `notion_config` 표(브라우저 권한 없음)에 저장되고 `notion-sync` 함수만 읽어요.
1. `migrations/017_notion_sync.sql`을 SQL Editor에서 실행해요.
2. `supabase functions deploy notion-sync --no-verify-jwt` (대시보드에서 붙여 넣을 때는 'Verify JWT'를 꺼요. 관리자인지는 함수 안에서 확인해요.)
3. 017에는 자동 올리기도 들어 있어요: 기록 표에 트리거를 달아 바뀐 줄을 `notion_queue`에 쌓고, pg_cron이 5분마다 `notion-sync`를 `x-cron-secret`(notion_config.cron_secret) 헤더로 불러 반영해요. 자동 올리기를 켰을 때만 쌓여요.
4. 노션에서 내부 통합을 만들고, 기록을 모을 페이지의 ··· > 연결에 그 통합을 추가한 뒤 사이트에서 시크릿과 페이지 주소를 넣어 연결해요.
