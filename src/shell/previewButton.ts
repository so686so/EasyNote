// SPEC-001 3.6: the square preview button, left of the highlight mode button.

export interface PreviewButton {
  element: HTMLButtonElement;
  set(open: boolean): void;
}

// The markdown box with an M and an eye (a ring and its pupil, drawn as a dot of the round
// line cap). Also the preview slice of the radial bar, SPEC-044.
export const PREVIEW_ICON_PATH =
  "M3.25 3.75h9.5a2 2 0 0 1 2 2v4.5a2 2 0 0 1-2 2h-9.5a2 2 0 0 1-2-2v-4.5a2 2 0 0 1 2-2z" +
  "M3.6 10.2V5.8l1.9 2.1 1.9-2.1v4.4" +
  "M9.4 8a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0M11.2 8h.01";
const ICON =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  `<path d="${PREVIEW_ICON_PATH}"/></svg>`;

export function createPreviewButton(onToggle: () => void): PreviewButton {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "preview-button";
  element.tabIndex = -1;
  element.innerHTML = ICON;
  // Keep the focus in the editor.
  element.addEventListener("mousedown", (e) => e.preventDefault());
  element.addEventListener("click", onToggle);

  const set = (open: boolean) => {
    element.classList.toggle("preview-on", open);
    const label = open ? "미리보기 닫기" : "미리보기";
    element.setAttribute("aria-label", label);
    element.setAttribute("aria-pressed", String(open));
  };
  set(false);
  return { element, set };
}
