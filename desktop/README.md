# 5CIENCE Desktop (Windows x64)
Existing root index.html remains the source of truth. The build copies it into dist and forces shared student report URLs to the public website.
Prerequisites: Node.js 22, Rust stable MSVC, Visual Studio C++ Build Tools, WebView2.
Run npm install, npm run tauri -- dev, or npm run build from desktop/.
This is a preview: verify login, permissions, reports, clipboard, exports, external links and SMS before deploying. Existing CDN dependencies require network access. AI authentication, signed automatic updates and production signing are not yet implemented.

## 자료실 Google Drive 연결 (src-tauri/src/drive.rs)
- 설치형 앱 OAuth: 시스템 기본 브라우저 + `http://127.0.0.1:<임의 포트>/callback` 루프백 + PKCE(S256) + state, 10분 제한.
- 권한은 `drive.file` 하나. 같은 로그인 화면에서 Google 파일 선택 창(`trigger_onepick=true`, `allow_multiple=true`)을 띄우고 `picked_file_ids`만 받아요(모양 검사·중복 제거·50개까지).
- 갱신 토큰: Windows 자격 증명 관리자(사용자 단위 DPAPI)에 운영실 계정별로 보관. 접근 토큰: Rust 메모리에만. 화면(웹뷰)에는 Google 토큰을 넘기지 않아요.
- 모든 명령(`drive_status`, `drive_pick`, `drive_share`, `drive_disconnect`)은 운영실 로그인 토큰으로 Supabase `is_materials_teacher()`를 먼저 확인해요.
- 공유는 이번 실행에서 Google 선택 창으로 고른 파일에만, 선생님이 확인한 뒤 '지정한 Google 계정 보기'(알림 메일 없음) 또는 '링크가 있는 모든 사용자 보기'로 줘요.
- 연결 해제: 보관한 토큰을 지우고 `https://oauth2.googleapis.com/revoke`로 폐기해요.

### Google 클라이언트 넣기 (저장소에 절대 커밋하지 않기)
빌드 환경변수로만 들어가요. 없으면 앱은 "연결 정보가 없어요"라고만 보여요.
- `FIVECIENCE_GOOGLE_CLIENT_ID` = 데스크톱 앱 유형 OAuth 클라이언트 ID
- `FIVECIENCE_GOOGLE_CLIENT_SECRET` = 같은 클라이언트의 secret (Google은 데스크톱 secret을 기밀로 보지 않지만 그래도 환경변수·GitHub Secrets로만)

개발 모드(PowerShell):
```
$env:FIVECIENCE_GOOGLE_CLIENT_ID="…apps.googleusercontent.com"
$env:FIVECIENCE_GOOGLE_CLIENT_SECRET="…"
cd desktop; npm install; npm run tauri -- dev
```
GitHub Actions: 저장소 Settings > Secrets and variables > Actions 에 같은 이름의 secret 두 개를 넣으면 `Windows desktop preview` 빌드에 들어가요.

시험: `cd desktop/src-tauri && cargo test` (가짜 Google·Supabase 서버로 로그인·선택·공유·해제 흐름을 확인해요. 실제 Google에는 닿지 않아요).
