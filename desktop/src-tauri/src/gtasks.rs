//! 할 일 ↔ Google Tasks 연결 (설치형 앱, 2026-12-09 정서진 요청).
//!
//! - 자료실 Drive 연결과 같은 Google 데스크톱 OAuth 클라이언트를 쓰지만 권한은 `tasks` 하나만, 연결도 따로예요.
//!   (Drive를 다시 연결하지 않아도 되고, 조교도 각자 자기 Google 계정을 연결할 수 있어요.)
//! - 시스템 브라우저 + 127.0.0.1 루프백 + PKCE. 갱신 토큰은 운영실 계정별로 OS 자격 증명 저장소에만,
//!   접근 토큰은 메모리에만 둬요. 화면에는 Google 토큰을 넘기지 않아요.
//! - 화면이 동기화 규칙을 갖고, Rust는 Tasks API 호출만 대신해요. 주소는 Tasks API의 목록·항목 경로만 받아요.

use std::collections::HashMap;
use std::sync::Mutex as StdMutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tokio::net::TcpListener;
use tokio::sync::{oneshot, Mutex};

use crate::drive::{expiry, page, parse_request_line, pkce_pair, random_b64, read_head, redirect_uri, respond, same_text, valid_jwt, DriveError, Endpoints, GoogleClient};

pub const TASKS_SCOPE: &str = "https://www.googleapis.com/auth/tasks";
const KEYRING_SERVICE: &str = "kr.fivecience.desktop.google-tasks";
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(10 * 60);
type R<T> = Result<T, DriveError>;

pub trait TokenVault: Send + Sync {
    fn load(&self, uid: &str) -> Option<String>;
    fn save(&self, uid: &str, token: &str) -> bool;
    fn clear(&self, uid: &str);
}

#[cfg(any(windows, target_os = "macos"))]
pub struct KeyringVault;
#[cfg(any(windows, target_os = "macos"))]
impl TokenVault for KeyringVault {
    fn load(&self, uid: &str) -> Option<String> {
        keyring::Entry::new(KEYRING_SERVICE, uid).ok()?.get_password().ok().filter(|t| !t.is_empty())
    }
    fn save(&self, uid: &str, token: &str) -> bool {
        keyring::Entry::new(KEYRING_SERVICE, uid).and_then(|e| e.set_password(token)).is_ok()
    }
    fn clear(&self, uid: &str) {
        if let Ok(e) = keyring::Entry::new(KEYRING_SERVICE, uid) {
            let _ = e.delete_credential();
        }
    }
}

/// 안전한 저장소가 없는 곳(시험, Windows 밖): 메모리에서만 연결해요.
pub struct MemoryVault(pub StdMutex<HashMap<String, String>>);
impl TokenVault for MemoryVault {
    fn load(&self, uid: &str) -> Option<String> {
        self.0.lock().unwrap().get(uid).cloned()
    }
    fn save(&self, _uid: &str, _token: &str) -> bool {
        false
    }
    fn clear(&self, uid: &str) {
        self.0.lock().unwrap().remove(uid);
    }
}

/// 맥: 앱 데이터 폴더의 암호화 파일(crate::token_file). 업데이트마다 키체인이 예전 값을 내주지 않아 연결이 풀렸어요.
/// 파일이 없으면 예전 키체인 값을 계정마다 한 번만 옮겨 와요.
pub struct FileVault {
    pub file: crate::token_file::TokenFile,
    pub legacy: Option<Box<dyn TokenVault>>,
}
impl TokenVault for FileVault {
    fn load(&self, uid: &str) -> Option<String> {
        self.file.load_or_migrate(uid, || self.legacy.as_ref().and_then(|l| l.load(uid)))
    }
    fn save(&self, uid: &str, token: &str) -> bool {
        self.file.save_new(uid, token)
    }
    fn clear(&self, uid: &str) {
        self.file.forget(uid);
        if let Some(l) = &self.legacy {
            l.clear(uid);
        }
    }
}

pub fn default_vault(app_id: &str) -> Box<dyn TokenVault> {
    let _ = (KEYRING_SERVICE, app_id);
    #[cfg(target_os = "macos")]
    {
        if let Some(root) = crate::token_file::app_data_dir(app_id) {
            let file = crate::token_file::TokenFile::new(&root, "google-tasks", crate::token_file::machine_id());
            return Box::new(FileVault { file, legacy: Some(Box::new(KeyringVault)) });
        }
        Box::new(KeyringVault)
    }
    #[cfg(windows)]
    {
        Box::new(KeyringVault)
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        Box::new(MemoryVault(StdMutex::new(HashMap::new())))
    }
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct TasksStatus {
    pub available: bool,
    pub connected: bool,
    pub persisted: bool,
    pub expired: bool,
}

#[derive(Default)]
struct Session {
    refresh: Option<String>,
    access: Option<(String, Instant)>,
    loaded: bool,
    persisted: bool,
    expired: bool,
}

#[derive(Deserialize)]
struct TokenAnswer {
    access_token: Option<String>,
    refresh_token: Option<String>,
    expires_in: Option<u64>,
    scope: Option<String>,
    error: Option<String>,
}

pub struct GTasks {
    client: Option<GoogleClient>,
    ep: Endpoints,
    /// Tasks API 주소 (시험에서는 가짜 서버)
    api: String,
    http: reqwest::Client,
    vault: Box<dyn TokenVault>,
    open_browser: Box<dyn Fn(&str) -> bool + Send + Sync>,
    sessions: Mutex<HashMap<String, Session>>,
    pending: StdMutex<Option<oneshot::Sender<()>>>,
    sign_in_timeout: Duration,
}

/// 화면이 부를 수 있는 Tasks API 경로: 목록 모음, 목록 하나의 항목들, 항목 하나.
pub fn valid_path(path: &str) -> bool {
    let ok_id = |s: &str| (1..=200).contains(&s.len()) && s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_');
    let parts: Vec<&str> = path.split('/').collect();
    match parts.as_slice() {
        ["", "users", "@me", "lists"] => true,
        ["", "lists", l, "tasks"] => ok_id(l),
        ["", "lists", l, "tasks", t] => ok_id(l) && ok_id(t),
        _ => false,
    }
}

impl GTasks {
    pub fn new(client: Option<GoogleClient>, ep: Endpoints, vault: Box<dyn TokenVault>) -> Self {
        Self::with(client, ep, "https://tasks.googleapis.com/tasks/v1".into(), vault, Box::new(|u: &str| webbrowser::open(u).is_ok()))
    }

    pub fn with(client: Option<GoogleClient>, ep: Endpoints, api: String, vault: Box<dyn TokenVault>, open_browser: Box<dyn Fn(&str) -> bool + Send + Sync>) -> Self {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(20))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .expect("http client");
        Self { client, ep, api, http, vault, open_browser, sessions: Mutex::new(HashMap::new()), pending: StdMutex::new(None), sign_in_timeout: SIGN_IN_TIMEOUT }
    }

    fn client(&self) -> R<&GoogleClient> {
        self.client.as_ref().ok_or_else(|| DriveError::new("unavailable", "이 설치 파일에는 Google 연결 정보가 없어요."))
    }

    /// 운영실 로그인 토큰으로 누구인지 확인해요(관리자·조교 모두 가능). 돌려주는 값은 운영실 user id.
    async fn verify(&self, jwt: &str) -> R<String> {
        if !valid_jwt(jwt) {
            return Err(DriveError::new("auth", "운영실에 다시 로그인해 주세요."));
        }
        let r = self
            .http
            .get(format!("{}/auth/v1/user", self.ep.supabase_url))
            .header("apikey", &self.ep.supabase_key)
            .bearer_auth(jwt)
            .send()
            .await
            .map_err(|_| net())?;
        if !r.status().is_success() {
            return Err(DriveError::new("auth", "운영실 로그인이 만료됐어요. 다시 로그인해 주세요."));
        }
        r.json::<serde_json::Value>()
            .await
            .ok()
            .and_then(|v| v.get("id").and_then(|x| x.as_str()).map(str::to_string))
            .filter(|id| id.len() <= 64 && id.bytes().all(|c| c.is_ascii_hexdigit() || c == b'-'))
            .ok_or_else(net)
    }

    async fn ensure_loaded(&self, uid: &str) {
        let mut s = self.sessions.lock().await;
        let sess = s.entry(uid.to_string()).or_default();
        if !sess.loaded {
            sess.loaded = true;
            if let Some(t) = self.vault.load(uid) {
                sess.refresh = Some(t);
                sess.persisted = true;
            }
        }
    }

    fn form(&self, client: &GoogleClient, mut pairs: Vec<(&'static str, String)>) -> Vec<(&'static str, String)> {
        pairs.push(("client_id", client.id.clone()));
        if let Some(sec) = &client.secret {
            pairs.push(("client_secret", sec.clone()));
        }
        pairs
    }

    async fn forget(&self, uid: &str, expired: bool) {
        self.vault.clear(uid);
        let mut s = self.sessions.lock().await;
        *s.entry(uid.to_string()).or_default() = Session { loaded: true, expired, ..Default::default() };
    }

    async fn access_token(&self, uid: &str) -> R<String> {
        let client = self.client()?.clone();
        self.ensure_loaded(uid).await;
        let refresh = {
            let s = self.sessions.lock().await;
            let sess = s.get(uid);
            if let Some((tok, exp)) = sess.and_then(|x| x.access.clone()) {
                if Instant::now() < exp {
                    return Ok(tok);
                }
            }
            sess.and_then(|x| x.refresh.clone())
        };
        let Some(refresh) = refresh else {
            return Err(DriveError::new("disconnected", "Google Tasks가 연결돼 있지 않아요."));
        };
        let form = self.form(&client, vec![("grant_type", "refresh_token".into()), ("refresh_token", refresh)]);
        let resp = self.http.post(&self.ep.token).form(&form).send().await.map_err(|_| net())?;
        let status = resp.status().as_u16();
        let body: TokenAnswer = resp.json().await.map_err(|_| net())?;
        if status == 400 || status == 401 {
            if body.error.as_deref() == Some("invalid_grant") {
                self.forget(uid, true).await;
                return Err(DriveError::new("expired", "Google이 연결을 끝냈어요(권한 해제 또는 7일 만료). 다시 연결해 주세요."));
            }
            return Err(net());
        }
        let Some(tok) = body.access_token.filter(|t| !t.is_empty()) else { return Err(net()) };
        if let Some(sess) = self.sessions.lock().await.get_mut(uid) {
            sess.access = Some((tok.clone(), expiry(body.expires_in)));
        }
        Ok(tok)
    }

    pub async fn status(&self, jwt: &str) -> R<TasksStatus> {
        if self.client.is_none() {
            return Ok(TasksStatus { available: false, connected: false, persisted: false, expired: false });
        }
        let uid = self.verify(jwt).await?;
        self.ensure_loaded(&uid).await;
        let s = self.sessions.lock().await;
        let sess = s.get(&uid);
        Ok(TasksStatus {
            available: true,
            connected: sess.map_or(false, |x| x.refresh.is_some()),
            persisted: sess.map_or(false, |x| x.persisted),
            expired: sess.map_or(false, |x| x.expired),
        })
    }

    pub fn cancel(&self) {
        if let Some(tx) = self.pending.lock().unwrap().take() {
            let _ = tx.send(());
        }
    }

    pub async fn connect(&self, jwt: &str) -> R<TasksStatus> {
        let client = self.client()?.clone();
        let uid = self.verify(jwt).await?;
        let (verifier, challenge) = pkce_pair();
        let state = random_b64(24);
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.map_err(|_| DriveError::new("network", "이 PC에서 로그인 응답을 받을 준비를 하지 못했어요."))?;
        let port = listener.local_addr().map_err(|_| net())?.port();
        let (tx, mut rx) = oneshot::channel();
        if let Some(old) = self.pending.lock().unwrap().replace(tx) {
            let _ = old.send(());
        }
        let mut u = url::Url::parse(&self.ep.auth).map_err(|_| net())?;
        u.query_pairs_mut()
            .append_pair("client_id", &client.id)
            .append_pair("redirect_uri", &redirect_uri(port))
            .append_pair("response_type", "code")
            .append_pair("scope", TASKS_SCOPE)
            .append_pair("code_challenge", &challenge)
            .append_pair("code_challenge_method", "S256")
            .append_pair("state", &state)
            .append_pair("access_type", "offline")
            .append_pair("prompt", "consent");
        if !(self.open_browser)(u.as_str()) {
            self.pending.lock().unwrap().take();
            return Err(DriveError::new("browser", "기본 브라우저를 열지 못했어요."));
        }
        // 브라우저가 코드를 들고 돌아오기를 기다려요(state가 맞는 /callback 한 번만).
        let deadline = tokio::time::sleep(self.sign_in_timeout);
        tokio::pin!(deadline);
        let code = loop {
            let accepted = tokio::select! {
                _ = &mut deadline => return Err(DriveError::new("timeout", "10분 안에 Google 로그인이 끝나지 않았어요. 다시 시도해 주세요.")),
                _ = &mut rx => return Err(DriveError::new("cancelled", "Google 연결을 취소했어요.")),
                a = listener.accept() => a,
            };
            let Ok((mut stream, _)) = accepted else { continue };
            let Some(head) = read_head(&mut stream).await else { continue };
            let Some(q) = parse_request_line(&head) else {
                respond(&mut stream, "404 Not Found", None).await;
                continue;
            };
            if !same_text(q.get("state").map(String::as_str).unwrap_or(""), &state) {
                respond(&mut stream, "404 Not Found", None).await;
                continue;
            }
            let code = q.get("code").cloned().filter(|c| !c.is_empty() && c.len() < 4096);
            let granted = q.get("scope").map_or(true, |s| s.split(' ').any(|x| x == TASKS_SCOPE));
            let ok = code.is_some() && granted;
            let html = if ok { page("5CIENCE 할 일을 Google Tasks에 연결했어요", "이 창을 닫고 5CIENCE 앱으로 돌아가 주세요.") } else { page("연결하지 않았어요", "이 창을 닫고 5CIENCE 앱으로 돌아가 주세요.") };
            respond(&mut stream, "200 OK", Some(html)).await;
            match (code, granted) {
                (Some(c), true) => break c,
                (Some(_), false) => return Err(DriveError::new("scope", "Google 동의 화면에서 Tasks 권한을 허용해 주세요.")),
                _ => return Err(DriveError::new("cancelled", "Google 연결을 취소했어요.")),
            }
        };
        self.pending.lock().unwrap().take();
        let form = self.form(&client, vec![("grant_type", "authorization_code".into()), ("code", code), ("code_verifier", verifier), ("redirect_uri", redirect_uri(port))]);
        let resp = self.http.post(&self.ep.token).form(&form).send().await.map_err(|_| net())?;
        if matches!(resp.status().as_u16(), 400 | 401) {
            return Err(DriveError::new("denied", "Google이 로그인을 받아 주지 않았어요. 다시 시도해 주세요."));
        }
        let body: TokenAnswer = resp.json().await.map_err(|_| net())?;
        if body.scope.as_deref().map_or(false, |sc| !sc.split(' ').any(|x| x == TASKS_SCOPE)) {
            return Err(DriveError::new("scope", "Google 동의 화면에서 Tasks 권한을 허용해 주세요."));
        }
        let Some(access) = body.access_token.filter(|t| !t.is_empty()) else { return Err(net()) };
        {
            let mut s = self.sessions.lock().await;
            let sess = s.entry(uid.clone()).or_default();
            sess.loaded = true;
            if let Some(rt) = body.refresh_token.filter(|t| !t.is_empty()) {
                sess.persisted = self.vault.save(&uid, &rt);
                sess.refresh = Some(rt);
            }
            sess.access = Some((access, expiry(body.expires_in)));
            sess.expired = false;
        }
        self.status(jwt).await
    }

    /// Tasks API 한 번 부르기. method: GET·POST·PATCH·DELETE, path: valid_path 가 허락한 경로만.
    pub async fn call(&self, jwt: &str, method: &str, path: &str, query: Option<HashMap<String, String>>, body: Option<serde_json::Value>) -> R<serde_json::Value> {
        if !valid_path(path) {
            return Err(DriveError::new("path", "Google Tasks 주소가 올바르지 않아요."));
        }
        let m = match method {
            "GET" => reqwest::Method::GET,
            "POST" => reqwest::Method::POST,
            "PATCH" => reqwest::Method::PATCH,
            "DELETE" => reqwest::Method::DELETE,
            _ => return Err(DriveError::new("path", "Google Tasks 요청 방식이 올바르지 않아요.")),
        };
        let uid = self.verify(jwt).await?;
        let tok = self.access_token(&uid).await?;
        let mut req = self.http.request(m, format!("{}{}", self.api, path)).bearer_auth(tok);
        if let Some(q) = query {
            let q: Vec<(String, String)> = q.into_iter().filter(|(k, v)| k.len() < 40 && v.len() < 200).take(10).collect();
            req = req.query(&q);
        }
        if let Some(b) = body {
            req = req.json(&b);
        }
        let r = req.send().await.map_err(|_| net())?;
        let st = r.status().as_u16();
        if st == 401 {
            if let Some(sess) = self.sessions.lock().await.get_mut(&uid) {
                sess.access = None;
            }
            return Err(DriveError::new("retry", "Google 연결을 새로 고치는 중이에요. 다시 시도해 주세요."));
        }
        if st == 404 || st == 410 {
            return Err(DriveError::new("notfound", "Google Tasks에 없는 항목이에요."));
        }
        if st == 403 {
            return Err(DriveError::new("forbidden", "Google Tasks를 쓸 권한이 없어요. Google Cloud에서 Tasks API가 켜져 있는지 확인해 주세요."));
        }
        if !(200..300).contains(&st) {
            return Err(net());
        }
        if st == 204 {
            return Ok(serde_json::Value::Null);
        }
        Ok(r.json::<serde_json::Value>().await.unwrap_or(serde_json::Value::Null))
    }

    pub async fn disconnect(&self, jwt: &str) -> R<()> {
        self.client()?;
        let uid = self.verify(jwt).await?;
        self.ensure_loaded(&uid).await;
        let token = {
            let s = self.sessions.lock().await;
            s.get(&uid).and_then(|x| x.refresh.clone())
        };
        self.forget(&uid, false).await;
        if let Some(t) = token {
            let _ = self.http.post(&self.ep.revoke).form(&[("token", t)]).send().await;
        }
        Ok(())
    }
}

fn net() -> DriveError {
    DriveError::new("network", "Google이나 운영실 서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::sync::Arc;

    #[test]
    fn paths() {
        assert!(valid_path("/users/@me/lists"));
        assert!(valid_path("/lists/abc_-1/tasks"));
        assert!(valid_path("/lists/abc/tasks/T1"));
        assert!(!valid_path("/lists/abc/tasks/T1/move"));
        assert!(!valid_path("/lists/../tasks"));
        assert!(!valid_path("https://evil.example/lists"));
        assert!(!valid_path("/users/@me/lists/x"));
    }

    fn fake(seen: Arc<StdMutex<Vec<String>>>) -> String {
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
                    let t = String::from_utf8_lossy(&buf).to_string();
                    if let Some(i) = t.find("\r\n\r\n") {
                        let len = t.lines().find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse::<usize>().unwrap_or(0))).unwrap_or(0);
                        if buf.len() >= i + 4 + len { break; }
                    }
                }
                let t = String::from_utf8_lossy(&buf).to_string();
                let line = t.lines().next().unwrap_or("").to_string();
                let auth = t.lines().find(|l| l.to_ascii_lowercase().starts_with("authorization:")).unwrap_or("").to_string();
                seen.lock().unwrap().push(format!("{line} | {auth}"));
                let path = line.split(' ').nth(1).unwrap_or("");
                let (st, js) = if path.starts_with("/auth/v1/user") {
                    ("200 OK", r#"{"id":"11111111-2222-3333-4444-555555555555"}"#.to_string())
                } else if path.starts_with("/token") {
                    ("200 OK", format!(r#"{{"access_token":"AT","refresh_token":"RT","expires_in":3600,"scope":"{TASKS_SCOPE}"}}"#))
                } else if path.starts_with("/tasks/users/@me/lists") {
                    ("200 OK", r#"{"items":[{"id":"L1","title":"5CIENCE 할 일"}]}"#.to_string())
                } else if path.starts_with("/tasks/lists/L1/tasks/GONE") {
                    ("404 Not Found", "{}".to_string())
                } else if path.starts_with("/tasks/lists/L1/tasks") {
                    ("200 OK", r#"{"id":"T1","status":"needsAction"}"#.to_string())
                } else {
                    ("200 OK", "{}".to_string())
                };
                let _ = write!(s, "HTTP/1.1 {st}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{js}", js.len());
            }
        });
        addr
    }

    const JWT: &str = "aaa.bbb.ccc";

    #[test]
    fn file_vault_keeps_tasks_link_across_updates() {
        let root = std::env::temp_dir().join(format!("5ct-gt-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let legacy = MemoryVault(StdMutex::new(HashMap::from([("u1".to_string(), "RT_OLD".to_string())])));
        let v = FileVault { file: crate::token_file::TokenFile::new(&root, "google-tasks", "MAC".into()), legacy: Some(Box::new(legacy)) };
        assert_eq!(v.load("u1").as_deref(), Some("RT_OLD"));
        let next = FileVault { file: crate::token_file::TokenFile::new(&root, "google-tasks", "MAC".into()), legacy: None };
        assert_eq!(next.load("u1").as_deref(), Some("RT_OLD"));
        assert!(next.save("u1", "RT_NEW"));
        assert_eq!(v.load("u1").as_deref(), Some("RT_NEW"));
        v.clear("u1");
        assert_eq!(next.load("u1"), None);
        let _ = std::fs::remove_dir_all(&root);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn connect_and_call() {
        let seen = Arc::new(StdMutex::new(Vec::new()));
        let base = fake(seen.clone());
        let ep = Endpoints { auth: format!("{base}/auth"), token: format!("{base}/token"), revoke: format!("{base}/revoke"), drive: format!("{base}/drive"), upload: format!("{base}/upload/drive"), supabase_url: base.clone(), supabase_key: "anon".into() };
        let opened: Arc<StdMutex<Option<String>>> = Arc::new(StdMutex::new(None));
        let o2 = opened.clone();
        let g = Arc::new(GTasks::with(
            Some(GoogleClient { id: "x.apps.googleusercontent.com".into(), secret: None }),
            ep,
            format!("{base}/tasks"),
            Box::new(MemoryVault(StdMutex::new(HashMap::new()))),
            Box::new(move |u: &str| {
                *o2.lock().unwrap() = Some(u.to_string());
                true
            }),
        ));
        assert_eq!(g.call(JWT, "GET", "/users/@me/lists", None, None).await.unwrap_err().code, "disconnected");
        let g2 = g.clone();
        let task = tokio::spawn(async move { g2.connect(JWT).await });
        let url = loop {
            if let Some(u) = opened.lock().unwrap().clone() { break u; }
            tokio::time::sleep(Duration::from_millis(20)).await;
        };
        assert!(url.contains("scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Ftasks"));
        let u = url::Url::parse(&url).unwrap();
        let q: HashMap<String, String> = u.query_pairs().into_owned().collect();
        let redirect = q["redirect_uri"].clone();
        // 틀린 state는 무시돼요
        let _ = reqwest::get(format!("{redirect}?state=bad&code=C")).await;
        let r = reqwest::get(format!("{redirect}?state={}&code=CODE&scope={}", q["state"], TASKS_SCOPE)).await.unwrap();
        assert!(r.text().await.unwrap().contains("연결했어요"));
        let st = task.await.unwrap().unwrap();
        assert!(st.connected && !st.persisted);
        let lists = g.call(JWT, "GET", "/users/@me/lists", None, None).await.unwrap();
        assert_eq!(lists["items"][0]["id"], "L1");
        let made = g.call(JWT, "POST", "/lists/L1/tasks", None, Some(serde_json::json!({"title":"출결"}))).await.unwrap();
        assert_eq!(made["id"], "T1");
        assert_eq!(g.call(JWT, "GET", "/lists/L1/tasks/GONE", None, None).await.unwrap_err().code, "notfound");
        assert_eq!(g.call(JWT, "GET", "/lists/L1/tasks/x/move", None, None).await.unwrap_err().code, "path");
        assert!(seen.lock().unwrap().iter().any(|l| l.starts_with("POST /tasks/lists/L1/tasks") && l.contains("Bearer AT")));
        g.disconnect(JWT).await.unwrap();
        assert!(!g.status(JWT).await.unwrap().connected);
    }
}
