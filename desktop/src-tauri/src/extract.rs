//! 시험지·답지 파일에서 글자만 꺼내요 (정답 자동 입력용).
//!
//! - PDF: 글자 정보가 들어 있는 PDF만 읽어요. 스캔한 그림 PDF는 글자가 없어서 못 읽어요.
//! - HWP(한글 5.0): OLE 복합 파일의 BodyText/Section* 레코드에서 문단 글자(HWPTAG_PARA_TEXT)를 꺼내요.
//!   표 칸도 각각 문단이라 한 줄씩 나와요.
//! - HWPX·DOCX: zip 안의 XML에서 글자 태그만 모아요.
//! - 정답 찾기(어느 번호에 어느 답인지)는 화면(index.html findAnswerKeys)이 해요. 여기서는 글자만 돌려줘요.

use std::io::{Cursor, Read};

/// 돌려줄 글자 최대 길이 (화면에서 정답을 찾기엔 충분해요)
const MAX_TEXT: usize = 2_000_000;

pub fn text_from_bytes(bytes: &[u8], mime: &str, name: &str) -> Result<String, String> {
    let lower = name.to_lowercase();
    let kind = if bytes.starts_with(b"%PDF") || mime == "application/pdf" {
        "pdf"
    } else if bytes.starts_with(&[0xD0, 0xCF, 0x11, 0xE0]) {
        "hwp"
    } else if bytes.starts_with(b"PK") {
        if lower.ends_with(".docx") || mime.contains("wordprocessingml") {
            "docx"
        } else {
            "hwpx"
        }
    } else if mime.starts_with("text/") || lower.ends_with(".txt") {
        "txt"
    } else if mime.starts_with("image/") {
        return Err("사진 파일은 글자를 읽을 수 없어요. PDF나 한글 파일로 올려 주세요.".into());
    } else {
        return Err("PDF·한글(HWP·HWPX)·워드 파일만 정답을 찾을 수 있어요.".into());
    };
    let text = match kind {
        "pdf" => pdf_text(bytes)?,
        "hwp" => hwp_text(bytes)?,
        "docx" => zip_xml_text(bytes, |n| n == "word/document.xml", "w:t", "w:p", "w:tab")?,
        "hwpx" => zip_xml_text(bytes, |n| n.starts_with("Contents/section") && n.ends_with(".xml"), "hp:t", "hp:p", "hp:tab")?,
        _ => String::from_utf8_lossy(bytes).into_owned(),
    };
    let mut text = text.replace('\0', "");
    if text.len() > MAX_TEXT {
        let mut cut = MAX_TEXT;
        while !text.is_char_boundary(cut) {
            cut -= 1;
        }
        text.truncate(cut);
    }
    if text.trim().is_empty() {
        return Err(if kind == "pdf" {
            "이 PDF에는 글자 정보가 없어요(스캔한 그림 PDF). 한글 원본이나 글자가 들어 있는 PDF로 올려 주세요.".into()
        } else {
            "파일에서 글자를 찾지 못했어요.".into()
        });
    }
    Ok(text)
}

fn pdf_text(bytes: &[u8]) -> Result<String, String> {
    let owned = bytes.to_vec();
    // 이상한 PDF에서 라이브러리가 멈추듯 panic 하는 경우가 있어서 막아 둬요.
    let prev = std::panic::take_hook();
    std::panic::set_hook(Box::new(|_| {}));
    let r = std::panic::catch_unwind(move || pdf_extract::extract_text_from_mem(&owned));
    std::panic::set_hook(prev);
    match r {
        Ok(Ok(t)) => Ok(t),
        Ok(Err(_)) | Err(_) => Err("PDF를 읽지 못했어요. 암호가 걸렸거나 손상된 PDF일 수 있어요.".into()),
    }
}

// ---------- HWP 5.0 ----------

const HWPTAG_PARA_TEXT: u32 = 0x10 + 51;

fn hwp_text(bytes: &[u8]) -> Result<String, String> {
    let bad = || "한글(HWP) 파일을 읽지 못했어요.".to_string();
    let mut comp = cfb::CompoundFile::open(Cursor::new(bytes)).map_err(|_| bad())?;
    let mut header = Vec::new();
    comp.open_stream("/FileHeader").map_err(|_| bad())?.read_to_end(&mut header).map_err(|_| bad())?;
    if header.len() < 40 || !header.starts_with(b"HWP Document File") {
        return Err(bad());
    }
    let props = u32::from_le_bytes([header[36], header[37], header[38], header[39]]);
    if props & 0b10 != 0 {
        return Err("암호가 걸린 한글 파일은 읽을 수 없어요.".into());
    }
    if props & 0b100 != 0 {
        return Err("배포용(복사 금지) 한글 파일은 읽을 수 없어요. 원본 파일로 올려 주세요.".into());
    }
    let compressed = props & 1 != 0;
    let mut out = String::new();
    for i in 0..1000 {
        let path = format!("/BodyText/Section{i}");
        if !comp.exists(&path) {
            break;
        }
        let mut raw = Vec::new();
        comp.open_stream(&path).map_err(|_| bad())?.read_to_end(&mut raw).map_err(|_| bad())?;
        let data = if compressed {
            let mut d = Vec::new();
            flate2::read::DeflateDecoder::new(&raw[..]).take(200_000_000).read_to_end(&mut d).map_err(|_| bad())?;
            d
        } else {
            raw
        };
        hwp_section_text(&data, &mut out);
        if out.len() > MAX_TEXT {
            break;
        }
    }
    Ok(out)
}

/// 레코드: 머리 4바이트 = 태그(10비트)·수준(10비트)·크기(12비트, 0xFFF면 다음 4바이트가 크기)
pub fn hwp_section_text(data: &[u8], out: &mut String) {
    let mut p = 0usize;
    while p + 4 <= data.len() {
        let h = u32::from_le_bytes([data[p], data[p + 1], data[p + 2], data[p + 3]]);
        p += 4;
        let tag = h & 0x3FF;
        let mut size = (h >> 20) as usize;
        if size == 0xFFF {
            if p + 4 > data.len() {
                break;
            }
            size = u32::from_le_bytes([data[p], data[p + 1], data[p + 2], data[p + 3]]) as usize;
            p += 4;
        }
        if p + size > data.len() {
            break;
        }
        if tag == HWPTAG_PARA_TEXT {
            para_text(&data[p..p + size], out);
            out.push('\n');
        }
        p += size;
    }
}

/// 문단 글자(UTF-16LE). 0~31은 제어 문자: 일부는 한 글자, 나머지(표·그림·각주 등)는 8글자 자리를 차지해요.
fn para_text(b: &[u8], out: &mut String) {
    let w: Vec<u16> = b.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    let mut i = 0;
    let mut units: Vec<u16> = Vec::new();
    let flush = |units: &mut Vec<u16>, out: &mut String| {
        if !units.is_empty() {
            out.push_str(&String::from_utf16_lossy(units));
            units.clear();
        }
    };
    while i < w.len() {
        let c = w[i];
        if c < 32 {
            flush(&mut units, out);
            match c {
                0 | 24..=29 => i += 1,
                10 | 13 => {
                    out.push('\n');
                    i += 1
                }
                30 | 31 => {
                    out.push(' ');
                    i += 1
                }
                9 => {
                    out.push('\t');
                    i += 8
                }
                _ => {
                    out.push(' ');
                    i += 8
                }
            }
        } else {
            units.push(c);
            i += 1;
        }
    }
    flush(&mut units, out);
}

// ---------- zip 안 XML (HWPX·DOCX) ----------

fn zip_xml_text(bytes: &[u8], want: impl Fn(&str) -> bool, t: &str, p: &str, tab: &str) -> Result<String, String> {
    let bad = || "파일(zip)을 읽지 못했어요.".to_string();
    let mut z = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|_| bad())?;
    let mut names: Vec<String> = z.file_names().filter(|n| want(n)).map(str::to_string).collect();
    // section0, section1, … section10 순서
    names.sort_by_key(|n| (n.len(), n.clone()));
    if names.is_empty() {
        return Err("한글(HWPX)·워드 문서 내용을 찾지 못했어요.".into());
    }
    let mut out = String::new();
    for n in names {
        let mut f = z.by_name(&n).map_err(|_| bad())?;
        let mut xml = String::new();
        (&mut f).take(100_000_000).read_to_string(&mut xml).map_err(|_| bad())?;
        xml_text(&xml, t, p, tab, &mut out);
    }
    Ok(out)
}

/// `<t>…</t>` 안의 글자만 모으고, 문단 `</p>`마다 줄을 바꿔요.
pub fn xml_text(xml: &str, t: &str, p: &str, tab: &str, out: &mut String) {
    let mut depth_t = 0usize;
    let mut rest = xml;
    while let Some(lt) = rest.find('<') {
        if depth_t > 0 {
            out.push_str(&unescape(&rest[..lt]));
        }
        let Some(gt) = rest[lt..].find('>') else { break };
        let tag = &rest[lt + 1..lt + gt];
        rest = &rest[lt + gt + 1..];
        let closing = tag.starts_with('/');
        let self_close = tag.ends_with('/');
        let name = tag.trim_start_matches('/').split(|c: char| c.is_whitespace() || c == '/').next().unwrap_or("");
        if name == t {
            if closing {
                depth_t = depth_t.saturating_sub(1);
            } else if !self_close {
                depth_t += 1;
            }
        } else if name == p && (closing || self_close) {
            out.push('\n');
        } else if name == tab {
            out.push('\t');
        }
    }
}

fn unescape(s: &str) -> String {
    if !s.contains('&') {
        return s.to_string();
    }
    let mut out = String::new();
    let mut rest = s;
    while let Some(i) = rest.find('&') {
        out.push_str(&rest[..i]);
        let tail = &rest[i..];
        let Some(j) = tail.find(';').filter(|&j| j <= 10) else {
            out.push('&');
            rest = &tail[1..];
            continue;
        };
        let ent = &tail[1..j];
        let ch = match ent {
            "lt" => Some('<'),
            "gt" => Some('>'),
            "amp" => Some('&'),
            "quot" => Some('"'),
            "apos" => Some('\''),
            _ if ent.starts_with("#x") => u32::from_str_radix(&ent[2..], 16).ok().and_then(char::from_u32),
            _ if ent.starts_with('#') => ent[1..].parse().ok().and_then(char::from_u32),
            _ => None,
        };
        match ch {
            Some(c) => out.push(c),
            None => out.push_str(&tail[..=j]),
        }
        rest = &tail[j + 1..];
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn rec(tag: u32, data: &[u8]) -> Vec<u8> {
        let mut v = Vec::new();
        if data.len() >= 0xFFF {
            v.extend_from_slice(&(tag | (0xFFF << 20)).to_le_bytes());
            v.extend_from_slice(&(data.len() as u32).to_le_bytes());
        } else {
            v.extend_from_slice(&(tag | ((data.len() as u32) << 20)).to_le_bytes());
        }
        v.extend_from_slice(data);
        v
    }
    fn utf16(s: &str) -> Vec<u8> {
        s.encode_utf16().flat_map(|u| u.to_le_bytes()).collect()
    }

    /// 실제 한글 파일 구조(압축 OLE)를 흉내 내서 만든 HWP를 읽어요.
    #[test]
    fn reads_hwp_with_table_control() {
        let mut sec = Vec::new();
        sec.extend(rec(66, &[0; 22])); // 문단 머리
        sec.extend(rec(HWPTAG_PARA_TEXT, &utf16("빠른 정답\r")));
        // 표 컨트롤(11)은 8글자 자리: 11, 6글자 정보, 11
        let mut ctrl = utf16("");
        for u in [11u16, 0x6c74, 0x2062, 0, 0, 0, 0, 11] {
            ctrl.extend(u.to_le_bytes());
        }
        sec.extend(rec(HWPTAG_PARA_TEXT, &ctrl));
        for cell in ["1", "2", "3", "③", "①", "②|④"] {
            sec.extend(rec(HWPTAG_PARA_TEXT, &utf16(cell)));
        }
        let mut z = flate2::write::DeflateEncoder::new(Vec::new(), flate2::Compression::default());
        z.write_all(&sec).unwrap();
        let body = z.finish().unwrap();

        let mut header = vec![0u8; 256];
        header[..17].copy_from_slice(b"HWP Document File");
        header[36] = 1; // 압축
        let mut comp = cfb::CompoundFile::create(Cursor::new(Vec::new())).unwrap();
        comp.create_stream("/FileHeader").unwrap().write_all(&header).unwrap();
        comp.create_storage("/BodyText").unwrap();
        comp.create_stream("/BodyText/Section0").unwrap().write_all(&body).unwrap();
        comp.flush().unwrap();
        let bytes = comp.into_inner().into_inner();

        let t = text_from_bytes(&bytes, "application/x-hwp", "답지.hwp").unwrap();
        let lines: Vec<&str> = t.lines().map(str::trim).filter(|l| !l.is_empty()).collect();
        assert_eq!(lines, vec!["빠른 정답", "1", "2", "3", "③", "①", "②|④"]);
    }

    #[test]
    fn distribution_hwp_is_refused() {
        let mut header = vec![0u8; 256];
        header[..17].copy_from_slice(b"HWP Document File");
        header[36] = 0b101;
        let mut comp = cfb::CompoundFile::create(Cursor::new(Vec::new())).unwrap();
        comp.create_stream("/FileHeader").unwrap().write_all(&header).unwrap();
        comp.flush().unwrap();
        let bytes = comp.into_inner().into_inner();
        assert!(text_from_bytes(&bytes, "", "a.hwp").unwrap_err().contains("배포용"));
    }

    #[test]
    fn reads_hwpx_and_docx() {
        let mut buf = Cursor::new(Vec::new());
        {
            let mut z = zip::ZipWriter::new(&mut buf);
            let o = zip::write::SimpleFileOptions::default();
            z.start_file("Contents/section0.xml", o).unwrap();
            z.write_all("<hs:sec><hp:p><hp:run><hp:t>1. ③</hp:t></hp:run></hp:p><hp:p><hp:run><hp:t>2.<hp:tab/>&lt;⑤&gt;</hp:t></hp:run></hp:p></hs:sec>".as_bytes()).unwrap();
            z.start_file("mimetype", o).unwrap();
            z.write_all(b"application/hwp+zip").unwrap();
            z.finish().unwrap();
        }
        let t = text_from_bytes(buf.get_ref(), "", "a.hwpx").unwrap();
        assert_eq!(t, "1. ③\n2.\t<⑤>\n");

        let mut buf = Cursor::new(Vec::new());
        {
            let mut z = zip::ZipWriter::new(&mut buf);
            z.start_file("word/document.xml", zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all("<w:body><w:p><w:r><w:t xml:space=\"preserve\">1 ④ </w:t></w:r><w:r><w:t>2 ②</w:t></w:r></w:p></w:body>".as_bytes()).unwrap();
            z.finish().unwrap();
        }
        let t = text_from_bytes(buf.get_ref(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "a.docx").unwrap();
        assert_eq!(t, "1 ④ 2 ②\n");
    }

    #[test]
    fn images_and_unknown_are_refused() {
        assert!(text_from_bytes(b"\x89PNG....", "image/png", "a.png").is_err());
        assert!(text_from_bytes(b"xxxx", "application/octet-stream", "a.bin").is_err());
        assert!(text_from_bytes(b"%PDF-1.4 broken", "application/pdf", "a.pdf").is_err());
    }
}

/// 실제 파일로 확인할 때: EXTRACT_FILE=경로 cargo test extract_file_from_env -- --nocapture --ignored
#[cfg(test)]
#[test]
#[ignore]
fn extract_file_from_env() {
    let p = std::env::var("EXTRACT_FILE").unwrap();
    let b = std::fs::read(&p).unwrap();
    let out = std::env::var("EXTRACT_OUT").unwrap_or_else(|_| "/tmp/extract.txt".into());
    std::fs::write(&out, text_from_bytes(&b, "", &p).unwrap()).unwrap();
}
