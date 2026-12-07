// SPEC-022 3.3 (REQ-64): the choice popup shared by features that need a small menu. A row
// of square choices (icon and word) in the middle of the text area, and under it a line that
// describes the choice the pointer or the keyboard is on. Loaded on its first use.

export interface PopupOption {
  /** Inner markup of a 16x16 SVG, drawn with the text colour. */
  icon: string;
  label: string;
  /** What the choice does, or the state it is in now. */
  description: string;
  /** The part of the description that cannot be taken back (text lost for good); highlighted. */
  warn?: string;
  /** Shown faint; pressing it does nothing. */
  disabled?: boolean;
  run: () => void;
}

export interface PopupRequest {
  /** What the choices are about (read out by screen readers; shown if no choice is picked). */
  about: string;
  options: PopupOption[];
  /**
   * SPEC-021 3.3: what the choices act on, shown above the descriptions all the time: a kind
   * ("이미지 파일") and the path or address, drawn in the mode colour.
   */
  target?: { kind: string; text: string };
  /** Called after the popup closed, whichever way. */
  onClose?: () => void;
}

export interface OptionPopup {
  open(request: PopupRequest): void;
  close(): void;
  isOpen(): boolean;
}

export function createOptionPopup(host: HTMLElement): OptionPopup {
  const root = document.createElement("div");
  root.className = "option-popup";
  root.setAttribute("role", "menu");
  root.inert = true;
  const row = document.createElement("div");
  row.className = "option-row";
  const note = document.createElement("div");
  note.className = "option-note";
  note.setAttribute("aria-live", "polite");
  const target = document.createElement("div");
  target.className = "option-target";
  root.append(row, target, note);
  host.append(root);

  let current: PopupRequest | null = null;
  let buttons: HTMLButtonElement[] = [];
  /** One line per choice and one for `about`, on top of each other: the note is as tall as
   * the longest of them, so it does not change height from choice to choice. */
  let lines: HTMLElement[] = [];

  const noteLine = (text: string, warn?: string) => {
    const line = document.createElement("div");
    line.className = "option-note-line";
    line.textContent = text;
    if (warn) {
      const mark = document.createElement("span");
      mark.className = "option-warn";
      mark.textContent = warn;
      line.append(" ", mark);
    }
    return line;
  };

  const describe = (index: number | null) => {
    const shown = index === null ? lines.length - 1 : index;
    lines.forEach((line, at) => line.classList.toggle("option-note-on", at === shown));
  };

  const close = () => {
    if (!current) return;
    const { onClose } = current;
    current = null;
    root.classList.remove("option-open");
    root.inert = true;
    document.removeEventListener("mousedown", onOutside, true);
    onClose?.();
  };

  const choose = (index: number) => {
    const option = current?.options[index];
    if (!option || option.disabled) return;
    close();
    option.run();
  };

  function onOutside(event: MouseEvent) {
    if (!root.contains(event.target as Node)) close();
  }

  root.addEventListener("keydown", (event) => {
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = (by: number) => buttons[(at + by + buttons.length) % buttons.length]?.focus();
    // A, D and F do what Left, Right and Enter do, for a hand that rests on the left of the
    // keyboard (not advertised). By the place of the key, so 한글 input mode does not matter.
    const plain = !event.ctrlKey && !event.altKey && !event.metaKey;
    // Input that comes without a key place (sent by a program) is read by its letter.
    const letter = plain ? event.code || `Key${event.key.toUpperCase()}` : "";
    if (event.key === "Escape") close();
    else if (event.key === "ArrowRight" || letter === "KeyD") step(1);
    else if (event.key === "ArrowLeft" || letter === "KeyA") step(-1);
    // Tab stays inside as well: the popup is the only thing to act on while it is open.
    else if (event.key === "Tab") step(event.shiftKey ? -1 : 1);
    else if (event.key === "Enter" || event.key === " " || letter === "KeyF") choose(at);
    else return;
    event.preventDefault();
    event.stopPropagation();
  });

  return {
    open(request) {
      if (current) close();
      current = request;
      root.setAttribute("aria-label", request.about);
      buttons = request.options.map((option, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "option-choice";
        button.setAttribute("role", "menuitem");
        button.setAttribute("aria-disabled", String(!!option.disabled));
        button.classList.toggle("option-disabled", !!option.disabled);
        button.innerHTML = `<svg viewBox="0 0 16 16" width="26" height="26" aria-hidden="true">${option.icon}</svg>`;
        const label = document.createElement("span");
        label.textContent = option.label;
        button.append(label);
        button.addEventListener("click", () => choose(index));
        // The pointer picks a choice like the arrow keys do: one highlight, one description.
        button.addEventListener("mouseenter", () => button.focus());
        button.addEventListener("focus", () => describe(index));
        return button;
      });
      row.replaceChildren(...buttons);
      lines = [...request.options.map((option) => noteLine(option.description, option.warn)), noteLine(request.about)];
      note.replaceChildren(...lines);
      target.hidden = !request.target;
      if (request.target) {
        const kind = document.createElement("span");
        kind.className = "option-target-kind";
        kind.textContent = request.target.kind;
        const text = document.createElement("span");
        text.className = "option-target-text";
        text.textContent = request.target.text;
        target.replaceChildren(kind, text);
      }
      describe(null);
      root.inert = false;
      void root.offsetWidth; // the closed look is applied before the transition starts
      root.classList.add("option-open");
      // The first choice that can be taken is picked, so the keyboard can go on from there.
      (buttons.find((_, index) => !request.options[index].disabled) ?? buttons[0])?.focus();
      document.addEventListener("mousedown", onOutside, true);
    },
    close,
    isOpen: () => current !== null,
  };
}
