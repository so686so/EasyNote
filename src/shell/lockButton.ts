// SPEC-031 3.1: the square lock button floating at the top right of the editor.

export interface LockButton {
  element: HTMLButtonElement;
  set(on: boolean): void;
}

const svg = (path: string) =>
  `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`;
const CLOSED = svg(
  "M4.5 7V5a3.5 3.5 0 0 1 7 0v2H12a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm1.5 0h4V5a2 2 0 0 0-4 0z",
);
// The shackle is lifted out of the body on the right.
const OPEN = svg(
  "M10 7V4.5a3 3 0 0 1 6 0V6h-1.5V4.5a1.5 1.5 0 0 0-3 0V7h.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z",
);

export function createLockButton(onToggle: () => void): LockButton {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "lock-button";
  element.tabIndex = -1;
  // Keep the focus in the editor.
  element.addEventListener("mousedown", (e) => e.preventDefault());
  element.addEventListener("click", onToggle);

  const set = (on: boolean) => {
    element.classList.toggle("lock-on", on);
    element.innerHTML = on ? CLOSED : OPEN;
    const label = on ? "탭 잠금 해제" : "탭 잠금";
    element.title = `${label} (Ctrl+L)`;
    element.setAttribute("aria-label", label);
    element.setAttribute("aria-pressed", String(on));
  };
  set(false);
  return { element, set };
}
