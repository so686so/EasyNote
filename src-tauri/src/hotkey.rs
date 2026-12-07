//! SPEC-028: `Win+Shift+N` from any program brings EasyNote to the front with the keyboard, or
//! puts it away (minimized) when it already has it. Registered with Windows directly
//! (`RegisterHotKey`), on a thread of its own that sleeps until the key comes.

use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;

use tauri::{AppHandle, Manager, State};

/// What the key does, from the state of the window (3.1).
#[derive(Debug, PartialEq)]
pub enum Action {
    Bring,
    PutAway,
}

pub fn action(minimized: bool, visible: bool, focused: bool) -> Action {
    if !minimized && visible && focused {
        Action::PutAway
    } else {
        Action::Bring
    }
}

/// Whether the key could be registered; None until the thread has tried.
#[derive(Default, Clone)]
pub struct Registered(Arc<(Mutex<Option<bool>>, Condvar)>);

impl Registered {
    fn set(&self, ok: bool) {
        let (lock, ready) = &*self.0;
        *lock.lock().unwrap() = Some(ok);
        ready.notify_all();
    }
}

/// SPEC-028 3.3: asked once by the page at start; false means another program has the key.
#[tauri::command]
pub async fn hotkey_registered(state: State<'_, Registered>) -> Result<bool, ()> {
    let (lock, ready) = &*state.0;
    let guard = lock.lock().unwrap();
    let (guard, _) = ready.wait_timeout_while(guard, Duration::from_secs(3), |ok| ok.is_none()).unwrap();
    // Not known in time: nothing to warn about.
    Ok(guard.unwrap_or(true))
}

fn toggle(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else { return };
    let minimized = window.is_minimized().unwrap_or(false);
    let visible = window.is_visible().unwrap_or(true);
    let focused = window.is_focused().unwrap_or(false);
    match action(minimized, visible, focused) {
        // Windows gives the focus back to the window used before.
        Action::PutAway => {
            let _ = window.minimize();
        }
        Action::Bring => {
            if minimized {
                let _ = window.unminimize();
            }
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
}

/// Starts the thread that holds the key. Called once, when the app is set up.
pub fn start(app: &AppHandle, registered: Registered) {
    #[cfg(windows)]
    {
        let app = app.clone();
        std::thread::spawn(move || win::run(registered, move || {
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || toggle(&handle));
        }));
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        registered.set(false);
    }
}

#[cfg(windows)]
mod win {
    use std::ffi::c_void;

    use super::Registered;

    #[repr(C)]
    struct Msg {
        hwnd: *mut c_void,
        message: u32,
        w_param: usize,
        l_param: isize,
        time: u32,
        pt: [i32; 2],
        private: u32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn RegisterHotKey(hwnd: *mut c_void, id: i32, modifiers: u32, key: u32) -> i32;
        fn GetMessageW(msg: *mut Msg, hwnd: *mut c_void, min: u32, max: u32) -> i32;
    }

    const MOD_SHIFT: u32 = 0x0004;
    const MOD_WIN: u32 = 0x0008;
    /// 3.3: held down, the key comes once.
    const MOD_NOREPEAT: u32 = 0x4000;
    const KEY_N: u32 = 0x4E;
    const WM_HOTKEY: u32 = 0x0312;
    const ID: i32 = 1;

    /// Registers the key for this thread and waits for it until the app ends.
    pub fn run(registered: Registered, pressed: impl Fn()) {
        let ok = unsafe { RegisterHotKey(std::ptr::null_mut(), ID, MOD_WIN | MOD_SHIFT | MOD_NOREPEAT, KEY_N) } != 0;
        registered.set(ok);
        if !ok {
            return;
        }
        let mut msg = Msg { hwnd: std::ptr::null_mut(), message: 0, w_param: 0, l_param: 0, time: 0, pt: [0, 0], private: 0 };
        // 0: WM_QUIT, -1: error. The key goes away with the process.
        while unsafe { GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) } > 0 {
            if msg.message == WM_HOTKEY && msg.w_param == ID as usize {
                pressed();
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn puts_away_only_a_window_in_front_with_the_keyboard() {
        assert_eq!(action(false, true, true), Action::PutAway);
        // B: shown but another program has the keyboard: brought, not put away.
        assert_eq!(action(false, true, false), Action::Bring);
        assert_eq!(action(true, true, false), Action::Bring);
        assert_eq!(action(false, false, false), Action::Bring);
    }

    #[test]
    fn tells_the_page_once_the_thread_has_tried() {
        let registered = Registered::default();
        registered.set(false);
        let (lock, _) = &*registered.0;
        assert_eq!(*lock.lock().unwrap(), Some(false));
    }
}
