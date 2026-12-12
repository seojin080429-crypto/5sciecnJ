//! 타이핑 중 PC가 잠들지 않게 하기 (정서진 12-13: "타이핑 걸어놓고 노트북 닫고 싶어")
//! - 화면은 꺼져도 돼요. 시스템 잠자기만 막아요.
//! - lid=true 이면 덮개를 닫아도 계속:
//!   윈도: 전원 연결 시 '덮개를 닫을 때' 동작을 잠시 '아무것도 안 함'으로 바꾸고, 끝나면 원래 값으로 되돌려요.
//!   맥: 관리자 암호를 한 번 묻고 pmset disablesleep 1. 작업이 끝나거나 프로그램이 꺼지면 1분 안에 원래대로(0) 돌아가요.
//! 작업이 다 끝나면 JS가 keep_awake(on=false)를 불러요.

use std::sync::Mutex;

#[derive(Default)]
struct St {
    on: bool,
    lid: bool,
    #[cfg(windows)]
    stop: Option<std::sync::mpsc::Sender<()>>,
    #[cfg(windows)]
    lid_old: Option<u32>,
    #[cfg(target_os = "macos")]
    caff: Option<std::process::Child>,
}

static ST: Mutex<Option<St>> = Mutex::new(None);

#[cfg(target_os = "macos")]
const FLAG: &str = "/tmp/5cience-bank-awake";

#[cfg(windows)]
mod win {
    #[link(name = "kernel32")]
    extern "system" {
        pub fn SetThreadExecutionState(flags: u32) -> u32;
    }
    pub const ES_CONTINUOUS: u32 = 0x8000_0000;
    pub const ES_SYSTEM_REQUIRED: u32 = 0x0000_0001;
    pub const ES_AWAYMODE_REQUIRED: u32 = 0x0000_0040;

    fn powercfg(args: &[&str]) -> Result<String, String> {
        use std::os::windows::process::CommandExt;
        let o = std::process::Command::new("powercfg").args(args).creation_flags(0x0800_0000).output().map_err(|e| e.to_string())?;
        if !o.status.success() { return Err(String::from_utf8_lossy(&o.stderr).trim().to_string()); }
        Ok(String::from_utf8_lossy(&o.stdout).to_string())
    }
    /// 지금 '전원 연결 시 덮개 닫을 때' 값(0 아무것도 안 함, 1 절전, 2 최대 절전, 3 종료)
    pub fn lid_get() -> Result<u32, String> {
        let out = powercfg(&["/q", "SCHEME_CURRENT", "SUB_BUTTONS", "LIDACTION"])?;
        // 언어와 상관없이: 0x 로 시작하는 값 중 첫째가 AC, 둘째가 DC 예요
        for line in out.lines() {
            if let Some(i) = line.rfind("0x") {
                let h = line[i + 2..].trim();
                if let Ok(v) = u32::from_str_radix(h, 16) { return Ok(v); }
            }
        }
        Err("덮개 설정을 읽지 못했어요".into())
    }
    pub fn lid_set(v: u32) -> Result<(), String> {
        powercfg(&["/setacvalueindex", "SCHEME_CURRENT", "SUB_BUTTONS", "LIDACTION", &v.to_string()])?;
        powercfg(&["/setactive", "SCHEME_CURRENT"])?;
        Ok(())
    }
}

#[cfg(target_os = "macos")]
fn mac_lid_on() -> Result<(), String> {
    std::fs::write(FLAG, std::process::id().to_string()).map_err(|e| e.to_string())?;
    let pid = std::process::id();
    // 관리자 권한으로 뒤에서: 깃발 파일이 있고 프로그램이 살아 있는 동안만 disablesleep 1
    let sh = format!("pmset -a disablesleep 1; (while [ -f {FLAG} ] && kill -0 {pid} 2>/dev/null; do sleep 20; done; pmset -a disablesleep 0) >/dev/null 2>&1 &");
    let script = format!("do shell script \"{}\" with administrator privileges with prompt \"작업하는 동안 노트북 덮개를 닫아도 계속하려면 암호가 필요해요.\"", sh.replace('\\', "\\\\").replace('"', "\\\""));
    let o = std::process::Command::new("/usr/bin/osascript").arg("-e").arg(script).output().map_err(|e| e.to_string())?;
    if !o.status.success() {
        let _ = std::fs::remove_file(FLAG);
        let e = String::from_utf8_lossy(&o.stderr);
        return Err(if e.contains("-128") { "암호 입력을 취소했어요. 덮개를 닫으면 잠들어요.".into() } else { e.trim().to_string() });
    }
    Ok(())
}

/// on: 잠자기 막기 켜기/끄기, lid: 덮개 닫아도 계속. 돌려주는 글은 알림용(없으면 빈 글).
#[tauri::command]
#[allow(unused_mut, unused_variables)]
pub fn keep_awake(on: bool, lid: bool) -> Result<String, String> {
    let mut g = ST.lock().map_err(|_| "잠금 오류".to_string())?;
    let st = g.get_or_insert_with(St::default);
    let mut note = String::new();
    if on && !st.on {
        #[cfg(windows)]
        {
            let (tx, rx) = std::sync::mpsc::channel::<()>();
            std::thread::spawn(move || unsafe {
                win::SetThreadExecutionState(win::ES_CONTINUOUS | win::ES_SYSTEM_REQUIRED | win::ES_AWAYMODE_REQUIRED);
                let _ = rx.recv();
                win::SetThreadExecutionState(win::ES_CONTINUOUS);
            });
            st.stop = Some(tx);
        }
        #[cfg(target_os = "macos")]
        {
            // -i 잠자기 막기, -s 전원 연결 시 시스템 잠자기 막기, -w 이 프로그램이 꺼지면 같이 끝
            st.caff = std::process::Command::new("/usr/bin/caffeinate").args(["-i", "-s", "-w", &std::process::id().to_string()]).spawn().ok();
        }
        st.on = true;
    }
    if on && lid && !st.lid {
        #[cfg(windows)]
        { match win::lid_get() {
            Ok(old) => {
                if old != 0 { if let Err(e) = win::lid_set(0) { note = format!("덮개 설정을 바꾸지 못했어요: {e}"); } else { st.lid_old = Some(old); st.lid = true; } } else { st.lid = true; }
            }
            Err(e) => note = e,
        } }
        #[cfg(target_os = "macos")]
        { match mac_lid_on() { Ok(()) => st.lid = true, Err(e) => note = e } }
    }
    if !on {
        #[cfg(windows)]
        {
            if let Some(tx) = st.stop.take() { let _ = tx.send(()); }
            if let Some(old) = st.lid_old.take() { if let Err(e) = win::lid_set(old) { note = format!("덮개 설정을 되돌리지 못했어요: {e}"); } }
        }
        #[cfg(target_os = "macos")]
        {
            if let Some(mut c) = st.caff.take() { let _ = c.kill(); let _ = c.wait(); }
            let _ = std::fs::remove_file(FLAG);   // 뒤에서 도는 관리자 작업이 보고 1분 안에 원래대로 돌려요
        }
        st.on = false;
        st.lid = false;
    }
    Ok(note)
}

/// 윈도: 지난번에 프로그램이 갑자기 꺼져 덮개 설정을 못 되돌렸으면 되돌려요(JS가 저장해 둔 값).
#[tauri::command]
pub fn lid_restore(old: u32) -> Result<(), String> {
    #[cfg(windows)]
    { return win::lid_set(old); }
    #[cfg(not(windows))]
    { let _ = old; Ok(()) }
}

/// 윈도: 바꾸기 전 원래 값을 JS가 저장해 두도록 알려 줘요(없으면 null).
#[tauri::command]
pub fn lid_saved() -> Option<u32> {
    #[cfg(windows)]
    { return ST.lock().ok().and_then(|g| g.as_ref().and_then(|s| s.lid_old)); }
    #[cfg(not(windows))]
    { None }
}
