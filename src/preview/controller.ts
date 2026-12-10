// SPEC-001: the main window's side of the preview window: opening and closing it, sending
// the text, and the scroll sync.
import type { EditorView } from "@codemirror/view";
import { invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { scrollToLine, topLineOf } from "./editorScroll";
import type { PreviewSide } from "./previewSettings";
import {
  CHECK_EVENT,
  type CheckMessage,
  CLOSED_EVENT,
  DOC_EVENT,
  FLIP_EVENT,
  type DocMessage,
  PREVIEW_WINDOW,
  QUIET_MS,
  READY_EVENT,
  SCROLL_EVENT,
  SCROLLED_EVENT,
  type ScrollMessage,
  TOGGLE_EVENT,
  WIDTH_EVENT,
  type WidthMessage,
} from "./messages";

/** SPEC-001 3.7: how long to wait after typing; longer for big texts (0.15 s up to 1 s). */
export function sendDelay(length: number): number {
  return Math.min(1000, Math.max(150, Math.round(length / 1000)));
}

export interface PreviewOptions {
  view: () => EditorView;
  width: number;
  side: PreviewSide;
  /** The side was chosen with the button (SPEC-001 3.2). */
  pinned: boolean;
  /** Id and shown name of the tab in the editor. */
  tab: () => { id: number; name: string };
  fontSize: () => number;
  /** The window was opened or closed, or its width or side changed. */
  onChange: () => void;
  /** A checkbox in the preview was pressed (0-based line). */
  onCheck: (line: number) => void;
}

export interface PreviewController {
  isOpen(): boolean;
  width(): number;
  /** The preferred side, and whether the user chose it with the button. */
  side(): PreviewSide;
  pinned(): boolean;
  toggle(): void;
  /** The text changed: the preview follows after a short pause. */
  textChanged(): void;
  /** Another tab, name or font size: the preview follows right away. */
  refresh(): void;
  /** Closes the window when the app ends. The remembered state stays "open". */
  shutdown(): Promise<void>;
}

export function createPreviewController(options: PreviewOptions): PreviewController {
  const { view } = options;
  let open = false;
  let ready = false;
  let ending = false;
  let width = options.width;
  let side = options.side;
  let pinned = options.pinned;
  let timer: number | undefined;
  let quietUntil = 0;
  let listening: Promise<unknown> | undefined;

  const send = (event: string, payload: unknown) => {
    emitTo(PREVIEW_WINDOW, event, payload).catch((error) => console.error(event, error));
  };

  const sendDoc = (follow: boolean) => {
    window.clearTimeout(timer);
    timer = undefined;
    if (!open || !ready) return;
    const state = view().state;
    const tab = options.tab();
    const message: DocMessage = {
      tab: tab.id,
      name: tab.name,
      text: state.doc.toString(),
      fontSize: options.fontSize(),
      ...(({ line, atEnd }) => ({ topLine: line, atEnd }))(topLineOf(view())),
      cursorLine: state.doc.lineAt(state.selection.main.head).number - 1,
      follow,
    };
    send(DOC_EVENT, message);
  };

  const setClosed = () => {
    if (!open) return;
    open = false;
    ready = false;
    window.clearTimeout(timer);
    timer = undefined;
    if (!ending) options.onChange();
  };

  const close = () => {
    setClosed();
    invoke("close_preview").catch((error) => console.error("close_preview failed", error));
  };

  /** Listeners are set up on the first opening, so a closed preview costs nothing. */
  const listenOnce = () =>
    (listening ??= Promise.all([
      listen(READY_EVENT, () => {
        if (!open) return;
        ready = true;
        sendDoc(false);
      }),
      listen<ScrollMessage>(SCROLLED_EVENT, (event) => {
        if (!open) return;
        quietUntil = performance.now() + QUIET_MS;
        scrollToLine(view(), event.payload);
      }),
      listen(TOGGLE_EVENT, () => close()),
      listen(CLOSED_EVENT, () => setClosed()),
      listen<CheckMessage>(CHECK_EVENT, (event) => {
        if (open) options.onCheck(event.payload.line);
      }),
      listen(FLIP_EVENT, () => {
        if (!open) return;
        // Rust knows where the window is now and moves it to the other side.
        invoke<PreviewSide>("flip_preview")
          .then((next) => {
            side = next;
            pinned = true;
            options.onChange();
          })
          .catch((error) => console.error("flip_preview failed", error));
      }),
      listen<WidthMessage>(WIDTH_EVENT, (event) => {
        width = event.payload.width;
        options.onChange();
      }),
    ]));

  const openWindow = async () => {
    open = true;
    ready = false;
    options.onChange();
    try {
      await listenOnce();
      await invoke("open_preview", { width, side, pinned });
    } catch (error) {
      console.error("open_preview failed", error);
      setClosed();
    }
  };

  // The user scrolled the editor: the preview follows.
  let scrollQueued = false;
  // Either half of a split window scrolls (SPEC-012): only the one in use counts.
  document.addEventListener(
    "scroll",
    (event) => {
      if (event.target !== view().scrollDOM) return;
      if (!open || !ready || scrollQueued || performance.now() < quietUntil) return;
      scrollQueued = true;
      requestAnimationFrame(() => {
        scrollQueued = false;
        if (open && ready) send(SCROLL_EVENT, topLineOf(view()));
      });
    },
    { passive: true, capture: true },
  );

  return {
    isOpen: () => open,
    width: () => width,
    side: () => side,
    pinned: () => pinned,
    toggle() {
      if (open) close();
      else void openWindow();
    },
    textChanged() {
      if (!open || !ready) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => sendDoc(true), sendDelay(view().state.doc.length));
    },
    refresh() {
      sendDoc(false);
    },
    async shutdown() {
      ending = true;
      if (!open) return;
      try {
        await invoke("close_preview");
      } catch (error) {
        console.error("close_preview failed", error);
      }
    },
  };
}
