#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod drive;

use drive::{Drive, DriveError, DriveStatus, Endpoints, GoogleClient, PickResult, ShareMode, ShareOutcome};
use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tokio::sync::oneshot;
use tauri_plugin_updater::UpdaterExt;

// 웹(index.html)과 같은 공개 값이에요. service_role 키는 절대 넣지 않아요.
const SUPABASE_URL: &str = "https://yiwyuswjgfwygwfsqiqo.supabase.co";
const SUPABASE_KEY: &str = "sb_publishable_1xCdTRFGthd1IIE6GmEutA_VC_pGdKP";

/* 화면은 운영실(Supabase) 로그인 토큰만 넘겨요. Google 토큰은 Rust 안에만 있어요. */

#[tauri::command]
async fn drive_status(drive: State<'_, Drive>, jwt: String) -> Result<DriveStatus, DriveError> {
    drive.status(&jwt).await
}

#[tauri::command]
async fn drive_pick(drive: State<'_, Drive>, jwt: String) -> Result<PickResult, DriveError> {
    drive.pick(&jwt).await
}

#[tauri::command]
async fn drive_connect(drive: State<'_, Drive>, jwt: String) -> Result<DriveStatus, DriveError> {
    drive.connect(&jwt).await
}

/* ---------- 앱 안 Google Drive 선택 창 ----------
   Google 공식 Picker(웹용)를 따로 띄운 작은 창(picker.html)에서 열어요. 로그인은 이미 시스템 브라우저에서
   끝났고, 이 창에는 짧게 쓰는 접근 토큰만 한 번 건네요. 운영실 본 화면(index.html)은 토큰을 받지 않아요. */
const PICKER_LABEL: &str = "drive-picker";

struct PickerPending {
    token: Option<String>,
    tx: oneshot::Sender<Option<Vec<String>>>,
}

#[derive(Default)]
struct PickerState(Mutex<Option<PickerPending>>);

#[derive(Serialize)]
struct PickerSession {
    token: String,
    api_key: String,
    app_id: String,
}

fn picker_api_key() -> Option<&'static str> {
    option_env!("FIVECIENCE_GOOGLE_API_KEY").map(str::trim).filter(|k| k.starts_with("AIza") && k.len() < 100)
}

/// 프로젝트 번호: 클라이언트 ID 앞의 숫자 (예: 989673369018-….apps.googleusercontent.com)
fn picker_app_id() -> Option<String> {
    let id = GoogleClient::from_build()?.id;
    let n = id.split('-').next()?.to_string();
    (!n.is_empty() && n.bytes().all(|c| c.is_ascii_digit())).then_some(n)
}

fn close_picker(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(PICKER_LABEL) {
        let _ = w.destroy();
    }
}

#[tauri::command]
async fn drive_open_picker(
    app: AppHandle,
    drive: State<'_, Drive>,
    picker: State<'_, PickerState>,
    jwt: String,
) -> Result<PickResult, DriveError> {
    if picker_api_key().is_none() || picker_app_id().is_none() {
        return Err(DriveError::new("unavailable", "이 설치 파일에는 앱 안 선택 창 설정(API 키)이 없어요. '브라우저에서 고르기'를 써 주세요."));
    }
    let (uid, token) = drive.picker_begin(&jwt).await?;
    let (tx, rx) = oneshot::channel();
    if let Some(old) = picker.0.lock().unwrap().replace(PickerPending { token: Some(token), tx }) {
        let _ = old.tx.send(None);
    }
    close_picker(&app);
    let main = app.get_webview_window("main");
    let mut b = WebviewWindowBuilder::new(&app, PICKER_LABEL, WebviewUrl::App("picker.html".into()))
        .title("Google Drive에서 고르기")
        .inner_size(1040.0, 720.0)
        .min_inner_size(760.0, 520.0)
        .center()
        .focused(true);
    if let Some(m) = &main {
        b = b.parent(m).map_err(|_| DriveError::new("window", "선택 창을 열지 못했어요."))?;
    }
    b.build().map_err(|_| DriveError::new("window", "선택 창을 열지 못했어요."))?;
    match rx.await {
        Ok(Some(ids)) => drive.picker_finish(&uid, ids).await,
        _ => Err(DriveError::new("cancelled", "Google 파일 선택을 취소했어요.")),
    }
}

/// 선택 창만 부를 수 있어요. 토큰은 창을 연 뒤 한 번만 건네요.
#[tauri::command]
fn drive_picker_session(window: WebviewWindow, picker: State<'_, PickerState>) -> Result<PickerSession, DriveError> {
    if window.label() != PICKER_LABEL {
        return Err(DriveError::new("forbidden", "선택 창에서만 쓸 수 있어요."));
    }
    let token = picker.0.lock().unwrap().as_mut().and_then(|p| p.token.take());
    match (token, picker_api_key(), picker_app_id()) {
        (Some(token), Some(key), Some(app_id)) => Ok(PickerSession { token, api_key: key.to_string(), app_id }),
        _ => Err(DriveError::new("expired", "선택 창을 다시 열어 주세요.")),
    }
}

#[tauri::command]
fn drive_picker_done(window: WebviewWindow, picker: State<'_, PickerState>, ids: Option<Vec<String>>) {
    if window.label() != PICKER_LABEL {
        return;
    }
    if let Some(p) = picker.0.lock().unwrap().take() {
        let _ = p.tx.send(ids.map(|v| v.into_iter().take(drive::MAX_PICKED).collect()));
    }
    let _ = window.destroy();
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
    mode: ShareMode,
    emails: Vec<String>,
) -> Result<Vec<ShareOutcome>, DriveError> {
    drive.share(&jwt, file_ids, mode, emails).await
}

#[tauri::command]
async fn drive_disconnect(drive: State<'_, Drive>, jwt: String) -> Result<(), DriveError> {
    drive.disconnect(&jwt).await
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
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|_| "업데이트를 설치하지 못했어요. 잠시 뒤 다시 시도해 주세요.".to_string())?;
    app.restart();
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
        drive::default_vault(),
    );
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(drive)
        .manage(PickerState::default())
        .on_window_event(|w, e| {
            // 선택 창을 X로 닫으면 취소로 쳐요.
            if w.label() == PICKER_LABEL && matches!(e, tauri::WindowEvent::Destroyed) {
                if let Some(p) = w.app_handle().state::<PickerState>().0.lock().unwrap().take() {
                    let _ = p.tx.send(None);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            drive_status,
            drive_pick,
            drive_connect,
            drive_open_picker,
            drive_picker_session,
            drive_picker_done,
            drive_cancel,
            drive_share,
            drive_disconnect,
            app_update_check,
            app_update_install,
            app_version
        ])
        .run(tauri::generate_context!())
        .expect("error while running 5CIENCE");
}
