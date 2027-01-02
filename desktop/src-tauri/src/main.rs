#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bankapp;
mod drive;
mod extract;
mod gtasks;
mod token_file;

use drive::{Drive, DriveError, DriveStatus, Endpoints, FileText, GoogleClient, ListRequest, ListResult, PickResult, ShareOutcome};
use gtasks::{GTasks, TasksStatus};
use serde::Serialize;
use std::collections::HashMap;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_updater::UpdaterExt;

// 웹(index.html)과 같은 공개 값이에요. service_role 키는 절대 넣지 않아요.
const SUPABASE_URL: &str = "https://api-production-79a62a1c.up.railway.app";
const SUPABASE_KEY: &str = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6IjVjaWVuY2UiLCJpYXQiOjE3NjUxNTIwMDAsImV4cCI6MjA4MDUxMjAwMH0.kSzqhfAuOSky2zkq-LWM0E_foXMVl8tKTefuWzaiVyA";

/* 화면은 운영실(Supabase) 로그인 토큰만 넘겨요. Google 토큰은 Rust 안에만 있어요. */

#[tauri::command]
async fn drive_status(drive: State<'_, Drive>, jwt: String) -> Result<DriveStatus, DriveError> {
    drive.status(&jwt).await
}

#[tauri::command]
async fn drive_connect(drive: State<'_, Drive>, jwt: String) -> Result<DriveStatus, DriveError> {
    drive.connect(&jwt).await
}

/* 앱 안 Drive 탐색 창: 목록과 고르기는 Rust가 Drive API로 해요. 화면에는 이름·종류·크기만 가요. */
#[tauri::command]
async fn drive_list(drive: State<'_, Drive>, jwt: String, req: ListRequest) -> Result<ListResult, DriveError> {
    drive.list(&jwt, req).await
}

#[tauri::command]
async fn drive_choose(drive: State<'_, Drive>, jwt: String, ids: Vec<String>) -> Result<PickResult, DriveError> {
    drive.choose(&jwt, ids).await
}

/// 웹 링크(Drive 미리보기·다운로드 등)는 앱 안이 아니라 기본 브라우저에서 열어요.
/// 브라우저에는 Google 로그인이 되어 있어서 미리보기·권한 확인이 제대로 돼요.
#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    let u = url::Url::parse(&url).map_err(|_| "주소를 열 수 없어요.".to_string())?;
    if !matches!(u.scheme(), "https" | "http") || u.host_str().is_none() || url.len() > 4096 {
        return Err("주소를 열 수 없어요.".into());
    }
    webbrowser::open(u.as_str()).map_err(|_| "기본 브라우저를 열지 못했어요.".to_string())
}

/// PC에서 파일을 골라 내 Drive '5CIENCE 자료/정리 전'에 올려요. 고른 파일처럼 등록 목록에 들어가요.
#[tauri::command]
async fn drive_upload(app: AppHandle, drive: State<'_, Drive>, jwt: String) -> Result<PickResult, DriveError> {
    drive.ready(&jwt).await?;
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog().file().set_title("등록할 파일 고르기 (여러 개 가능)").pick_files(move |f| {
        let _ = tx.send(f);
    });
    let paths: Vec<std::path::PathBuf> = rx.await.ok().flatten().unwrap_or_default().into_iter().filter_map(|f| f.into_path().ok()).collect();
    if paths.is_empty() {
        return Err(DriveError::new("cancelled", "고른 파일이 없어요."));
    }
    drive.upload(&jwt, paths).await
}

/// 창에 끌어다 놓은 파일 경로. 화면은 경로를 보내지 않고, 앱이 받은 이 경로만 올려요.
#[derive(Default)]
struct Dropped(std::sync::Mutex<Vec<std::path::PathBuf>>);

/// 자료 등록 화면에 끌어다 놓은 파일을 내 Drive '5CIENCE 자료/정리 전'에 올려요.
#[tauri::command]
async fn drive_upload_dropped(drive: State<'_, Drive>, dropped: State<'_, Dropped>, jwt: String) -> Result<PickResult, DriveError> {
    let mut paths = Vec::new();
    for _ in 0..20 {
        paths = std::mem::take(&mut *dropped.0.lock().unwrap());
        if !paths.is_empty() {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;
    }
    if paths.is_empty() {
        return Err(DriveError::new("cancelled", "끌어다 놓은 파일이 없어요."));
    }
    drive.upload(&jwt, paths).await
}

/// 등록할 때 앱이 올린 파일을 '5CIENCE 자료/종류/과목' 폴더로 옮겨요.
#[tauri::command]
async fn drive_organize(drive: State<'_, Drive>, jwt: String, file_ids: Vec<String>, path: Vec<String>) -> Result<usize, DriveError> {
    drive.organize(&jwt, file_ids, path).await
}

#[tauri::command]
fn drive_cancel(drive: State<'_, Drive>) {
    drive.cancel();
}

#[tauri::command]
async fn drive_share(
    drive: State<'_, Drive>,
    jwt: String,
    file_ids: Vec<String>,
) -> Result<Vec<ShareOutcome>, DriveError> {
    drive.share(&jwt, file_ids).await
}

/// 시험지·답지 파일에서 글자를 꺼내 화면에 줘요. 화면이 그 글자에서 정답을 찾아요.
#[tauri::command]
async fn drive_file_text(drive: State<'_, Drive>, jwt: String, file_id: String) -> Result<FileText, DriveError> {
    drive.file_text(&jwt, &file_id).await
}

/// 문제은행: 시험지·해설 파일 원본을 화면으로 (자르기용)
#[tauri::command]
async fn drive_file_bytes(drive: State<'_, Drive>, jwt: String, file_id: String) -> Result<drive::FileBytes, DriveError> {
    drive.file_bytes(&jwt, &file_id).await
}

#[tauri::command]
async fn drive_backup_link(drive: State<'_, Drive>, jwt: String) -> Result<serde_json::Value, DriveError> {
    drive.backup_link(&jwt).await
}

#[tauri::command]
async fn drive_disconnect(drive: State<'_, Drive>, jwt: String) -> Result<(), DriveError> {
    drive.disconnect(&jwt).await
}

/* 할 일 ↔ Google Tasks (조교도 각자 연결). 동기화 규칙은 화면에, Google 토큰은 여기에만 있어요. */
#[tauri::command]
async fn gtasks_status(g: State<'_, GTasks>, jwt: String) -> Result<TasksStatus, DriveError> {
    g.status(&jwt).await
}

#[tauri::command]
async fn gtasks_connect(g: State<'_, GTasks>, jwt: String) -> Result<TasksStatus, DriveError> {
    g.connect(&jwt).await
}

#[tauri::command]
fn gtasks_cancel(g: State<'_, GTasks>) {
    g.cancel();
}

#[tauri::command]
async fn gtasks_disconnect(g: State<'_, GTasks>, jwt: String) -> Result<(), DriveError> {
    g.disconnect(&jwt).await
}

#[tauri::command]
async fn gtasks_call(
    g: State<'_, GTasks>,
    jwt: String,
    method: String,
    path: String,
    query: Option<HashMap<String, String>>,
    body: Option<serde_json::Value>,
) -> Result<serde_json::Value, DriveError> {
    g.call(&jwt, &method, &path, query, body).await
}

#[derive(Serialize)]
struct UpdateInfo {
    version: String,
    current: String,
    notes: Option<String>,
}

/// GitHub Releases의 latest.json을 보고 새 버전이 있는지 확인해요. 서명은 설치 때 공개 키로 확인해요.
#[tauri::command]
async fn app_update_check(app: AppHandle) -> Result<Option<UpdateInfo>, String> {
    let update = app
        .updater()
        .map_err(|_| "업데이트 확인을 준비하지 못했어요.".to_string())?
        .check()
        .await
        .map_err(|_| "업데이트를 확인하지 못했어요.".to_string())?;
    Ok(update.map(|u| UpdateInfo { version: u.version.clone(), current: u.current_version.clone(), notes: u.body.clone() }))
}

/// 새 버전을 내려받아 설치하고 앱을 다시 켜요. 서명이 맞지 않으면 설치하지 않아요.
#[tauri::command]
async fn app_update_install(app: AppHandle) -> Result<(), String> {
    let update = app
        .updater()
        .map_err(|_| "업데이트를 준비하지 못했어요.".to_string())?
        .check()
        .await
        .map_err(|_| "업데이트를 확인하지 못했어요.".to_string())?;
    let Some(update) = update else { return Ok(()) };
    // 인터넷이 중간에 멈추면 끝없이 기다리지 않게 10분까지만 (그동안 화면이 막혀 있어요)
    tokio::time::timeout(
        std::time::Duration::from_secs(600),
        update.download_and_install(|_, _| {}, || {}),
    )
    .await
    .map_err(|_| "새 버전을 받는 데 너무 오래 걸려서 멈췄어요. 인터넷을 확인하고 다시 시도해 주세요.".to_string())?
    .map_err(|_| "업데이트를 설치하지 못했어요. 잠시 뒤 다시 시도해 주세요.".to_string())?;
    // 화면(웹뷰)이 로그인 정보를 디스크에 다 쓸 시간을 조금 줘요. 바로 끄면 마지막 변경이 사라질 수 있어요.
    tokio::time::sleep(std::time::Duration::from_millis(1500)).await;
    app.restart();
}

/// 문제은행 프로그램 열기 (설치돼 있지 않으면 false)
#[tauri::command]
fn bank_open() -> Result<bool, String> {
    bankapp::open()
}

/// 문제은행 설치 파일 내려받기 (기본 브라우저). 돌려주는 값 = 최신 버전(못 읽으면 빈 문자열)
#[tauri::command]
async fn bank_download() -> Result<String, String> {
    bankapp::download().await
}

/// 지금 설치된 앱 버전 (업데이트 뒤 '바뀐 점' 안내에 써요)
#[tauri::command]
fn app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

fn main() {
    let drive = Drive::new(
        GoogleClient::from_build(),
        Endpoints::google(SUPABASE_URL, SUPABASE_KEY),
        drive::default_vault("kr.fivecience.desktop"),
    );
    let gtasks = GTasks::new(GoogleClient::from_build(), Endpoints::google(SUPABASE_URL, SUPABASE_KEY), gtasks::default_vault("kr.fivecience.desktop"));
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .manage(drive)
        .manage(Dropped::default())
        .on_window_event(|w, e| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = e {
                if let Some(d) = tauri::Manager::try_state::<Dropped>(w) {
                    *d.0.lock().unwrap() = paths.clone();
                }
            }
        })
        .manage(gtasks)
        .invoke_handler(tauri::generate_handler![
            drive_status,
            drive_connect,
            open_external,
            drive_list,
            drive_choose,
            drive_cancel,
            drive_upload,
            drive_upload_dropped,
            drive_organize,
            drive_share,
            drive_disconnect,
            drive_backup_link,
            drive_file_text,
            drive_file_bytes,
            app_update_check,
            app_update_install,
            app_version,
            bank_open,
            bank_download,
            gtasks_status,
            gtasks_connect,
            gtasks_cancel,
            gtasks_disconnect,
            gtasks_call
        ])
        .run(tauri::generate_context!())
        .expect("error while running 5CIENCE");
}
