// SPEC-020 3.1: the always-on-top pin at the right end of the tab bar.

export interface PinButton {
  element: HTMLButtonElement;
  set(on: boolean): void;
}

const PIN_ICON =
  '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
  '<path d="M5 1h6v1.2l-1 .8v4l2 2v1.2H8.6V15L8 16l-.6-1v-4.8H4V9l2-2V3L5 2.2z"/></svg>';

export function createPinButton(onToggle: () => void): PinButton {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "pin-button";
  element.title = "항상 맨 위 (Ctrl+Shift+T)";
  element.setAttribute("aria-label", "항상 맨 위");
  element.setAttribute("aria-pressed", "false");
  element.tabIndex = -1;
  element.innerHTML = PIN_ICON;
  // Keep the focus in the editor.
  element.addEventListener("mousedown", (e) => e.preventDefault());
  element.addEventListener("click", onToggle);

  return {
    element,
    set(on) {
      element.classList.toggle("pin-on", on);
      element.setAttribute("aria-pressed", String(on));
    },
  };
}
