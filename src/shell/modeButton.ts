// SPEC-004 3.2: the square highlight mode button, left of the lock button.
import { HIGHLIGHT_MODE_LABELS, type HighlightMode } from "../editor/highlightMode";

export interface ModeButton {
  element: HTMLButtonElement;
  set(mode: HighlightMode): void;
}

const svg = (body: string) =>
  `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const ICONS: Record<HighlightMode, string> = {
  // A plain text file: a page with a folded corner and lines of text.
  off: svg('<path d="M4 1.75h5l3 3v9.5H4z"/><path d="M9 1.75v3h3M6 8h4M6 10.5h4"/>'),
  // The same page with a heading mark (#) on it: a markdown file.
  markdown: svg(
    '<path d="M4 1.75h5l3 3v9.5H4z"/><path d="M9 1.75v3h3M7.1 7.2l-.5 5M9.4 7.2l-.5 5M5.9 8.8h4.2M5.6 10.7h4.2"/>',
  ),
  // The same page with a pencil over its corner: a file dressed by the user's own rules.
  custom: svg(
    '<path d="M12 6V4.75l-3-3H4v12.5h3.25"/><path d="M9 1.75v3h3M6 8h2.5M9.2 14.2l.6-2.4 3.7-3.7 1.8 1.8-3.7 3.7z"/>',
  ),
};

export function createModeButton(onCycle: () => void): ModeButton {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "mode-button";
  element.tabIndex = -1;
  // Keep the focus in the editor.
  element.addEventListener("mousedown", (e) => e.preventDefault());
  element.addEventListener("click", onCycle);

  const set = (mode: HighlightMode) => {
    element.innerHTML = ICONS[mode];
    element.dataset.mode = mode;
    element.title = HIGHLIGHT_MODE_LABELS[mode];
    element.setAttribute("aria-label", HIGHLIGHT_MODE_LABELS[mode]);
  };
  set("markdown");
  return { element, set };
}