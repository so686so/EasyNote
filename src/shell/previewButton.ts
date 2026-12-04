// SPEC-001 3.6: the square preview button, left of the highlight mode button.

export interface PreviewButton {
  element: HTMLButtonElement;
  set(open: boolean): void;
}

// An open book. (Also the preview slice of the radial bar, SPEC-044.)
export const PREVIEW_ICON_PATH =
  "M8 4.2C6.7 3.2 4.6 2.9 2 3.2v8.9c2.6-.3 4.7 0 6 1 1.3-1 3.4-1.3 6-1V3.2c-2.6-.3-4.7 0-6 1zM8 4.2v8.9";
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
