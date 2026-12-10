// No console window in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod dropped;
mod fonts;
mod hotkey;
mod link;
mod path_open;
mod preview;
mod session;
mod update;
mod window_state;

use std::path::PathBuf;

use tauri::{AppHandle, Manager, State, WebviewWindow, WindowEvent};
use tauri_plugin_dialog::DialogExt;

/// SPEC-014 3.3: `%APPDATA%\com.easynote.app\session`
fn session_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map(|dir| dir.join("session"))
        .map_err(|e| e.to_string())
}

/// The notes belong to the main window. The preview window (SPEC-001) only shows text and
/// must not be able to read or write the saved files.
fn main_only(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == "main" {
        Ok(())
    } else {
        Err("not allowed from this window".into())
    }
}

#[tauri::command]
fn load_session(
    app: AppHandle,
    window: WebviewWindow,
    links: State<link::Links>,
) -> Result<session::SessionData, String> {
    main_only(&window)?;
    let data = session::load(&session_dir(&app)?);
    // SPEC-038: files that were linked when the app closed may be read again.
    links.allow_from_session(data.state.as_ref());
    Ok(data)
}

/// SPEC-038 3.1: the file dialog of the system. The file picked may be read and written.
#[tauri::command]
async fn pick_file_open(
    app: AppHandle,
    window: WebviewWindow,
    links: State<'_, link::Links>,
) -> Result<Option<String>, String> {
    main_only(&window)?;
    let picked = app.dialog().file().set_parent(&window).blocking_pick_file();
    let path = picked.and_then(|file| file.into_path().ok());
    if let Some(path) = &path {
        links.allow(path);
    }
    Ok(path.map(|p| p.to_string_lossy().into_owned()))
}

/// SPEC-038 3.3: "save as". Starts in the folder of the file linked now.
#[tauri::command]
async fn pick_file_save(
    app: AppHandle,
    window: WebviewWindow,
    links: State<'_, link::Links>,
    current: Option<String>,
) -> Result<Option<String>, String> {
    main_only(&window)?;
    let mut dialog = app.dialog().file().set_parent(&window);
    if let Some(current) = current.as_deref().map(std::path::Path::new) {
        if let Some(dir) = current.parent().filter(|dir| !dir.as_os_str().is_empty()) {
            dialog = dialog.set_directory(dir);
        }
        if let Some(name) = current.file_name() {
            dialog = dialog.set_file_name(name.to_string_lossy());
        }
    }
    let path = dialog.blocking_save_file().and_then(|file| file.into_path().ok());
    if let Some(path) = &path {
        links.allow(path);
    }
    Ok(path.map(|p| p.to_string_lossy().into_owned()))
}

#[tauri::command]
async fn read_linked(window: WebviewWindow, links: State<'_, link::Links>, path: String) -> Result<link::FileText, String> {
    main_only(&window)?;
    link::read(&links.check(&path)?)
}

#[tauri::command]
async fn write_linked(
    window: WebviewWindow,
    links: State<'_, link::Links>,
    path: String,
    text: String,
    eol: link::Eol,
    bom: bool,
    encoding: link::Encoding,
) -> Result<link::Stamp, String> {
    main_only(&window)?;
    link::write(&links.check(&path)?, &text, eol, bom, encoding)
}

/// The stamp of a linked file now, or null when the file is gone.
#[tauri::command]
async fn stat_linked(window: WebviewWindow, links: State<'_, link::Links>, path: String) -> Result<Option<link::Stamp>, String> {
    main_only(&window)?;
    Ok(link::stamp(&links.check(&path)?).ok())
}

/// SPEC-049: the start of a recently linked file, for the preview of the picker.
#[tauri::command]
async fn peek_linked(window: WebviewWindow, links: State<'_, link::Links>, path: String) -> Result<String, String> {
    main_only(&window)?;
    link::peek(&links.check(&path)?)
}

/// SPEC-041: what the "정보" window shows.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfo {
    version: String,
    notes_dir: String,
}

#[tauri::command]
fn app_info(app: AppHandle, window: WebviewWindow) -> Result<AppInfo, String> {
    main_only(&window)?;
    Ok(AppInfo {
        version: app.package_info().version.to_string(),
        notes_dir: session_dir(&app)?.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
fn save_tab(app: AppHandle, window: WebviewWindow, id: usize, content: String) -> Result<(), String> {
    main_only(&window)?;
    session::save_tab(&session_dir(&app)?, id, &content)
}

#[tauri::command]
fn save_state(app: AppHandle, window: WebviewWindow, state: serde_json::Value) -> Result<(), String> {
    main_only(&window)?;
    session::save_state(&session_dir(&app)?, &state)
}

/// SPEC-000 3.7: turns off the browser shortcuts built into WebView2 (F5 / Ctrl+R reload,
/// Ctrl+P print, Ctrl+F find, zoom keys, F12 devtools). These are handled inside WebView2
/// before the page sees them, so `preventDefault` in JavaScript cannot stop them.
/// Editing keys (copy, paste, undo, select all) are not affected.
/// Dev builds keep the shortcuts so reload and devtools stay usable.
#[cfg(all(windows, not(debug_assertions)))]
pub(crate) fn disable_browser_shortcuts(window: &tauri::WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
    use windows_core::Interface;

    let _ = window.with_webview(|webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else {
            return;
        };
        let Ok(settings) = core.Settings() else {
            return;
        };
        let _ = settings.SetAreDefaultContextMenusEnabled(false);
        if let Ok(settings3) = settings.cast::<ICoreWebView2Settings3>() {
            let _ = settings3.SetAreBrowserAcceleratorKeysEnabled(false);
        }
    });
}

fn main() {
    tauri::Builder::default()
        // SPEC-000 3.2: a second launch brings the existing window to the front.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .manage(window_state::Tracker::default())
        .plugin(tauri_plugin_dialog::init())
        // SPEC-061: the update commands are in update.rs; the plugin does the work behind them.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(update::Pending::default())
        .manage(preview::Preview::default())
        .manage(link::Links::default())
        .manage(hotkey::Registered::default())
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                if let Ok(dir) = session_dir(app.handle()) {
                    window_state::restore(&window, &dir);
                }
                #[cfg(all(windows, not(debug_assertions)))]
                disable_browser_shortcuts(&window);
                // SPEC-039: files dropped on the window.
                dropped::listen(&window);
                // SPEC-025: the settings window reads the installed fonts.
                fonts::allow_local_fonts(&window);
            }
            // SPEC-028: Win+Shift+N from any program.
            hotkey::start(app.handle(), app.state::<hotkey::Registered>().inner().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            let app = window.app_handle();
            if window.label() == preview::LABEL {
                // SPEC-001: tell the main window when the preview went away by itself (Alt+F4).
                if matches!(event, WindowEvent::Destroyed) {
                    let _ = tauri::Emitter::emit_to(app, "main", "preview-closed", ());
                }
                return;
            }
            if window.label() != "main" {
                return;
            }
            if let Ok(dir) = session_dir(app) {
                let tracker = window.state::<window_state::Tracker>();
                window_state::on_event(window, event, &tracker, &dir);
            }
            match event {
                // SPEC-001 3.2: the preview follows the main window.
                WindowEvent::Moved(_) | WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. } => {
                    preview::relayout(app);
                }
                WindowEvent::Destroyed => {
                    if let Some(preview) = app.get_webview_window(preview::LABEL) {
                        let _ = preview.destroy();
                    }
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            load_session,
            save_tab,
            save_state,
            pick_file_open,
            pick_file_save,
            read_linked,
            write_linked,
            stat_linked,
            peek_linked,
            app_info,
            preview::open_preview,
            preview::show_preview,
            preview::close_preview,
            preview::set_preview_width,
            preview::flip_preview,
            preview::toggle_preview_wide,
            preview::open_link,
            path_open::inspect_path,
            path_open::reveal_path,
            path_open::open_address,
            hotkey::hotkey_registered,
            update::update_check,
            update::update_download,
            update::update_cancel,
            update::update_install
        ])
        .run(tauri::generate_context!())
        .expect("error while running EasyNote");
}
