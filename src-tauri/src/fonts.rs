// SPEC-025 3.4: the settings window lists the installed fonts with the page's
// `queryLocalFonts()`. WebView2 asks for leave first; for the main window, which shows only the
// app's own page, the answer is always yes, so no question pops up.

use tauri::WebviewWindow;

/// Lets the page of this window read the list of installed fonts.
#[cfg(windows)]
pub fn allow_local_fonts(window: &WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_PERMISSION_KIND, COREWEBVIEW2_PERMISSION_KIND_LOCAL_FONTS, COREWEBVIEW2_PERMISSION_STATE_ALLOW,
    };
    use webview2_com::PermissionRequestedEventHandler;

    let _ = window.with_webview(|webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else {
            return;
        };
        let handler = PermissionRequestedEventHandler::create(Box::new(|_, args| {
            let Some(args) = args else {
                return Ok(());
            };
            let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
            args.PermissionKind(&mut kind)?;
            // Only this one; every other request goes on as WebView2 decides.
            if kind == COREWEBVIEW2_PERMISSION_KIND_LOCAL_FONTS {
                args.SetState(COREWEBVIEW2_PERMISSION_STATE_ALLOW)?;
            }
            Ok(())
        }));
        let mut token = 0i64;
        let _ = core.add_PermissionRequested(&handler, &mut token);
    });
}

#[cfg(not(windows))]
pub fn allow_local_fonts(_window: &WebviewWindow) {}
