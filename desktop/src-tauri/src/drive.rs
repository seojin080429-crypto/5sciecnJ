//! 자료실의 Google Drive 연결 (설치형 앱 방식).
//!
//! - 시스템 기본 브라우저에서 Google 공식 로그인·동의 화면을 열어요. 앱은 Google 비밀번호를 보지 않아요.
//! - 127.0.0.1 루프백의 일회용 서버가 `/callback` 한 번만 받아요. PKCE(S256)와 `state`를 매번 새로 만들어요.
//! - 권한: 처음엔 `drive.file`이었지만 2026-12-07 앱 안 탐색 창을 위해 `drive`로 넓혔어요(정서진 결정).
//!   (아래 줄은 예전 설명) Google 파일 선택 창(`trigger_onepick=true`,
//!   `allow_multiple=true`)을 띄우고, 돌아온 `picked_file_ids`만 다뤄요.
//! - 갱신 토큰은 운영실 계정별로 Windows는 자격 증명 관리자(DPAPI), 맥은 앱 데이터 폴더의 암호화 파일에 두고,
//!   접근 토큰은 이 프로세스 메모리에만 둬요. 화면(웹뷰)에는 어떤 Google 토큰도 넘기지 않아요.
//! - 모든 명령은 먼저 운영실(Supabase) 로그인 토큰으로 `is_materials_teacher()`를 확인해요.
//!
//! 참고: https://developers.google.com/identity/protocols/oauth2/native-app
//!       https://developers.google.com/workspace/drive/picker/guides/desktop-mobile-picker

use std::collections::{HashMap, HashSet};
use std::sync::Mutex as StdMutex;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{oneshot, Mutex};

/// Drive 전체 권한 (정서진 결정 2026-12-07: 앱 안에서 내 Drive를 탐색해 고르려면 목록을 읽어야 해요).
/// 제한 등급 권한이라 Google 앱이 '테스트' 상태인 동안 시험 사용자만, 7일마다 다시 연결해요.
pub const DRIVE_SCOPE: &str = "https://www.googleapis.com/auth/drive";
/// 한 번에 고를 수 있는 파일 수
pub const MAX_PICKED: usize = 50;
/// PC에서 바로 올리는 파일 한 개 최대 크기
pub const MAX_UPLOAD: u64 = 300 * 1024 * 1024;
/// 앱이 올린 파일을 모아 두는 내 Drive 폴더
pub const UPLOAD_ROOT: &str = "5CIENCE 자료";
const UPLOAD_STAGING: &str = "정리 전";
const FOLDER_MIME: &str = "application/vnd.google-apps.folder";
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(10 * 60);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(20);
const KEYRING_SERVICE: &str = "kr.fivecience.desktop.google-drive";

/// 빌드 때 들어온 Google 데스크톱 OAuth 클라이언트.
/// Google은 데스크톱 클라이언트의 secret을 기밀로 보지 않지만, 그래도 저장소가 아니라 빌드 환경변수로만 넣어요.
#[derive(Clone)]
pub struct GoogleClient {
    pub id: String,
    pub secret: Option<String>,
}

impl GoogleClient {
    pub fn from_build() -> Option<Self> {
        let id = option_env!("FIVECIENCE_GOOGLE_CLIENT_ID")?.trim().to_string();
        if !id.ends_with(".apps.googleusercontent.com") || id.len() > 200 {
            return None;
        }
        let secret = option_env!("FIVECIENCE_GOOGLE_CLIENT_SECRET")
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        Some(Self { id, secret })
    }
}

/// 바깥 주소들. 시험에서는 가짜 서버로 바꿔요.
#[derive(Clone)]
pub struct Endpoints {
    pub auth: String,
    pub token: String,
    pub revoke: String,
    pub drive: String,
    /// 파일 올리기 주소 (…/upload/drive/v3)
    pub upload: String,
    pub supabase_url: String,
    pub supabase_key: String,
}

impl Endpoints {
    pub fn google(supabase_url: &str, supabase_key: &str) -> Self {
        Self {
            auth: "https://accounts.google.com/o/oauth2/v2/auth".into(),
            token: "https://oauth2.googleapis.com/token".into(),
            revoke: "https://oauth2.googleapis.com/revoke".into(),
            drive: "https://www.googleapis.com/drive/v3".into(),
            upload: "https://www.googleapis.com/upload/drive/v3".into(),
            supabase_url: supabase_url.trim_end_matches('/').into(),
            supabase_key: supabase_key.into(),
        }
    }
}

/// 갱신 토큰 보관함. 운영실 계정(Supabase user id)마다 따로 둬요.
pub trait Vault: Send + Sync {
    fn load(&self, uid: &str) -> Option<String>;
    /// 보관하지 못하면 false: 그 연결은 앱을 끄면 끝나요.
    fn save(&self, uid: &str, token: &str) -> bool;
    fn clear(&self, uid: &str);
}

/// Windows 자격 증명 관리자(사용자 단위 DPAPI 암호화), 맥은 키체인(문제은행 맥 버전)
#[cfg(any(windows, target_os = "macos"))]
pub struct KeyringVault;

#[cfg(any(windows, target_os = "macos"))]
impl Vault for KeyringVault {
    fn load(&self, uid: &str) -> Option<String> {
        keyring::Entry::new(KEYRING_SERVICE, uid)
            .ok()?
            .get_password()
            .ok()
            .filter(|t| !t.is_empty())
    }
    fn save(&self, uid: &str, token: &str) -> bool {
        keyring::Entry::new(KEYRING_SERVICE, uid)
            .and_then(|e| e.set_password(token))
            .is_ok()
    }
    fn clear(&self, uid: &str) {
        if let Ok(e) = keyring::Entry::new(KEYRING_SERVICE, uid) {
            let _ = e.delete_credential();
        }
    }
}

/// 안전한 저장소가 없는 곳(시험, Windows 밖): 평문으로 디스크에 쓰지 않고 메모리에서만 연결해요.
pub struct MemoryOnlyVault;

impl Vault for MemoryOnlyVault {
    fn load(&self, _uid: &str) -> Option<String> {
        None
    }
    fn save(&self, _uid: &str, _token: &str) -> bool {
        false
    }
    fn clear(&self, _uid: &str) {}
}

/// 맥: 앱 데이터 폴더의 암호화 파일에 둬요(crate::token_file 설명 참고).
/// 키체인은 임시 서명 빌드가 바뀔 때마다 예전 항목을 내주지 않아 업데이트마다 연결이 풀렸어요.
/// 파일이 아직 없으면 예전 키체인 값을 계정마다 한 번만 읽어 옮겨 와요.
pub struct FileVault {
    pub file: crate::token_file::TokenFile,
    pub legacy: Option<Box<dyn Vault>>,
}

impl Vault for FileVault {
    fn load(&self, uid: &str) -> Option<String> {
        if let Some(t) = self.file.load(uid) {
            return Some(t);
        }
        if self.file.legacy_checked(uid) {
            return None;
        }
        let old = self.legacy.as_ref().and_then(|l| l.load(uid));
        self.file.mark_legacy_checked(uid);
        let t = old?;
        let _ = self.file.save(uid, &t);
        Some(t)
    }
    fn save(&self, uid: &str, token: &str) -> bool {
        // 이번에 새로 저장했으면 예전 키체인 값은 다시 볼 필요가 없어요.
        self.file.mark_legacy_checked(uid);
        self.file.save(uid, token)
    }
    fn clear(&self, uid: &str) {
        self.file.clear(uid);
        self.file.mark_legacy_checked(uid);
        if let Some(l) = &self.legacy {
            l.clear(uid);
        }
    }
}

pub fn default_vault() -> Box<dyn Vault> {
    let _ = KEYRING_SERVICE;
    #[cfg(target_os = "macos")]
    {
        if let Some(root) = crate::token_file::app_data_dir("kr.fivecience.desktop") {
            let file = crate::token_file::TokenFile::new(&root, "google-drive", crate::token_file::machine_id());
            return Box::new(FileVault { file, legacy: Some(Box::new(KeyringVault)) });
        }
        Box::new(KeyringVault)
    }
    #[cfg(windows)]
    {
        // Windows 자격 증명 관리자는 서명과 상관없이 같은 사용자면 읽혀서 그대로 둬요.
        Box::new(KeyringVault)
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        Box::new(MemoryOnlyVault)
    }
}

/// 화면으로 가는 오류. 토큰이나 Google 응답 원문은 담지 않아요.
#[derive(Debug, Serialize, Clone, PartialEq)]
pub struct DriveError {
    pub code: &'static str,
    pub message: String,
}

impl DriveError {
    pub fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self { code, message: message.into() }
    }
    fn network() -> Self {
        Self::new("network", "Google이나 운영실 서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.")
    }
}

type R<T> = Result<T, DriveError>;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct DriveStatus {
    /// 이 빌드에 Google 클라이언트가 들어 있는지
    pub available: bool,
    pub connected: bool,
    /// 갱신 토큰을 OS 보관함에 넣었는지 (false면 앱을 끄면 연결이 끝나요)
    pub persisted: bool,
    pub email: Option<String>,
    /// Google이 연결을 끝냈는지 (비밀번호 변경, 권한 해제, 시험 단계 7일 만료 등)
    pub expired: bool,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct PickedFile {
    pub id: String,
    pub name: String,
    pub mime_type: String,
    pub size: Option<u64>,
    pub url: String,
    pub can_share: bool,
}

#[derive(Deserialize, Clone, Debug, Default)]
pub struct ListRequest {
    /// "mine"(내 드라이브) · "shared"(공유 문서함) · "recent"(최근)
    #[serde(default)]
    pub place: String,
    pub folder: Option<String>,
    pub query: Option<String>,
    pub page_token: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
pub struct DriveItem {
    pub id: String,
    pub name: String,
    pub mime_type: String,
    pub folder: bool,
    pub size: Option<u64>,
    pub modified: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
pub struct ListResult {
    pub items: Vec<DriveItem>,
    pub next: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
pub struct PickResult {
    pub files: Vec<PickedFile>,
    /// 폴더·휴지통·읽지 못한 파일처럼 등록에서 뺀 것
    pub skipped: Vec<String>,
}

/// 정답 찾기용으로 꺼낸 파일 글자
#[derive(Serialize, Clone, Debug)]
pub struct FileText {
    pub name: String,
    pub mime_type: String,
    pub text: String,
}

/// 문제은행 자르기용으로 내려받은 파일 (PDF·그림 원본, base64)
#[derive(Serialize, Clone, Debug)]
pub struct FileBytes {
    pub name: String,
    pub mime_type: String,
    pub data: String,
}

/// 정답 찾기로 내려받을 파일 최대 크기
pub const MAX_TEXT_FILE: u64 = 60 * 1024 * 1024;

#[derive(Serialize, Clone, Debug)]
pub struct ShareOutcome {
    pub id: String,
    pub ok: bool,
    pub message: Option<String>,
}

#[derive(Default)]
struct Session {
    refresh: Option<String>,
    access: Option<(String, Instant)>,
    email: Option<String>,
    picked: HashSet<String>,
    /// 이 앱이 PC에서 올린 파일 (폴더 정리는 이 파일만)
    uploaded: HashSet<String>,
    loaded: bool,
    persisted: bool,
    expired: bool,
}

pub struct Drive {
    client: Option<GoogleClient>,
    ep: Endpoints,
    http: reqwest::Client,
    vault: Box<dyn Vault>,
    open_browser: Box<dyn Fn(&str) -> bool + Send + Sync>,
    sessions: Mutex<HashMap<String, Session>>,
    pending: StdMutex<Option<oneshot::Sender<()>>>,
    sign_in_timeout: Duration,
}

// ---------- 작은 도구 ----------

fn b64(bytes: &[u8]) -> String {
    URL_SAFE_NO_PAD.encode(bytes)
}

pub(crate) fn random_b64(len: usize) -> String {
    let mut buf = vec![0u8; len];
    rand::rngs::OsRng.fill_bytes(&mut buf);
    b64(&buf)
}

/// PKCE 검증값(43자)과 S256 챌린지
pub fn pkce_pair() -> (String, String) {
    let verifier = random_b64(32);
    let challenge = b64(&Sha256::digest(verifier.as_bytes()));
    (verifier, challenge)
}

pub(crate) fn same_text(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

pub fn redirect_uri(port: u16) -> String {
    format!("http://127.0.0.1:{port}/callback")
}

pub fn auth_url(ep: &Endpoints, client_id: &str, port: u16, challenge: &str, state: &str, login_hint: Option<&str>, onepick: bool) -> String {
    let mut u = url::Url::parse(&ep.auth).expect("auth url");
    {
        let mut q = u.query_pairs_mut();
        q.append_pair("client_id", client_id)
            .append_pair("redirect_uri", &redirect_uri(port))
            .append_pair("response_type", "code")
            .append_pair("scope", DRIVE_SCOPE)
            .append_pair("code_challenge", challenge)
            .append_pair("code_challenge_method", "S256")
            .append_pair("state", state)
            .append_pair("access_type", "offline")
            .append_pair("prompt", "consent");
        if onepick {
            // 설치형 Google 파일 선택 창 (prompt=consent 가 필수)
            q.append_pair("trigger_onepick", "true").append_pair("allow_multiple", "true");
        }
        if let Some(h) = login_hint.filter(|h| valid_email(h)) {
            q.append_pair("login_hint", h);
        }
    }
    u.into()
}

/// `picked_file_ids`: 쉼표로 나눈 Drive ID. 모양을 확인하고 겹치는 것을 빼고 MAX_PICKED개까지.
pub fn picked_file_ids(raw: Option<&str>) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for id in raw.unwrap_or("").split(',') {
        let id = id.trim();
        if valid_file_id(id) && !out.iter().any(|x| x == id) {
            out.push(id.to_string());
            if out.len() >= MAX_PICKED {
                break;
            }
        }
    }
    out
}

/// 확장자로 파일 종류를 정해요(Drive가 미리보기를 알맞게 하도록). 모르면 일반 파일.
pub fn guess_mime(name: &str) -> &'static str {
    let ext = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "pdf" => "application/pdf",
        "hwp" => "application/x-hwp",
        "hwpx" => "application/hwp+zip",
        "doc" => "application/msword",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "xls" => "application/vnd.ms-excel",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "ppt" => "application/vnd.ms-powerpoint",
        "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "txt" => "text/plain",
        "zip" => "application/zip",
        "mp4" => "video/mp4",
        "mp3" => "audio/mpeg",
        _ => "application/octet-stream",
    }
}

pub fn valid_file_id(id: &str) -> bool {
    (10..=200).contains(&id.len()) && id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
}

pub fn valid_email(e: &str) -> bool {
    let e = e.trim();
    if e.len() > 254 || e.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return false;
    }
    match e.split_once('@') {
        Some((l, d)) => !l.is_empty() && !d.contains('@') && d.contains('.') && !d.starts_with('.') && !d.ends_with('.'),
        None => false,
    }
}

pub(crate) fn valid_jwt(jwt: &str) -> bool {
    jwt.len() < 8192
        && jwt.split('.').count() == 3
        && jwt.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_' | b'.'))
}

fn html_escape(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            '&' | '<' | '>' | '"' | '\'' => format!("&#{};", c as u32),
            _ => c.to_string(),
        })
        .collect()
}

pub(crate) fn page(title: &str, body: &str) -> String {
    format!(
        "<!doctype html><html lang=\"ko\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>{t}</title>\
<style>body{{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;background:#f2faff;color:#030710}}main{{max-width:28rem;padding:2rem;text-align:center}}h1{{font-size:1.3rem}}p{{line-height:1.6}}</style>\
</head><body><main><h1>{t}</h1><p>{b}</p></main></body></html>",
        t = html_escape(title),
        b = html_escape(body)
    )
}

// ---------- 루프백 콜백 ----------

#[derive(Debug, PartialEq)]
enum Callback {
    Code { code: String, picked: Vec<String> },
    Failed(&'static str),
}

/// 요청 한 줄에서 경로와 쿼리를 꺼내요. GET /callback 만 받아요.
pub(crate) fn parse_request_line(head: &str) -> Option<HashMap<String, String>> {
    let line = head.lines().next()?;
    let mut parts = line.split(' ');
    if parts.next()? != "GET" {
        return None;
    }
    let target = parts.next()?;
    let u = url::Url::parse(&format!("http://127.0.0.1{target}")).ok()?;
    if u.path() != "/callback" {
        return None;
    }
    Some(u.query_pairs().into_owned().collect())
}

pub(crate) async fn read_head(stream: &mut TcpStream) -> Option<String> {
    let mut buf = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    loop {
        let n = tokio::time::timeout(Duration::from_secs(5), stream.read(&mut chunk)).await.ok()?.ok()?;
        if n == 0 {
            break;
        }
        buf.extend_from_slice(&chunk[..n]);
        if buf.windows(4).any(|w| w == b"\r\n\r\n") || buf.len() > 16 * 1024 {
            break;
        }
    }
    String::from_utf8(buf).ok()
}

pub(crate) async fn respond(stream: &mut TcpStream, status: &str, html: Option<String>) {
    let body = html.unwrap_or_default();
    let head = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(head.as_bytes()).await;
    let _ = stream.write_all(body.as_bytes()).await;
    let _ = stream.shutdown().await;
}

/// 브라우저가 코드를 들고 돌아오기를 기다려요. state가 맞는 `/callback` 한 번만 답해요.
/// 다른 요청(파비콘, 다른 프로그램의 추측)은 404로 돌려보내고 계속 기다려요.
async fn wait_for_code(listener: TcpListener, state: String, mut cancel: oneshot::Receiver<()>, timeout: Duration) -> Callback {
    let deadline = tokio::time::sleep(timeout);
    tokio::pin!(deadline);
    loop {
        let accepted = tokio::select! {
            _ = &mut deadline => return Callback::Failed("timeout"),
            _ = &mut cancel => return Callback::Failed("cancelled"),
            a = listener.accept() => a,
        };
        let Ok((mut stream, _)) = accepted else { continue };
        let Some(head) = read_head(&mut stream).await else { continue };
        let Some(q) = parse_request_line(&head) else {
            respond(&mut stream, "404 Not Found", None).await;
            continue;
        };
        let returned = q.get("state").map(String::as_str).unwrap_or("");
        if !same_text(returned, &state) {
            respond(&mut stream, "404 Not Found", None).await;
            continue;
        }
        let code = q.get("code").cloned().filter(|c| !c.is_empty() && c.len() < 4096);
        let granted = q.get("scope").map_or(true, |s| s.split(' ').any(|x| x == DRIVE_SCOPE));
        let outcome = match (code, granted) {
            (Some(code), true) => Callback::Code { code, picked: picked_file_ids(q.get("picked_file_ids").map(String::as_str)) },
            (Some(_), false) => Callback::Failed("scope"),
            // 선택 창을 닫거나 거절하면 error=access_denied 로 돌아와요.
            (None, _) => Callback::Failed("cancelled"),
        };
        let html = if matches!(outcome, Callback::Code { .. }) {
            page("5CIENCE 자료실에 연결했어요", "이 창을 닫고 5CIENCE 앱으로 돌아가 주세요.")
        } else {
            page("연결하지 않았어요", "이 창을 닫고 5CIENCE 앱으로 돌아가 주세요. 필요하면 다시 시도할 수 있어요.")
        };
        respond(&mut stream, "200 OK", Some(html)).await;
        return outcome;
    }
}

// ---------- Google 응답 ----------

#[derive(Deserialize)]
struct TokenAnswer {
    access_token: Option<String>,
    refresh_token: Option<String>,
    expires_in: Option<u64>,
    scope: Option<String>,
    error: Option<String>,
}

#[derive(Deserialize)]
struct FileMeta {
    id: Option<String>,
    name: Option<String>,
    #[serde(rename = "mimeType")]
    mime_type: Option<String>,
    size: Option<String>,
    #[serde(rename = "webViewLink")]
    web_view_link: Option<String>,
    trashed: Option<bool>,
    #[serde(default)]
    parents: Vec<String>,
    capabilities: Option<Caps>,
}

#[derive(Deserialize)]
struct Caps {
    #[serde(rename = "canShare")]
    can_share: Option<bool>,
}

pub(crate) fn expiry(seconds: Option<u64>) -> Instant {
    // 마지막 1분은 쓰지 않아요.
    Instant::now() + Duration::from_secs(seconds.unwrap_or(0).saturating_sub(60))
}

fn drive_link(meta_link: Option<&str>, id: &str) -> String {
    match meta_link {
        Some(l) if l.starts_with("https://drive.google.com/") || l.starts_with("https://docs.google.com/") => l.to_string(),
        _ => format!("https://drive.google.com/file/d/{id}/view"),
    }
}

impl Drive {
    pub fn new(client: Option<GoogleClient>, ep: Endpoints, vault: Box<dyn Vault>) -> Self {
        Self::with_browser(client, ep, vault, Box::new(|u: &str| webbrowser::open(u).is_ok()))
    }

    pub fn with_browser(client: Option<GoogleClient>, ep: Endpoints, vault: Box<dyn Vault>, open_browser: Box<dyn Fn(&str) -> bool + Send + Sync>) -> Self {
        let http = reqwest::Client::builder()
            .timeout(REQUEST_TIMEOUT)
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .expect("http client");
        Self {
            client,
            ep,
            http,
            vault,
            open_browser,
            sessions: Mutex::new(HashMap::new()),
            pending: StdMutex::new(None),
            sign_in_timeout: SIGN_IN_TIMEOUT,
        }
    }

    #[cfg(test)]
    fn set_timeout(&mut self, t: Duration) {
        self.sign_in_timeout = t;
    }

    fn client(&self) -> R<&GoogleClient> {
        self.client.as_ref().ok_or_else(|| {
            DriveError::new("unavailable", "이 설치 파일에는 Google Drive 연결 정보가 없어요. Google 클라이언트를 넣어 다시 빌드해야 해요.")
        })
    }

    /// 운영실 로그인 토큰으로 사용자를 확인하고, 자료실 선생님 권한(is_materials_teacher)을 확인해요.
    /// 돌려주는 값은 Supabase user id 예요.
    pub async fn verify_teacher(&self, jwt: &str) -> R<String> {
        if !valid_jwt(jwt) {
            return Err(DriveError::new("auth", "운영실에 다시 로그인해 주세요."));
        }
        let user = self
            .http
            .get(format!("{}/auth/v1/user", self.ep.supabase_url))
            .header("apikey", &self.ep.supabase_key)
            .bearer_auth(jwt)
            .send()
            .await
            .map_err(|_| DriveError::network())?;
        if !user.status().is_success() {
            return Err(DriveError::new("auth", "운영실 로그인이 만료됐어요. 다시 로그인해 주세요."));
        }
        let uid = user
            .json::<serde_json::Value>()
            .await
            .ok()
            .and_then(|v| v.get("id").and_then(|x| x.as_str()).map(str::to_string))
            .filter(|id| id.len() <= 64 && id.bytes().all(|c| c.is_ascii_hexdigit() || c == b'-'))
            .ok_or_else(DriveError::network)?;
        let rpc = self
            .http
            .post(format!("{}/rest/v1/rpc/is_materials_teacher", self.ep.supabase_url))
            .header("apikey", &self.ep.supabase_key)
            .bearer_auth(jwt)
            .json(&serde_json::json!({}))
            .send()
            .await
            .map_err(|_| DriveError::network())?;
        let ok = rpc.status().is_success() && rpc.json::<serde_json::Value>().await.ok() == Some(serde_json::Value::Bool(true));
        if !ok {
            return Err(DriveError::new("forbidden", "자료실 선생님 계정만 Google Drive를 연결하고 공유할 수 있어요."));
        }
        Ok(uid)
    }

    async fn ensure_loaded(&self, uid: &str) {
        let mut s = self.sessions.lock().await;
        let sess = s.entry(uid.to_string()).or_default();
        if !sess.loaded {
            sess.loaded = true;
            if sess.refresh.is_none() {
                if let Some(t) = self.vault.load(uid) {
                    sess.refresh = Some(t);
                    sess.persisted = true;
                }
            }
        }
    }

    fn token_form<'a>(&'a self, client: &'a GoogleClient, mut pairs: Vec<(&'a str, String)>) -> Vec<(&'a str, String)> {
        pairs.push(("client_id", client.id.clone()));
        if let Some(sec) = &client.secret {
            pairs.push(("client_secret", sec.clone()));
        }
        pairs
    }

    /// 쓸 수 있는 접근 토큰. 거의 끝났으면 갱신 토큰으로 새로 받아요. 이 함수 밖으로는 나가지 않아요.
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
            return Err(DriveError::new("disconnected", "Google Drive가 연결돼 있지 않아요. 마이페이지에서 연결해 주세요."));
        };
        let form = self.token_form(&client, vec![("grant_type", "refresh_token".into()), ("refresh_token", refresh)]);
        let resp = self.http.post(&self.ep.token).form(&form).send().await.map_err(|_| DriveError::network())?;
        let status = resp.status();
        let body: TokenAnswer = resp.json().await.map_err(|_| DriveError::network())?;
        if status.as_u16() == 400 || status.as_u16() == 401 {
            if body.error.as_deref() == Some("invalid_grant") {
                self.forget(uid, true).await;
                return Err(DriveError::new("expired", "Google이 연결을 끝냈어요(비밀번호 변경, 권한 해제 또는 7일 만료). 다시 연결해 주세요."));
            }
            return Err(DriveError::network());
        }
        if let Some(sc) = &body.scope {
            // 예전(drive.file) 연결은 목록을 못 읽어요. 지우고 다시 연결하게 해요.
            if !sc.split(' ').any(|x| x == DRIVE_SCOPE) {
                self.forget(uid, true).await;
                return Err(DriveError::new("reconnect", "Drive 권한이 바뀌었어요. 마이페이지에서 Google Drive를 다시 연결해 주세요."));
            }
        }
        let Some(tok) = body.access_token.filter(|t| !t.is_empty()) else { return Err(DriveError::network()) };
        let mut s = self.sessions.lock().await;
        if let Some(sess) = s.get_mut(uid) {
            sess.access = Some((tok.clone(), expiry(body.expires_in)));
        }
        Ok(tok)
    }

    async fn forget(&self, uid: &str, expired: bool) {
        self.vault.clear(uid);
        let mut s = self.sessions.lock().await;
        let sess = s.entry(uid.to_string()).or_default();
        *sess = Session { loaded: true, expired, ..Default::default() };
    }

    async fn fetch_email(&self, uid: &str) {
        let Ok(tok) = self.access_token(uid).await else { return };
        let r = self
            .http
            .get(format!("{}/about", self.ep.drive))
            .query(&[("fields", "user(emailAddress)")])
            .bearer_auth(tok)
            .send()
            .await;
        let email = match r {
            Ok(r) if r.status().is_success() => r
                .json::<serde_json::Value>()
                .await
                .ok()
                .and_then(|v| v.pointer("/user/emailAddress").and_then(|x| x.as_str()).map(str::to_string)),
            _ => None,
        };
        if let Some(e) = email.filter(|e| valid_email(e)) {
            if let Some(sess) = self.sessions.lock().await.get_mut(uid) {
                sess.email = Some(e);
            }
        }
    }

    pub async fn status(&self, jwt: &str) -> R<DriveStatus> {
        if self.client.is_none() {
            return Ok(DriveStatus { available: false, connected: false, persisted: false, email: None, expired: false });
        }
        let uid = self.verify_teacher(jwt).await?;
        self.ensure_loaded(&uid).await;
        let need_email = {
            let s = self.sessions.lock().await;
            s.get(&uid).map_or(false, |x| x.refresh.is_some() && x.email.is_none())
        };
        if need_email {
            self.fetch_email(&uid).await;
        }
        let s = self.sessions.lock().await;
        let sess = s.get(&uid);
        Ok(DriveStatus {
            available: true,
            connected: sess.map_or(false, |x| x.refresh.is_some()),
            persisted: sess.map_or(false, |x| x.persisted),
            email: sess.and_then(|x| x.email.clone()),
            expired: sess.map_or(false, |x| x.expired),
        })
    }

    /// 기다리던 로그인 창을 그만 기다려요.
    pub fn cancel(&self) {
        if let Some(tx) = self.pending.lock().unwrap().take() {
            let _ = tx.send(());
        }
    }

    /// 마이페이지의 'Google Drive 연결': 시스템 브라우저에서 로그인·동의. 새 갱신 토큰을 보관해요.
    pub async fn connect(&self, jwt: &str) -> R<DriveStatus> {
        self.sign_in(jwt, false).await?;
        self.status(jwt).await
    }

    /// 앱 안 탐색 창의 목록. 토큰은 Rust 안에서만 쓰고, 화면에는 이름·종류·크기만 줘요.
    pub async fn list(&self, jwt: &str, req: ListRequest) -> R<ListResult> {
        self.client()?;
        let uid = self.verify_teacher(jwt).await?;
        let tok = self.access_token(&uid).await?;
        let base = "trashed = false";
        let q = match (&req.query, req.place.as_str()) {
            (Some(text), _) if !text.trim().is_empty() => {
                let t: String = text.trim().chars().take(100).collect::<String>().replace('\\', "\\\\").replace('\'', "\\'");
                format!("name contains '{t}' and {base}")
            }
            (_, "shared") if req.folder.is_none() => format!("sharedWithMe = true and {base}"),
            (_, "recent") if req.folder.is_none() => format!("mimeType != 'application/vnd.google-apps.folder' and {base}"),
            _ => {
                let folder = req.folder.clone().unwrap_or_else(|| "root".into());
                if folder != "root" && !valid_file_id(&folder) {
                    return Err(DriveError::new("input", "폴더를 다시 골라 주세요."));
                }
                format!("'{folder}' in parents and {base}")
            }
        };
        let order = if req.place == "recent" && req.folder.is_none() && req.query.as_deref().map_or(true, |x| x.trim().is_empty()) { "modifiedTime desc" } else { "folder,name" };
        let mut query: Vec<(&str, String)> = vec![
            ("q", q),
            ("orderBy", order.into()),
            ("pageSize", "100".into()),
            ("fields", "nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink)".into()),
            ("supportsAllDrives", "true".into()),
            ("includeItemsFromAllDrives", "true".into()),
        ];
        if let Some(pt) = req.page_token.as_deref().filter(|p| !p.is_empty() && p.len() < 2048) {
            query.push(("pageToken", pt.to_string()));
        }
        let r = self.http.get(format!("{}/files", self.ep.drive)).query(&query).bearer_auth(&tok).send().await.map_err(|_| DriveError::network())?;
        if !r.status().is_success() {
            return Err(DriveError::new("drive", "Drive 목록을 읽지 못했어요. 잠시 뒤 다시 시도해 주세요."));
        }
        let v: serde_json::Value = r.json().await.map_err(|_| DriveError::network())?;
        let items = v
            .get("files")
            .and_then(|f| f.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|f| {
                        let id = f.get("id")?.as_str()?.to_string();
                        if !valid_file_id(&id) {
                            return None;
                        }
                        let mime = f.get("mimeType").and_then(|x| x.as_str()).unwrap_or("").to_string();
                        if mime == "application/vnd.google-apps.shortcut" {
                            return None;
                        }
                        Some(DriveItem {
                            folder: mime == "application/vnd.google-apps.folder",
                            name: f.get("name").and_then(|x| x.as_str()).unwrap_or("이름 없음").to_string(),
                            size: f.get("size").and_then(|x| x.as_str()).and_then(|x| x.parse().ok()),
                            modified: f.get("modifiedTime").and_then(|x| x.as_str()).map(str::to_string),
                            mime_type: mime,
                            id,
                        })
                    })
                    .collect()
            })
            .unwrap_or_default();
        let next = v.get("nextPageToken").and_then(|x| x.as_str()).map(str::to_string);
        Ok(ListResult { items, next })
    }

    /// 탐색 창에서 고른 파일: 모양을 확인하고, 공유할 수 있는 '고른 파일'로 기억한 뒤 정보를 읽어요.
    pub async fn choose(&self, jwt: &str, raw: Vec<String>) -> R<PickResult> {
        self.client()?;
        let uid = self.verify_teacher(jwt).await?;
        let ids = picked_file_ids(Some(&raw.join(",")));
        if ids.is_empty() {
            return Err(DriveError::new("cancelled", "고른 파일이 없어요."));
        }
        self.ensure_loaded(&uid).await;
        if let Some(sess) = self.sessions.lock().await.get_mut(&uid) {
            sess.picked.extend(ids.iter().cloned());
        }
        self.describe(&uid, ids).await
    }

    async fn sign_in(&self, jwt: &str, onepick: bool) -> R<(String, Vec<String>)> {
        let client = self.client()?.clone();
        let uid = self.verify_teacher(jwt).await?;
        self.ensure_loaded(&uid).await;
        let hint = self.sessions.lock().await.get(&uid).and_then(|x| x.email.clone());

        let (verifier, challenge) = pkce_pair();
        let state = random_b64(24);
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.map_err(|_| DriveError::new("network", "이 PC에서 로그인 응답을 받을 준비를 하지 못했어요."))?;
        let port = listener.local_addr().map_err(|_| DriveError::network())?.port();
        let (tx, rx) = oneshot::channel();
        // 앞서 기다리던 로그인은 이것으로 바꿔요.
        if let Some(old) = self.pending.lock().unwrap().replace(tx) {
            let _ = old.send(());
        }
        let url = auth_url(&self.ep, &client.id, port, &challenge, &state, hint.as_deref(), onepick);
        if !(self.open_browser)(&url) {
            self.pending.lock().unwrap().take();
            return Err(DriveError::new("browser", "기본 브라우저를 열지 못했어요."));
        }
        let cb = wait_for_code(listener, state, rx, self.sign_in_timeout).await;
        let (code, picked) = match cb {
            Callback::Code { code, picked } => (code, picked),
            Callback::Failed("timeout") => return Err(DriveError::new("timeout", "10분 안에 Google 로그인이 끝나지 않았어요. 다시 시도해 주세요.")),
            Callback::Failed("scope") => return Err(DriveError::new("scope", "Google 동의 화면에서 Drive 파일 권한을 허용해 주세요.")),
            Callback::Failed(_) => return Err(DriveError::new("cancelled", if onepick { "Google 파일 선택을 취소했어요." } else { "Google 연결을 취소했어요." })),
        };

        let form = self.token_form(
            &client,
            vec![
                ("grant_type", "authorization_code".into()),
                ("code", code),
                ("code_verifier", verifier),
                ("redirect_uri", redirect_uri(port)),
            ],
        );
        let resp = self.http.post(&self.ep.token).form(&form).send().await.map_err(|_| DriveError::network())?;
        if matches!(resp.status().as_u16(), 400 | 401) {
            return Err(DriveError::new("denied", "Google이 로그인을 받아 주지 않았어요. 다시 시도해 주세요."));
        }
        if !resp.status().is_success() {
            return Err(DriveError::network());
        }
        let body: TokenAnswer = resp.json().await.map_err(|_| DriveError::network())?;
        if let Some(sc) = &body.scope {
            if !sc.split(' ').any(|x| x == DRIVE_SCOPE) {
                return Err(DriveError::new("scope", "Google 동의 화면에서 Drive 파일 권한을 허용해 주세요."));
            }
        }
        let Some(access) = body.access_token.filter(|t| !t.is_empty()) else { return Err(DriveError::network()) };
        {
            let mut s = self.sessions.lock().await;
            let sess = s.entry(uid.clone()).or_default();
            if let Some(rt) = body.refresh_token.filter(|t| !t.is_empty()) {
                sess.persisted = self.vault.save(&uid, &rt);
                if !sess.persisted {
                    self.vault.clear(&uid);
                }
                sess.refresh = Some(rt);
            }
            sess.access = Some((access, expiry(body.expires_in)));
            sess.expired = false;
            sess.picked.extend(picked.iter().cloned());
        }
        if hint.is_none() {
            self.fetch_email(&uid).await;
        }
        Ok((uid, picked))
    }

    async fn describe(&self, uid: &str, picked: Vec<String>) -> R<PickResult> {
        let tok = self.access_token(uid).await?;
        let mut files = Vec::new();
        let mut skipped = Vec::new();
        for id in picked {
            let r = self
                .http
                .get(format!("{}/files/{}", self.ep.drive, id))
                .query(&[("fields", "id,name,mimeType,size,webViewLink,trashed,capabilities(canShare)"), ("supportsAllDrives", "true")])
                .bearer_auth(&tok)
                .send()
                .await;
            let meta = match r {
                Ok(r) if r.status().is_success() => r.json::<FileMeta>().await.ok(),
                _ => None,
            };
            let Some(m) = meta else {
                skipped.push(format!("{id}: 파일 정보를 읽지 못했어요"));
                continue;
            };
            let name = m.name.unwrap_or_else(|| "이름 없음".into());
            let mime = m.mime_type.unwrap_or_default();
            if m.id.as_deref() != Some(id.as_str()) {
                skipped.push(format!("{name}: 고른 파일과 응답이 달라요"));
            } else if m.trashed == Some(true) {
                skipped.push(format!("{name}: 휴지통에 있는 파일이에요"));
            } else if mime == "application/vnd.google-apps.folder" || mime == "application/vnd.google-apps.shortcut" {
                skipped.push(format!("{name}: 폴더·바로가기는 등록하지 않아요"));
            } else {
                files.push(PickedFile {
                    url: drive_link(m.web_view_link.as_deref(), &id),
                    id,
                    name,
                    mime_type: mime,
                    size: m.size.and_then(|s| s.parse().ok()),
                    can_share: m.capabilities.and_then(|c| c.can_share).unwrap_or(false),
                });
            }
        }
        Ok(PickResult { files, skipped })
    }

    /// 고른 파일을 '링크가 있는 모든 사용자 · 보기'로 공유해요(항상 이 방식). 이번 실행에서 고른 파일만 받아요.
    pub async fn share(&self, jwt: &str, file_ids: Vec<String>) -> R<Vec<ShareOutcome>> {
        self.client()?;
        let uid = self.verify_teacher(jwt).await?;
        if file_ids.is_empty() || file_ids.len() > MAX_PICKED {
            return Err(DriveError::new("input", "공유할 파일을 다시 골라 주세요."));
        }
        {
            let s = self.sessions.lock().await;
            let picked = s.get(&uid).map(|x| &x.picked);
            if !file_ids.iter().all(|id| valid_file_id(id) && picked.map_or(false, |p| p.contains(id))) {
                return Err(DriveError::new("input", "Google 선택 창에서 고른 파일만 공유할 수 있어요."));
            }
        }
        let tok = self.access_token(&uid).await?;
        let mut out = Vec::new();
        for id in file_ids {
            let r = self
                .http
                .post(format!("{}/files/{}/permissions", self.ep.drive, id))
                .query(&[("supportsAllDrives", "true")])
                .bearer_auth(&tok)
                .json(&serde_json::json!({"role":"reader","type":"anyone"}))
                .send()
                .await;
            let fail = match r {
                Ok(r) if r.status().is_success() => None,
                Ok(r) => Some(
                    r.json::<serde_json::Value>()
                        .await
                        .ok()
                        .and_then(|v| v.pointer("/error/message").and_then(|m| m.as_str()).map(|m| m.chars().take(200).collect::<String>()))
                        .unwrap_or_else(|| "Google이 공유를 거절했어요".into()),
                ),
                Err(_) => Some("Google에 연결하지 못했어요".into()),
            };
            out.push(ShareOutcome { id, ok: fail.is_none(), message: fail });
        }
        Ok(out)
    }

    /// 파일 대화 상자를 열기 전에 확인해요: Google 클라이언트가 있고 자료실 선생님인지.
    pub async fn ready(&self, jwt: &str) -> R<()> {
        self.client()?;
        self.verify_teacher(jwt).await.map(|_| ())
    }

    /// 내 Drive에서 폴더 경로(예: 5CIENCE 자료/숙제/화학)를 찾고, 없는 폴더는 만들어요. 마지막 폴더 id를 돌려줘요.
    async fn ensure_folder(&self, tok: &str, path: &[String]) -> R<String> {
        let mut parent = "root".to_string();
        for name in path {
            let q = format!(
                "name = '{}' and mimeType = '{FOLDER_MIME}' and '{}' in parents and trashed = false",
                name.replace('\\', "\\\\").replace('\'', "\\'"),
                parent
            );
            let found = self
                .http
                .get(format!("{}/files", self.ep.drive))
                .query(&[("q", q.as_str()), ("fields", "files(id,name,mimeType)"), ("pageSize", "10"), ("spaces", "drive")])
                .bearer_auth(tok)
                .send()
                .await
                .map_err(|_| DriveError::network())?;
            if !found.status().is_success() {
                return Err(DriveError::new("drive", "Drive 폴더를 찾지 못했어요."));
            }
            let list: serde_json::Value = found.json().await.map_err(|_| DriveError::network())?;
            let hit = list["files"].as_array().and_then(|a| {
                a.iter()
                    .find(|f| f["mimeType"] == FOLDER_MIME && f["name"].as_str() == Some(name.as_str()))
                    .and_then(|f| f["id"].as_str())
                    .map(String::from)
            });
            parent = match hit.filter(|id| valid_file_id(id)) {
                Some(id) => id,
                None => {
                    let made = self
                        .http
                        .post(format!("{}/files", self.ep.drive))
                        .query(&[("fields", "id"), ("supportsAllDrives", "true")])
                        .bearer_auth(tok)
                        .json(&serde_json::json!({"name": name, "mimeType": FOLDER_MIME, "parents": [parent]}))
                        .send()
                        .await
                        .map_err(|_| DriveError::network())?;
                    if !made.status().is_success() {
                        return Err(DriveError::new("drive", format!("Drive에 '{name}' 폴더를 만들지 못했어요.")));
                    }
                    let v: serde_json::Value = made.json().await.map_err(|_| DriveError::network())?;
                    v["id"].as_str().filter(|id| valid_file_id(id)).map(String::from).ok_or_else(|| DriveError::new("drive", "Drive 폴더를 만들지 못했어요."))?
                }
            };
        }
        Ok(parent)
    }

    /// PC에서 고른 파일을 내 Drive '5CIENCE 자료/정리 전' 폴더에 올리고, 고른 파일처럼 등록 목록에 넣어요.
    /// 등록할 때 organize로 종류·과목 폴더로 옮겨요.
    pub async fn upload(&self, jwt: &str, paths: Vec<std::path::PathBuf>) -> R<PickResult> {
        self.client()?;
        let uid = self.verify_teacher(jwt).await?;
        if paths.is_empty() {
            return Err(DriveError::new("cancelled", "고른 파일이 없어요."));
        }
        if paths.len() > MAX_PICKED {
            return Err(DriveError::new("input", format!("한 번에 {MAX_PICKED}개까지 올릴 수 있어요.")));
        }
        let tok = self.access_token(&uid).await?;
        let folder = self.ensure_folder(&tok, &[UPLOAD_ROOT.to_string(), UPLOAD_STAGING.to_string()]).await?;
        let mut ids = Vec::new();
        let mut skipped = Vec::new();
        for p in paths {
            let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "이름 없음".into());
            let size = match tokio::fs::metadata(&p).await {
                Ok(m) if m.is_dir() => {
                    skipped.push(format!("{name}: 폴더는 올리지 않아요. 폴더 안 파일을 골라 주세요"));
                    continue;
                }
                Ok(m) if m.is_file() => m.len(),
                _ => {
                    skipped.push(format!("{name}: 파일을 읽지 못했어요"));
                    continue;
                }
            };
            if size > MAX_UPLOAD {
                skipped.push(format!("{name}: {}MB보다 큰 파일은 Drive에 직접 올린 뒤 'Drive에서 고르기'로 등록해 주세요", MAX_UPLOAD / 1048576));
                continue;
            }
            let Ok(bytes) = tokio::fs::read(&p).await else {
                skipped.push(format!("{name}: 파일을 읽지 못했어요"));
                continue;
            };
            let mime = guess_mime(&name);
            let boundary = format!("5cience{}", random_b64(18).replace(['-', '_'], "x"));
            let meta = serde_json::json!({"name": name, "parents": [folder]}).to_string();
            let mut body = Vec::with_capacity(bytes.len() + meta.len() + 256);
            body.extend_from_slice(format!("--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{meta}\r\n--{boundary}\r\nContent-Type: {mime}\r\n\r\n").as_bytes());
            body.extend_from_slice(&bytes);
            body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
            drop(bytes);
            let r = self
                .http
                .post(format!("{}/files", self.ep.upload))
                .query(&[("uploadType", "multipart"), ("fields", "id"), ("supportsAllDrives", "true")])
                .bearer_auth(&tok)
                .header("Content-Type", format!("multipart/related; boundary={boundary}"))
                .body(body)
                .timeout(Duration::from_secs(30 * 60))
                .send()
                .await;
            let id = match r {
                Ok(r) if r.status().is_success() => r.json::<serde_json::Value>().await.ok().and_then(|v| v["id"].as_str().map(String::from)),
                _ => None,
            };
            match id.filter(|id| valid_file_id(id)) {
                Some(id) => ids.push(id),
                None => skipped.push(format!("{name}: Drive에 올리지 못했어요")),
            }
        }
        if let Some(sess) = self.sessions.lock().await.get_mut(&uid) {
            sess.picked.extend(ids.iter().cloned());
            sess.uploaded.extend(ids.iter().cloned());
        }
        let mut res = if ids.is_empty() { PickResult { files: vec![], skipped: vec![] } } else { self.describe(&uid, ids).await? };
        res.skipped.extend(skipped);
        Ok(res)
    }

    /// 앱이 올린 파일을 '5CIENCE 자료/…' 폴더로 옮겨요(등록할 때 종류·과목에 맞춰). 다른 파일은 건드리지 않아요.
    pub async fn organize(&self, jwt: &str, file_ids: Vec<String>, path: Vec<String>) -> R<usize> {
        self.client()?;
        let uid = self.verify_teacher(jwt).await?;
        let path: Vec<String> = path
            .iter()
            .map(|x| x.trim().chars().filter(|c| !c.is_control() && *c != '/').take(80).collect::<String>())
            .filter(|x| !x.is_empty())
            .take(4)
            .collect();
        let ids: Vec<String> = {
            let s = self.sessions.lock().await;
            let up = s.get(&uid).map(|x| &x.uploaded);
            file_ids.into_iter().filter(|id| valid_file_id(id) && up.map_or(false, |u| u.contains(id))).collect()
        };
        if ids.is_empty() || path.is_empty() {
            return Ok(0);
        }
        let tok = self.access_token(&uid).await?;
        let mut full = vec![UPLOAD_ROOT.to_string()];
        full.extend(path);
        let folder = self.ensure_folder(&tok, &full).await?;
        let mut moved = 0;
        for id in ids {
            let meta = self
                .http
                .get(format!("{}/files/{}", self.ep.drive, id))
                .query(&[("fields", "id,parents"), ("supportsAllDrives", "true")])
                .bearer_auth(&tok)
                .send()
                .await;
            let parents = match meta {
                Ok(r) if r.status().is_success() => r.json::<FileMeta>().await.map(|m| m.parents).unwrap_or_default(),
                _ => continue,
            };
            if parents.iter().any(|p| p == &folder) {
                moved += 1;
                continue;
            }
            let remove = parents.join(",");
            let r = self
                .http
                .patch(format!("{}/files/{}", self.ep.drive, id))
                .query(&[("addParents", folder.as_str()), ("removeParents", remove.as_str()), ("fields", "id"), ("supportsAllDrives", "true")])
                .bearer_auth(&tok)
                .json(&serde_json::json!({}))
                .send()
                .await;
            if matches!(r, Ok(ref r) if r.status().is_success()) {
                moved += 1;
            }
        }
        Ok(moved)
    }

    /// 등록한 시험지·답지 파일을 내려받아 글자만 꺼내요(정답 자동 입력용). 파일은 디스크에 남기지 않아요.
    pub async fn file_text(&self, jwt: &str, file_id: &str) -> R<FileText> {
        self.client()?;
        let uid = self.verify_teacher(jwt).await?;
        if !valid_file_id(file_id) {
            return Err(DriveError::new("input", "Drive 파일 주소가 올바르지 않아요."));
        }
        let tok = self.access_token(&uid).await?;
        let r = self
            .http
            .get(format!("{}/files/{}", self.ep.drive, file_id))
            .query(&[("fields", "id,name,mimeType,size,trashed"), ("supportsAllDrives", "true")])
            .bearer_auth(&tok)
            .send()
            .await
            .map_err(|_| DriveError::network())?;
        if !r.status().is_success() {
            return Err(DriveError::new("notfound", "Drive에서 파일을 찾지 못했어요. 지워졌거나 이 Google 계정에 권한이 없어요."));
        }
        let m: FileMeta = r.json().await.map_err(|_| DriveError::network())?;
        let name = m.name.unwrap_or_default();
        let mime = m.mime_type.unwrap_or_default();
        if m.size.and_then(|s| s.parse::<u64>().ok()).unwrap_or(0) > MAX_TEXT_FILE {
            return Err(DriveError::new("toolarge", "파일이 너무 커요(60MB 넘음). 답지만 따로 올려 주세요."));
        }
        let req = if mime.starts_with("application/vnd.google-apps.") {
            if mime != "application/vnd.google-apps.document" {
                return Err(DriveError::new("type", "Google 문서·PDF·한글 파일만 정답을 찾을 수 있어요."));
            }
            self.http.get(format!("{}/files/{}/export", self.ep.drive, file_id)).query(&[("mimeType", "text/plain")])
        } else {
            self.http.get(format!("{}/files/{}", self.ep.drive, file_id)).query(&[("alt", "media"), ("supportsAllDrives", "true")])
        };
        let resp = req.bearer_auth(&tok).timeout(Duration::from_secs(120)).send().await.map_err(|_| DriveError::network())?;
        if !resp.status().is_success() {
            return Err(DriveError::new("download", "Drive에서 파일을 내려받지 못했어요."));
        }
        let bytes = resp.bytes().await.map_err(|_| DriveError::network())?;
        if bytes.len() as u64 > MAX_TEXT_FILE {
            return Err(DriveError::new("toolarge", "파일이 너무 커요(60MB 넘음). 답지만 따로 올려 주세요."));
        }
        let export_mime = if mime.starts_with("application/vnd.google-apps.") { "text/plain".to_string() } else { mime.clone() };
        let n = name.clone();
        let text = tokio::task::spawn_blocking(move || crate::extract::text_from_bytes(&bytes, &export_mime, &n))
            .await
            .map_err(|_| DriveError::new("read", "파일을 읽지 못했어요."))?
            .map_err(|e| DriveError::new("read", e))?;
        Ok(FileText { name, mime_type: mime, text })
    }

    /// 문제은행: 시험지·해설 PDF(또는 그림)를 그대로 내려받아 화면이 쪽 그림으로 그려요.
    /// Google 문서는 PDF로 바꿔 받아요. 한글(HWP)은 화면에서 그릴 수 없어 막아요.
    pub async fn file_bytes(&self, jwt: &str, file_id: &str) -> R<FileBytes> {
        self.client()?;
        let uid = self.verify_teacher(jwt).await?;
        if !valid_file_id(file_id) {
            return Err(DriveError::new("input", "Drive 파일 주소가 올바르지 않아요."));
        }
        let tok = self.access_token(&uid).await?;
        let r = self
            .http
            .get(format!("{}/files/{}", self.ep.drive, file_id))
            .query(&[("fields", "id,name,mimeType,size,trashed"), ("supportsAllDrives", "true")])
            .bearer_auth(&tok)
            .send()
            .await
            .map_err(|_| DriveError::network())?;
        if !r.status().is_success() {
            return Err(DriveError::new("notfound", "Drive에서 파일을 찾지 못했어요. 지워졌거나 이 Google 계정에 권한이 없어요."));
        }
        let m: FileMeta = r.json().await.map_err(|_| DriveError::network())?;
        let name = m.name.unwrap_or_default();
        let mime = m.mime_type.unwrap_or_default();
        if m.size.and_then(|s| s.parse::<u64>().ok()).unwrap_or(0) > MAX_TEXT_FILE {
            return Err(DriveError::new("toolarge", "파일이 너무 커요(60MB 넘음)."));
        }
        let gdoc = mime.starts_with("application/vnd.google-apps.");
        if !(gdoc || mime == "application/pdf" || mime.starts_with("image/")) {
            return Err(DriveError::new("type", "PDF·그림 파일만 자를 수 있어요. 한글 파일은 한글에서 PDF로 저장해 올려 주세요."));
        }
        let req = if gdoc {
            self.http.get(format!("{}/files/{}/export", self.ep.drive, file_id)).query(&[("mimeType", "application/pdf")])
        } else {
            self.http.get(format!("{}/files/{}", self.ep.drive, file_id)).query(&[("alt", "media"), ("supportsAllDrives", "true")])
        };
        let resp = req.bearer_auth(&tok).timeout(Duration::from_secs(120)).send().await.map_err(|_| DriveError::network())?;
        if !resp.status().is_success() {
            return Err(DriveError::new("download", "Drive에서 파일을 내려받지 못했어요."));
        }
        let bytes = resp.bytes().await.map_err(|_| DriveError::network())?;
        if bytes.len() as u64 > MAX_TEXT_FILE {
            return Err(DriveError::new("toolarge", "파일이 너무 커요(60MB 넘음)."));
        }
        let out_mime = if gdoc { "application/pdf".to_string() } else { mime };
        Ok(FileBytes { name, mime_type: out_mime, data: base64::engine::general_purpose::STANDARD.encode(&bytes) })
    }

    /// 문제은행: 파일 하나를 내 Drive 폴더 경로(예: 5CIENCE 문제은행/사설/화학)에 올리거나(file_id 없음), 같은 파일을 새 내용으로 바꿔요.
    /// 돌려주는 값은 Drive 파일 id. 이름·경로가 바뀌면 옮기고 이름도 바꿔요.
    #[allow(dead_code)] // 문제은행 프로그램(bank/)에서 써요
    pub async fn put_bytes(&self, jwt: &str, path: Vec<String>, name: &str, mime: &str, data_b64: &str, file_id: Option<String>) -> R<String> {
        self.client()?;
        let uid = self.verify_teacher(jwt).await?;
        if path.is_empty() || path.len() > 6 || path.iter().any(|p| p.trim().is_empty() || p.len() > 100 || p.contains('/')) {
            return Err(DriveError::new("input", "Drive 폴더 경로가 올바르지 않아요."));
        }
        if name.trim().is_empty() || name.len() > 200 || name.contains('/') {
            return Err(DriveError::new("input", "파일 이름이 올바르지 않아요."));
        }
        let bytes = base64::engine::general_purpose::STANDARD.decode(data_b64.as_bytes()).map_err(|_| DriveError::new("input", "파일 내용을 읽지 못했어요."))?;
        if bytes.len() as u64 > MAX_TEXT_FILE {
            return Err(DriveError::new("toolarge", "파일이 너무 커요(60MB 넘음)."));
        }
        let tok = self.access_token(&uid).await?;
        let folder = self.ensure_folder(&tok, &path).await?;
        let boundary = format!("5cience{}", random_b64(18).replace(['-', '_'], "x"));
        let existing = file_id.filter(|id| valid_file_id(id));
        let meta = if existing.is_some() { serde_json::json!({"name": name}) } else { serde_json::json!({"name": name, "parents": [folder]}) }.to_string();
        let mut body = Vec::with_capacity(bytes.len() + meta.len() + 256);
        body.extend_from_slice(format!("--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{meta}\r\n--{boundary}\r\nContent-Type: {mime}\r\n\r\n").as_bytes());
        body.extend_from_slice(&bytes);
        body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
        let req = match &existing {
            Some(id) => {
                // 지금 부모 폴더를 알아 와서 새 폴더로 옮겨요(구분·과목이 바뀐 경우).
                let cur = self
                    .http
                    .get(format!("{}/files/{}", self.ep.drive, id))
                    .query(&[("fields", "parents,trashed"), ("supportsAllDrives", "true")])
                    .bearer_auth(&tok)
                    .send()
                    .await
                    .map_err(|_| DriveError::network())?;
                if !cur.status().is_success() {
                    // 지워졌으면 새로 만들어요.
                    return Box::pin(self.put_bytes(jwt, path, name, mime, data_b64, None)).await;
                }
                let v: serde_json::Value = cur.json().await.map_err(|_| DriveError::network())?;
                if v["trashed"].as_bool() == Some(true) {
                    return Box::pin(self.put_bytes(jwt, path, name, mime, data_b64, None)).await;
                }
                let old: Vec<String> = v["parents"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default();
                let mut q: Vec<(&str, String)> = vec![("uploadType", "multipart".into()), ("fields", "id".into()), ("supportsAllDrives", "true".into())];
                if !old.iter().any(|p| p == &folder) {
                    q.push(("addParents", folder.clone()));
                    if !old.is_empty() {
                        q.push(("removeParents", old.join(",")));
                    }
                }
                self.http.patch(format!("{}/files/{}", self.ep.upload, id)).query(&q)
            }
            None => self.http.post(format!("{}/files", self.ep.upload)).query(&[("uploadType", "multipart"), ("fields", "id"), ("supportsAllDrives", "true")]),
        };
        let r = req
            .bearer_auth(&tok)
            .header("Content-Type", format!("multipart/related; boundary={boundary}"))
            .body(body)
            .timeout(Duration::from_secs(10 * 60))
            .send()
            .await
            .map_err(|_| DriveError::network())?;
        if !r.status().is_success() {
            return Err(DriveError::new("upload", "Drive에 올리지 못했어요."));
        }
        let v: serde_json::Value = r.json().await.map_err(|_| DriveError::network())?;
        v["id"].as_str().filter(|id| valid_file_id(id)).map(String::from).ok_or_else(|| DriveError::new("upload", "Drive에 올리지 못했어요."))
    }

    /// 문제은행: 이미 올린 파일을 다른 폴더 경로로 옮겨요(내용은 그대로). 파일이 없거나 휴지통이면 false.
    #[allow(dead_code)] // 문제은행 프로그램(bank/)에서 써요
    pub async fn move_file(&self, jwt: &str, path: Vec<String>, file_id: &str) -> R<bool> {
        self.client()?;
        let uid = self.verify_teacher(jwt).await?;
        if path.is_empty() || path.len() > 6 || path.iter().any(|p| p.trim().is_empty() || p.len() > 100 || p.contains('/')) {
            return Err(DriveError::new("input", "Drive 폴더 경로가 올바르지 않아요."));
        }
        if !valid_file_id(file_id) {
            return Err(DriveError::new("input", "파일 id가 올바르지 않아요."));
        }
        let tok = self.access_token(&uid).await?;
        let folder = self.ensure_folder(&tok, &path).await?;
        let cur = self
            .http
            .get(format!("{}/files/{}", self.ep.drive, file_id))
            .query(&[("fields", "parents,trashed"), ("supportsAllDrives", "true")])
            .bearer_auth(&tok)
            .send()
            .await
            .map_err(|_| DriveError::network())?;
        if !cur.status().is_success() {
            return Ok(false);
        }
        let v: serde_json::Value = cur.json().await.map_err(|_| DriveError::network())?;
        if v["trashed"].as_bool() == Some(true) {
            return Ok(false);
        }
        let old: Vec<String> = v["parents"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default();
        if old.iter().any(|p| p == &folder) {
            return Ok(true);
        }
        let mut q: Vec<(&str, String)> = vec![("addParents", folder.clone()), ("fields", "id".into()), ("supportsAllDrives", "true".into())];
        if !old.is_empty() {
            q.push(("removeParents", old.join(",")));
        }
        let r = self
            .http
            .patch(format!("{}/files/{}", self.ep.drive, file_id))
            .query(&q)
            .bearer_auth(&tok)
            .header("Content-Type", "application/json")
            .body("{}")
            .send()
            .await
            .map_err(|_| DriveError::network())?;
        if !r.status().is_success() {
            return Err(DriveError::new("upload", "Drive 파일을 옮기지 못했어요."));
        }
        Ok(true)
    }

    /// 밤 백업 연결: 이 PC에 연결된 Drive(자료실 선생님 계정)를 운영실 서버의 매일 밤 백업에 씁니다.
    /// 갱신 토큰을 운영실 서버(/backup/drive-link, 관리자만)로 한 번 보내요. 서버는 화면이 못 읽는 곳(ops)에만 둬요.
    pub async fn backup_link(&self, jwt: &str) -> R<serde_json::Value> {
        let client = self.client()?.clone();
        let uid = self.verify_teacher(jwt).await?;
        self.access_token(&uid).await?; // 연결·권한 확인 (만료됐으면 여기서 다시 연결하라고 알려요)
        let refresh = {
            let s = self.sessions.lock().await;
            s.get(&uid).and_then(|x| x.refresh.clone())
        };
        let Some(refresh) = refresh else {
            return Err(DriveError::new("disconnected", "Google Drive가 연결돼 있지 않아요. 마이페이지에서 먼저 연결해 주세요."));
        };
        let resp = self
            .http
            .post(format!("{}/backup/drive-link", self.ep.supabase_url))
            .header("apikey", &self.ep.supabase_key)
            .bearer_auth(jwt)
            .timeout(Duration::from_secs(60))
            .json(&serde_json::json!({ "refresh_token": refresh, "client_id": client.id, "client_secret": client.secret }))
            .send()
            .await
            .map_err(|_| DriveError::network())?;
        let ok = resp.status().is_success();
        let v = resp.json::<serde_json::Value>().await.unwrap_or(serde_json::Value::Null);
        if !ok {
            let msg = v.get("error").and_then(|x| x.as_str()).unwrap_or("밤 백업 연결에 실패했어요.").to_string();
            return Err(DriveError::new("backup", msg));
        }
        Ok(v)
    }

    /// 연결 끊기: 이 PC의 갱신 토큰을 지우고 Google에 폐기를 요청해요.
    /// (Google 폐기는 이 앱이 그 계정에서 받은 허락 전체를 끝내요. 이미 준 공유 권한은 그대로예요.)
    pub async fn disconnect(&self, jwt: &str) -> R<()> {
        self.client()?;
        let uid = self.verify_teacher(jwt).await?;
        self.ensure_loaded(&uid).await;
        let token = {
            let s = self.sessions.lock().await;
            s.get(&uid).and_then(|x| x.refresh.clone().or_else(|| x.access.as_ref().map(|a| a.0.clone())))
        };
        self.forget(&uid, false).await;
        if let Some(t) = token {
            let _ = self.http.post(&self.ep.revoke).form(&[("token", t)]).send().await;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests;
