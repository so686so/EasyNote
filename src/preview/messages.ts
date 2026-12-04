// SPEC-001: what the main window and the preview window tell each other (Tauri events).
// Lines are 0-based and may have a fraction (see scrollMap.ts).

export const MAIN_WINDOW = "main";
export const PREVIEW_WINDOW = "preview";

/** main → preview: the text to draw. */
export const DOC_EVENT = "preview-doc";
export interface DocMessage {
  /** Tab id; a different tab starts from `topLine` instead of keeping the place. */
  tab: number;
  name: string;
  text: string;
  fontSize: number;
  /** First line shown in the editor. */
  topLine: number;
  /** The editor is scrolled all the way down. */
  atEnd: boolean;
  cursorLine: number;
  /** The text was just edited: keep the cursor's block in sight. */
  follow: boolean;
}

/** Either direction: the first line shown after the user scrolled. */
export const SCROLL_EVENT = "preview-scroll";
export const SCROLLED_EVENT = "preview-scrolled";
export interface ScrollMessage {
  line: number;
  atEnd: boolean;
}

/** preview → main */
export const READY_EVENT = "preview-ready";
export const TOGGLE_EVENT = "preview-toggle";
export const CHECK_EVENT = "preview-check";
export interface CheckMessage {
  line: number;
}
/** The button that moves the preview to the other side of the main window. */
export const FLIP_EVENT = "preview-flip";
export const WIDTH_EVENT = "preview-width";
export interface WidthMessage {
  width: number;
}

/** Rust → main: the preview window is gone. Rust → preview: the side it is on. */
export const CLOSED_EVENT = "preview-closed";
export const SIDE_EVENT = "preview-side";
/** Where the window is: beside the main window, or over it at the left or right screen edge. */
export type Side = "left" | "right" | "over" | "over-right";

/** After one side moved the other, scroll events are not sent back for this long. */
export const QUIET_MS = 150;
