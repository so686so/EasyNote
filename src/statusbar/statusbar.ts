export type StatusBarSide = "left" | "right";

export interface StatusBar {
  /** Appends an element to one side. Later specs add their buttons through this. */
  addItem(side: StatusBarSide, element: HTMLElement): void;
  /**
   * SPEC-014 3.4: while a message is set the whole bar turns orange and shows it on the left.
   * Pass null to return to normal.
   */
  setError(message: string | null, detail?: string): void;
  /** SPEC-055: the line count on the left and the note of a heavy memo tab ("" for none). */
  setLines(count: string, note: string): void;
}

export function createStatusBar(root: HTMLElement): StatusBar {
  const sides: Record<StatusBarSide, HTMLElement> = {
    left: document.createElement("div"),
    right: document.createElement("div"),
  };
  for (const el of Object.values(sides)) el.className = "statusbar-side";
  sides.left.classList.add("statusbar-left");
  root.append(sides.left, sides.right);

  const message = document.createElement("span");
  message.className = "statusbar-item statusbar-message";
  // SPEC-055: hidden while an error is shown (CSS).
  const count = document.createElement("span");
  count.className = "statusbar-item statusbar-count";
  const note = document.createElement("span");
  note.className = "statusbar-item statusbar-note";
  sides.left.append(message, count, note);

  return {
    addItem(side, element) {
      element.classList.add("statusbar-item");
      sides[side].append(element);
    },

    setError(text, detail) {
      root.classList.toggle("statusbar-error", text !== null);
      message.textContent = text ?? "";
      message.title = text !== null && detail ? detail : "";
    },

    setLines(lines, heavy) {
      count.textContent = lines;
      note.textContent = heavy;
      note.title = heavy;
      note.hidden = heavy === "";
    },
  };
}
