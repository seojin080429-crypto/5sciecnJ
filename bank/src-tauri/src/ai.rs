//! PC에 설치·로그인된 AI 프로그램(Gemini = Antigravity CLI `agy` 또는 Gemini CLI, Codex CLI, Claude Code)을 빈 임시 폴더에서 실행해 답만 받아요.
//! (이음오피스 방식: API 요금 대신 각자 요금제로 로그인된 프로그램을 씀)
//! - 그림은 임시 폴더에 파일로 두고, 프롬프트는 파일(prompt.md)이나 표준 입력으로 넘겨요. 명령 줄에는 영어 고정 문구만 들어가요.
//! - 끝나면 임시 폴더를 지워요. 다른 폴더·파일에는 손대지 않아요(읽기 전용 모드).
//! Node.js 없이 쓰도록 설치도 이 프로그램이 해요(install): Claude·Antigravity는 공식 설치 스크립트, Codex는 npm 저장소의
//! Windows용 실행 파일 묶음을 받아 이 프로그램 폴더(%LOCALAPPDATA%\5cience-bank\tools)에 풀어요.

use base64::Engine;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;
use tokio::io::AsyncWriteExt;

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

/// 도구 id → 찾을 실행 파일 이름(앞쪽 우선). Gemini는 무료·Google One 계정용 새 CLI(agy)를 먼저 찾아요.
fn tool_bins(id: &str) -> Option<&'static [&'static str]> {
    match id {
        "gemini" => Some(&["agy", "gemini"]),
        "codex" => Some(&["codex"]),
        "claude" => Some(&["claude"]),
        _ => None,
    }
}

fn find_tool(id: &str) -> Option<PathBuf> {
    tool_bins(id)?.iter().find_map(|b| which(b))
}

fn is_agy(exe: &Path) -> bool {
    exe.file_stem().map(|s| s.to_string_lossy().eq_ignore_ascii_case("agy")).unwrap_or(false)
}

fn home() -> Option<PathBuf> {
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
}

/// 이 프로그램이 직접 설치한 도구 폴더 (Windows: %LOCALAPPDATA%\5cience-bank\tools, 맥: ~/Library/Application Support/5cience-bank/tools)
pub fn tools_dir() -> Option<PathBuf> {
    if cfg!(windows) {
        std::env::var_os("LOCALAPPDATA").map(|l| PathBuf::from(l).join("5cience-bank").join("tools"))
    } else if cfg!(target_os = "macos") {
        home().map(|h| h.join("Library").join("Application Support").join("5cience-bank").join("tools"))
    } else {
        home().map(|h| h.join(".local").join("share").join("5cience-bank").join("tools"))
    }
}

/// Codex npm 묶음 이름(플랫폼)과 그 안의 폴더 이름
fn codex_platform() -> Option<(&'static str, &'static str)> {
    if cfg!(all(windows, target_arch = "x86_64")) {
        Some(("win32-x64", "x86_64-pc-windows-msvc"))
    } else if cfg!(all(windows, target_arch = "aarch64")) {
        Some(("win32-arm64", "aarch64-pc-windows-msvc"))
    } else if cfg!(all(target_os = "macos", target_arch = "aarch64")) {
        Some(("darwin-arm64", "aarch64-apple-darwin"))
    } else if cfg!(all(target_os = "macos", target_arch = "x86_64")) {
        Some(("darwin-x64", "x86_64-apple-darwin"))
    } else if cfg!(all(target_os = "linux", target_arch = "x86_64")) {
        Some(("linux-x64", "x86_64-unknown-linux-musl"))
    } else {
        None
    }
}

fn codex_bin_dir() -> Option<PathBuf> {
    let (_, triple) = codex_platform()?;
    tools_dir().map(|t| t.join("codex").join("package").join("vendor").join(triple))
}

/// PATH + 설치 프로그램들이 쓰는 폴더. 맥에서 Finder로 연 앱은 PATH가 아주 짧아서(/usr/bin:/bin…) 꼭 붙여요.
fn search_dirs() -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    let h = home();
    if cfg!(windows) {
        // npm 전역 설치 폴더가 PATH에 없을 때 대비
        if let Some(a) = std::env::var_os("APPDATA") {
            dirs.push(PathBuf::from(a).join("npm"));
        }
        if let Some(l) = std::env::var_os("LOCALAPPDATA") {
            dirs.push(PathBuf::from(&l).join("Programs").join("claude"));
            dirs.push(PathBuf::from(&l).join("agy").join("bin"));
            dirs.push(PathBuf::from(&l).join("Programs").join("agy"));
        }
    } else {
        for d in ["/opt/homebrew/bin", "/usr/local/bin"] {
            dirs.push(PathBuf::from(d));
        }
        if let Some(h) = &h {
            dirs.push(h.join(".npm-global").join("bin"));
            dirs.push(h.join(".antigravity").join("bin"));
            dirs.push(h.join(".claude").join("local"));
        }
    }
    if let Some(h) = &h {
        dirs.push(h.join(".local").join("bin"));
    }
    if let Some(c) = codex_bin_dir() {
        dirs.push(c.join("bin"));
        dirs.push(c.join("codex"));
    }
    dirs
}

fn child_path() -> Option<std::ffi::OsString> {
    let mut d = search_dirs();
    if let Some(c) = codex_bin_dir() {
        d.insert(0, c.join("codex-path"));
        d.insert(0, c.join("path"));
    }
    std::env::join_paths(d).ok()
}

/// PATH에서 프로그램 찾기 (Windows는 .cmd/.exe/.ps1 shim 포함)
pub fn which(bin: &str) -> Option<PathBuf> {
    let exts: Vec<String> = if cfg!(windows) {
        std::env::var("PATHEXT").unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".into()).split(';').map(|s| s.to_ascii_lowercase()).collect()
    } else {
        vec![String::new()]
    };
    let dirs = search_dirs();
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
    if let Some(p) = child_path() {
        c.env("PATH", p);
    }
    c.kill_on_drop(true);
    c
}

#[derive(Serialize, Debug)]
pub struct AuthState {
    /// "in" 로그인됨, "out" 로그인 안 됨, "unknown" 확인 못 함
    pub state: String,
    /// 계정·요금제 등 화면에 보여 줄 짧은 글 (토큰 같은 비밀은 담지 않아요)
    pub detail: Option<String>,
}

/// 로그인 상태 확인(프롬프트를 보내지 않는 명령으로).
/// - claude: `claude auth status` (JSON loggedIn)
/// - codex: `codex login status` (종료 코드 0 = 로그인됨)
/// - gemini: agy는 `agy usage --json`(로그인돼 있으면 바로 끝남), 예전 Gemini CLI는 ~/.gemini/oauth_creds.json
pub async fn auth(tool: &str) -> Result<AuthState, String> {
    let exe = find_tool(tool).ok_or("먼저 설치해 주세요.")?;
    let st = |s: &str, d: Option<String>| AuthState { state: s.into(), detail: d.map(|x| x.chars().take(80).collect()) };
    let (args, secs): (Vec<&str>, u64) = match tool {
        "claude" => (vec!["auth", "status"], 20),
        "codex" => (vec!["login", "status"], 20),
        "gemini" if is_agy(&exe) => (vec!["usage", "--json"], 25),
        "gemini" => {
            let ok = home().map(|h| h.join(".gemini").join("oauth_creds.json").is_file()).unwrap_or(false);
            return Ok(st(if ok { "in" } else { "unknown" }, None));
        }
        _ => return Err("알 수 없는 AI 프로그램이에요.".into()),
    };
    let dir = std::env::temp_dir();
    let mut c = command_for(&exe);
    c.args(&args).current_dir(&dir).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let o = match tokio::time::timeout(Duration::from_secs(secs), c.output()).await {
        Ok(Ok(o)) => o,
        Ok(Err(_)) => return Ok(st("unknown", None)),
        Err(_) => return Ok(st("out", Some("확인 시간이 지났어요(로그인이 필요해 보여요)".into()))),
    };
    let out = String::from_utf8_lossy(&o.stdout).to_string();
    let err = String::from_utf8_lossy(&o.stderr).to_string();
    Ok(match tool {
        "claude" => match json_tail(&out) {
            Some(v) => {
                if v["loggedIn"].as_bool() == Some(true) {
                    let who = ["email", "account", "orgName", "subscriptionType", "authMethod"]
                        .iter()
                        .filter_map(|k| v[*k].as_str().filter(|x| !x.is_empty() && *x != "none"))
                        .take(2)
                        .collect::<Vec<_>>()
                        .join(" · ");
                    st("in", if who.is_empty() { None } else { Some(who) })
                } else {
                    st("out", None)
                }
            }
            None => st("unknown", None),
        },
        "codex" => {
            let line = format!("{out}\n{err}").lines().map(|l| l.trim()).find(|l| !l.is_empty()).unwrap_or("").to_string();
            if o.status.success() && !line.to_ascii_lowercase().contains("not logged") {
                st("in", Some(line))
            } else {
                st("out", None)
            }
        }
        _ => {
            if o.status.success() && !isauth_text(&format!("{out}{err}")) {
                st("in", None)
            } else if isauth_text(&format!("{out}{err}")) || !o.status.success() {
                st("out", None)
            } else {
                st("unknown", None)
            }
        }
    })
}

/// 모델 목록 읽기 (설정의 모델 고르기). 지금은 agy(Antigravity CLI)만 `agy models`로 목록을 줘요.
/// 다른 AI는 빈 목록 → 화면이 알려진 목록을 써요. 로그인이 안 됐으면 빈 목록.
pub async fn models(tool: &str) -> Result<Vec<String>, String> {
    let exe = match find_tool(tool) { Some(e) => e, None => return Ok(vec![]) };
    if !(tool == "gemini" && is_agy(&exe)) {
        return Ok(vec![]);
    }
    let mut c = command_for(&exe);
    c.arg("models").current_dir(std::env::temp_dir()).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let o = match tokio::time::timeout(Duration::from_secs(25), c.output()).await {
        Ok(Ok(o)) if o.status.success() => o,
        _ => return Ok(vec![]),
    };
    Ok(parse_models(&String::from_utf8_lossy(&o.stdout)))
}

/// `agy models` 출력에서 모델 이름(예: gemini-3.8-flash-medium)만 골라요. JSON이든 표든 줄 글이든.
pub fn parse_models(out: &str) -> Vec<String> {
    let mut v: Vec<String> = Vec::new();
    for w in out.split(|c: char| c.is_whitespace() || "\"',[]{}()|│:*`".contains(c)) {
        let w = w.trim_matches(|c: char| c == '.' || c == '-');
        let ok = w.len() >= 4 && w.len() <= 60
            && w.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '.' || c == '_')
            && w.chars().next().map(|c| c.is_ascii_lowercase()).unwrap_or(false)
            && w.contains('-')
            && w.chars().any(|c| c.is_ascii_digit());
        if ok && !v.iter().any(|x| x == w) {
            v.push(w.to_string());
        }
    }
    v.truncate(40);
    v
}

fn isauth_text(s: &str) -> bool {
    let s = s.to_ascii_lowercase();
    ["authenticat", "sign in", "log in", "login", "oauth", "unauthor"].iter().any(|k| s.contains(k))
}

pub async fn detect() -> Vec<Tool> {
    let mut out = vec![];
    for id in ["gemini", "codex", "claude"] {
        let p = find_tool(id);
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
    let bin = tool_bins(tool).ok_or("알 수 없는 AI 프로그램이에요.")?[0];
    let exe = find_tool(tool).ok_or_else(|| format!("{bin} 프로그램이 이 PC에 없어요. 설정에서 설치하고 로그인해 주세요."))?;
    let agy = is_agy(&exe);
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
            let mut p = String::from("Follow the instructions in @prompt.md exactly. Output only what it asks for, directly in your reply. Do not create, write, edit or save any files and do not run commands.");
            for n in &names {
                p.push_str(&format!(" @{n}"));
            }
            c.arg("-p").arg(p).arg("--output-format").arg("json");
            if agy {
                // agy는 기본으로 시간 제한이 없어요. 로그인 안 됐을 때도 이 시간 안에 끝나게.
                c.arg("--print-timeout").arg(format!("{}s", timeout_s.clamp(30, 1800)));
            }
            if let Some(m) = &model {
                c.arg(if agy { "--model" } else { "-m" }).arg(m);
            }
            stdin_text = None;
        }
        "codex" => {
            c.arg("exec").arg("--skip-git-repo-check").arg("--sandbox").arg("read-only").arg("--color").arg("never");
            // PC의 Codex 설정이 '사람이 승인'이면 codex exec는 승인 요청을 바로 거절하고 빈 답을 내요(12-13 선생님 PC).
            // 이 실행에서만 승인 묻기를 끄고(읽기 전용 샌드박스는 그대로) 검토자도 자동으로.
            c.arg("-c").arg("approval_policy=\"never\"").arg("-c").arg("approvals_reviewer=\"auto_review\"");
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
                Some(v) if v["error"].is_string() => return Err(format!("Gemini 오류: {}", short(v["error"].as_str().unwrap_or("")))),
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
        // 앞에 붙는 경고 문단(WARNING: …, - To …)은 빼고 진짜 오류만 보여요
        let real: String = stderr.lines().filter(|l| { let t = l.trim(); !(t.is_empty() || t.starts_with("WARNING") || t.starts_with("- To ") || t.contains("codex exec` runs non-interactively")) }).collect::<Vec<_>>().join("\n");
        let tail: String = { let v: Vec<char> = real.trim().chars().collect(); v[v.len().saturating_sub(300)..].iter().collect() };
        return Err(format!("{bin}에서 답을 받지 못했어요.{hint} {}", if tail.is_empty() { short(&stderr) } else { tail }));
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


// ---------------- 설치·로그인 (Node.js 없이) ----------------

/// 이 PC에 AI 프로그램 설치. 사용자가 설정 화면에서 '설치'를 눌렀을 때만 불려요.
/// - claude: 공식 설치 스크립트(Windows install.ps1 / 맥 install.sh) → ~/.local/bin/claude
/// - gemini: Antigravity CLI 공식 설치 스크립트(antigravity.google/cli/install.ps1 / install.sh) → agy
/// - codex: npm 저장소의 이 OS용 묶음(@openai/codex@<최신>-<플랫폼>)을 받아 tools/codex에 풀기
pub async fn install(http: &reqwest::Client, tool: &str) -> Result<Tool, String> {
    let log = match tool {
        "codex" => install_codex(http).await.err().unwrap_or_default(),
        "claude" | "gemini" => {
            let (win, unix) = if tool == "claude" {
                ("irm https://claude.ai/install.ps1 | iex", "curl -fsSL https://claude.ai/install.sh | bash")
            } else {
                ("irm https://antigravity.google/cli/install.ps1 | iex", "curl -fsSL https://antigravity.google/cli/install.sh | bash")
            };
            run_script(win, unix).await?
        }
        _ => return Err("알 수 없는 AI 프로그램이에요.".into()),
    };
    match detect().await.into_iter().find(|t| t.id == tool) {
        Some(t) if t.found => Ok(t),
        _ => Err(format!("설치가 끝나지 않았어요. {}", short(&log))),
    }
}

/// 설치 스크립트 실행(창 없이). 돌려주는 값은 오류 확인용 출력.
async fn run_script(win: &str, unix: &str) -> Result<String, String> {
    let mut c;
    if cfg!(windows) {
        c = tokio::process::Command::new("powershell.exe");
        c.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", "-"]);
        #[cfg(windows)]
        c.creation_flags(0x0800_0000);
    } else {
        c = tokio::process::Command::new("/bin/bash");
        c.arg("-s");
        if let Some(p) = child_path() {
            c.env("PATH", p);
        }
    }
    let body = if cfg!(windows) {
        format!("$ErrorActionPreference='Stop'\n$ProgressPreference='SilentlyContinue'\n[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12\n{win}\n")
    } else {
        format!("set -eo pipefail\n{unix}\n")
    };
    c.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).kill_on_drop(true);
    let mut child = c.spawn().map_err(|_| "설치 프로그램을 실행하지 못했어요.".to_string())?;
    if let Some(mut si) = child.stdin.take() {
        let _ = si.write_all(body.as_bytes()).await;
        drop(si);
    }
    let o = match tokio::time::timeout(Duration::from_secs(1200), child.wait_with_output()).await {
        Ok(Ok(o)) => o,
        Ok(Err(_)) => return Err("설치 중 문제가 생겼어요.".into()),
        Err(_) => return Err("설치가 너무 오래 걸려서 멈췄어요. 인터넷을 확인하고 다시 눌러 주세요.".into()),
    };
    let err = String::from_utf8_lossy(&o.stderr).to_string();
    Ok(if err.trim().is_empty() { String::from_utf8_lossy(&o.stdout).to_string() } else { err })
}

async fn install_codex(http: &reqwest::Client) -> Result<(), String> {
    let (plat, _) = codex_platform().ok_or("이 컴퓨터에서는 Codex를 설치할 수 없어요.")?;
    let dir = tools_dir().ok_or("설치 폴더를 찾지 못했어요.")?.join("codex");
    let get = |u: String| async move {
        let r = http.get(&u).timeout(Duration::from_secs(60)).send().await.map_err(|_| "npm 저장소에 연결하지 못했어요.".to_string())?;
        if !r.status().is_success() {
            return Err(format!("npm 저장소 오류({})", r.status().as_u16()));
        }
        r.json::<serde_json::Value>().await.map_err(|_| "npm 저장소 답을 읽지 못했어요.".to_string())
    };
    let v = get("https://registry.npmjs.org/@openai/codex/latest".into()).await?;
    let ver = v["version"].as_str().filter(|s| s.chars().all(|c| c.is_ascii_alphanumeric() || ".-".contains(c))).ok_or("Codex 버전을 찾지 못했어요.")?;
    let m = get(format!("https://registry.npmjs.org/@openai/codex/{ver}-{plat}")).await?;
    let url = m["dist"]["tarball"].as_str().filter(|u| u.starts_with("https://registry.npmjs.org/")).ok_or("Codex 설치 파일 주소를 찾지 못했어요.")?.to_string();
    let integrity = m["dist"]["integrity"].as_str().unwrap_or("").to_string();
    let bytes = http
        .get(&url)
        .timeout(Duration::from_secs(1200))
        .send()
        .await
        .map_err(|_| "Codex를 받지 못했어요.".to_string())?
        .bytes()
        .await
        .map_err(|_| "Codex를 받다가 끊겼어요. 다시 눌러 주세요.".to_string())?;
    // npm이 주는 sha512 값으로 받은 파일 확인
    if let Some(want) = integrity.strip_prefix("sha512-") {
        use sha2::Digest;
        let got = base64::engine::general_purpose::STANDARD.encode(sha2::Sha512::digest(&bytes));
        if got != want {
            return Err("받은 Codex 파일이 손상됐어요. 다시 눌러 주세요.".into());
        }
    }
    let tmp = dir.with_extension("new");
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).map_err(|_| "설치 폴더를 만들지 못했어요.".to_string())?;
        let mut ar = tar::Archive::new(flate2::read::GzDecoder::new(std::io::Cursor::new(bytes)));
        ar.set_preserve_permissions(true);
        ar.unpack(&tmp).map_err(|_| "Codex 파일을 풀지 못했어요.".to_string())?;
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::rename(&tmp, &dir).map_err(|_| "Codex 설치 폴더를 바꾸지 못했어요. 문제은행을 다시 켜고 눌러 주세요.".to_string())?;
        Ok(())
    })
    .await
    .map_err(|_| "Codex 설치 중 문제가 생겼어요.".to_string())?
}

/// 로그인용으로 AI 프로그램을 보이는 창으로 열어요(사용자가 그 창에서 브라우저 로그인).
/// Windows는 새 콘솔 창, 맥은 터미널 앱.
pub fn login(tool: &str) -> Result<(), String> {
    let exe = find_tool(tool).ok_or("먼저 설치해 주세요.")?;
    let args: Vec<&str> = match tool {
        "codex" => vec!["login"],
        _ => vec![],
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let home = home().unwrap_or_else(std::env::temp_dir);
        let is_script = exe.extension().map(|e| matches!(e.to_string_lossy().to_ascii_lowercase().as_str(), "cmd" | "bat")).unwrap_or(false);
        let mut c = if is_script {
            let mut c = std::process::Command::new("cmd");
            c.arg("/K").arg(&exe);
            c
        } else {
            std::process::Command::new(&exe)
        };
        c.args(&args).current_dir(home);
        if let Some(p) = child_path() {
            c.env("PATH", p);
        }
        // 새 콘솔 창(CREATE_NEW_CONSOLE)
        c.creation_flags(0x0000_0010);
        return c.spawn().map(|_| ()).map_err(|_| "프로그램을 열지 못했어요.".to_string());
    }
    #[cfg(not(windows))]
    {
        let q = |s: &str| format!("'{}'", s.replace('\'', r"'\''"));
        let mut cmd = format!("cd ~ && export PATH={}; {}", q(&child_path().map(|p| p.to_string_lossy().to_string()).unwrap_or_default()), q(&exe.to_string_lossy()));
        for a in &args {
            cmd.push(' ');
            cmd.push_str(a);
        }
        let apple = |s: &str| s.replace('\\', "\\\\").replace('"', "\\\"");
        std::process::Command::new("/usr/bin/osascript")
            .arg("-e")
            .arg(format!("tell application \"Terminal\" to do script \"{}\"", apple(&cmd)))
            .arg("-e")
            .arg("tell application \"Terminal\" to activate")
            .spawn()
            .map(|_| ())
            .map_err(|_| "터미널을 열지 못했어요.".to_string())
    }
}

#[cfg(test)]
mod models_tests {
    #[test]
    fn parse_agy_models() {
        let v = super::parse_models("Available models:\n  * gemini-3.8-flash-medium (default)\n  - gemini-4-neon-xhigh   Gemini 4 Neon\n{\"id\":\"gemini-3.8-pro\"}\nUse --model <slug>\n");
        assert_eq!(v, vec!["gemini-3.8-flash-medium", "gemini-4-neon-xhigh", "gemini-3.8-pro"]);
    }
}
