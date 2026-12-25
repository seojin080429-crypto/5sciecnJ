#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! 5CIENCE 문제은행 (운영실과 따로 설치·업데이트되는 프로그램)
//! - 로그인·DB: 운영실과 같은 Railway 서버
//! - Drive: 운영실과 같은 연결 코드(desktop/src-tauri/src/drive.rs)를 같이 써요.
//! - AI: PC에 로그인된 Gemini(agy)·Codex·Claude 프로그램 실행·설치(ai.rs). API 키는 안 써요.

#[allow(dead_code)]
#[path = "../../../desktop/src-tauri/src/drive.rs"]
mod drive;
#[allow(dead_code)]
#[path = "../../../desktop/src-tauri/src/extract.rs"]
mod extract;
#[allow(dead_code)]
#[path = "../../../desktop/src-tauri/src/token_file.rs"]
mod token_file;
mod ai;
mod awake;
mod update_why;

use drive::{Drive, DriveError, DriveStatus, Endpoints, GoogleClient};
use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_updater::UpdaterExt;

// 웹(운영실 index.html)과 같은 공개 값이에요. service_role 키는 절대 넣지 않아요.
const SUPABASE_URL: &str = "https://api-production-79a62a1c.up.railway.app";
const SUPABASE_KEY: &str = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6IjVjaWVuY2UiLCJpYXQiOjE3NjUxNTIwMDAsImV4cCI6MjA4MDUxMjAwMH0.kSzqhfAuOSky2zkq-LWM0E_foXMVl8tKTefuWzaiVyA";

struct Http(reqwest::Client);

pub(crate) fn rand_hex(n: usize) -> String {
    use rand::RngCore;
    let mut b = vec![0u8; n];
    rand::thread_rng().fill_bytes(&mut b);
    b.iter().map(|x| format!("{x:02x}")).collect()
}

#[tauri::command]
async fn drive_status(drive: State<'_, Drive>, jwt: String) -> Result<DriveStatus, DriveError> {
    drive.status(&jwt).await
}
#[tauri::command]
async fn drive_connect(drive: State<'_, Drive>, jwt: String) -> Result<DriveStatus, DriveError> {
    drive.connect(&jwt).await
}
#[tauri::command]
fn drive_cancel(drive: State<'_, Drive>) {
    drive.cancel()
}
#[tauri::command]
async fn drive_disconnect(drive: State<'_, Drive>, jwt: String) -> Result<(), DriveError> {
    drive.disconnect(&jwt).await
}
#[tauri::command]
async fn drive_file_bytes(drive: State<'_, Drive>, jwt: String, file_id: String) -> Result<drive::FileBytes, DriveError> {
    drive.file_bytes(&jwt, &file_id).await
}
/// 이미 올린 문제 파일을 새 폴더(한글/그림 나눔)로 옮겨요.
#[tauri::command]
async fn drive_move(drive: State<'_, Drive>, jwt: String, path: Vec<String>, file_id: String) -> Result<bool, DriveError> {
    drive.move_file(&jwt, path, &file_id).await
}
/// 문제 한글 파일은 Drive '5CIENCE 문제은행/한글/<구분>/<과목>', 그림은 '…/그림/<구분>/<과목>'에 올리거나 바꿔요.
#[tauri::command]
async fn drive_put(drive: State<'_, Drive>, jwt: String, path: Vec<String>, name: String, mime: String, data: String, file_id: Option<String>) -> Result<String, DriveError> {
    drive.put_bytes(&jwt, path, &name, &mime, &data, file_id).await
}

#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    let u = url::Url::parse(&url).map_err(|_| "주소를 열 수 없어요.".to_string())?;
    if !matches!(u.scheme(), "https" | "http") || u.host_str().is_none() || url.len() > 4096 {
        return Err("주소를 열 수 없어요.".into());
    }
    webbrowser::open(u.as_str()).map_err(|_| "기본 브라우저를 열지 못했어요.".to_string())
}

#[derive(Serialize)]
struct PickedFile {
    name: String,
    data: String,
}

/// PC에서 파일 고르기(PDF·그림·한글). 내용은 base64로 돌려줘요.
#[tauri::command]
async fn pick_files(app: AppHandle, kind: String) -> Result<Vec<PickedFile>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    let mut d = app.dialog().file().set_title("파일 고르기 (여러 개 가능)");
    d = match kind.as_str() {
        "hwp" => d.add_filter("한글 파일", &["hwpx", "hwp"]),
        "pdf" => d.add_filter("PDF·그림", &["pdf", "png", "jpg", "jpeg", "webp"]),
        _ => d,
    };
    d.pick_files(move |f| {
        let _ = tx.send(f);
    });
    let paths: Vec<std::path::PathBuf> = rx.await.ok().flatten().unwrap_or_default().into_iter().filter_map(|f| f.into_path().ok()).collect();
    let mut out = vec![];
    for p in paths.into_iter().take(500) {
        let meta = tokio::fs::metadata(&p).await.map_err(|_| "파일을 읽지 못했어요.")?;
        if meta.len() > 80 * 1024 * 1024 {
            return Err("80MB보다 큰 파일은 열 수 없어요.".into());
        }
        let b = tokio::fs::read(&p).await.map_err(|_| "파일을 읽지 못했어요.")?;
        use base64::Engine;
        out.push(PickedFile { name: p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), data: base64::engine::general_purpose::STANDARD.encode(b) });
    }
    Ok(out)
}

/// 만든 파일(시험지 한글 등)을 PC에 저장. 저장 위치는 사용자가 골라요.
#[tauri::command]
async fn save_file(app: AppHandle, name: String, data: String) -> Result<bool, String> {
    use base64::Engine;
    let bytes = base64::engine::general_purpose::STANDARD.decode(data.as_bytes()).map_err(|_| "파일 내용을 읽지 못했어요.")?;
    let (tx, rx) = tokio::sync::oneshot::channel();
    let ext = name.rsplit('.').next().unwrap_or("hwpx").to_string();
    app.dialog().file().set_title("저장할 곳 고르기").set_file_name(&name).add_filter(&ext, &[ext.as_str()]).save_file(move |f| {
        let _ = tx.send(f);
    });
    let Some(path) = rx.await.ok().flatten().and_then(|f| f.into_path().ok()) else { return Ok(false) };
    tokio::fs::write(&path, bytes).await.map_err(|_| "파일을 저장하지 못했어요.".to_string())?;
    Ok(true)
}

#[tauri::command]
async fn ai_detect() -> Vec<ai::Tool> {
    ai::detect().await
}
#[tauri::command]
async fn ai_run(tool: String, prompt: String, images: Vec<ai::InImage>, timeout_s: Option<u64>, model: Option<String>) -> Result<ai::RunResult, String> {
    ai::run(&tool, &prompt, images, timeout_s.unwrap_or(300), model).await
}
/// 설정 화면 '설치' 버튼(사용자가 누를 때만): Node.js 없이 AI 프로그램 설치
#[tauri::command]
async fn ai_install(http: State<'_, Http>, tool: String) -> Result<ai::Tool, String> {
    ai::install(&http.0, &tool).await
}
/// 설정 화면 로그인 표시: 로그인됐는지 확인
#[tauri::command]
async fn ai_auth(tool: String) -> Result<ai::AuthState, String> {
    ai::auth(&tool).await
}
/// 설정 화면 모델 고르기: 그 AI 프로그램이 알려 주는 모델 목록(없으면 빈 목록)
#[tauri::command]
async fn ai_models(tool: String) -> Result<Vec<String>, String> {
    ai::models(&tool).await
}
/// 설정 화면 '로그인' 버튼: AI 프로그램을 보이는 창으로 열어 로그인
#[tauri::command]
fn ai_login(tool: String) -> Result<(), String> {
    ai::login(&tool)
}

#[derive(Serialize)]
struct UpdateInfo {
    version: String,
    current: String,
    notes: Option<String>,
}
#[tauri::command]
async fn app_update_check(app: AppHandle) -> Result<Option<UpdateInfo>, String> {
    let update = app.updater().map_err(|_| "업데이트 확인을 준비하지 못했어요.".to_string())?.check().await.map_err(|_| "업데이트를 확인하지 못했어요.".to_string())?;
    Ok(update.map(|u| UpdateInfo { version: u.version.clone(), current: u.current_version.clone(), notes: u.body.clone() }))
}
#[tauri::command]
async fn app_update_install(app: AppHandle) -> Result<(), String> {
    let update = app.updater().map_err(|_| "업데이트를 준비하지 못했어요.".to_string())?.check().await.map_err(|_| "업데이트를 확인하지 못했어요.".to_string())?;
    let Some(update) = update else { return Ok(()) };
    #[cfg(target_os = "macos")]
    if let Some(why) = std::env::current_exe().ok().and_then(|p| update_why::bad_place(&p.display().to_string())) {
        return Err(why);
    }
    update.download_and_install(|_, _| {}, || {}).await.map_err(|e| update_why::install(&e))?;
    app.restart();
}
#[tauri::command]
fn app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

fn main() {
    let drive = Drive::new(GoogleClient::from_build(), Endpoints::google(SUPABASE_URL, SUPABASE_KEY), drive::default_vault("kr.fivecience.bank"));
    let http = reqwest::Client::builder().user_agent("5cience-bank").build().expect("http");
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .manage(drive)
        .manage(Http(http))
        .invoke_handler(tauri::generate_handler![
            drive_status,
            drive_connect,
            drive_cancel,
            drive_disconnect,
            drive_file_bytes,
            drive_put,
            drive_move,
            open_external,
            pick_files,
            save_file,
            ai_detect,
            ai_run,
            ai_install,
            ai_login,
            ai_auth,
            ai_models,
            app_update_check,
            app_update_install,
            app_version,
            awake::keep_awake,
            awake::lid_restore,
            awake::lid_saved
        ])
        .run(tauri::generate_context!())
        .expect("error while running 5CIENCE 문제은행");
}
