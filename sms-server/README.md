# 5CIENCE 발송 서버 (알림톡·문자)

운영실 앱의 **공지사항 발송 → 한 번에 보내기**가 이 서버를 거쳐 솔라피로 알림톡·문자를 보내요.
솔라피 API 키는 허용 IP를 꼭 정해야 해서, 고정 IP가 있는 Railway에서 돌려요. 키는 이 서버의 환경 변수에만 있고 앱·저장소에는 없어요.

## 흐름
1. 앱(관리자 로그인) → `POST /send` (로그인 토큰을 같이 보냄)
2. 서버가 Supabase에서 토큰과 관리자 여부를 확인
3. 솔라피 `send-many/detail`로 보냄. 알림톡이 실패해도 문자로 대신 보내지 않고(`disableSms: true`), 앱에 '안 보내짐'으로만 떠요(대표 결정 2027-01-02)
4. 앱이 결과(접수됨·실패)를 학생마다 보여 주고 `message_log`에 남김, 20초 뒤 `GET /status`로 도착 여부 확인

## 조교 발송 (2026-12-28)
조교는 번호를 보지 못해요. 앱이 `POST /class/send`로 반·학생·받는 사람만 보내면, 서버가 담당 반인지 DB에서 확인하고 번호를 직접 찾아 보낸 뒤 `message_log`에 보낸 사람까지 남겨요. `DATABASE_URL`이 있어야 하고, 없으면 조교 발송만 503이에요(관리자 발송은 그대로).
시험: `PGTEST=postgres://postgres@127.0.0.1:5499 node test-class.mjs` (빈 로컬 PostgreSQL, 가짜 솔라피)

## Railway에 올리기
1. Railway 프로젝트 > New Service > GitHub Repo > 이 저장소, **Root Directory = `sms-server`**
2. Variables (`.env.example` 참고): `SOLAPI_API_KEY`, `SOLAPI_API_SECRET`, `SOLAPI_PFID`, `SOLAPI_SENDER`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`
3. Settings > Networking: 공개 도메인 만들기(`…up.railway.app`), **Static Outbound IPs** 켜기 (Pro 요금제)
4. 솔라피 콘솔 > API Key: 권한은 **메시지 발송 + 조회**만, 허용 IP에 위 고정 IP 넣기
5. 운영실 앱 > 공지사항 발송 > **발송 설정**: 서버 주소 넣고 '연결 확인' → 템플릿마다 알림톡 템플릿 고르기 → 저장

처음엔 `DRY_RUN=1`로 띄워 앱에서 눌러 보고(실제로는 안 나가요), 괜찮으면 지워요.
앱(Windows)은 보안 정책상 `*.up.railway.app` 주소만 부를 수 있어요. 학원 도메인을 붙이면 `desktop/src-tauri/tauri.conf.json`의 CSP `connect-src`에 추가하고 앱 새 버전을 내야 해요.

## 점검
```
node --test test.mjs      # 가짜 솔라피·가짜 Supabase로 서명·변수·문자 대체 끔·권한 확인
curl https://<주소>/health  # ready=true 이면 준비 완료 (비밀 값은 안 보여요)
```
