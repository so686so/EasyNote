//! SPEC-061: looking for a new version, downloading it and handing it to the installer.
//! The plugin does the reading of latest.json, the signature check and the start of the
//! installer; the window only asks through the commands below. The commands of the plugin
//! itself are not opened to the window (no permission for them in capabilities/).

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, State, WebviewWindow};
use tauri_plugin_updater::{Update, UpdaterExt};

/// For the scenarios only: a file read in place of latest.json (`{"version": "...",
/// "notes": "..."}`). It can make the app say "a new version is out" and nothing more: there
/// is nothing to download behind it, so an install from it fails.
pub const FILE_ENV: &str = "EASYNOTE_UPDATE_FILE";

const CHECK_TIMEOUT: Duration = Duration::from_secs(15);
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(300);

#[derive(Default)]
pub struct Pending {
    /// What the last look found; the download starts from it.
    update: Mutex<Option<Update>>,
    /// The downloaded and verified installer, until it is installed.
    bytes: Mutex<Option<Vec<u8>>>,
    /// Goes up when a download is started or given up: a download that ends under another
    /// number was cancelled and is thrown away.
    round: AtomicU64,
}

#[derive(Debug, Serialize, Clone, PartialEq)]
pub struct Found {
    pub version: String,
    pub notes: String,
}

#[derive(Serialize, Clone)]
pub struct Progress {
    received: u64,
    total: Option<u64>,
}

fn main_only(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == "main" {
        Ok(())
    } else {
        Err("not allowed from this window".into())
    }
}

fn numbers(version: &str) -> Option<[u64; 3]> {
    let mut parts = version.trim().trim_start_matches('v').split('.');
    let mut out = [0u64; 3];
    for slot in &mut out {
        *slot = parts.next()?.parse().ok()?;
    }
    parts.next().is_none().then_some(out)
}

/// The stand-in file of the scenarios: a version higher than the running one, or nothing.
pub fn from_file_text(text: &str, current: &str) -> Result<Option<Found>, String> {
    let json: serde_json::Value = serde_json::from_str(text).map_err(|e| e.to_string())?;
    let version = json.get("version").and_then(|v| v.as_str()).ok_or("no version")?;
    let found = numbers(version).ok_or("not a version")?;
    let now = numbers(current).ok_or("not a version")?;
    if found <= now {
        return Ok(None);
    }
    Ok(Some(Found {
        version: version.trim().trim_start_matches('v').to_string(),
        notes: json.get("notes").and_then(|v| v.as_str()).unwrap_or("").to_string(),
    }))
}

/// Reads latest.json (SPEC-060 3.3). `None`: the running version is the newest.
#[tauri::command]
pub async fn update_check(
    app: AppHandle,
    window: WebviewWindow,
    pending: State<'_, Pending>,
) -> Result<Option<Found>, String> {
    main_only(&window)?;
    *pending.bytes.lock().unwrap() = None;
    if let Some(path) = std::env::var_os(FILE_ENV) {
        *pending.update.lock().unwrap() = None;
        let text = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
        return from_file_text(&text, &app.package_info().version.to_string());
    }
    let updater = app
        .updater_builder()
        .timeout(CHECK_TIMEOUT)
        .build()
        .map_err(|e| e.to_string())?;
    let update = updater.check().await.map_err(|e| e.to_string())?;
    let found = update.as_ref().map(|u| Found {
        version: u.version.clone(),
        notes: u.body.clone().unwrap_or_default(),
    });
    *pending.update.lock().unwrap() = update;
    Ok(found)
}

/// Downloads the installer of the version found and checks its signature. Nothing is
/// installed yet. Fails with "cancelled" when `update_cancel` came in the meantime.
#[tauri::command]
pub async fn update_download(
    window: WebviewWindow,
    pending: State<'_, Pending>,
    on_progress: Channel<Progress>,
) -> Result<(), String> {
    main_only(&window)?;
    let mut update = pending
        .update
        .lock()
        .unwrap()
        .clone()
        .ok_or("no update to download")?;
    update.timeout = Some(DOWNLOAD_TIMEOUT);
    let round = pending.round.fetch_add(1, Ordering::SeqCst) + 1;
    let mut received = 0u64;
    let bytes = update
        .download(
            |chunk, total| {
                received += chunk as u64;
                let _ = on_progress.send(Progress { received, total });
            },
            || {},
        )
        .await
        .map_err(|e| e.to_string())?;
    if pending.round.load(Ordering::SeqCst) != round {
        return Err("cancelled".into());
    }
    *pending.bytes.lock().unwrap() = Some(bytes);
    Ok(())
}

/// Gives up the download that is running (its bytes are dropped when it ends).
#[tauri::command]
pub fn update_cancel(window: WebviewWindow, pending: State<'_, Pending>) -> Result<(), String> {
    main_only(&window)?;
    pending.round.fetch_add(1, Ordering::SeqCst);
    *pending.bytes.lock().unwrap() = None;
    Ok(())
}

/// Starts the installer with the downloaded bytes (verified once more by the plugin). On
/// Windows the app ends here and the installer starts the new version (SPEC-061 3.4). The
/// window saves the session before it calls this.
#[tauri::command]
pub fn update_install(window: WebviewWindow, pending: State<'_, Pending>) -> Result<(), String> {
    main_only(&window)?;
    let update = pending
        .update
        .lock()
        .unwrap()
        .clone()
        .ok_or("no update to install")?;
    let bytes = pending.bytes.lock().unwrap().take().ok_or("nothing downloaded")?;
    update.install(bytes).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stand_in_file_offers_only_a_higher_version() {
        let found = from_file_text(r#"{"version":"0.3.1","notes":"- 하나"}"#, "0.3.0").unwrap();
        assert_eq!(found, Some(Found { version: "0.3.1".into(), notes: "- 하나".into() }));
        assert_eq!(from_file_text(r#"{"version":"0.3.0"}"#, "0.3.0").unwrap(), None);
        assert_eq!(from_file_text(r#"{"version":"0.2.9"}"#, "0.3.0").unwrap(), None);
        // By number, not by letter.
        assert!(from_file_text(r#"{"version":"0.10.0"}"#, "0.9.0").unwrap().is_some());
        assert_eq!(from_file_text(r#"{"version":"v1.0.0"}"#, "0.9.0").unwrap().unwrap().version, "1.0.0");
    }

    #[test]
    fn stand_in_file_that_is_wrong_is_an_error() {
        assert!(from_file_text("not json", "0.3.0").is_err());
        assert!(from_file_text(r#"{"notes":"x"}"#, "0.3.0").is_err());
        assert!(from_file_text(r#"{"version":"new"}"#, "0.3.0").is_err());
        assert!(from_file_text(r#"{"version":"1.0"}"#, "0.3.0").is_err());
    }
}
