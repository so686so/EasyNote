//! SPEC-038: files linked to tabs. The page may only read and write paths the user picked
//! in a file dialog, or that the session remembers as linked; every write goes through a
//! temp file so a failure never leaves a half-written file.

use std::collections::HashSet;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;

use serde::{Deserialize, Serialize};

/// SPEC-038 3.7: larger files are not opened.
pub const MAX_BYTES: u64 = 5 * 1024 * 1024;

/// SPEC-049 3.5: how much of a file the picker reads for its preview.
pub const PEEK_BYTES: usize = 4096;

/// Paths the page is allowed to read and write.
#[derive(Default)]
pub struct Links {
    allowed: Mutex<HashSet<PathBuf>>,
}

impl Links {
    pub fn allow(&self, path: &Path) {
        if let Ok(mut allowed) = self.allowed.lock() {
            allowed.insert(path.to_path_buf());
        }
    }

    pub fn check(&self, path: &str) -> Result<PathBuf, String> {
        let path = PathBuf::from(path);
        match self.allowed.lock() {
            Ok(allowed) if allowed.contains(&path) => Ok(path),
            _ => Err("not-allowed".into()),
        }
    }

    /// Paths the session file remembers as linked (`tabs[].link.path`), and the recently
    /// linked files the picker offers again (`recentLinks`, SPEC-049). The user picked each
    /// of them in a file dialog once.
    pub fn allow_from_session(&self, state: Option<&serde_json::Value>) {
        let tabs = state.and_then(|s| s.get("tabs")).and_then(|t| t.as_array());
        for tab in tabs.into_iter().flatten() {
            if let Some(path) = tab.pointer("/link/path").and_then(|p| p.as_str()) {
                self.allow(Path::new(path));
            }
        }
        let recent = state.and_then(|s| s.get("recentLinks")).and_then(|r| r.as_array());
        for path in recent.into_iter().flatten().filter_map(|p| p.as_str()) {
            self.allow(Path::new(path));
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Encoding {
    Utf8,
    Utf16le,
    Utf16be,
    /// The Korean ANSI code page of old Notepad files; written back the same way.
    Cp949,
}

/// CP949 through the code page tables of Windows (no dependency for them).
#[cfg(windows)]
mod cp949 {
    #[link(name = "kernel32")]
    extern "system" {
        fn MultiByteToWideChar(page: u32, flags: u32, bytes: *const u8, len: i32, wide: *mut u16, wide_len: i32) -> i32;
        fn WideCharToMultiByte(
            page: u32,
            flags: u32,
            wide: *const u16,
            wide_len: i32,
            bytes: *mut u8,
            len: i32,
            default: *const u8,
            used_default: *mut i32,
        ) -> i32;
    }
    const PAGE: u32 = 949;
    const MB_ERR_INVALID_CHARS: u32 = 0x8;
    const WC_NO_BEST_FIT_CHARS: u32 = 0x400;

    /// None when the bytes are not CP949.
    pub fn decode(bytes: &[u8]) -> Option<String> {
        let len = i32::try_from(bytes.len()).ok().filter(|len| *len > 0)?;
        // SAFETY: both calls get pointers and lengths of live buffers of this function.
        unsafe {
            let need = MultiByteToWideChar(PAGE, MB_ERR_INVALID_CHARS, bytes.as_ptr(), len, std::ptr::null_mut(), 0);
            if need <= 0 {
                return None;
            }
            let mut wide = vec![0u16; need as usize];
            let got = MultiByteToWideChar(PAGE, MB_ERR_INVALID_CHARS, bytes.as_ptr(), len, wide.as_mut_ptr(), need);
            if got != need {
                return None;
            }
            String::from_utf16(&wide).ok()
        }
    }

    /// None when the text has a character CP949 does not have.
    pub fn encode(text: &str) -> Option<Vec<u8>> {
        if text.is_empty() {
            return Some(Vec::new());
        }
        let wide: Vec<u16> = text.encode_utf16().collect();
        let len = i32::try_from(wide.len()).ok()?;
        // SAFETY: as above.
        unsafe {
            let mut lost = 0i32;
            let need = WideCharToMultiByte(PAGE, WC_NO_BEST_FIT_CHARS, wide.as_ptr(), len, std::ptr::null_mut(), 0, std::ptr::null(), &mut lost);
            if need <= 0 || lost != 0 {
                return None;
            }
            let mut bytes = vec![0u8; need as usize];
            let got = WideCharToMultiByte(PAGE, WC_NO_BEST_FIT_CHARS, wide.as_ptr(), len, bytes.as_mut_ptr(), need, std::ptr::null(), &mut lost);
            (got == need && lost == 0).then_some(bytes)
        }
    }
}

#[cfg(not(windows))]
mod cp949 {
    pub fn decode(_bytes: &[u8]) -> Option<String> {
        None
    }
    pub fn encode(_text: &str) -> Option<Vec<u8>> {
        None
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Eol {
    Lf,
    Crlf,
}

/// When the file was last changed and how long it is: enough to notice a change from outside.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Stamp {
    pub modified: f64,
    pub size: f64,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct FileText {
    /// The text with `\n` line breaks.
    pub text: String,
    pub eol: Eol,
    pub bom: bool,
    pub encoding: Encoding,
    pub stamp: Stamp,
}

pub fn stamp(path: &Path) -> std::io::Result<Stamp> {
    let meta = fs::metadata(path)?;
    let modified = meta
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map_or(0.0, |d| d.as_millis() as f64);
    Ok(Stamp { modified, size: meta.len() as f64 })
}

/// Bytes of a file as text. `None` when it is not text this app reads (UTF-8, UTF-16 with
/// a byte order mark, or CP949).
pub fn decode(bytes: &[u8]) -> Option<(String, bool, Encoding)> {
    let utf16 = |rest: &[u8], big: bool| {
        if rest.len() % 2 != 0 {
            return None;
        }
        let units: Vec<u16> = rest
            .chunks_exact(2)
            .map(|pair| if big { u16::from_be_bytes([pair[0], pair[1]]) } else { u16::from_le_bytes([pair[0], pair[1]]) })
            .collect();
        String::from_utf16(&units).ok()
    };
    let (text, bom, encoding) = if let Some(rest) = bytes.strip_prefix(&[0xff, 0xfe]) {
        (utf16(rest, false)?, true, Encoding::Utf16le)
    } else if let Some(rest) = bytes.strip_prefix(&[0xfe, 0xff]) {
        (utf16(rest, true)?, true, Encoding::Utf16be)
    } else if let Some(rest) = bytes.strip_prefix(&[0xef, 0xbb, 0xbf]) {
        (String::from_utf8(rest.to_vec()).ok()?, true, Encoding::Utf8)
    } else if let Ok(text) = String::from_utf8(bytes.to_vec()) {
        (text, false, Encoding::Utf8)
    } else {
        // Not UTF-8: old Korean text files are CP949. Many binary files pass as CP949 too,
        // so control characters (other than tab and line breaks) rule a file out.
        let text = cp949::decode(bytes)?;
        if text.chars().any(|c| c.is_control() && !matches!(c, '\t' | '\n' | '\r')) {
            return None;
        }
        (text, false, Encoding::Cp949)
    };
    // A NUL means a binary file that happens to be valid UTF-8.
    if text.contains('\0') {
        return None;
    }
    Some((text, bom, encoding))
}

/// Error "not-cp949": the text has a character that a CP949 file cannot hold.
pub fn encode(text: &str, eol: Eol, bom: bool, encoding: Encoding) -> Result<Vec<u8>, String> {
    let text = match eol {
        Eol::Lf => text.to_owned(),
        Eol::Crlf => text.replace('\n', "\r\n"),
    };
    Ok(match encoding {
        Encoding::Cp949 => cp949::encode(&text).ok_or("not-cp949")?,
        Encoding::Utf8 => {
            let mut bytes = if bom { vec![0xef, 0xbb, 0xbf] } else { Vec::new() };
            bytes.extend_from_slice(text.as_bytes());
            bytes
        }
        Encoding::Utf16le | Encoding::Utf16be => {
            let big = encoding == Encoding::Utf16be;
            let mut bytes: Vec<u8> = if big { vec![0xfe, 0xff] } else { vec![0xff, 0xfe] };
            for unit in text.encode_utf16() {
                bytes.extend_from_slice(&if big { unit.to_be_bytes() } else { unit.to_le_bytes() });
            }
            bytes
        }
    })
}

/// Reads a file as text. Errors the page tells apart: "too-large", "not-text"; anything else
/// is the message of the system.
pub fn read(path: &Path) -> Result<FileText, String> {
    let before = stamp(path).map_err(|e| e.to_string())?;
    if before.size > MAX_BYTES as f64 {
        return Err("too-large".into());
    }
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    let (text, bom, encoding) = decode(&bytes).ok_or("not-text")?;
    let eol = if text.contains("\r\n") { Eol::Crlf } else { Eol::Lf };
    let text = text.replace("\r\n", "\n").replace('\r', "\n");
    Ok(FileText { text, eol, bom, encoding, stamp: before })
}

/// SPEC-049: the start of a file for the preview of the picker. Reads at most `PEEK_BYTES`;
/// a character cut at the end of that part is dropped. Same errors as `read`.
pub fn peek(path: &Path) -> Result<String, String> {
    use std::io::Read;
    let size = stamp(path).map_err(|e| e.to_string())?.size;
    if size > MAX_BYTES as f64 {
        return Err("too-large".into());
    }
    let mut bytes = Vec::with_capacity(PEEK_BYTES);
    fs::File::open(path)
        .and_then(|file| file.take(PEEK_BYTES as u64).read_to_end(&mut bytes))
        .map_err(|e| e.to_string())?;
    let mut cuts = 0;
    if (bytes.len() as f64) < size {
        // Only a part was read. UTF-8 cut inside a character: keep what comes before it.
        if let Err(error) = std::str::from_utf8(&bytes) {
            if error.error_len().is_none() {
                bytes.truncate(error.valid_up_to());
            }
        }
        // UTF-16 or CP949 cut inside a character: up to 3 bytes may be missing.
        cuts = 3.min(bytes.len());
    }
    let (text, _, _) = (0..=cuts).find_map(|cut| decode(&bytes[..bytes.len() - cut])).ok_or("not-text")?;
    Ok(text.replace("\r\n", "\n").replace('\r', "\n"))
}

/// Writes the text the way the file was: its line breaks, byte order mark and encoding.
/// The bytes go to a temp file next to the target first, which then takes its place.
pub fn write(path: &Path, text: &str, eol: Eol, bom: bool, encoding: Encoding) -> Result<Stamp, String> {
    let name = path.file_name().ok_or("no file name")?.to_string_lossy();
    let tmp = path.with_file_name(format!(".{name}.easynote-tmp"));
    // Before anything is created: text that does not fit the encoding leaves the file alone.
    let bytes = encode(text, eol, bom, encoding)?;
    let result = (|| {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(&bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&tmp, path)
    })();
    if let Err(error) = result {
        let _ = fs::remove_file(&tmp);
        return Err(error.to_string());
    }
    stamp(path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    static COUNTER: AtomicU32 = AtomicU32::new(0);

    fn temp_dir() -> PathBuf {
        let n = COUNTER.fetch_add(1, Ordering::SeqCst);
        let dir = std::env::temp_dir().join(format!("easynote-link-test-{}-{n}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn plain_utf8_is_read_with_its_line_breaks_noted() {
        let dir = temp_dir();
        let path = dir.join("a.txt");
        fs::write(&path, "한글\r\n둘째\r\n").unwrap();
        let file = read(&path).unwrap();
        assert_eq!(file.text, "한글\n둘째\n");
        assert_eq!((file.eol, file.bom, file.encoding), (Eol::Crlf, false, Encoding::Utf8));
        assert_eq!(file.stamp.size, 16.0);
    }

    #[test]
    fn crlf_and_byte_order_mark_survive_a_save() {
        let dir = temp_dir();
        let path = dir.join("b.md");
        fs::write(&path, b"\xef\xbb\xbfa\r\nb").unwrap();
        let file = read(&path).unwrap();
        assert_eq!((file.text.as_str(), file.eol, file.bom), ("a\nb", Eol::Crlf, true));
        write(&path, "a\nb\nc", file.eol, file.bom, file.encoding).unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"\xef\xbb\xbfa\r\nb\r\nc");
        // No temp file is left next to it.
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
    }

    #[test]
    fn utf16_with_a_byte_order_mark_goes_there_and_back() {
        let dir = temp_dir();
        let path = dir.join("c.txt");
        let bytes = encode("가\nb", Eol::Crlf, true, Encoding::Utf16le).unwrap();
        assert_eq!(&bytes[..4], [0xff, 0xfe, 0x00, 0xac]);
        fs::write(&path, &bytes).unwrap();
        let file = read(&path).unwrap();
        assert_eq!((file.text.as_str(), file.eol, file.encoding), ("가\nb", Eol::Crlf, Encoding::Utf16le));
        write(&path, &file.text, file.eol, file.bom, file.encoding).unwrap();
        assert_eq!(fs::read(&path).unwrap(), bytes);
        let big = encode("x", Eol::Lf, true, Encoding::Utf16be).unwrap();
        assert_eq!(decode(&big), Some(("x".into(), true, Encoding::Utf16be)));
    }

    #[test]
    fn files_that_are_not_text_are_refused() {
        let dir = temp_dir();
        let path = dir.join("d.bin");
        // The first bytes of a PNG pass as CP949; the control character in them gives it away.
        fs::write(&path, [0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]).unwrap();
        assert_eq!(read(&path), Err("not-text".into()));
        fs::write(&path, b"abc\0def").unwrap();
        assert_eq!(read(&path), Err("not-text".into()));
        // Neither UTF-8 nor CP949 (0xff is no lead byte).
        fs::write(&path, [b'a', 0xff, 0xff, b'b']).unwrap();
        assert_eq!(read(&path), Err("not-text".into()));
    }

    #[cfg(windows)]
    #[test]
    fn cp949_is_read_and_written_back_as_cp949() {
        let dir = temp_dir();
        let path = dir.join("k.txt");
        // "한글\r\n메모" in CP949.
        let bytes = [0xc7, 0xd1, 0xb1, 0xdb, 0x0d, 0x0a, 0xb8, 0xde, 0xb8, 0xf0];
        fs::write(&path, bytes).unwrap();
        let file = read(&path).unwrap();
        assert_eq!((file.text.as_str(), file.eol, file.bom, file.encoding), ("한글\n메모", Eol::Crlf, false, Encoding::Cp949));
        write(&path, &file.text, file.eol, file.bom, file.encoding).unwrap();
        assert_eq!(fs::read(&path).unwrap(), bytes);
        // A character CP949 does not have: nothing is written, the file stays as it was.
        assert_eq!(write(&path, "한글 😀", file.eol, file.bom, file.encoding), Err("not-cp949".into()));
        assert_eq!(fs::read(&path).unwrap(), bytes);
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
    }

    #[test]
    fn files_over_the_limit_are_refused() {
        let dir = temp_dir();
        let path = dir.join("e.txt");
        fs::write(&path, vec![b'a'; MAX_BYTES as usize + 1]).unwrap();
        assert_eq!(read(&path), Err("too-large".into()));
        fs::write(&path, vec![b'a'; MAX_BYTES as usize]).unwrap();
        assert!(read(&path).is_ok());
    }

    #[test]
    fn a_change_from_outside_shows_in_the_stamp() {
        let dir = temp_dir();
        let path = dir.join("f.txt");
        let first = write(&path, "one", Eol::Lf, false, Encoding::Utf8).unwrap();
        assert_eq!(stamp(&path).unwrap(), first);
        fs::write(&path, "longer text").unwrap();
        assert_ne!(stamp(&path).unwrap(), first);
        assert!(stamp(&dir.join("missing.txt")).is_err());
    }

    #[test]
    fn only_allowed_paths_pass() {
        let links = Links::default();
        assert!(links.check("C:\\x\\a.txt").is_err());
        links.allow(Path::new("C:\\x\\a.txt"));
        assert!(links.check("C:\\x\\a.txt").is_ok());
        assert!(links.check("C:\\x\\b.txt").is_err());
        let state = serde_json::json!({ "tabs": [{ "id": 1 }, { "id": 2, "link": { "path": "D:\\n.md" } }] });
        links.allow_from_session(Some(&state));
        assert!(links.check("D:\\n.md").is_ok());
    }

    /// SPEC-039 AC-11: after a drop allowed one file, a path the page makes up is refused,
    /// also one that names the same file another way, and reading and writing it fail.
    #[test]
    fn a_dropped_file_opens_no_other_path() {
        let dir = temp_dir();
        let dropped = dir.join("dropped.md");
        let other = dir.join("other.md");
        fs::write(&dropped, "a").unwrap();
        fs::write(&other, "secret").unwrap();
        let links = Links::default();
        links.allow(&dropped);
        let text = |path: &Path| path.to_string_lossy().into_owned();
        assert!(links.check(&text(&dropped)).is_ok());
        // `.` parts and `/` for `\` are the same path when paths are compared: still the dropped file.
        assert!(links.check(&text(&dir.join(".").join("dropped.md"))).is_ok());
        assert!(links.check(&text(&dropped).replace('\\', "/")).is_ok());
        for made_up in [
            text(&other),
            text(&dir.join("sub").join("..").join("dropped.md")),
            text(&dropped).to_uppercase(),
            format!("{} ", text(&dropped)),
            text(&dir),
            String::new(),
        ] {
            assert_eq!(links.check(&made_up), Err("not-allowed".to_string()), "{made_up}");
        }
        // What the commands do with a refused path: nothing is read and nothing is written.
        assert!(links.check(&text(&other)).and_then(|path| read(&path).map(|_| ())).is_err());
        assert!(links.check(&text(&other)).and_then(|path| write(&path, "x", Eol::Lf, false, Encoding::Utf8)).is_err());
        assert_eq!(fs::read_to_string(&other).unwrap(), "secret");
    }

    /// SPEC-039 AC-11: paths are allowed only from a file dialog (main.rs), the session
    /// (here) and a drop (dropped.rs, the path WebView2 gives). No command takes one from the page.
    #[test]
    fn paths_are_allowed_only_in_known_places() {
        let count = |source: &str| source.matches(".allow(").count();
        assert_eq!(count(include_str!("main.rs")), 2, "main.rs: the open and save dialogs");
        assert_eq!(count(include_str!("dropped.rs")), 1, "dropped.rs: the dropped file");
        for source in [include_str!("preview.rs"), include_str!("path_open.rs"), include_str!("hotkey.rs"), include_str!("session.rs"), include_str!("window_state.rs"), include_str!("fonts.rs")] {
            assert_eq!(count(source), 0);
        }
        // Both dialog calls take the path the dialog returned, not a parameter of the command.
        let main = include_str!("main.rs");
        for at in main.match_indices("links.allow(path)").map(|(i, _)| i) {
            let before = &main[main[..at].rfind("#[tauri::command]").unwrap()..at];
            assert!(before.contains("dialog") || before.contains("pick"), "{before}");
            assert!(!before.contains("path: String"), "{before}");
        }
    }

    #[test]
    fn recent_links_in_the_session_are_allowed() {
        let links = Links::default();
        let state = serde_json::json!({ "tabs": [], "recentLinks": ["E:\\old.md", 3, "F:\\x.txt"] });
        links.allow_from_session(Some(&state));
        assert!(links.check("E:\\old.md").is_ok());
        assert!(links.check("F:\\x.txt").is_ok());
        assert!(links.check("G:\\other.md").is_err());
    }

    #[test]
    fn peek_reads_the_start_and_drops_a_cut_character() {
        let dir = temp_dir();
        let small = dir.join("small.md");
        fs::write(&small, "# 제목\r\n본문\r\n").unwrap();
        assert_eq!(peek(&small).unwrap(), "# 제목\n본문\n");
        // 4096 bytes end one byte into a 3-byte character: the part before it is shown.
        let big = dir.join("big.md");
        let text = "가".repeat(3000);
        fs::write(&big, &text).unwrap();
        assert_eq!(peek(&big).unwrap(), "가".repeat(1365));
        // UTF-16 read in part: the byte order mark and 2047 units.
        let wide = dir.join("wide.txt");
        let mut bytes = vec![0xff, 0xfe];
        for unit in "ab".repeat(3000).encode_utf16() {
            bytes.extend_from_slice(&unit.to_le_bytes());
        }
        fs::write(&wide, &bytes).unwrap();
        assert_eq!(peek(&wide).unwrap(), format!("{}a", "ab".repeat(1023)));
        let binary = dir.join("x.bin");
        fs::write(&binary, [0u8, 159, 146, 150, 0, 1]).unwrap();
        assert_eq!(peek(&binary).unwrap_err(), "not-text");
        assert!(peek(&dir.join("missing.md")).is_err());
    }
}
