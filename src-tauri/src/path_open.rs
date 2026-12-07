//! SPEC-021: what a Ctrl+clicked path or address is, and opening it. Local paths are only
//! shown in File Explorer (a file is selected, never run); addresses go to the program
//! Windows has for them (the browser for web addresses, for example VLC for RTSP).

use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

use serde::Serialize;

/// SPEC-021 3.5: a network path that does not answer in this time is taken as missing.
const LOOK_TIMEOUT: Duration = Duration::from_secs(2);

#[derive(Serialize, Debug, PartialEq)]
pub struct Inspected {
    /// Which reading exists (the longest one); None when none does.
    pub index: Option<usize>,
    /// The path as it is shown and opened: the existing one, or the shortest reading.
    pub path: String,
    /// "folder", "file", "parent" (a file name that is not there, in a folder that is) or "missing".
    pub kind: &'static str,
    /// For "parent": the folder the file would be in, as it is opened.
    pub folder: Option<String>,
}

/// `%NAME%` replaced by the value of the environment variable; unknown names are left as they are.
pub fn expand_env(text: &str) -> String {
    let mut out = String::new();
    let mut rest = text;
    while let Some(start) = rest.find('%') {
        out.push_str(&rest[..start]);
        let after = &rest[start + 1..];
        match after.find('%') {
            Some(end) if end > 0 && after[..end].chars().all(|c| c.is_ascii_alphanumeric() || c == '_') => {
                let name = &after[..end];
                match std::env::var(name) {
                    Ok(value) => out.push_str(&value),
                    Err(_) => {
                        out.push('%');
                        out.push_str(name);
                        out.push('%');
                    }
                }
                rest = &after[end + 1..];
            }
            _ => {
                out.push('%');
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

/// The path a reading stands for: `file:` addresses turned into paths, environment variables
/// filled in, and relative paths joined to the folder of the linked file (`base`).
pub fn resolve(text: &str, base: Option<&str>) -> Option<PathBuf> {
    if text.len() >= 5 && text[..5].eq_ignore_ascii_case("file:") {
        return tauri::Url::parse(text).ok()?.to_file_path().ok();
    }
    let path = PathBuf::from(expand_env(text));
    if text.starts_with("./") || text.starts_with(".\\") || text.starts_with("../") || text.starts_with("..\\") {
        let folder = Path::new(base?).parent()?;
        return Some(folder.join(path));
    }
    Some(path)
}

/// The full path without the `\\?\` that canonicalize puts in front (File Explorer does not take it).
fn plain(path: &Path) -> String {
    let full = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let text = full.to_string_lossy().into_owned();
    if let Some(rest) = text.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{rest}")
    } else if let Some(rest) = text.strip_prefix(r"\\?\") {
        rest.to_string()
    } else {
        text
    }
}

/// Looks at the readings, longest first, and tells which one exists and what it is.
pub fn inspect(candidates: &[String], base: Option<&str>) -> Inspected {
    for (index, text) in candidates.iter().enumerate().rev() {
        let Some(path) = resolve(text, base) else { continue };
        if let Ok(meta) = std::fs::metadata(&path) {
            let kind = if meta.is_dir() { "folder" } else { "file" };
            return Inspected { index: Some(index), path: plain(&path), kind, folder: None };
        }
    }
    let resolved = candidates.first().and_then(|text| resolve(text, base));
    let shown = resolved
        .as_ref()
        .map(|path| path.to_string_lossy().into_owned())
        .or_else(|| candidates.first().cloned())
        .unwrap_or_default();
    // SPEC-021 3.7: the last part names a file (it has an extension) that is not there, but
    // the folder it would be in is: that folder can still be opened.
    if let Some(path) = &resolved {
        let names_a_file = path.extension().is_some_and(|ext| !ext.is_empty());
        if let (true, Some(parent)) = (names_a_file, path.parent()) {
            if std::fs::metadata(parent).is_ok_and(|meta| meta.is_dir()) {
                return Inspected { index: None, path: shown, kind: "parent", folder: Some(plain(parent)) };
            }
        }
    }
    Inspected { index: None, path: shown, kind: "missing", folder: None }
}

/// SPEC-021 3.1: asked once, when the popup is about to open. Done on its own thread so that
/// a network path that does not answer never stops the app.
#[tauri::command]
pub async fn inspect_path(candidates: Vec<String>, base: Option<String>) -> Inspected {
    let (send, receive) = mpsc::channel();
    let first = candidates.first().cloned().unwrap_or_default();
    std::thread::spawn(move || {
        let _ = send.send(inspect(&candidates, base.as_deref()));
    });
    receive
        .recv_timeout(LOOK_TIMEOUT)
        .unwrap_or(Inspected { index: None, path: first, kind: "missing", folder: None })
}

/// An address that may be handed to Windows: http(s), or another `name://host` address.
/// `file:` and addresses without `//` (such as `ms-settings:`) are never handed over.
pub fn openable_address(text: &str) -> Option<String> {
    let url = tauri::Url::parse(text).ok()?;
    let scheme = url.scheme();
    if scheme == "file" || !text[scheme.len()..].starts_with("://") {
        return None;
    }
    url.host_str().filter(|host| !host.is_empty())?;
    Some(url.to_string())
}

/// SPEC-021 3.3 `웹으로 열기`.
#[tauri::command]
pub fn open_address(url: String) -> Result<(), String> {
    let address = openable_address(&url).ok_or("not an address that can be opened")?;
    #[cfg(windows)]
    return win::shell_open(&address, None);
    #[cfg(not(windows))]
    {
        let _ = address;
        Err("not supported on this system".into())
    }
}

/// SPEC-021 3.3 `폴더 열기`: a folder is opened, a file is selected in its folder. The file
/// itself is never opened: File Explorer is the program that is started.
#[tauri::command]
pub fn reveal_path(path: String) -> Result<(), String> {
    let meta = std::fs::metadata(&path).map_err(|e| e.to_string())?;
    let shown = plain(Path::new(&path));
    let arguments = if meta.is_dir() { format!("\"{shown}\"") } else { format!("/select,\"{shown}\"") };
    #[cfg(windows)]
    return win::shell_open("explorer.exe", Some(&arguments));
    #[cfg(not(windows))]
    {
        let _ = arguments;
        Err("not supported on this system".into())
    }
}

#[cfg(windows)]
mod win {
    use std::ffi::c_void;

    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(
            hwnd: *mut c_void,
            operation: *const u16,
            file: *const u16,
            parameters: *const u16,
            directory: *const u16,
            show: i32,
        ) -> isize;
    }

    const SW_SHOWNORMAL: i32 = 1;

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub fn shell_open(file: &str, parameters: Option<&str>) -> Result<(), String> {
        let (operation, file) = (wide("open"), wide(file));
        let parameters = parameters.map(wide);
        let result = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                operation.as_ptr(),
                file.as_ptr(),
                parameters.as_ref().map_or(std::ptr::null(), |p| p.as_ptr()),
                std::ptr::null(),
                SW_SHOWNORMAL,
            )
        };
        // Values up to 32 are error codes.
        if result > 32 {
            Ok(())
        } else {
            Err(format!("could not open ({result})"))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("easynote-path-open-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn fills_in_environment_variables_and_leaves_unknown_ones() {
        std::env::set_var("EASYNOTE_TEST_DIR", r"C:\x");
        assert_eq!(expand_env(r"%EASYNOTE_TEST_DIR%\a"), r"C:\x\a");
        assert_eq!(expand_env(r"%NO_SUCH_VAR_EASYNOTE%\a"), r"%NO_SUCH_VAR_EASYNOTE%\a");
        assert_eq!(expand_env("100% sure"), "100% sure");
    }

    #[test]
    fn turns_file_addresses_and_relative_paths_into_paths() {
        assert_eq!(resolve("file:///C:/work/a%20b.txt", None), Some(PathBuf::from(r"C:\work\a b.txt")));
        assert_eq!(resolve("./img/a.png", Some(r"D:\notes\memo.md")), Some(PathBuf::from(r"D:\notes\./img/a.png")));
        assert_eq!(resolve("./img/a.png", None), None);
    }

    #[test]
    fn takes_the_longest_reading_that_exists() {
        let dir = scratch("longest");
        std::fs::create_dir_all(dir.join("My Files")).unwrap();
        std::fs::write(dir.join("My Files").join("a.md"), "x").unwrap();
        let root = dir.to_string_lossy().into_owned();
        let candidates = vec![format!(r"{root}\My"), format!(r"{root}\My Files\a.md"), format!(r"{root}\My Files\a.md 참고")];
        let found = inspect(&candidates, None);
        assert_eq!(found.index, Some(1));
        assert_eq!(found.kind, "file");
        assert!(found.path.ends_with(r"My Files\a.md"), "{}", found.path);
        assert!(!found.path.starts_with(r"\\?\"));
        let folder = inspect(&[format!(r"{root}\My Files")], None);
        assert_eq!(folder.kind, "folder");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn tells_a_missing_path_and_shows_the_shortest_reading() {
        let found = inspect(&[r"Z:\no\such".to_string(), r"Z:\no\such path".to_string()], None);
        assert_eq!(found, Inspected { index: None, path: r"Z:\no\such".into(), kind: "missing", folder: None });
    }

    #[test]
    fn opens_the_folder_of_a_file_that_is_not_there() {
        let dir = scratch("parent");
        let root = dir.to_string_lossy().into_owned();
        let found = inspect(&[format!(r"{root}\gone.png")], None);
        assert_eq!(found.kind, "parent");
        let name = dir.file_name().unwrap().to_string_lossy().into_owned();
        assert!(found.folder.as_deref().is_some_and(|f| f.ends_with(&name)), "{:?}", found.folder);
        // Without an extension the last part may be a folder: missing.
        assert_eq!(inspect(&[format!(r"{root}\gone")], None).kind, "missing");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn hands_over_only_name_slash_slash_addresses() {
        assert!(openable_address("https://www.google.com").is_some());
        assert!(openable_address("rtsp://192.168.0.10:554/stream").is_some());
        assert!(openable_address("ftp://server/file").is_some());
        assert_eq!(openable_address("file:///C:/Windows/notepad.exe"), None);
        assert_eq!(openable_address("ms-settings:display"), None);
        assert_eq!(openable_address("not an address"), None);
    }
}
