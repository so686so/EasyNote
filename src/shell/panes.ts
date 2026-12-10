// SPEC-012: the two halves of the text area, the line between them, the place a dragged tab
// would take, and the split button of the tab bar.
import { clampRatio, DEFAULT_RATIO, DIVIDER, halfAt, type PaneSide, parseRatio } from "../tabs/splitState";
import { SPLIT_ICON } from "../tabs/tabs";

/** SPEC-012 3.3: under the name of the dragged tab. */
export const DROP_LINE = "해당 탭을 이곳에 분할해 띄웁니다.";

export interface PanesOptions {
  ratio?: number;
  /** The line was dragged or pressed twice. */
  onRatio?: () => void;
}

export interface Panes {
  root: HTMLElement;
  left: HTMLElement;
  right: HTMLElement;
  isSplit(): boolean;
  setSplit(on: boolean): void;
  /** The half with the keyboard: it gets the line of the mode colour. */
  setFocus(side: PaneSide): void;
  ratio(): number;
  /** Width of the text area both halves share. */
  width(): number;
  /** Fits the halves to the width there is now. */
  fit(): void;
  /** The half under a point of the screen, or null outside the text. */
  sideAt(x: number, y: number): PaneSide | null;
  /** SPEC-012 3.3: where a dragged tab would go, with its name and what would happen. Null takes it away. */
  showDrop(side: PaneSide | null, name?: string): void;
}

export function createPanes(host: HTMLElement, options: PanesOptions = {}): Panes {
  const make = (name: string) => {
    const element = document.createElement("div");
    element.className = name;
    return element;
  };
  const root = make("panes");
  const left = make("pane pane-left pane-focus");
  const divider = make("pane-divider");
  const right = make("pane pane-right");
  const drop = make("pane-drop");
  const dropText = make("pane-drop-text");
  const dropName = make("pane-drop-name");
  const dropLine = make("pane-drop-line");
  dropLine.textContent = DROP_LINE;
  dropText.append(dropName, dropLine);
  drop.append(dropText);
  root.append(left, divider, right, drop);
  host.prepend(root);

  let split = false;
  let ratio = parseRatio(options.ratio);

  const fit = () => {
    if (!split) {
      left.style.flex = "";
      return;
    }
    const width = root.clientWidth;
    const share = clampRatio(ratio, width);
    left.style.flex = `0 0 ${Math.round((width - DIVIDER) * share)}px`;
  };

  // SPEC-012 3.8: the line dragged left and right.
  let dragging = false;
  divider.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    divider.setPointerCapture(e.pointerId);
    divider.classList.add("pane-divider-held");
  });
  divider.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const box = root.getBoundingClientRect();
    ratio = clampRatio((e.clientX - box.left) / (box.width - DIVIDER), box.width);
    fit();
  });
  const release = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (divider.hasPointerCapture(e.pointerId)) divider.releasePointerCapture(e.pointerId);
    divider.classList.remove("pane-divider-held");
    options.onRatio?.();
  };
  divider.addEventListener("pointerup", release);
  divider.addEventListener("pointercancel", release);
  divider.addEventListener("dblclick", () => {
    ratio = DEFAULT_RATIO;
    fit();
    options.onRatio?.();
  });

  return {
    root,
    left,
    right,
    isSplit: () => split,
    setSplit(on) {
      split = on;
      root.classList.toggle("panes-split", on);
      fit();
    },
    setFocus(side) {
      left.classList.toggle("pane-focus", side === "left");
      right.classList.toggle("pane-focus", side === "right");
    },
    ratio: () => ratio,
    width: () => root.clientWidth,
    fit,
    sideAt(x, y) {
      const box = root.getBoundingClientRect();
      if (x < box.left || x >= box.right || y < box.top || y >= box.bottom) return null;
      if (!split) return halfAt(x, box.left, box.width);
      return x < right.getBoundingClientRect().left ? "left" : "right";
    },
    showDrop(side, name = "") {
      drop.classList.toggle("pane-drop-on", side !== null);
      if (side === null) return;
      const box = root.getBoundingClientRect();
      // On a split window each half as it is; otherwise the half the mouse is over.
      const from = !split ? (side === "left" ? 0 : box.width / 2) : side === "left" ? 0 : right.offsetLeft;
      const width = !split ? box.width / 2 : side === "left" ? left.offsetWidth : right.offsetWidth;
      drop.style.left = `${from}px`;
      drop.style.width = `${width}px`;
      dropName.textContent = name;
    },
  };
}

export interface SplitButton {
  element: HTMLButtonElement;
  set(on: boolean): void;
}

/** SPEC-012 3.2: the button left of the always-on-top pin, of the same size. */
export function createSplitButton(onToggle: () => void): SplitButton {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "split-button";
  element.title = "화면 분할 (Ctrl+\\)";
  element.setAttribute("aria-label", "화면 분할");
  element.setAttribute("aria-pressed", "false");
  element.tabIndex = -1;
  element.innerHTML = SPLIT_ICON;
  // Keep the focus in the editor.
  element.addEventListener("mousedown", (e) => e.preventDefault());
  element.addEventListener("click", onToggle);
  return {
    element,
    set(on) {
      element.classList.toggle("split-on", on);
      element.setAttribute("aria-pressed", String(on));
    },
  };
}
