//! SPEC-014: session storage. The only way notes are kept, so every write goes through
//! `write_atomic` and every read falls back to the previous copy.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::Serialize;

pub const TAB_COUNT: usize = 5;

fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(suffix);
    PathBuf::from(name)
}

/// Writes to a temp file, then swaps it in. The previous version is kept as `.bak`.
/// If the process dies at any step, either the file or its `.bak` is still complete.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let tmp = with_suffix(path, ".tmp");
    {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
    }
    if path.exists() {
        fs::rename(path, with_suffix(path, ".bak"))?;
    }
    fs::rename(&tmp, path)
}

#[derive(Debug, PartialEq)]
pub enum Loaded {
    /// The file was read.
    Ok(String),
    /// The file was missing or unreadable; the previous copy was used.
    Backup(String),
    /// Neither the file nor a backup exists (first run).
    New,
    /// Files exist but none could be read.
    Unreadable,
}

fn read_text(path: &Path) -> Option<String> {
    let text = fs::read_to_string(path).ok()?;
    // Editors such as Notepad may add a byte order mark.
    Some(match text.strip_prefix('\u{feff}') {
        Some(rest) => rest.to_owned(),
        None => text,
    })
}

pub fn read_with_backup(path: &Path) -> Loaded {
    if let Some(text) = read_text(path) {
        return Loaded::Ok(text);
    }
    let backup = with_suffix(path, ".bak");
    if let Some(text) = read_text(&backup) {
        return Loaded::Backup(text);
    }
    if path.exists() || backup.exists() {
        Loaded::Unreadable
    } else {
        Loaded::New
    }
}

/// Moves a file that could not be read out of the way so a later save cannot destroy it.
/// Returns false if the file is still in place.
fn set_aside_unreadable(path: &Path) -> bool {
    if !path.exists() {
        return true;
    }
    fs::rename(path, with_suffix(path, ".unreadable")).is_ok()
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LoadedTab {
    pub content: String,
    /// "ok" | "backup" | "new" | "unreadable" | "locked"
    /// "locked": the unreadable file could not be set aside, so this tab must not be saved.
    pub status: &'static str,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionData {
    pub tabs: Vec<LoadedTab>,
    /// Contents of session.json, or null when missing or damaged.
    pub state: Option<serde_json::Value>,
    pub dir: String,
}

pub fn tab_path(dir: &Path, id: usize) -> PathBuf {
    dir.join(format!("tab-{id}.md"))
}

pub fn state_path(dir: &Path) -> PathBuf {
    dir.join("session.json")
}

pub fn load_tab(dir: &Path, id: usize) -> LoadedTab {
    let path = tab_path(dir, id);
    match read_with_backup(&path) {
        Loaded::Ok(content) => LoadedTab { content, status: "ok" },
        Loaded::New => LoadedTab { content: String::new(), status: "new" },
        Loaded::Backup(content) => {
            let status = if set_aside_unreadable(&path) { "backup" } else { "locked" };
            LoadedTab { content, status }
        }
        Loaded::Unreadable => {
            let backup = with_suffix(&path, ".bak");
            // Keep the newest unreadable copy; the older one stays as `.bak` if this fails.
            let safe = if path.exists() {
                set_aside_unreadable(&path)
            } else {
                set_aside_unreadable(&backup)
            };
            LoadedTab {
                content: String::new(),
                status: if safe { "unreadable" } else { "locked" },
            }
        }
    }
}

pub fn load_state(dir: &Path) -> Option<serde_json::Value> {
    let path = state_path(dir);
    let parse = |p: &Path| read_text(p).and_then(|t| serde_json::from_str(&t).ok());
    parse(&path).or_else(|| parse(&with_suffix(&path, ".bak")))
}

pub fn load(dir: &Path) -> SessionData {
    SessionData {
        tabs: (1..=TAB_COUNT).map(|id| load_tab(dir, id)).collect(),
        state: load_state(dir),
        dir: dir.to_string_lossy().into_owned(),
    }
}

pub fn save_tab(dir: &Path, id: usize, content: &str) -> Result<(), String> {
    if !(1..=TAB_COUNT).contains(&id) {
        return Err(format!("invalid tab id {id}"));
    }
    write_atomic(&tab_path(dir, id), content.as_bytes()).map_err(|e| e.to_string())
}

pub fn save_state(dir: &Path, state: &serde_json::Value) -> Result<(), String> {
    let text = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
    write_atomic(&state_path(dir), text.as_bytes()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    static COUNTER: AtomicU32 = AtomicU32::new(0);

    /// A fresh empty directory under the system temp folder.
    fn temp_dir() -> PathBuf {
        let n = COUNTER.fetch_add(1, Ordering::SeqCst);
        let dir = std::env::temp_dir().join(format!("lucidnote-test-{}-{n}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn first_run_gives_five_new_empty_tabs() {
        let dir = temp_dir().join("missing");
        let data = load(&dir);
        assert_eq!(data.tabs.len(), 5);
        assert!(data.tabs.iter().all(|t| t.status == "new" && t.content.is_empty()));
        assert!(data.state.is_none());
    }

    #[test]
    fn saved_tab_is_read_back() {
        let dir = temp_dir();
        save_tab(&dir, 2, "한글 메모\n둘째 줄").unwrap();
        let tab = load_tab(&dir, 2);
        assert_eq!(tab, LoadedTab { content: "한글 메모\n둘째 줄".into(), status: "ok" });
        assert_eq!(fs::read_to_string(dir.join("tab-2.md")).unwrap(), "한글 메모\n둘째 줄");
    }

    #[test]
    fn save_keeps_the_previous_version_as_backup() {
        let dir = temp_dir();
        save_tab(&dir, 1, "first").unwrap();
        save_tab(&dir, 1, "second").unwrap();
        assert_eq!(fs::read_to_string(dir.join("tab-1.md")).unwrap(), "second");
        assert_eq!(fs::read_to_string(dir.join("tab-1.md.bak")).unwrap(), "first");
        assert!(!dir.join("tab-1.md.tmp").exists());
    }

    #[test]
    fn deleted_file_is_restored_from_backup() {
        let dir = temp_dir();
        save_tab(&dir, 2, "first").unwrap();
        save_tab(&dir, 2, "second").unwrap();
        fs::remove_file(dir.join("tab-2.md")).unwrap();
        assert_eq!(load_tab(&dir, 2), LoadedTab { content: "first".into(), status: "backup" });
    }

    #[test]
    fn interrupted_swap_is_restored_from_backup() {
        // State after a crash between the two renames: only .bak and .tmp exist.
        let dir = temp_dir();
        fs::write(dir.join("tab-3.md.bak"), "previous").unwrap();
        fs::write(dir.join("tab-3.md.tmp"), "half writ").unwrap();
        assert_eq!(load_tab(&dir, 3), LoadedTab { content: "previous".into(), status: "backup" });
    }

    #[test]
    fn unreadable_file_falls_back_to_backup_and_is_kept_aside() {
        let dir = temp_dir();
        save_tab(&dir, 4, "good").unwrap();
        save_tab(&dir, 4, "newer").unwrap();
        fs::write(dir.join("tab-4.md"), [0xff, 0xfe, 0x00, 0xc3]).unwrap(); // not UTF-8
        assert_eq!(load_tab(&dir, 4), LoadedTab { content: "good".into(), status: "backup" });
        // The damaged bytes survive a later save.
        save_tab(&dir, 4, "after").unwrap();
        assert_eq!(fs::read(dir.join("tab-4.md.unreadable")).unwrap(), [0xff, 0xfe, 0x00, 0xc3]);
    }

    #[test]
    fn unreadable_file_without_backup_is_not_overwritten() {
        let dir = temp_dir();
        fs::write(dir.join("tab-5.md"), [0xff, 0xff]).unwrap();
        let tab = load_tab(&dir, 5);
        assert_eq!(tab, LoadedTab { content: String::new(), status: "unreadable" });
        save_tab(&dir, 5, "new text").unwrap();
        assert_eq!(fs::read(dir.join("tab-5.md.unreadable")).unwrap(), [0xff, 0xff]);
    }

    #[test]
    fn byte_order_mark_and_crlf_are_accepted() {
        let dir = temp_dir();
        fs::write(dir.join("tab-1.md"), "\u{feff}a\r\nb").unwrap();
        assert_eq!(load_tab(&dir, 1).content, "a\r\nb");
    }

    #[test]
    fn damaged_state_does_not_affect_tabs() {
        let dir = temp_dir();
        save_tab(&dir, 1, "note").unwrap();
        fs::write(state_path(&dir), "{ not json").unwrap();
        let data = load(&dir);
        assert!(data.state.is_none());
        assert_eq!(data.tabs[0].content, "note");
    }

    #[test]
    fn damaged_state_falls_back_to_its_backup() {
        let dir = temp_dir();
        save_state(&dir, &serde_json::json!({ "activeTab": 1 })).unwrap();
        save_state(&dir, &serde_json::json!({ "activeTab": 2 })).unwrap();
        fs::write(state_path(&dir), "garbage").unwrap();
        assert_eq!(load_state(&dir), Some(serde_json::json!({ "activeTab": 1 })));
    }

    #[test]
    fn invalid_tab_id_is_rejected() {
        let dir = temp_dir();
        assert!(save_tab(&dir, 0, "x").is_err());
        assert!(save_tab(&dir, 6, "x").is_err());
    }
}
