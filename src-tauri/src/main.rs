// No console window in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod preview;
mod session;
mod window_state;

use std::path::PathBuf;

use tauri::{AppHandle, Manager, WebviewWindow, WindowEvent};

/// SPEC-014 3.3: `%APPDATA%\com.lucidnote.app\session`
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
fn load_session(app: AppHandle, window: WebviewWindow) -> Result<session::SessionData, String> {
    main_only(&window)?;
    Ok(session::load(&session_dir(&app)?))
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
        .manage(preview::Preview::default())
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
            preview::open_preview,
            preview::show_preview,
            preview::close_preview,
            preview::set_preview_width,
            preview::set_preview_side,
            preview::open_link
        ])
        .run(tauri::generate_context!())
        .expect("error while running LucidNote");
}
