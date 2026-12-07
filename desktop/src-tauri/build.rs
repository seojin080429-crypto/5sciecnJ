fn main() {
    // Google 데스크톱 OAuth 클라이언트는 빌드 환경변수로만 들어와요. 저장소에는 적지 않아요.
    println!("cargo:rerun-if-env-changed=FIVECIENCE_GOOGLE_CLIENT_ID");
    println!("cargo:rerun-if-env-changed=FIVECIENCE_GOOGLE_CLIENT_SECRET");
    println!("cargo:rerun-if-env-changed=FIVECIENCE_GOOGLE_API_KEY");
    tauri_build::build()
}
