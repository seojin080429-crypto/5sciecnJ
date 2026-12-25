//! 업데이트가 안 될 때 이유와 할 일을 알려 줘요 (2026-12-25 정서진 "업데이트 하려는데 왜 자꾸 이러냐").
//! 전에는 어떤 이유든 '잠시 뒤 다시 시도해 주세요'만 떠서, 다시 해도 안 되는 경우에도 계속 누르게 됐어요.
use std::io::ErrorKind;
use tauri_plugin_updater::Error;

const APPS: &str = "문제은행을 끄고, Finder의 '응용 프로그램' 폴더에 있는 5CIENCE-Bank를 열어 주세요. 거기에 없으면 지금 연 5CIENCE-Bank를 '응용 프로그램' 폴더로 옮긴 뒤 거기서 열어 주세요.";

/// 맥: 설치 디스크(.dmg) 안에서 열었거나, 내려받은 자리에서 바로 열어 macOS가 읽기 전용 자리로 돌린 경우.
/// 이때는 프로그램 파일을 바꿀 수 없어서 몇 번을 눌러도 업데이트가 안 돼요. exe = 지금 돌고 있는 실행 파일 자리
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn bad_place(exe: &str) -> Option<String> {
    (exe.starts_with("/Volumes/") || exe.contains("/AppTranslocation/"))
        .then(|| format!("문제은행을 '응용 프로그램' 폴더가 아닌 곳에서 열어서 업데이트할 수 없어요. {APPS}"))
}

/// 권한 오류(PermissionDenied): 맥 업데이터는 파일을 바꾸다 막히면 관리자 암호를 묻고 다시 하는데, 그것도 실패했다는 뜻이에요.
/// 맥 '앱 관리'(다른 앱을 바꾸지 못하게 하는 보호)가 막으면 암호를 넣어도 안 돼요. 이 앱은 개발자 서명이 없어서 걸리기 쉬워요.
/// 설치하다 난 오류를 쉬운 말로. 끝에 원래 오류 글을 붙여서 화면 사진만으로도 원인을 알 수 있게 해요.
pub fn install(e: &Error) -> String {
    let why = match e {
        Error::Reqwest(_) | Error::Network(_) => "새 버전을 내려받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.".to_string(),
        Error::Minisign(_) | Error::Base64(_) | Error::SignatureUtf8(_) | Error::SignedVersionMismatch { .. } => {
            "내려받은 파일이 올바르지 않아서 설치하지 않았어요. '문제 보내기'로 알려 주세요.".to_string()
        }
        Error::TempDirNotOnSameMountPoint => format!("지금 연 자리에서는 업데이트할 수 없어요. {APPS}"),
        Error::Io(x) if x.kind() == ErrorKind::ReadOnlyFilesystem => format!("지금 연 자리에서는 업데이트할 수 없어요. {APPS}"),
        Error::Io(x) if x.kind() == ErrorKind::PermissionDenied => "컴퓨터가 프로그램 파일을 바꾸지 못하게 막았어요.".to_string(),
        Error::Io(x) if x.kind() == ErrorKind::StorageFull => "저장 공간이 모자라요. 공간을 비우고 다시 눌러 주세요.".to_string(),
        _ => "업데이트를 설치하지 못했어요. 잠시 뒤 다시 시도해 주세요.".to_string(),
    };
    format!("{why}\n\n(자세한 이유: {e})")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn place() {
        assert!(bad_place("/Volumes/5CIENCE-Bank/5CIENCE-Bank.app/Contents/MacOS/5cience-bank").is_some());
        assert!(bad_place("/private/var/folders/ab/T/AppTranslocation/1-2/d/5CIENCE-Bank.app/Contents/MacOS/5cience-bank").is_some());
        assert!(bad_place("/Applications/5CIENCE-Bank.app/Contents/MacOS/5cience-bank").is_none());
        assert!(bad_place("/Users/a/Applications/5CIENCE-Bank.app/Contents/MacOS/5cience-bank").is_none());
        assert!(bad_place("C:\\Users\\a\\AppData\\Local\\5CIENCE-Bank\\5cience-bank.exe").is_none());
    }
    #[test]
    fn why() {
        let io = |k| install(&Error::Io(std::io::Error::new(k, "x")));
        assert!(io(ErrorKind::ReadOnlyFilesystem).contains("응용 프로그램"));
        assert!(install(&Error::TempDirNotOnSameMountPoint).contains("응용 프로그램"));
        assert!(io(ErrorKind::PermissionDenied).contains("막았어요"));
        assert!(io(ErrorKind::StorageFull).contains("저장 공간"));
        assert!(install(&Error::Network("timeout".into())).contains("인터넷") && install(&Error::Network("timeout".into())).contains("timeout"));
        assert!(io(ErrorKind::Other).starts_with("업데이트를 설치하지 못했어요"));
    }
}
