//! SPEC-039: files dropped on the main window. The page gets the content of a dropped file
//! but not its path, so it hands the file objects over (`postMessageWithAdditionalObjects`)
//! and the paths are read here, from WebView2 itself. A path that is allowed for reading and
//! writing this way never is a string the page made up.

use std::path::Path;

use serde::Serialize;
use tauri::{Emitter, Manager, WebviewWindow};

const EVENT: &str = "file-dropped";

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum Dropped {
    File { path: String },
    Many { count: usize },
    Folder,
    /// Not a file on the disk (out of an archive, a mail attachment).
    NoPath,
}

/// What a drop is, from the path of each object in it (empty: it has none).
pub fn sort(paths: &[String], is_dir: impl Fn(&Path) -> bool) -> Option<Dropped> {
    match paths {
        [] => None,
        [one] if one.is_empty() => Some(Dropped::NoPath),
        [one] if is_dir(Path::new(one)) => Some(Dropped::Folder),
        [one] => Some(Dropped::File { path: one.clone() }),
        many => Some(Dropped::Many { count: many.len() }),
    }
}

fn receive(window: &WebviewWindow, paths: &[String]) {
    let Some(dropped) = sort(paths, Path::is_dir) else {
        return;
    };
    if let Dropped::File { path } = &dropped {
        window.state::<crate::link::Links>().allow(Path::new(path));
    }
    // The file manager is in front after a drop; the question that follows is answered
    // with the keyboard.
    let _ = window.set_focus();
    let _ = window.emit_to(window.label(), EVENT, dropped);
}

/// Listens for the file objects the page of this window hands over.
#[cfg(windows)]
pub fn listen(window: &WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2File, ICoreWebView2WebMessageReceivedEventArgs2};
    use webview2_com::{take_pwstr, WebMessageReceivedEventHandler};
    use windows_core::{Interface, PWSTR};

    let target = window.clone();
    let _ = window.with_webview(move |webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else {
            return;
        };
        let handler = WebMessageReceivedEventHandler::create(Box::new(move |_, args| {
            // The messages of the IPC come here too; they carry no objects.
            let Some(objects) = args
                .and_then(|args| args.cast::<ICoreWebView2WebMessageReceivedEventArgs2>().ok())
                .and_then(|args| args.AdditionalObjects().ok())
            else {
                return Ok(());
            };
            let mut count = 0u32;
            objects.Count(&mut count)?;
            let paths: Vec<String> = (0..count)
                .map(|index| {
                    let file = objects.GetValueAtIndex(index).ok().and_then(|object| object.cast::<ICoreWebView2File>().ok());
                    let mut path = PWSTR::null();
                    match file {
                        Some(file) if file.Path(&mut path).is_ok() => take_pwstr(path),
                        _ => String::new(),
                    }
                })
                .collect();
            receive(&target, &paths);
            Ok(())
        }));
        let mut token = 0i64;
        let _ = core.add_WebMessageReceived(&handler, &mut token);
    });
}

#[cfg(not(windows))]
pub fn listen(_window: &WebviewWindow) {}

#[cfg(test)]
mod tests {
    use super::*;

    fn paths(list: &[&str]) -> Vec<String> {
        list.iter().map(|path| path.to_string()).collect()
    }

    #[test]
    fn one_file_is_opened_and_anything_else_is_named() {
        let folder = |path: &Path| path.ends_with("docs");
        assert_eq!(sort(&paths(&["C:\\a.md"]), folder), Some(Dropped::File { path: "C:\\a.md".into() }));
        assert_eq!(sort(&paths(&["C:\\docs"]), folder), Some(Dropped::Folder));
        assert_eq!(sort(&paths(&[""]), folder), Some(Dropped::NoPath));
        assert_eq!(sort(&paths(&["C:\\a.md", "C:\\docs"]), folder), Some(Dropped::Many { count: 2 }));
        assert_eq!(sort(&[], folder), None);
    }

    #[test]
    fn the_page_is_told_in_its_own_words() {
        let json = |dropped: Dropped| serde_json::to_string(&dropped).unwrap();
        assert_eq!(json(Dropped::File { path: "C:\\a.md".into() }), r#"{"kind":"file","path":"C:\\a.md"}"#);
        assert_eq!(json(Dropped::Many { count: 2 }), r#"{"kind":"many","count":2}"#);
        assert_eq!(json(Dropped::NoPath), r#"{"kind":"no-path"}"#);
    }
}
