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
            let body = text.split("\r\n\r\n").nth(1).unwrap_or("").to_string();
            seen.lock().unwrap().lines.push(line.clone());
            seen.lock().unwrap().bodies.push(body.clone());
            let path = line.split(' ').nth(1).unwrap_or("");
            let (status, json) = if path.starts_with("/auth/v1/user") {
                ("200 OK", r#"{"id":"11111111-2222-3333-4444-555555555555"}"#.to_string())
            } else if path.starts_with("/rest/v1/rpc/is_materials_teacher") {
                ("200 OK", if teacher { "true" } else { "false" }.to_string())
            } else if path.starts_with("/token") {
                if body.contains("grant_type=refresh_token") && body.contains("refresh_token=dead") {
                    ("400 Bad Request", r#"{"error":"invalid_grant"}"#.to_string())
                } else {
                    ("200 OK", format!(r#"{{"access_token":"AT","refresh_token":"RT","expires_in":3600,"scope":"{DRIVE_SCOPE}"}}"#))
                }
            } else if path.starts_with("/drive/about") {
                ("200 OK", r#"{"user":{"emailAddress":"teacher@example.com"}}"#.to_string())
            } else if path.starts_with("/drive/files/FOLDER_ID_123") {
                ("200 OK", r#"{"id":"FOLDER_ID_123","name":"폴더","mimeType":"application/vnd.google-apps.folder"}"#.to_string())
            } else if path.contains("/permissions") {
                ("200 OK", r#"{"id":"perm"}"#.to_string())
            } else if path.starts_with("/drive/files/FILE_ID_1234") {
                ("200 OK", r#"{"id":"FILE_ID_1234","name":"1단원.pdf","mimeType":"application/pdf","size":"2048","webViewLink":"https://drive.google.com/file/d/FILE_ID_1234/view?usp=drivesdk","capabilities":{"canShare":true}}"#.to_string())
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
async fn full_pick_share_disconnect() {
    let seen = Arc::new(M::new(Seen::default()));
    let base = fake_server(true, seen.clone());
    let opened = Arc::new(M::new(vec![]));
    let d = Drive::with_browser(client(), eps(&base), Box::new(MemoryOnlyVault), browser("FILE_ID_1234,FOLDER_ID_123", opened.clone()));

    let st = d.status(JWT).await.unwrap();
    assert!(st.available && !st.connected);

    let r = d.pick(JWT).await.unwrap();
    assert_eq!(r.files.len(), 1);
    assert_eq!(r.files[0].id, "FILE_ID_1234");
    assert_eq!(r.files[0].size, Some(2048));
    assert!(r.files[0].url.starts_with("https://drive.google.com/file/d/FILE_ID_1234/"));
    assert_eq!(r.skipped.len(), 1);

    // 토큰 교환에 PKCE 검증값과 데스크톱 secret이 실렸는지
    let tok_body = seen.lock().unwrap().bodies.iter().find(|b| b.contains("authorization_code")).cloned().unwrap();
    assert!(tok_body.contains("code_verifier=") && tok_body.contains("client_secret=desktop-secret") && tok_body.contains("code=CODE"));

    let st = d.status(JWT).await.unwrap();
    assert!(st.connected && !st.persisted);
    assert_eq!(st.email.as_deref(), Some("teacher@example.com"));

    // 고르지 않은 파일은 공유하지 않아요
    let e = d.share(JWT, vec!["OTHER_FILE_99".into()], ShareMode::Anyone, vec![]).await.unwrap_err();
    assert_eq!(e.code, "input");
    let e = d.share(JWT, vec!["FILE_ID_1234".into()], ShareMode::Users, vec!["not-an-email".into()]).await.unwrap_err();
    assert_eq!(e.code, "input");
    let ok = d.share(JWT, vec!["FILE_ID_1234".into()], ShareMode::Users, vec!["TA@Example.com".into(), "ta@example.com".into()]).await.unwrap();
    assert!(ok[0].ok);
    let perms: Vec<String> = seen.lock().unwrap().lines.iter().filter(|l| l.contains("/permissions")).cloned().collect();
    assert_eq!(perms.len(), 1, "중복 주소는 한 번만");
    assert!(perms[0].contains("sendNotificationEmail=false"));
    let ok = d.share(JWT, vec!["FILE_ID_1234".into()], ShareMode::Anyone, vec![]).await.unwrap();
    assert!(ok[0].ok);

    d.disconnect(JWT).await.unwrap();
    assert!(seen.lock().unwrap().lines.iter().any(|l| l.starts_with("POST /revoke")));
    let st = d.status(JWT).await.unwrap();
    assert!(!st.connected);
    // 화면으로 가는 값 어디에도 Google 토큰이 없어요
    let shown = serde_json::to_string(&(&st, &r)).unwrap();
    assert!(!shown.contains("\"AT\"") && !shown.contains("\"RT\"") && !shown.contains("desktop-secret"));
}

#[tokio::test(flavor = "multi_thread")]
async fn non_teacher_is_refused_before_browser() {
    let seen = Arc::new(M::new(Seen::default()));
    let base = fake_server(false, seen.clone());
    let opened = Arc::new(M::new(vec![]));
    let d = Drive::with_browser(client(), eps(&base), Box::new(MemoryOnlyVault), browser("FILE_ID_1234", opened.clone()));
    assert_eq!(d.pick(JWT).await.unwrap_err().code, "forbidden");
    assert_eq!(d.status(JWT).await.unwrap_err().code, "forbidden");
    assert!(opened.lock().unwrap().is_empty());
    assert_eq!(d.pick("not a jwt").await.unwrap_err().code, "auth");
}

#[tokio::test(flavor = "multi_thread")]
async fn no_client_means_unavailable() {
    let d = Drive::with_browser(None, eps("http://127.0.0.1:9"), Box::new(MemoryOnlyVault), Box::new(|_: &str| true));
    let st = d.status(JWT).await.unwrap();
    assert!(!st.available);
    assert_eq!(d.pick(JWT).await.unwrap_err().code, "unavailable");
}

#[tokio::test(flavor = "multi_thread")]
async fn timeout_and_cancel() {
    let seen = Arc::new(M::new(Seen::default()));
    let base = fake_server(true, seen);
    let mut d = Drive::with_browser(client(), eps(&base), Box::new(MemoryOnlyVault), Box::new(|_: &str| true));
    d.set_timeout(Duration::from_millis(300));
    assert_eq!(d.pick(JWT).await.unwrap_err().code, "timeout");
    d.set_timeout(Duration::from_secs(30));
    let d = Arc::new(d);
    let d2 = d.clone();
    let h = tokio::spawn(async move { d2.pick(JWT).await });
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
async fn connect_then_in_app_picker() {
    let seen = Arc::new(M::new(Seen::default()));
    let base = fake_server(true, seen.clone());
    let opened = Arc::new(M::new(vec![]));
    let d = Drive::with_browser(client(), eps(&base), Box::new(MemoryOnlyVault), browser("", opened.clone()));
    // 선택 창 전에 연결이 없으면 안내해요
    assert_eq!(d.picker_begin(JWT).await.unwrap_err().code, "disconnected");
    let st = d.connect(JWT).await.unwrap();
    assert!(st.connected);
    assert!(!opened.lock().unwrap()[0].contains("trigger_onepick"));
    let (uid, tok) = d.picker_begin(JWT).await.unwrap();
    assert_eq!(tok, "AT");
    let r = d.picker_finish(&uid, vec!["FILE_ID_1234".into(), "bad id".into()]).await.unwrap();
    assert_eq!(r.files.len(), 1);
    // 선택 창에서 고른 파일은 공유할 수 있어요
    assert!(d.share(JWT, vec!["FILE_ID_1234".into()], ShareMode::Anyone, vec![]).await.unwrap()[0].ok);
    assert_eq!(d.picker_finish(&uid, vec![]).await.unwrap_err().code, "cancelled");
}
