//! SPEC-014 3.5: remembers the window size, position and maximized state in `window.json`.

use std::path::Path;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{PhysicalPosition, PhysicalSize, WebviewWindow, Window, WindowEvent};

use crate::session::write_atomic;

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct WindowState {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub maximized: bool,
}

#[derive(Default)]
pub struct Tracker {
    current: Mutex<Option<WindowState>>,
    saved: Mutex<Option<WindowState>>,
}

const FILE: &str = "window.json";
const MIN_WIDTH: u32 = 200;
const MIN_HEIGHT: u32 = 150;

/// True when enough of the title bar is on some monitor to grab the window.
pub fn is_reachable(state: &WindowState, monitors: &[(i32, i32, u32, u32)]) -> bool {
    if state.width < MIN_WIDTH || state.height < MIN_HEIGHT {
        return false;
    }
    let (left, top) = (state.x as i64, state.y as i64);
    let right = left + state.width as i64;
    monitors.iter().any(|&(mx, my, mw, mh)| {
        let (mx, my) = (mx as i64, my as i64);
        let (mr, mb) = (mx + mw as i64, my + mh as i64);
        right > mx + 80 && left < mr - 80 && top >= my - 20 && top < mb - 60
    })
}

/// Applies the saved state before the window is shown. Does nothing when there is no
/// usable saved state, which leaves the default centered window.
pub fn restore(window: &WebviewWindow, dir: &Path) {
    let Ok(text) = std::fs::read_to_string(dir.join(FILE)) else {
        return;
    };
    let Ok(state) = serde_json::from_str::<WindowState>(&text) else {
        return;
    };
    let monitors: Vec<_> = window
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| (m.position().x, m.position().y, m.size().width, m.size().height))
        .collect();
    if !is_reachable(&state, &monitors) {
        return;
    }
    let _ = window.set_size(PhysicalSize::new(state.width, state.height));
    let _ = window.set_position(PhysicalPosition::new(state.x, state.y));
    if state.maximized {
        let _ = window.maximize();
    }
}

/// Call from the window event handler.
pub fn on_event(window: &Window, event: &WindowEvent, tracker: &Tracker, dir: &Path) {
    match event {
        WindowEvent::Resized(_) | WindowEvent::Moved(_) => {
            // A minimized window reports a position far off screen; keep the last normal one.
            if window.is_minimized().unwrap_or(false) {
                return;
            }
            let maximized = window.is_maximized().unwrap_or(false);
            let mut current = tracker.current.lock().unwrap();
            if maximized {
                // Keep the normal bounds so un-maximizing after a restart works.
                if let Some(state) = current.as_mut() {
                    state.maximized = true;
                }
            } else if let (Ok(pos), Ok(size)) = (window.outer_position(), window.inner_size()) {
                *current = Some(WindowState {
                    x: pos.x,
                    y: pos.y,
                    width: size.width,
                    height: size.height,
                    maximized: false,
                });
            }
        }
        WindowEvent::Focused(false) | WindowEvent::CloseRequested { .. } => {
            let current = *tracker.current.lock().unwrap();
            let mut saved = tracker.saved.lock().unwrap();
            if let Some(state) = current {
                if *saved != Some(state) {
                    if let Ok(text) = serde_json::to_string(&state) {
                        if write_atomic(&dir.join(FILE), text.as_bytes()).is_ok() {
                            *saved = Some(state);
                        }
                    }
                }
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MONITOR: [(i32, i32, u32, u32); 1] = [(0, 0, 1920, 1080)];

    fn state(x: i32, y: i32) -> WindowState {
        WindowState { x, y, width: 1000, height: 700, maximized: false }
    }

    #[test]
    fn window_on_the_monitor_is_reachable() {
        assert!(is_reachable(&state(100, 100), &MONITOR));
    }

    #[test]
    fn window_on_a_removed_monitor_is_not_reachable() {
        assert!(!is_reachable(&state(2500, 100), &MONITOR));
        assert!(!is_reachable(&state(-3000, 100), &MONITOR));
        assert!(!is_reachable(&state(100, 1500), &MONITOR));
    }

    #[test]
    fn window_on_a_second_monitor_is_reachable() {
        let monitors = [(0, 0, 1920, 1080), (1920, 0, 1920, 1080)];
        assert!(is_reachable(&state(2500, 100), &monitors));
    }

    #[test]
    fn tiny_window_is_rejected() {
        let tiny = WindowState { x: 10, y: 10, width: 50, height: 50, maximized: false };
        assert!(!is_reachable(&tiny, &MONITOR));
    }
}
