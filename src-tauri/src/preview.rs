//! SPEC-001: the preview window. A second, undecorated webview window that is owned by the
//! main window and sticks to its left edge (or the right one when there is no room).

use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub const LABEL: &str = "preview";
const MAIN: &str = "main";
/// Logical pixels.
pub const MIN_WIDTH: u32 = 320;
pub const DEFAULT_WIDTH: u32 = 480;

/// Physical pixels.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    Left,
    Right,
    /// No room: over the main window, at the left edge of the screen.
    Over,
    /// No room: over the main window, at the right edge of the screen.
    #[serde(rename = "over-right")]
    OverRight,
}

/// SPEC-001 3.2: where the preview goes. Outside the main window on the preferred side when
/// it fits on the screen there. Without room: on the other side, unless the user chose the
/// side with the button (`pinned`); else over the main window, at the screen edge of the
/// preferred side. Always as tall as the main window.
pub fn place(main: Rect, screen: Rect, width: u32, prefer: Side, pinned: bool) -> (Rect, Side) {
    let width_i = width as i64;
    let main_left = main.x as i64;
    let main_right = main_left + main.width as i64;
    let screen_left = screen.x as i64;
    let screen_right = screen_left + screen.width as i64;
    let left = (main_left - width_i >= screen_left).then_some((main_left - width_i, Side::Left));
    let right = (main_right + width_i <= screen_right).then_some((main_right, Side::Right));
    let (first, second) = if prefer == Side::Right { (right, left) } else { (left, right) };
    let over = if prefer == Side::Right {
        (screen_right - width_i, Side::OverRight)
    } else {
        (screen_left, Side::Over)
    };
    let (x, side) = first.or(if pinned { None } else { second }).unwrap_or(over);
    (Rect { x: x as i32, y: main.y, width, height: main.height }, side)
}

/// SPEC-001 3.2: the button moves the preview to the other side of where it is now.
pub fn flip_target(now: Option<Side>, prefer: Side) -> Side {
    let on_right = match now {
        Some(Side::Right) | Some(Side::OverRight) => true,
        Some(_) => false,
        None => prefer == Side::Right,
    };
    if on_right {
        Side::Left
    } else {
        Side::Right
    }
}

/// SPEC-001 3.2: the wide preview reaches from its own place over the whole main window.
pub fn widen(preview: Rect, main: Rect) -> Rect {
    let left = (preview.x as i64).min(main.x as i64);
    let right = (preview.x as i64 + preview.width as i64).max(main.x as i64 + main.width as i64);
    Rect { x: left as i32, width: (right - left) as u32, ..preview }
}

/// SPEC-001 3.2: 320 px up to half of the screen (logical pixels).
pub fn clamp_width(width: u32, screen_width: u32) -> u32 {
    width.clamp(MIN_WIDTH, (screen_width / 2).max(MIN_WIDTH))
}

pub struct Preview {
    /// Logical pixels.
    width: Mutex<u32>,
    /// The side the user chose.
    prefer: Mutex<Side>,
    /// The side was chosen with the button: it is kept even without room there.
    pinned: Mutex<bool>,
    /// The side it is on now.
    side: Mutex<Option<Side>>,
    /// Wide, over the main window too. Never remembered: a new window starts narrow.
    wide: Mutex<bool>,
}

impl Default for Preview {
    fn default() -> Self {
        Self {
            width: Mutex::new(DEFAULT_WIDTH),
            prefer: Mutex::new(Side::Left),
            pinned: Mutex::new(false),
            side: Mutex::new(None),
            wide: Mutex::new(false),
        }
    }
}

#[cfg(windows)]
mod win {
    use std::ffi::c_void;

    use super::Rect;

    #[repr(C)]
    #[derive(Default)]
    struct RawRect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmGetWindowAttribute(hwnd: *mut c_void, attribute: u32, value: *mut c_void, size: u32) -> i32;
    }
    #[link(name = "user32")]
    extern "system" {
        fn SetWindowPos(hwnd: *mut c_void, after: *mut c_void, x: i32, y: i32, cx: i32, cy: i32, flags: u32) -> i32;
        fn ShowWindow(hwnd: *mut c_void, command: i32) -> i32;
    }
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

    const DWMWA_EXTENDED_FRAME_BOUNDS: u32 = 9;
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SW_SHOWNOACTIVATE: i32 = 4;
    const SW_SHOWNORMAL: i32 = 1;

    /// Hands an address to the program Windows opens it with (the default browser).
    pub fn open(address: &str) -> Result<(), String> {
        let wide = |text: &str| text.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
        let (operation, file) = (wide("open"), wide(address));
        let result = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                operation.as_ptr(),
                file.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                SW_SHOWNORMAL,
            )
        };
        // Values up to 32 are error codes.
        if result > 32 {
            Ok(())
        } else {
            Err(format!("could not open the address ({result})"))
        }
    }

    /// The frame the user sees. The window rectangle also holds the invisible resize borders,
    /// which would leave a gap between the two windows.
    pub fn visible_frame(hwnd: *mut c_void) -> Option<Rect> {
        let mut raw = RawRect::default();
        let size = std::mem::size_of::<RawRect>() as u32;
        let result = unsafe {
            DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, &mut raw as *mut RawRect as *mut c_void, size)
        };
        if result != 0 || raw.right <= raw.left || raw.bottom <= raw.top {
            return None;
        }
        Some(Rect {
            x: raw.left,
            y: raw.top,
            width: (raw.right - raw.left) as u32,
            height: (raw.bottom - raw.top) as u32,
        })
    }

    /// Position and size in one step, without taking the focus.
    pub fn set_bounds(hwnd: *mut c_void, rect: Rect) {
        unsafe {
            SetWindowPos(
                hwnd,
                std::ptr::null_mut(),
                rect.x,
                rect.y,
                rect.width as i32,
                rect.height as i32,
                SWP_NOZORDER | SWP_NOACTIVATE,
            );
        }
    }

    /// Shows the window and leaves the focus where it is.
    pub fn show_inactive(hwnd: *mut c_void) {
        unsafe {
            ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        }
    }
}

fn frame_of(window: &WebviewWindow) -> Option<Rect> {
    #[cfg(windows)]
    if let Some(rect) = window.hwnd().ok().and_then(|hwnd| win::visible_frame(hwnd.0 as _)) {
        return Some(rect);
    }
    let position = window.outer_position().ok()?;
    let size = window.outer_size().ok()?;
    Some(Rect { x: position.x, y: position.y, width: size.width, height: size.height })
}

/// Work area (without the taskbar) of the monitor the window is on.
fn screen_of(window: &WebviewWindow) -> Option<Rect> {
    let monitor = window.current_monitor().ok()??;
    let area = monitor.work_area();
    Some(Rect { x: area.position.x, y: area.position.y, width: area.size.width, height: area.size.height })
}

fn set_bounds(window: &WebviewWindow, rect: Rect) {
    #[cfg(windows)]
    if let Ok(hwnd) = window.hwnd() {
        win::set_bounds(hwnd.0 as _, rect);
        return;
    }
    let _ = window.set_size(tauri::PhysicalSize::new(rect.width, rect.height));
    let _ = window.set_position(tauri::PhysicalPosition::new(rect.x, rect.y));
}

/// Puts the preview window beside the main window again. Call when the main window moved or
/// changed its size, and when the width of the preview changed.
pub fn relayout(app: &AppHandle) -> Option<Side> {
    let main = app.get_webview_window(MAIN)?;
    let preview = app.get_webview_window(LABEL)?;
    // A minimized window reports a position far off screen. The preview is hidden with it.
    if main.is_minimized().unwrap_or(false) {
        return None;
    }
    let frame = frame_of(&main)?;
    let screen = screen_of(&main)?;
    let scale = main.scale_factor().unwrap_or(1.0);
    let state = app.state::<Preview>();
    let logical = clamp_width(*state.width.lock().unwrap(), (screen.width as f64 / scale) as u32);
    let prefer = *state.prefer.lock().unwrap();
    let pinned = *state.pinned.lock().unwrap();
    let (rect, side) = place(frame, screen, (logical as f64 * scale).round() as u32, prefer, pinned);
    let wide = *state.wide.lock().unwrap();
    set_bounds(&preview, if wide { widen(rect, frame) } else { rect });

    let mut last = state.side.lock().unwrap();
    if *last != Some(side) {
        *last = Some(side);
        // The page moves its resize handle to the outer edge.
        let _ = app.emit_to(LABEL, "preview-side", side);
    }
    Some(side)
}

fn is_app_page(url: &tauri::Url) -> bool {
    matches!(url.host_str(), Some("tauri.localhost") | Some("localhost"))
}

/// Creates the preview window, hidden. The page asks to be shown once it has drawn the text
/// (`show_preview`), so the window never appears empty.
///
/// Async on purpose: building a window inside a synchronous command deadlocks on Windows.
#[tauri::command]
pub async fn open_preview(app: AppHandle, width: u32, side: Side, pinned: bool) -> Result<(), String> {
    if app.get_webview_window(LABEL).is_some() {
        return Ok(());
    }
    let main = app.get_webview_window(MAIN).ok_or("no main window")?;
    let state = app.state::<Preview>();
    *state.width.lock().unwrap() = width.max(MIN_WIDTH);
    *state.prefer.lock().unwrap() = if side == Side::Right { Side::Right } else { Side::Left };
    *state.pinned.lock().unwrap() = pinned;
    *state.side.lock().unwrap() = None;
    *state.wide.lock().unwrap() = false;

    let window = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("preview.html".into()))
        .title("LucidNote 미리보기")
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .skip_taskbar(true)
        .focused(false)
        .visible(false)
        .background_color(tauri::window::Color(13, 17, 23, 255))
        // A link in the text must never take the page somewhere else.
        .on_navigation(is_app_page)
        // Owned by the main window: minimized, restored and kept on top together with it.
        .parent(&main)
        .map_err(|e| e.to_string())?
        .build()
        .map_err(|e| e.to_string())?;
    #[cfg(all(windows, not(debug_assertions)))]
    crate::disable_browser_shortcuts(&window);
    let _ = window;
    relayout(&app);
    Ok(())
}

/// Called by the preview page after its first drawing. Returns the side it is on.
#[tauri::command]
pub fn show_preview(app: AppHandle) -> Result<Side, String> {
    let preview = app.get_webview_window(LABEL).ok_or("no preview window")?;
    let side = relayout(&app);
    #[cfg(windows)]
    if let Ok(hwnd) = preview.hwnd() {
        win::show_inactive(hwnd.0 as _);
    }
    #[cfg(not(windows))]
    let _ = preview.show();
    let state = app.state::<Preview>();
    let last = *state.side.lock().unwrap();
    Ok(side.or(last).unwrap_or(Side::Left))
}

#[tauri::command]
pub fn close_preview(app: AppHandle) {
    if let Some(preview) = app.get_webview_window(LABEL) {
        let _ = preview.destroy();
    }
}

/// SPEC-001 3.2: the button of the strip. The preview goes to the other side of where it is
/// now and stays on that side from then on, over the main window when there is no room.
/// Returns the side that is now the chosen one.
#[tauri::command]
pub fn flip_preview(app: AppHandle) -> Side {
    let target = {
        let state = app.state::<Preview>();
        let now = *state.side.lock().unwrap();
        let mut prefer = state.prefer.lock().unwrap();
        let target = flip_target(now, *prefer);
        *prefer = target;
        *state.pinned.lock().unwrap() = true;
        target
    };
    relayout(&app);
    target
}

/// SPEC-001 3.2: the wide button of the strip. Returns whether the preview is wide now.
#[tauri::command]
pub fn toggle_preview_wide(app: AppHandle) -> bool {
    let wide = {
        let state = app.state::<Preview>();
        let mut wide = state.wide.lock().unwrap();
        *wide = !*wide;
        *wide
    };
    relayout(&app);
    wide
}

/// Sets the width (logical pixels) while the outer edge is dragged. Returns the width in use.
#[tauri::command]
pub fn set_preview_width(app: AppHandle, width: u32) -> u32 {
    let screen_width = app
        .get_webview_window(MAIN)
        .and_then(|main| {
            let scale = main.scale_factor().unwrap_or(1.0);
            screen_of(&main).map(|screen| (screen.width as f64 / scale) as u32)
        })
        .unwrap_or(u32::MAX);
    let clamped = clamp_width(width, screen_width);
    *app.state::<Preview>().width.lock().unwrap() = clamped;
    relayout(&app);
    clamped
}

/// SPEC-001 3.3: only web addresses are opened. Returns the address in its normal form.
pub fn web_address(text: &str) -> Option<String> {
    let url = tauri::Url::parse(text).ok()?;
    let web = matches!(url.scheme(), "http" | "https") && url.host_str().is_some_and(|host| !host.is_empty());
    web.then(|| url.to_string())
}

/// Opens a link of the preview in the default browser. The page asks the user first; the
/// address is checked again here, so nothing but a web address ever reaches the shell.
#[tauri::command]
pub fn open_link(url: String) -> Result<(), String> {
    let address = web_address(&url).ok_or("not a web address")?;
    #[cfg(windows)]
    return win::open(&address);
    #[cfg(not(windows))]
    {
        let _ = address;
        Err("not supported on this system".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Rect = Rect { x: 0, y: 0, width: 1920, height: 1040 };

    fn main_at(x: i32, width: u32) -> Rect {
        Rect { x, y: 100, width, height: 700 }
    }

    #[test]
    fn goes_left_of_the_main_window_when_there_is_room() {
        let (rect, side) = place(main_at(600, 1000), SCREEN, 480, Side::Left, false);
        assert_eq!(side, Side::Left);
        assert_eq!(rect, Rect { x: 120, y: 100, width: 480, height: 700 });
        // Exactly enough room still counts.
        assert_eq!(place(main_at(480, 1000), SCREEN, 480, Side::Left, false).1, Side::Left);
    }

    #[test]
    fn goes_right_when_the_left_would_leave_the_screen() {
        let (rect, side) = place(main_at(100, 1000), SCREEN, 480, Side::Left, false);
        assert_eq!(side, Side::Right);
        assert_eq!(rect.x, 1100);
        assert_eq!((rect.y, rect.height), (100, 700));
    }

    #[test]
    fn overlaps_at_the_screen_edge_when_neither_side_has_room() {
        let (rect, side) = place(main_at(0, 1920), SCREEN, 480, Side::Left, false);
        assert_eq!(side, Side::Over);
        assert_eq!(rect.x, 0);
        // Preferring the right: at the right edge of the screen.
        let (rect, side) = place(main_at(300, 1500), SCREEN, 480, Side::Right, false);
        assert_eq!(side, Side::OverRight);
        assert_eq!(rect.x, 1440);
    }

    #[test]
    fn goes_to_the_side_the_user_chose_when_there_is_room() {
        let (rect, side) = place(main_at(600, 800), SCREEN, 480, Side::Right, false);
        assert_eq!(side, Side::Right);
        assert_eq!(rect.x, 1400);
        // No room on the right: the left side after all.
        let (rect, side) = place(main_at(600, 1000), SCREEN, 480, Side::Right, false);
        assert_eq!(side, Side::Left);
        assert_eq!(rect.x, 120);
    }

    #[test]
    fn uses_the_monitor_the_main_window_is_on() {
        // A second monitor to the left of the first one.
        let second = Rect { x: -1920, y: 0, width: 1920, height: 1040 };
        let (rect, side) = place(main_at(-1800, 1000), second, 480, Side::Left, false);
        assert_eq!(side, Side::Right);
        assert_eq!(rect.x, -800);
        let (rect, side) = place(main_at(-1200, 1000), second, 480, Side::Left, false);
        assert_eq!(side, Side::Left);
        assert_eq!(rect.x, -1680);
    }

    #[test]
    fn a_side_chosen_with_the_button_is_kept_without_room() {
        // No room on the right, room on the left: stays right, over the main window.
        let (rect, side) = place(main_at(600, 1000), SCREEN, 480, Side::Right, true);
        assert_eq!(side, Side::OverRight);
        assert_eq!(rect, Rect { x: 1440, y: 100, width: 480, height: 700 });
        // No room on the left, room on the right: stays left, at the screen edge.
        let (rect, side) = place(main_at(100, 1000), SCREEN, 480, Side::Left, true);
        assert_eq!(side, Side::Over);
        assert_eq!(rect.x, 0);
        // With room it sits outside, as always.
        assert_eq!(place(main_at(600, 800), SCREEN, 480, Side::Right, true).1, Side::Right);
        assert_eq!(place(main_at(600, 800), SCREEN, 480, Side::Left, true).1, Side::Left);
        // On a second monitor the edge is that of its own screen.
        let second = Rect { x: -1920, y: 0, width: 1920, height: 1040 };
        assert_eq!(place(main_at(-1800, 1700), second, 480, Side::Right, true).0.x, -480);
    }

    #[test]
    fn the_button_goes_to_the_other_side_of_where_the_preview_is() {
        assert_eq!(flip_target(Some(Side::Left), Side::Left), Side::Right);
        assert_eq!(flip_target(Some(Side::Right), Side::Right), Side::Left);
        // Shown on the right for lack of room on the chosen left: the button goes left.
        assert_eq!(flip_target(Some(Side::Right), Side::Left), Side::Left);
        assert_eq!(flip_target(Some(Side::Over), Side::Left), Side::Right);
        assert_eq!(flip_target(Some(Side::OverRight), Side::Right), Side::Left);
        assert_eq!(flip_target(None, Side::Right), Side::Left);
    }

    #[test]
    fn the_wide_preview_covers_the_main_window_too() {
        let main = main_at(600, 1000);
        // Beside the main window: its own width plus that of the main window.
        let (left, _) = place(main, SCREEN, 480, Side::Left, false);
        assert_eq!(widen(left, main), Rect { x: 120, y: 100, width: 1480, height: 700 });
        let (right, _) = place(main_at(300, 800), SCREEN, 480, Side::Right, false);
        assert_eq!(widen(right, main_at(300, 800)), Rect { x: 300, y: 100, width: 1280, height: 700 });
        // Lying over it at the screen edge: both windows together.
        let (over, _) = place(main, SCREEN, 480, Side::Right, true);
        assert_eq!(widen(over, main), Rect { x: 600, y: 100, width: 1320, height: 700 });
    }

    #[test]
    fn only_web_addresses_may_be_opened() {
        assert_eq!(web_address("https://example.com/a?b=1").as_deref(), Some("https://example.com/a?b=1"));
        assert_eq!(web_address("http://example.org").as_deref(), Some("http://example.org/"));
        for other in ["", "example.com", "file:///C:/Windows/notepad.exe", "C:\\Windows\\notepad.exe", "mailto:a@b.c", "ms-settings:", "javascript:alert(1)", "https://"] {
            assert_eq!(web_address(other), None, "{other}");
        }
    }

    #[test]
    fn width_stays_between_the_minimum_and_half_the_screen() {
        assert_eq!(clamp_width(100, 1920), 320);
        assert_eq!(clamp_width(480, 1920), 480);
        assert_eq!(clamp_width(2000, 1920), 960);
        // A very narrow screen never pushes the width under the minimum.
        assert_eq!(clamp_width(480, 500), 320);
    }
}
