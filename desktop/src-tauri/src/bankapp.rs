//! 운영실 '문제은행' 메뉴: 따로 설치하는 5CIENCE 문제은행 프로그램(bank/)을 열거나 설치 파일을 내려받아요.
//! 설치 위치는 Tauri 기본값이에요 (Windows NSIS 사용자 설치 = %LOCALAPPDATA%\5CIENCE-Bank, 맥 = 응용 프로그램 폴더).
use std::path::PathBuf;

const PRODUCT: &str = "5CIENCE-Bank";
const LATEST_JSON: &str = "https://github.com/seojin080429-crypto/5sciecnJ/releases/download/bank-latest/latest.json";
const RELEASES: &str = "https://github.com/seojin080429-crypto/5sciecnJ/releases?q=bank-v&expanded=true";

#[cfg(windows)]
fn find() -> Option<PathBuf> {
    let exe = "5cience-bank.exe";
    ["LOCALAPPDATA", "ProgramFiles", "ProgramFiles(x86)"]
        .iter()
        .filter_map(|v| std::env::var_os(v))
        .map(|d| PathBuf::from(d).join(PRODUCT).join(exe))
        .find(|p| p.is_file())
}

#[cfg(target_os = "macos")]
fn find() -> Option<PathBuf> {
    let app = format!("{PRODUCT}.app");
    let mut c = vec![PathBuf::from("/Applications").join(&app)];
    if let Some(h) = std::env::var_os("HOME") {
        c.push(PathBuf::from(h).join("Applications").join(&app));
    }
    c.into_iter().find(|p| p.is_dir())
}

#[cfg(not(any(windows, target_os = "macos")))]
fn find() -> Option<PathBuf> {
    None
}

/// 설치돼 있으면 열고 true, 없으면 false.
pub fn open() -> Result<bool, String> {
    let Some(p) = find() else { return Ok(false) };
    #[cfg(target_os = "macos")]
    let r = std::process::Command::new("open").arg(&p).spawn();
    #[cfg(not(target_os = "macos"))]
    let r = std::process::Command::new(&p).current_dir(p.parent().unwrap_or(p.as_path())).spawn();
    r.map(|_| true).map_err(|_| "문제은행 프로그램을 열지 못했어요.".to_string())
}

/// bank-latest/latest.json에서 최신 버전을 읽어 이 PC에 맞는 설치 파일을 기본 브라우저로 내려받아요.
/// 버전을 못 읽으면 릴리스 목록 페이지를 열고 빈 문자열을 돌려줘요.
pub async fn download() -> Result<String, String> {
    let ver = latest_version().await.unwrap_or_default();
    let url = if ver.is_empty() {
        RELEASES.to_string()
    } else {
        let file = if cfg!(target_os = "macos") { format!("{PRODUCT}_{ver}_universal.dmg") } else { format!("{PRODUCT}_{ver}_x64-setup.exe") };
        format!("https://github.com/seojin080429-crypto/5sciecnJ/releases/download/bank-v{ver}/{file}")
    };
    webbrowser::open(&url).map_err(|_| "기본 브라우저를 열지 못했어요.".to_string())?;
    Ok(ver)
}

async fn latest_version() -> Option<String> {
    let c = reqwest::Client::builder().timeout(std::time::Duration::from_secs(10)).build().ok()?;
    let j: serde_json::Value = c.get(LATEST_JSON).send().await.ok()?.error_for_status().ok()?.json().await.ok()?;
    let v = j.get("version")?.as_str()?.trim().trim_start_matches('v').to_string();
    // 주소에 넣으므로 숫자·점만 받아요.
    (!v.is_empty() && v.len() < 20 && v.chars().all(|c| c.is_ascii_digit() || c == '.')).then_some(v)
}
