#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod drive;

use drive::{Drive, DriveError, DriveStatus, Endpoints, GoogleClient, PickResult, ShareMode, ShareOutcome};
use tauri::State;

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

fn main() {
    let drive = Drive::new(
        GoogleClient::from_build(),
        Endpoints::google(SUPABASE_URL, SUPABASE_KEY),
        drive::default_vault(),
    );
    tauri::Builder::default()
        .manage(drive)
        .invoke_handler(tauri::generate_handler![
            drive_status,
            drive_pick,
            drive_cancel,
            drive_share,
            drive_disconnect
        ])
        .run(tauri::generate_context!())
        .expect("error while running 5CIENCE");
}
