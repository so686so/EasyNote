// SPEC-000 3.7: webview default behaviours that do not belong in a notepad.

export interface KeyLike {
  key: string;
  code: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/** True when the key press would trigger a webview default that must not happen. */
export function isBlockedKey(e: KeyLike): boolean {
  if (e.key === "F5" || e.key === "F12") return true;
  if (!e.ctrlKey || e.altKey) return false;

  // `code` is layout- and IME-independent, so this also works in 한글 input mode.
  if (e.shiftKey) return e.code === "KeyI" || e.code === "KeyR";
  switch (e.code) {
    case "KeyR": // reload
    case "KeyP": // print
    case "KeyF": // webview find
    case "KeyG": // webview find next
    case "Equal": // zoom in
    case "Minus": // zoom out
    case "Digit0": // zoom reset
    case "NumpadAdd":
    case "NumpadSubtract":
    case "Numpad0":
      return true;
    default:
      return false;
  }
}

export function blockWebviewDefaults(target: Window = window): void {
  target.addEventListener(
    "keydown",
    (e) => {
      if (isBlockedKey(e)) e.preventDefault();
    },
    { capture: true },
  );

  // Ctrl+wheel zoom
  target.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey) e.preventDefault();
    },
    { capture: true, passive: false },
  );

  target.addEventListener("contextmenu", (e) => e.preventDefault(), { capture: true });

  // Dropping a file would navigate the webview to it. Text drags inside the editor still work.
  const blockFileDrop = (e: DragEvent) => {
    if (e.dataTransfer?.types.includes("Files")) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  target.addEventListener("dragover", blockFileDrop, { capture: true });
  target.addEventListener("drop", blockFileDrop, { capture: true });
}
