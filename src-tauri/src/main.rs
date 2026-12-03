// No console window in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod session;
mod window_state;

use std::path::PathBuf;

use tauri::{AppHandle, Manager};

/// SPEC-014 3.3: `%APPDATA%\com.lucidnote.app\session`
fn session_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map(|dir| dir.join("session"))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn load_session(app: AppHandle) -> Result<session::SessionData, String> {
    Ok(session::load(&session_dir(&app)?))
}

#[tauri::command]
fn save_tab(app: AppHandle, id: usize, content: String) -> Result<(), String> {
    session::save_tab(&session_dir(&app)?, id, &content)
}

#[tauri::command]
fn save_state(app: AppHandle, state: serde_json::Value) -> Result<(), String> {
    session::save_state(&session_dir(&app)?, &state)
}

/// SPEC-000 3.7: turns off the browser shortcuts built into WebView2 (F5 / Ctrl+R reload,
/// Ctrl+P print, Ctrl+F find, zoom keys, F12 devtools). These are handled inside WebView2
/// before the page sees them, so `preventDefault` in JavaScript cannot stop them.
/// Editing keys (copy, paste, undo, select all) are not affected.
/// Dev builds keep the shortcuts so reload and devtools stay usable.
#[cfg(all(windows, not(debug_assertions)))]
fn disable_browser_shortcuts(window: &tauri::WebviewWindow) {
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
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                if let Ok(dir) = session_dir(app.handle()) {
                    window_state::restore(&window, &dir);
                }
                #[cfg(all(windows, not(debug_assertions)))]
                disable_browser_shortcuts(&window);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let Ok(dir) = session_dir(window.app_handle()) {
                let tracker = window.state::<window_state::Tracker>();
                window_state::on_event(window, event, &tracker, &dir);
            }
        })
        .invoke_handler(tauri::generate_handler![load_session, save_tab, save_state])
        .run(tauri::generate_context!())
        .expect("error while running LucidNote");
}
