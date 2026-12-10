//! PC에 설치·로그인된 AI 프로그램(Gemini CLI, Codex CLI, Claude Code)을 빈 임시 폴더에서 실행해 답만 받아요.
//! (이음오피스 방식: API 요금 대신 각자 요금제로 로그인된 프로그램을 씀)
//! - 그림은 임시 폴더에 파일로 두고, 프롬프트는 파일(prompt.md)이나 표준 입력으로 넘겨요. 명령 줄에는 영어 고정 문구만 들어가요.
//! - 끝나면 임시 폴더를 지워요. 다른 폴더·파일에는 손대지 않아요(읽기 전용 모드).
//! Gemini API 키(그림 다시 그리기)는 이 PC의 Windows 자격 증명 관리자에만 저장하고 화면에는 돌려주지 않아요.

use base64::Engine;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;
use tokio::io::AsyncWriteExt;

const KEY_SERVICE: &str = "kr.fivecience.bank.gemini-api";
const KEY_USER: &str = "default";
const MAX_IMAGES: usize = 12;
const MAX_IMAGE_BYTES: usize = 15 * 1024 * 1024;

#[derive(Serialize, Clone, Debug)]
pub struct Tool {
    pub id: String,
    pub found: bool,
    pub path: Option<String>,
    pub version: Option<String>,
}

#[derive(Deserialize, Debug)]
pub struct InImage {
    pub name: String,
    /// base64 (data: 접두어 없이)
    pub data: String,
}

#[derive(Serialize, Debug)]
pub struct RunResult {
    pub text: String,
    pub ms: u64,
}

fn tool_bin(id: &str) -> Option<&'static str> {
    match id {
        "gemini" => Some("gemini"),
        "codex" => Some("codex"),
        "claude" => Some("claude"),
        _ => None,
    }
}

/// PATH에서 프로그램 찾기 (Windows는 .cmd/.exe/.ps1 shim 포함)
pub fn which(bin: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    let exts: Vec<String> = if cfg!(windows) {
        std::env::var("PATHEXT").unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".into()).split(';').map(|s| s.to_ascii_lowercase()).collect()
    } else {
        vec![String::new()]
    };
    let mut dirs: Vec<PathBuf> = std::env::split_paths(&path).collect();
    // npm 전역 설치 폴더가 PATH에 없을 때 대비
    if cfg!(windows) {
        if let Some(a) = std::env::var_os("APPDATA") {
            dirs.push(PathBuf::from(a).join("npm"));
        }
        if let Some(l) = std::env::var_os("LOCALAPPDATA") {
            dirs.push(PathBuf::from(&l).join("Programs").join("claude"));
        }
        if let Some(h) = std::env::var_os("USERPROFILE") {
            dirs.push(PathBuf::from(h).join(".local").join("bin"));
        }
    }
    for d in dirs {
        for e in &exts {
            let p = d.join(format!("{bin}{e}"));
            if p.is_file() {
                return Some(p);
            }
        }
    }
    None
}

fn command_for(exe: &Path) -> tokio::process::Command {
    let is_script = exe.extension().map(|e| {
        let e = e.to_string_lossy().to_ascii_lowercase();
        e == "cmd" || e == "bat"
    });
    let mut c = if is_script == Some(true) {
        let mut c = tokio::process::Command::new("cmd");
        c.arg("/D").arg("/C").arg(exe);
        c
    } else {
        tokio::process::Command::new(exe)
    };
    #[cfg(windows)]
    {
        // 검은 콘솔 창이 뜨지 않게
        c.creation_flags(0x0800_0000);
    }
    c.kill_on_drop(true);
    c
}

pub async fn detect() -> Vec<Tool> {
    let mut out = vec![];
    for id in ["gemini", "codex", "claude"] {
        let p = which(tool_bin(id).unwrap());
        let mut version = None;
        if let Some(exe) = &p {
            let mut c = command_for(exe);
            c.arg("--version").stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null());
            if let Ok(Ok(o)) = tokio::time::timeout(Duration::from_secs(20), c.output()).await {
                let s = String::from_utf8_lossy(&o.stdout).trim().lines().next().unwrap_or("").to_string();
                if !s.is_empty() {
                    version = Some(s.chars().take(60).collect());
                }
            }
        }
        out.push(Tool { id: id.into(), found: p.is_some(), path: p.map(|x| x.to_string_lossy().to_string()), version });
    }
    out
}

fn safe_name(i: usize, name: &str) -> String {
    let ext = name.rsplit('.').next().map(|e| e.to_ascii_lowercase()).filter(|e| matches!(e.as_str(), "png" | "jpg" | "jpeg" | "webp" | "gif" | "pdf")).unwrap_or_else(|| "png".into());
    format!("img{}.{}", i + 1, ext)
}

struct TempDir(PathBuf);
impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// AI 프로그램 하나 실행. prompt 안에서 그림은 img1.png, img2.png … 이름으로 가리켜요(앱이 붙여 줘요).
pub async fn run(tool: &str, prompt: &str, images: Vec<InImage>, timeout_s: u64, model: Option<String>) -> Result<RunResult, String> {
    let bin = tool_bin(tool).ok_or("알 수 없는 AI 프로그램이에요.")?;
    let exe = which(bin).ok_or_else(|| format!("{bin} 프로그램이 이 PC에 없어요. 설치하고 로그인해 주세요."))?;
    if images.len() > MAX_IMAGES {
        return Err(format!("그림은 한 번에 {MAX_IMAGES}장까지 보낼 수 있어요."));
    }
    if prompt.len() > 400_000 {
        return Err("보낼 내용이 너무 길어요.".into());
    }
    let dir = std::env::temp_dir().join(format!("5cience-bank-{}-{}", tool, crate::rand_hex(8)));
    tokio::fs::create_dir_all(&dir).await.map_err(|_| "임시 폴더를 만들지 못했어요.")?;
    let _guard = TempDir(dir.clone());
    let mut names = vec![];
    for (i, im) in images.iter().enumerate() {
        let b = base64::engine::general_purpose::STANDARD.decode(im.data.as_bytes()).map_err(|_| "그림을 읽지 못했어요.")?;
        if b.len() > MAX_IMAGE_BYTES {
            return Err("그림이 너무 커요.".into());
        }
        let n = safe_name(i, &im.name);
        tokio::fs::write(dir.join(&n), &b).await.map_err(|_| "그림을 임시 폴더에 쓰지 못했어요.")?;
        names.push(n);
    }
    let model = model.filter(|m| !m.is_empty() && m.len() < 80 && m.chars().all(|c| c.is_ascii_alphanumeric() || "-._".contains(c)));
    let started = std::time::Instant::now();
    let mut c = command_for(&exe);
    c.current_dir(&dir).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut stdin_text: Option<String> = Some(prompt.to_string());
    let out_file = dir.join("answer.txt");
    match tool {
        "gemini" => {
            // 프롬프트는 파일로 두고 @로 넣어요(명령 줄 따옴표·한글 문제를 피함). 그림도 @로 붙여요.
            tokio::fs::write(dir.join("prompt.md"), prompt).await.map_err(|_| "임시 파일을 쓰지 못했어요.")?;
            let mut p = String::from("Follow the instructions in @prompt.md exactly. Output only what it asks for.");
            for n in &names {
                p.push_str(&format!(" @{n}"));
            }
            c.arg("-p").arg(p).arg("--output-format").arg("json");
            if let Some(m) = &model {
                c.arg("-m").arg(m);
            }
            stdin_text = None;
        }
        "codex" => {
            c.arg("exec").arg("--skip-git-repo-check").arg("--sandbox").arg("read-only").arg("--color").arg("never");
            for n in &names {
                c.arg("-i").arg(n);
            }
            c.arg("--output-last-message").arg(&out_file);
            if let Some(m) = &model {
                c.arg("-m").arg(m);
            }
            c.arg("-");
        }
        "claude" => {
            c.arg("-p").arg("--output-format").arg("json").arg("--allowedTools").arg("Read");
            if let Some(m) = &model {
                c.arg("--model").arg(m);
            }
            if !names.is_empty() {
                stdin_text = Some(format!(
                    "먼저 Read 도구로 이 폴더의 그림 파일을 모두 읽어요: {}\n\n{}",
                    names.join(", "),
                    prompt
                ));
            }
        }
        _ => unreachable!(),
    }
    let mut child = c.spawn().map_err(|_| format!("{bin} 프로그램을 실행하지 못했어요."))?;
    if let Some(mut si) = child.stdin.take() {
        if let Some(t) = stdin_text {
            let _ = si.write_all(t.as_bytes()).await;
        }
        drop(si);
    }
    let o = match tokio::time::timeout(Duration::from_secs(timeout_s.clamp(30, 1800)), child.wait_with_output()).await {
        Ok(Ok(o)) => o,
        Ok(Err(_)) => return Err(format!("{bin} 실행 중 문제가 생겼어요.")),
        Err(_) => return Err(format!("{bin} 답이 너무 오래 걸려서 멈췄어요.")),
    };
    let stdout = String::from_utf8_lossy(&o.stdout).to_string();
    let stderr = String::from_utf8_lossy(&o.stderr).to_string();
    let text = match tool {
        "gemini" => {
            let v: Option<serde_json::Value> = json_tail(&stdout);
            match v {
                Some(v) if v["error"].is_object() => return Err(format!("Gemini 오류: {}", short(v["error"]["message"].as_str().unwrap_or("알 수 없음")))),
                Some(v) => v["response"].as_str().unwrap_or("").to_string(),
                None => stdout.clone(),
            }
        }
        "codex" => tokio::fs::read_to_string(&out_file).await.unwrap_or_else(|_| stdout.clone()),
        "claude" => match json_tail(&stdout) {
            Some(v) if v["is_error"].as_bool() == Some(true) => return Err(format!("Claude 오류: {}", short(v["result"].as_str().unwrap_or("알 수 없음")))),
            Some(v) => v["result"].as_str().unwrap_or("").to_string(),
            None => stdout.clone(),
        },
        _ => unreachable!(),
    };
    if text.trim().is_empty() {
        let hint = if stderr.contains("login") || stderr.contains("auth") || stderr.contains("로그인") { " 로그인이 필요해 보여요." } else { "" };
        return Err(format!("{bin}에서 답을 받지 못했어요.{hint} {}", short(&stderr)));
    }
    Ok(RunResult { text, ms: started.elapsed().as_millis() as u64 })
}

fn short(s: &str) -> String {
    s.trim().chars().take(300).collect()
}

/// 출력 앞에 안내 문구가 섞여도 마지막 JSON 객체를 찾아요.
fn json_tail(s: &str) -> Option<serde_json::Value> {
    if let Ok(v) = serde_json::from_str::<serde_json::Value>(s.trim()) {
        return Some(v);
    }
    let start = s.find('{')?;
    serde_json::from_str(&s[start..]).ok()
}

// ---------------- Gemini API 키 (그림 다시 그리기) ----------------

#[cfg(windows)]
fn key_load() -> Option<String> {
    keyring::Entry::new(KEY_SERVICE, KEY_USER).ok()?.get_password().ok().filter(|k| !k.is_empty())
}
#[cfg(windows)]
fn key_save(k: &str) -> bool {
    keyring::Entry::new(KEY_SERVICE, KEY_USER).and_then(|e| e.set_password(k)).is_ok()
}
#[cfg(windows)]
fn key_clear() {
    if let Ok(e) = keyring::Entry::new(KEY_SERVICE, KEY_USER) {
        let _ = e.delete_credential();
    }
}
// Windows 밖(개발용): 메모리에만
#[cfg(not(windows))]
static MEM_KEY: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);
#[cfg(not(windows))]
fn key_load() -> Option<String> {
    let _ = (KEY_SERVICE, KEY_USER);
    MEM_KEY.lock().ok()?.clone()
}
#[cfg(not(windows))]
fn key_save(k: &str) -> bool {
    MEM_KEY.lock().map(|mut g| *g = Some(k.to_string())).is_ok()
}
#[cfg(not(windows))]
fn key_clear() {
    if let Ok(mut g) = MEM_KEY.lock() {
        *g = None;
    }
}

pub fn key_status() -> bool {
    key_load().is_some()
}
pub fn key_set(k: &str) -> Result<(), String> {
    let k = k.trim();
    if k.len() < 20 || k.len() > 200 || !k.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("Gemini API 키 모양이 아니에요.".into());
    }
    if key_save(k) {
        Ok(())
    } else {
        Err("이 PC에 키를 저장하지 못했어요.".into())
    }
}
pub fn key_remove() {
    key_clear()
}

#[derive(Serialize)]
pub struct ImageOut {
    pub mime: String,
    pub data: String,
}

/// 그림 다시 그리기: 원본 그림 + 지시문 → 새 그림(base64). 키는 Rust 안에서만 씀.
pub async fn gemini_image(http: &reqwest::Client, prompt: &str, image_b64: &str, mime: &str, model: &str) -> Result<ImageOut, String> {
    let key = key_load().ok_or("Gemini API 키가 없어요. 설정에서 넣어 주세요.")?;
    let model = if model.is_empty() || !model.chars().all(|c| c.is_ascii_alphanumeric() || "-._".contains(c)) { "gemini-3.1-flash-image" } else { model };
    let body = serde_json::json!({
        "contents": [{"parts": [{"text": prompt}, {"inline_data": {"mime_type": mime, "data": image_b64}}]}],
        "generationConfig": {"responseModalities": ["TEXT", "IMAGE"]}
    });
    let r = http
        .post(format!("https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"))
        .header("x-goog-api-key", key)
        .json(&body)
        .timeout(Duration::from_secs(180))
        .send()
        .await
        .map_err(|_| "Gemini에 연결하지 못했어요.".to_string())?;
    let status = r.status();
    let v: serde_json::Value = r.json().await.map_err(|_| "Gemini 답을 읽지 못했어요.".to_string())?;
    if !status.is_success() {
        let msg = v["error"]["message"].as_str().unwrap_or("");
        return Err(match status.as_u16() {
            400 if msg.contains("API key") => "Gemini API 키가 올바르지 않아요.".into(),
            403 => "Gemini API 키 권한이 없어요.".into(),
            404 => format!("그림 모델({model})을 찾지 못했어요. 설정에서 모델 이름을 확인해 주세요."),
            429 => "Gemini 사용 한도를 넘었어요(무료 한도이거나 결제가 필요해요).".into(),
            _ => format!("Gemini 오류({}): {}", status.as_u16(), short(msg)),
        });
    }
    let parts = v["candidates"][0]["content"]["parts"].as_array().cloned().unwrap_or_default();
    for p in parts {
        let d = if p["inlineData"].is_object() { &p["inlineData"] } else { &p["inline_data"] };
        if let Some(data) = d["data"].as_str() {
            let mime = d["mimeType"].as_str().or(d["mime_type"].as_str()).unwrap_or("image/png").to_string();
            return Ok(ImageOut { mime, data: data.to_string() });
        }
    }
    Err("Gemini가 그림을 만들지 않았어요. 다시 시도해 주세요.".into())
}
