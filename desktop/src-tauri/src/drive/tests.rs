//! 가짜 Google·Supabase 서버와 가짜 브라우저로 전체 흐름을 확인해요. 실제 Google에는 닿지 않아요.
use super::*;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex as M};

#[derive(Default)]
struct Seen {
    lines: Vec<String>,
    bodies: Vec<String>,
}

/// 경로에 따라 정해진 JSON을 돌려주는 아주 작은 HTTP 서버
fn fake_server(teacher: bool, seen: Arc<M<Seen>>) -> String {
    let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = format!("http://{}", l.local_addr().unwrap());
    std::thread::spawn(move || {
        for s in l.incoming() {
            let Ok(mut s) = s else { continue };
            let mut buf = Vec::new();
            let mut chunk = [0u8; 4096];
            loop {
                let n = s.read(&mut chunk).unwrap_or(0);
                if n == 0 { break; }
                buf.extend_from_slice(&chunk[..n]);
                let text = String::from_utf8_lossy(&buf).to_string();
                if let Some(i) = text.find("\r\n\r\n") {
                    let len = text.lines().find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse::<usize>().unwrap_or(0))).unwrap_or(0);
                    if buf.len() >= i + 4 + len { break; }
                }
            }
            let text = String::from_utf8_lossy(&buf).to_string();
            let line = text.lines().next().unwrap_or("").to_string();
            let body = text.splitn(2, "\r\n\r\n").nth(1).unwrap_or("").to_string();
            seen.lock().unwrap().lines.push(line.clone());
            seen.lock().unwrap().bodies.push(body.clone());
            let path = line.split(' ').nth(1).unwrap_or("");
            let method = line.split(' ').next().unwrap_or("");
            let (status, json) = if method == "POST" && path.starts_with("/upload/drive/files?") {
                ("200 OK", r#"{"id":"UPLOADED_ID_1"}"#.to_string())
            } else if method == "POST" && path.starts_with("/drive/files?") {
                ("200 OK", r#"{"id":"NEW_FOLDER_ID_1"}"#.to_string())
            } else if path.starts_with("/drive/files/UPLOADED_ID_1") {
                ("200 OK", r#"{"id":"UPLOADED_ID_1","name":"내 숙제.pdf","mimeType":"application/pdf","size":"5","webViewLink":"https://drive.google.com/file/d/UPLOADED_ID_1/view","capabilities":{"canShare":true},"parents":["STAGING_ID_1"]}"#.to_string())
            } else if path.starts_with("/auth/v1/user") {
                ("200 OK", r#"{"id":"11111111-2222-3333-4444-555555555555"}"#.to_string())
            } else if path.starts_with("/rest/v1/rpc/is_materials_teacher") {
                ("200 OK", if teacher { "true" } else { "false" }.to_string())
            } else if path.starts_with("/token") {
                if body.contains("grant_type=refresh_token") && body.contains("refresh_token=dead") {
                    ("400 Bad Request", r#"{"error":"invalid_grant"}"#.to_string())
                } else if body.contains("grant_type=refresh_token") && body.contains("refresh_token=old") {
                    ("200 OK", r#"{"access_token":"AT","expires_in":3600,"scope":"https://www.googleapis.com/auth/drive.file"}"#.to_string())
                } else {
                    ("200 OK", format!(r#"{{"access_token":"AT","refresh_token":"RT","expires_in":3600,"scope":"{DRIVE_SCOPE}"}}"#))
                }
            } else if path.starts_with("/drive/about") {
                ("200 OK", r#"{"user":{"emailAddress":"teacher@example.com"}}"#.to_string())
            } else if path.starts_with("/drive/files?") {
                ("200 OK", r#"{"nextPageToken":"NEXT","files":[{"id":"FOLDER_ID_123","name":"1학기","mimeType":"application/vnd.google-apps.folder"},{"id":"FILE_ID_1234","name":"1단원.pdf","mimeType":"application/pdf","size":"2048"},{"id":"SHORTCUT_ID_1","name":"바로가기","mimeType":"application/vnd.google-apps.shortcut"}]}"#.to_string())
            } else if path.starts_with("/drive/files/FOLDER_ID_123") {
                ("200 OK", r#"{"id":"FOLDER_ID_123","name":"폴더","mimeType":"application/vnd.google-apps.folder"}"#.to_string())
            } else if path.contains("/permissions") {
                ("200 OK", r#"{"id":"perm"}"#.to_string())
            } else if path.starts_with("/drive/files/FILE_ID_1234") {
                ("200 OK", r#"{"id":"FILE_ID_1234","name":"1단원.pdf","mimeType":"application/pdf","size":"2048","webViewLink":"https://drive.google.com/file/d/FILE_ID_1234/view?usp=drivesdk","capabilities":{"canShare":true}}"#.to_string())
            } else if method == "POST" && path.starts_with("/backup/drive-link") {
                ("200 OK", r#"{"email":"teacher@example.com"}"#.to_string())
            } else if path.starts_with("/revoke") {
                ("200 OK", "{}".to_string())
            } else {
                ("404 Not Found", "{}".to_string())
            };
            let _ = write!(s, "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{json}", json.len());
        }
    });
    addr
}

fn eps(base: &str) -> Endpoints {
    Endpoints {
        auth: "https://accounts.google.com/o/oauth2/v2/auth".into(),
        token: format!("{base}/token"),
        revoke: format!("{base}/revoke"),
        drive: format!("{base}/drive"),
        upload: format!("{base}/upload/drive"),
        supabase_url: base.into(),
        supabase_key: "sb_publishable_test".into(),
    }
}

const JWT: &str = "aaa.bbb.ccc";

fn client() -> Option<GoogleClient> {
    Some(GoogleClient { id: "123-abc.apps.googleusercontent.com".into(), secret: Some("desktop-secret".into()) })
}

/// 가짜 브라우저: 먼저 엉뚱한 요청·틀린 state를 보내 보고, 그다음 Google처럼 돌아와요.
fn browser(picked: &'static str, opened: Arc<M<Vec<String>>>) -> Box<dyn Fn(&str) -> bool + Send + Sync> {
    Box::new(move |u: &str| {
        opened.lock().unwrap().push(u.to_string());
        let url = url::Url::parse(u).unwrap();
        let q: HashMap<String, String> = url.query_pairs().into_owned().collect();
        let redirect = url::Url::parse(&q["redirect_uri"]).unwrap();
        let port = redirect.port().unwrap();
        let state = q["state"].clone();
        std::thread::spawn(move || {
            let send = |target: String| {
                let mut s = std::net::TcpStream::connect(("127.0.0.1", port)).unwrap();
                write!(s, "GET {target} HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n").unwrap();
                let mut out = String::new();
                let _ = s.read_to_string(&mut out);
                out
            };
            assert!(send("/favicon.ico".into()).starts_with("HTTP/1.1 404"));
            assert!(send("/callback?state=wrong&code=x".into()).starts_with("HTTP/1.1 404"));
            let mut cb = url::Url::parse("http://127.0.0.1/callback").unwrap();
            cb.query_pairs_mut().append_pair("state", &state).append_pair("code", "CODE").append_pair("scope", DRIVE_SCOPE).append_pair("picked_file_ids", picked);
            let ok = send(format!("/callback?{}", cb.query().unwrap()));
            assert!(ok.starts_with("HTTP/1.1 200"), "{ok}");
        });
        true
    })
}

#[test]
fn pkce_is_s256_of_verifier() {
    let (v, c) = pkce_pair();
    assert_eq!(v.len(), 43);
    assert_eq!(c, b64(&Sha256::digest(v.as_bytes())));
}

#[test]
fn picked_ids_are_checked() {
    let ids = picked_file_ids(Some("FILE_ID_1234, FILE_ID_1234,bad id,../etc,short,ABCDEFGHIJKL"));
    assert_eq!(ids, vec!["FILE_ID_1234", "ABCDEFGHIJKL"]);
    let many: Vec<String> = (0..80).map(|i| format!("FILE_ID_{i:05}")).collect();
    assert_eq!(picked_file_ids(Some(&many.join(","))).len(), MAX_PICKED);
}

#[test]
fn auth_url_has_picker_and_pkce() {
    let u = auth_url(&eps("http://x"), "id.apps.googleusercontent.com", 5555, "CH", "ST", Some("t@example.com"), true);
    let q: HashMap<String, String> = url::Url::parse(&u).unwrap().query_pairs().into_owned().collect();
    assert_eq!(q["redirect_uri"], "http://127.0.0.1:5555/callback");
    assert_eq!(q["scope"], DRIVE_SCOPE);
    assert_eq!(q["code_challenge_method"], "S256");
    assert_eq!(q["trigger_onepick"], "true");
    assert_eq!(q["allow_multiple"], "true");
    assert_eq!(q["prompt"], "consent");
    assert_eq!(q["access_type"], "offline");
    assert_eq!(q["login_hint"], "t@example.com");
    assert!(!q.contains_key("client_secret"));
    let u = auth_url(&eps("http://x"), "id.apps.googleusercontent.com", 5555, "CH", "ST", None, false);
    assert!(!u.contains("trigger_onepick"));
}

#[tokio::test(flavor = "multi_thread")]
async fn connect_list_choose_share_disconnect() {
    let seen = Arc::new(M::new(Seen::default()));
    let base = fake_server(true, seen.clone());
    let opened = Arc::new(M::new(vec![]));
    let d = Drive::with_browser(client(), eps(&base), Box::new(MemoryOnlyVault), browser("", opened.clone()));

    let st = d.status(JWT).await.unwrap();
    assert!(st.available && !st.connected);
    assert_eq!(d.list(JWT, ListRequest::default()).await.unwrap_err().code, "disconnected");

    let st = d.connect(JWT).await.unwrap();
    assert!(st.connected && !st.persisted);
    assert_eq!(st.email.as_deref(), Some("teacher@example.com"));
    let u = opened.lock().unwrap()[0].clone();
    assert!(u.contains("auth%2Fdrive&") && !u.contains("trigger_onepick"), "{u}");
    let tok_body = seen.lock().unwrap().bodies.iter().find(|b| b.contains("authorization_code")).cloned().unwrap();
    assert!(tok_body.contains("code_verifier=") && tok_body.contains("client_secret=desktop-secret"));

    // 목록: 폴더·파일, 바로가기는 빼요
    let l = d.list(JWT, ListRequest { place: "mine".into(), ..Default::default() }).await.unwrap();
    assert_eq!(l.items.len(), 2);
    assert!(l.items[0].folder && !l.items[1].folder);
    assert_eq!(l.next.as_deref(), Some("NEXT"));
    let line = seen.lock().unwrap().lines.iter().rev().find(|x| x.contains("/drive/files?")).cloned().unwrap();
    assert!(line.contains("%27root%27+in+parents") || line.contains("%27root%27%20in%20parents"), "{line}");
    // 검색어의 따옴표는 이스케이프해요
    d.list(JWT, ListRequest { query: Some("a'b".into()), ..Default::default() }).await.unwrap();
    let line = seen.lock().unwrap().lines.iter().rev().find(|x| x.contains("/drive/files?")).cloned().unwrap();
    assert!(line.contains("a%5C%27b"), "{line}");
    assert_eq!(d.list(JWT, ListRequest { folder: Some("../x".into()), ..Default::default() }).await.unwrap_err().code, "input");

    // 고르기: 폴더는 빼요
    let r = d.choose(JWT, vec!["FILE_ID_1234".into(), "FOLDER_ID_123".into(), "bad id".into()]).await.unwrap();
    assert_eq!(r.files.len(), 1);
    assert_eq!(r.files[0].size, Some(2048));
    assert_eq!(r.skipped.len(), 1);

    // 고르지 않은 파일은 공유하지 않아요
    assert_eq!(d.share(JWT, vec!["OTHER_FILE_99".into()]).await.unwrap_err().code, "input");
    // 공유는 항상 '링크가 있는 모든 사용자 · 보기'
    let ok = d.share(JWT, vec!["FILE_ID_1234".into()]).await.unwrap();
    assert!(ok[0].ok);
    let seen_now = seen.lock().unwrap();
    let perms: Vec<&String> = seen_now.lines.iter().filter(|l| l.contains("/permissions")).collect();
    assert_eq!(perms.len(), 1);
    assert!(!perms[0].contains("sendNotificationEmail"));
    assert!(seen_now.bodies.iter().any(|b| b.contains("\"type\":\"anyone\"")), "{:?}", seen_now.bodies);
    drop(seen_now);

    // PC 파일 올리기: '5CIENCE 자료/정리 전' 폴더를 만들고 올려요
    let dir = std::env::temp_dir().join(format!("5cience-up-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let f = dir.join("내 숙제.pdf");
    std::fs::write(&f, b"%PDF1").unwrap();
    let up = d.upload(JWT, vec![f.clone(), dir.join("없는 파일.pdf")]).await.unwrap();
    assert_eq!(up.files.len(), 1, "{:?}", up.skipped);
    assert_eq!(up.files[0].id, "UPLOADED_ID_1");
    assert_eq!(up.skipped.len(), 1);
    {
        let sn = seen.lock().unwrap();
        let i = sn.lines.iter().position(|l| l.starts_with("POST /upload/drive/files?")).unwrap();
        assert!(sn.lines[i].contains("uploadType=multipart"));
        assert!(sn.bodies[i].contains("%PDF1") && sn.bodies[i].contains("NEW_FOLDER_ID_1") && sn.bodies[i].contains("application/pdf"));
        assert!(sn.bodies.iter().any(|b| b.contains("5CIENCE 자료")) && sn.bodies.iter().any(|b| b.contains("정리 전")));
    }
    // 올린 파일은 공유도 되고, 등록할 때 종류·과목 폴더로 옮겨요. 올리지 않은 파일은 옮기지 않아요.
    assert!(d.share(JWT, vec!["UPLOADED_ID_1".into()]).await.unwrap()[0].ok);
    assert_eq!(d.organize(JWT, vec!["FILE_ID_1234".into()], vec!["숙제".into()]).await.unwrap(), 0);
    assert_eq!(d.organize(JWT, vec!["UPLOADED_ID_1".into()], vec!["숙제".into(), "화/학".into()]).await.unwrap(), 1);
    {
        let sn = seen.lock().unwrap();
        let patch = sn.lines.iter().find(|l| l.starts_with("PATCH /drive/files/UPLOADED_ID_1")).unwrap();
        assert!(patch.contains("addParents=NEW_FOLDER_ID_1") && patch.contains("removeParents=STAGING_ID_1"), "{patch}");
        assert!(sn.bodies.iter().any(|b| b.contains("\"name\":\"화학\"")));
    }
    let _ = std::fs::remove_dir_all(&dir);
    assert_eq!(guess_mime("a.HWP"), "application/x-hwp");

    d.disconnect(JWT).await.unwrap();
    assert!(seen.lock().unwrap().lines.iter().any(|l| l.starts_with("POST /revoke")));
    assert!(!d.status(JWT).await.unwrap().connected);
    let shown = serde_json::to_string(&(&st, &r, &l)).unwrap();
    assert!(!shown.contains("\"AT\"") && !shown.contains("\"RT\"") && !shown.contains("desktop-secret"));
}

#[tokio::test(flavor = "multi_thread")]
async fn non_teacher_is_refused_before_browser() {
    let seen = Arc::new(M::new(Seen::default()));
    let base = fake_server(false, seen.clone());
    let opened = Arc::new(M::new(vec![]));
    let d = Drive::with_browser(client(), eps(&base), Box::new(MemoryOnlyVault), browser("FILE_ID_1234", opened.clone()));
    assert_eq!(d.connect(JWT).await.unwrap_err().code, "forbidden");
    assert_eq!(d.status(JWT).await.unwrap_err().code, "forbidden");
    assert_eq!(d.list(JWT, ListRequest::default()).await.unwrap_err().code, "forbidden");
    assert!(opened.lock().unwrap().is_empty());
    assert_eq!(d.connect("not a jwt").await.unwrap_err().code, "auth");
}

#[tokio::test(flavor = "multi_thread")]
async fn no_client_means_unavailable() {
    let d = Drive::with_browser(None, eps("http://127.0.0.1:9"), Box::new(MemoryOnlyVault), Box::new(|_: &str| true));
    let st = d.status(JWT).await.unwrap();
    assert!(!st.available);
    assert_eq!(d.connect(JWT).await.unwrap_err().code, "unavailable");
}

#[tokio::test(flavor = "multi_thread")]
async fn timeout_and_cancel() {
    let seen = Arc::new(M::new(Seen::default()));
    let base = fake_server(true, seen);
    let mut d = Drive::with_browser(client(), eps(&base), Box::new(MemoryOnlyVault), Box::new(|_: &str| true));
    d.set_timeout(Duration::from_millis(300));
    assert_eq!(d.connect(JWT).await.unwrap_err().code, "timeout");
    d.set_timeout(Duration::from_secs(30));
    let d = Arc::new(d);
    let d2 = d.clone();
    let h = tokio::spawn(async move { d2.connect(JWT).await });
    tokio::time::sleep(Duration::from_millis(300)).await;
    d.cancel();
    assert_eq!(h.await.unwrap().unwrap_err().code, "cancelled");
}

/// 보관해 둔 갱신 토큰을 Google이 거절하면(invalid_grant) 지우고 '만료'로 알려요.
struct FixedVault(M<Option<String>>);
impl Vault for FixedVault {
    fn load(&self, _: &str) -> Option<String> { self.0.lock().unwrap().clone() }
    fn save(&self, _: &str, t: &str) -> bool { *self.0.lock().unwrap() = Some(t.into()); true }
    fn clear(&self, _: &str) { *self.0.lock().unwrap() = None; }
}

#[tokio::test(flavor = "multi_thread")]
async fn revoked_refresh_token_is_forgotten() {
    let seen = Arc::new(M::new(Seen::default()));
    let base = fake_server(true, seen);
    let d = Drive::with_browser(client(), eps(&base), Box::new(FixedVault(M::new(Some("dead".into())))), Box::new(|_: &str| true));
    let st = d.status(JWT).await.unwrap();
    assert!(!st.connected && st.expired, "{st:?}");
}


#[tokio::test(flavor = "multi_thread")]
async fn old_drive_file_token_asks_reconnect() {
    // 가짜 서버는 refresh_token=old 에 drive.file 범위만 돌려줘요
    let seen = Arc::new(M::new(Seen::default()));
    let base = fake_server(true, seen);
    let d = Drive::with_browser(client(), eps(&base), Box::new(FixedVault(M::new(Some("old".into())))), Box::new(|_: &str| true));
    assert_eq!(d.list(JWT, ListRequest::default()).await.unwrap_err().code, "reconnect");
    assert!(!d.status(JWT).await.unwrap().connected);
}

#[tokio::test(flavor = "multi_thread")]
async fn backup_link_sends_refresh_token_to_ops_server() {
    let seen = Arc::new(M::new(Seen::default()));
    let base = fake_server(true, seen.clone());
    let d = Drive::with_browser(client(), eps(&base), Box::new(FixedVault(M::new(Some("RT_SAVED".into())))), Box::new(|_: &str| true));
    let v = d.backup_link(JWT).await.unwrap();
    assert_eq!(v["email"], "teacher@example.com");
    let s = seen.lock().unwrap();
    let i = s.lines.iter().position(|l| l.starts_with("POST /backup/drive-link")).expect("서버로 보냄");
    let body: serde_json::Value = serde_json::from_str(&s.bodies[i]).unwrap();
    assert_eq!(body["refresh_token"], "RT_SAVED");
    assert!(body["client_id"].as_str().unwrap().ends_with(".apps.googleusercontent.com"));
}

#[tokio::test(flavor = "multi_thread")]
async fn backup_link_needs_drive_connection() {
    let seen = Arc::new(M::new(Seen::default()));
    let base = fake_server(true, seen);
    let d = Drive::with_browser(client(), eps(&base), Box::new(FixedVault(M::new(None))), Box::new(|_: &str| true));
    assert_eq!(d.backup_link(JWT).await.unwrap_err().code, "disconnected");
}

/// 맥 업데이트 뒤에도 연결 유지: 파일 보관함이 예전 키체인 값을 한 번만 옮겨 오고, 그다음엔 파일에서 읽어요.
struct CountingVault(M<Option<String>>, M<u32>);
impl Vault for CountingVault {
    fn load(&self, _: &str) -> Option<String> { *self.1.lock().unwrap() += 1; self.0.lock().unwrap().clone() }
    fn save(&self, _: &str, t: &str) -> bool { *self.0.lock().unwrap() = Some(t.into()); true }
    fn clear(&self, _: &str) { *self.0.lock().unwrap() = None; }
}

fn file_vault(name: &str, legacy: Option<&'static str>) -> (FileVault, std::path::PathBuf, Arc<CountingVault>) {
    let root = std::env::temp_dir().join(format!("5ct-fv-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    let old = Arc::new(CountingVault(M::new(legacy.map(String::from)), M::new(0)));
    struct Shared(Arc<CountingVault>);
    impl Vault for Shared {
        fn load(&self, u: &str) -> Option<String> { self.0.load(u) }
        fn save(&self, u: &str, t: &str) -> bool { self.0.save(u, t) }
        fn clear(&self, u: &str) { self.0.clear(u) }
    }
    let file = crate::token_file::TokenFile::new(&root, "google-drive", "MAC".into());
    (FileVault { file, legacy: Some(Box::new(Shared(old.clone()))) }, root, old)
}

#[test]
fn file_vault_migrates_keychain_once() {
    let (v, root, old) = file_vault("mig", Some("RT_OLD"));
    assert_eq!(v.load("u1").as_deref(), Some("RT_OLD"));
    assert_eq!(v.load("u1").as_deref(), Some("RT_OLD"));
    assert_eq!(*old.1.lock().unwrap(), 1, "키체인은 한 번만 읽어요");
    // 새 버전처럼 보관함을 다시 만들어도 파일에서 읽혀요
    let again = FileVault { file: crate::token_file::TokenFile::new(&root, "google-drive", "MAC".into()), legacy: None };
    assert_eq!(again.load("u1").as_deref(), Some("RT_OLD"));
    // 연결 끊기는 파일과 예전 키체인 값을 모두 지워요
    v.clear("u1");
    assert_eq!(v.load("u1"), None);
    assert!(old.0.lock().unwrap().is_none());
    let _ = std::fs::remove_dir_all(&root);
}

#[test]
fn file_vault_without_keychain_value_asks_once() {
    let (v, root, old) = file_vault("none", None);
    assert_eq!(v.load("u1"), None);
    assert_eq!(v.load("u1"), None);
    assert_eq!(*old.1.lock().unwrap(), 1);
    assert!(v.save("u1", "RT_NEW"));
    assert_eq!(v.load("u1").as_deref(), Some("RT_NEW"));
    let _ = std::fs::remove_dir_all(&root);
}
