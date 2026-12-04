// SPEC-038 3.3: the square link button over the bottom right of the text, left of the lock.

export type LinkLook = "off" | "saved" | "unsaved";

export interface LinkButton {
  element: HTMLButtonElement;
  set(look: LinkLook): void;
}

export const CHAIN_ICON_PATH =
  "M6.3 9.7l3.4-3.4M7.2 4.6l1-1a2.6 2.6 0 0 1 3.7 3.7l-1 1M8.8 11.4l-1 1a2.6 2.6 0 0 1-3.7-3.7l1-1";
export const CHAIN_ICON =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  `<path d="${CHAIN_ICON_PATH}"/></svg>`;

const LABEL: Record<LinkLook, string> = {
  off: "파일 링크",
  saved: "파일 링크 (저장됨)",
  unsaved: "파일 링크 (저장 안 된 내용 있음)",
};

export function createLinkButton(onPress: () => void): LinkButton {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "link-button";
  element.tabIndex = -1;
  element.innerHTML = CHAIN_ICON;
  // Keep the focus in the editor.
  element.addEventListener("mousedown", (e) => e.preventDefault());
  element.addEventListener("click", onPress);

  const set = (look: LinkLook) => {
    element.dataset.link = look;
    element.setAttribute("aria-label", LABEL[look]);
    element.setAttribute("aria-pressed", String(look !== "off"));
  };
  set("off");
  return { element, set };
}