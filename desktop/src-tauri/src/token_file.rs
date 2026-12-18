//! 갱신 토큰을 앱 데이터 폴더에 암호화해 두는 보관함 (맥).
//!
//! 왜: 맥 앱이 임시 서명(ad-hoc)으로 빌드돼서 버전마다 서명이 바뀌어요. 키체인은 서명이 다른 새 버전에
//! 예전 항목을 내주지 않아서, 업데이트할 때마다 Drive 연결이 풀렸어요(2026-12-18 확인).
//! 파일은 서명과 상관없이 같은 사용자 계정이면 읽혀요.
//!
//! - 위치: ~/Library/Application Support/kr.fivecience.desktop/tokens/<서비스>/<운영실 계정 해시>.bin
//! - 폴더 0700, 파일 0600. 같은 맥의 같은 사용자만 읽을 수 있어요.
//! - 내용은 AES-256-GCM으로 암호화해요. 키 = SHA-256(이 맥의 하드웨어 UUID + 설치마다 만든 무작위 값 + 서비스 + 계정).
//!   파일만 다른 컴퓨터로 복사되면(백업 등) 풀 수 없어요.
//! - 평문 토큰은 디스크에 쓰지 않아요. 쓰기는 임시 파일에 쓴 뒤 이름을 바꿔 한 번에 바꿔요.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use rand::RngCore;
use sha2::{Digest, Sha256};

const MAGIC: &[u8; 4] = b"5CT1";
const NONCE_LEN: usize = 12;

pub struct TokenFile {
    dir: PathBuf,
    service: String,
    machine: String,
}

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

#[cfg(unix)]
fn private_dir(p: &Path) -> std::io::Result<()> {
    use std::os::unix::fs::PermissionsExt;
    fs::create_dir_all(p)?;
    fs::set_permissions(p, fs::Permissions::from_mode(0o700))
}
#[cfg(not(unix))]
fn private_dir(p: &Path) -> std::io::Result<()> {
    fs::create_dir_all(p)
}

#[cfg(unix)]
fn write_private(p: &Path, data: &[u8]) -> std::io::Result<()> {
    use std::os::unix::fs::OpenOptionsExt;
    let tmp = p.with_extension("tmp");
    let _ = fs::remove_file(&tmp);
    let mut f = fs::OpenOptions::new().write(true).create_new(true).mode(0o600).open(&tmp)?;
    f.write_all(data)?;
    f.sync_all()?;
    fs::rename(&tmp, p)
}
#[cfg(not(unix))]
fn write_private(p: &Path, data: &[u8]) -> std::io::Result<()> {
    let tmp = p.with_extension("tmp");
    let _ = fs::remove_file(&tmp);
    let mut f = fs::OpenOptions::new().write(true).create_new(true).open(&tmp)?;
    f.write_all(data)?;
    f.sync_all()?;
    fs::rename(&tmp, p)
}

/// 이 맥의 하드웨어 UUID (IOPlatformUUID). 못 읽으면 빈 값: 그때는 설치별 무작위 값만으로 키를 만들어요.
pub fn machine_id() -> String {
    #[cfg(target_os = "macos")]
    {
        if let Ok(out) = std::process::Command::new("/usr/sbin/ioreg").args(["-rd1", "-c", "IOPlatformExpertDevice"]).output() {
            let s = String::from_utf8_lossy(&out.stdout);
            for line in s.lines() {
                if line.contains("\"IOPlatformUUID\"") {
                    if let Some(v) = line.split('"').nth(3) {
                        return v.trim().to_string();
                    }
                }
            }
        }
    }
    String::new()
}

/// 맥 앱 데이터 폴더 (Tauri의 app_data_dir와 같은 곳)
pub fn app_data_dir(identifier: &str) -> Option<PathBuf> {
    let home = std::env::var_os("HOME")?;
    Some(PathBuf::from(home).join("Library/Application Support").join(identifier))
}

impl TokenFile {
    /// `root`: 앱 데이터 폴더. `service`: 보관함 이름(예: google-drive).
    pub fn new(root: &Path, service: &str, machine: String) -> Self {
        Self { dir: root.join("tokens").join(service), service: service.to_string(), machine }
    }

    fn path(&self, uid: &str, ext: &str) -> PathBuf {
        let h = Sha256::digest(format!("{}|{}", self.service, uid).as_bytes());
        self.dir.join(format!("{}.{ext}", hex(&h[..16])))
    }

    /// 설치마다 한 번 만드는 무작위 값. 없으면 만들어요.
    fn salt(&self, create: bool) -> Option<Vec<u8>> {
        let p = self.dir.parent()?.join("salt");
        if let Ok(b) = fs::read(&p) {
            if b.len() == 32 {
                return Some(b);
            }
        }
        if !create {
            return None;
        }
        private_dir(self.dir.parent()?).ok()?;
        let mut b = vec![0u8; 32];
        rand::thread_rng().fill_bytes(&mut b);
        write_private(&p, &b).ok()?;
        Some(b)
    }

    fn cipher(&self, uid: &str, salt: &[u8]) -> Aes256Gcm {
        let mut h = Sha256::new();
        h.update(b"kr.fivecience.desktop token-file v1\0");
        h.update(self.machine.as_bytes());
        h.update([0]);
        h.update(salt);
        h.update(self.service.as_bytes());
        h.update([0]);
        h.update(uid.as_bytes());
        let k = h.finalize();
        Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&k))
    }

    pub fn load(&self, uid: &str) -> Option<String> {
        let b = fs::read(self.path(uid, "bin")).ok()?;
        if b.len() < MAGIC.len() + NONCE_LEN + 16 || &b[..4] != MAGIC {
            return None;
        }
        let salt = self.salt(false)?;
        let (nonce, ct) = b[4..].split_at(NONCE_LEN);
        let pt = self.cipher(uid, &salt).decrypt(Nonce::from_slice(nonce), ct).ok()?;
        String::from_utf8(pt).ok().filter(|t| !t.is_empty())
    }

    pub fn save(&self, uid: &str, token: &str) -> bool {
        let run = || -> Option<()> {
            private_dir(&self.dir).ok()?;
            let salt = self.salt(true)?;
            let mut nonce = [0u8; NONCE_LEN];
            rand::thread_rng().fill_bytes(&mut nonce);
            let ct = self.cipher(uid, &salt).encrypt(Nonce::from_slice(&nonce), token.as_bytes()).ok()?;
            let mut out = Vec::with_capacity(4 + NONCE_LEN + ct.len());
            out.extend_from_slice(MAGIC);
            out.extend_from_slice(&nonce);
            out.extend_from_slice(&ct);
            write_private(&self.path(uid, "bin"), &out).ok()
        };
        run().is_some()
    }

    pub fn clear(&self, uid: &str) {
        let _ = fs::remove_file(self.path(uid, "bin"));
    }

    /// 파일에서 읽고, 없으면 예전 보관함(키체인)을 계정마다 한 번만 읽어 파일로 옮겨요.
    pub fn load_or_migrate(&self, uid: &str, legacy: impl FnOnce() -> Option<String>) -> Option<String> {
        if let Some(t) = self.load(uid) {
            return Some(t);
        }
        if self.legacy_checked(uid) {
            return None;
        }
        let old = legacy().filter(|t| !t.is_empty());
        self.mark_legacy_checked(uid);
        let t = old?;
        let _ = self.save(uid, &t);
        Some(t)
    }

    /// 새로 저장: 이후로는 예전 키체인 값을 보지 않아요.
    pub fn save_new(&self, uid: &str, token: &str) -> bool {
        self.mark_legacy_checked(uid);
        self.save(uid, token)
    }

    /// 연결 끊기: 파일을 지우고 다시 옮겨 오지 않게 표시해요.
    pub fn forget(&self, uid: &str) {
        self.clear(uid);
        self.mark_legacy_checked(uid);
    }

    /// 예전 보관함(키체인)에서 한 번 옮겨 왔는지 표시. 키체인 확인 창이 매번 뜨지 않게 해요.
    pub fn legacy_checked(&self, uid: &str) -> bool {
        self.path(uid, "legacy").exists()
    }
    pub fn mark_legacy_checked(&self, uid: &str) {
        if private_dir(&self.dir).is_ok() {
            let _ = write_private(&self.path(uid, "legacy"), b"1");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("5ct-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&p);
        p
    }

    #[test]
    fn round_trip_and_clear() {
        let root = tmp("rt");
        let f = TokenFile::new(&root, "google-drive", "MAC-1".into());
        assert_eq!(f.load("u1"), None);
        assert!(f.save("u1", "1//refresh-abc"));
        assert_eq!(f.load("u1").as_deref(), Some("1//refresh-abc"));
        assert_eq!(f.load("u2"), None);
        // 다시 써도 바뀐 값이 읽혀요
        assert!(f.save("u1", "1//refresh-new"));
        assert_eq!(f.load("u1").as_deref(), Some("1//refresh-new"));
        f.clear("u1");
        assert_eq!(f.load("u1"), None);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn no_plaintext_on_disk_and_private_perms() {
        let root = tmp("pt");
        let f = TokenFile::new(&root, "google-drive", "MAC-1".into());
        assert!(f.save("u1", "1//SECRET-TOKEN-xyz"));
        for e in fs::read_dir(root.join("tokens/google-drive")).unwrap() {
            let b = fs::read(e.unwrap().path()).unwrap();
            assert!(!String::from_utf8_lossy(&b).contains("SECRET"));
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let p = f.path("u1", "bin");
            assert_eq!(fs::metadata(&p).unwrap().permissions().mode() & 0o777, 0o600);
            assert_eq!(fs::metadata(root.join("tokens/google-drive")).unwrap().permissions().mode() & 0o777, 0o700);
        }
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn other_machine_or_account_cannot_read() {
        let root = tmp("mx");
        let a = TokenFile::new(&root, "google-drive", "MAC-1".into());
        assert!(a.save("u1", "tok"));
        let b = TokenFile::new(&root, "google-drive", "MAC-2".into());
        assert_eq!(b.load("u1"), None);
        // 다른 계정 파일 이름으로 바꿔 넣어도 풀리지 않아요
        fs::copy(a.path("u1", "bin"), a.path("u2", "bin")).unwrap();
        assert_eq!(a.load("u2"), None);
        // 망가진 파일
        fs::write(a.path("u1", "bin"), b"5CT1garbage").unwrap();
        assert_eq!(a.load("u1"), None);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn legacy_marker() {
        let root = tmp("lg");
        let f = TokenFile::new(&root, "google-drive", String::new());
        assert!(!f.legacy_checked("u1"));
        f.mark_legacy_checked("u1");
        assert!(f.legacy_checked("u1"));
        assert!(!f.legacy_checked("u2"));
        let _ = fs::remove_dir_all(&root);
    }
}
