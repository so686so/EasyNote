// SPEC-039: a file dragged from the system onto the window. While it is over the window a
// card tells what a drop will do; the drop itself hands the file objects to the Rust side,
// which is the only one that can learn their paths (the page gets the content, not the path).
import type { HelpCard, HelpText } from "../shell/helpCard";

/** The event the Rust side sends once it knows what was dropped. */
export const DROPPED_EVENT = "file-dropped";

export type DroppedMessage =
  | { kind: "file"; path: string }
  | { kind: "many"; count: number }
  | { kind: "folder" }
  | { kind: "no-path" };

/** Why a drop is not opened (3.3); null for a file that is. */
export function dropNotice(message: DroppedMessage): string | null {
  switch (message.kind) {
    case "file":
      return null;
    case "many":
      return `파일은 하나씩 놓아 주세요 (${message.count}개를 놓았습니다)`;
    case "folder":
      return "폴더는 열 수 없습니다";
    case "no-path":
      return "디스크에 있는 파일만 열 수 있습니다";
  }
}

export const DROP_HINT: HelpText = {
  title: "파일 놓기",
  lines: ["놓으면 이 탭에 링크하거나 글만 가져올 수 있습니다"],
  how: ["놓은 뒤에 고릅니다 · `Esc` 취소"],
};
export const DROP_LOCKED: HelpText = {
  title: "파일 놓기",
  lines: ["잠긴 탭에는 파일을 놓을 수 없습니다"],
  how: ["`Alt+L`로 잠금을 풉니다"],
};

export interface FileDropOptions {
  card: HelpCard;
  /** Whether the tab shown takes a file now. "busy": a question or a dialog is open. */
  state(): "open" | "locked" | "busy";
  /** Hands the dropped files to the Rust side. */
  send(files: FileList): void;
  /** SPEC-012 3.10: the mouse with the file is there: the half under it becomes the one in use. */
  aim?(x: number, y: number): void;
}

const hasFiles = (event: DragEvent) => !!event.dataTransfer?.types.includes("Files");

export function watchFileDrops(options: FileDropOptions, target: Window = window): void {
  // `dragenter` and `dragleave` come for every element the mouse crosses; the hint stays
  // while more were entered than left.
  let depth = 0;
  let shown = false;
  const render = () => {
    const state = options.state();
    const wanted = depth > 0 && state !== "busy";
    if (wanted) options.card.show(state === "locked" ? DROP_LOCKED : DROP_HINT, state !== "locked");
    else if (shown) options.card.hide();
    shown = wanted;
  };
  const listen = (type: string, run: (event: DragEvent) => void) =>
    target.addEventListener(type, (event) => hasFiles(event as DragEvent) && run(event as DragEvent), { capture: true });

  listen("dragenter", (event) => {
    event.preventDefault();
    depth += 1;
    render();
  });
  listen("dragover", (event) => {
    // Without this the webview would open the file in place of the app.
    event.preventDefault();
    options.aim?.(event.clientX, event.clientY);
    if (shown) render();
    event.dataTransfer!.dropEffect = options.state() === "open" ? "copy" : "none";
  });
  listen("dragleave", (event) => {
    // No related element: the mouse left the window.
    depth = event.relatedTarget === null ? 0 : Math.max(0, depth - 1);
    render();
  });
  listen("drop", (event) => {
    event.preventDefault();
    depth = 0;
    options.aim?.(event.clientX, event.clientY);
    render();
    if (options.state() === "open" && event.dataTransfer!.files.length > 0) options.send(event.dataTransfer!.files);
  });
}

/** WebView2 gives the host the file objects themselves, and with them their paths. */
export function sendToHost(files: FileList): void {
  const host = (
    window as unknown as {
      chrome?: { webview?: { postMessageWithAdditionalObjects?(message: unknown, objects: ArrayLike<unknown>): void } };
    }
  ).chrome?.webview;
  // A string, although the IPC of Tauri listens to the same channel and logs one line about a
  // message it cannot read: after a message that is not a string its listener fails, and
  // the one for the files is not called any more (seen in the release build).
  host?.postMessageWithAdditionalObjects?.("easynote-drop", files);
}
