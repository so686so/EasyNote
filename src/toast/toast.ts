// Short notices at the bottom left of the window (CLAUDE.md UI/UX rule: completion notices
// for actions the user ran themselves). Up to three are shown, the newest at the bottom;
// a fourth pushes the oldest out.

export const MAX_TOASTS = 3;
const LEAVE_MS = 200;

export interface ToastOptions {
  /** How long it stays, in ms (default 1600). */
  ms?: number;
  /** Warning: the edge is drawn in the warning colour. */
  warn?: boolean;
  /**
   * Notices with the same key share one toast: a new one replaces the text of the one
   * showing instead of stacking (font size steps, repeated key presses). Defaults to the
   * message itself, so an identical message is never shown twice.
   */
  key?: string;
}

export interface Toaster {
  show(message: string, options?: ToastOptions): void;
}

interface Entry {
  key: string;
  element: HTMLElement;
  timer: ReturnType<typeof setTimeout>;
}

export function createToaster(parent: HTMLElement = document.body): Toaster {
  const stack = document.createElement("div");
  stack.className = "toasts";
  stack.setAttribute("role", "status");
  stack.setAttribute("aria-live", "polite");
  parent.append(stack);

  /** Oldest first, the same order as on screen from top to bottom. */
  let entries: Entry[] = [];

  const drop = (entry: Entry, animate: boolean) => {
    clearTimeout(entry.timer);
    entries = entries.filter((e) => e !== entry);
    if (!animate) {
      entry.element.remove();
      return;
    }
    entry.element.classList.remove("toast-visible");
    setTimeout(() => entry.element.remove(), LEAVE_MS);
  };

  return {
    show(message, options = {}) {
      const { ms = 1600, warn = false, key = message } = options;
      let entry = entries.find((e) => e.key === key);
      if (entry) {
        clearTimeout(entry.timer);
      } else {
        // Make room first: the oldest goes at once.
        while (entries.length >= MAX_TOASTS) drop(entries[0], false);
        const element = document.createElement("div");
        element.className = "toast";
        stack.append(element);
        // Start from the hidden state so the rise is animated.
        void element.offsetWidth;
        element.classList.add("toast-visible");
        entry = { key, element, timer: 0 as unknown as ReturnType<typeof setTimeout> };
        entries.push(entry);
      }
      const shown = entry;
      shown.element.textContent = message;
      shown.element.classList.toggle("toast-warn", warn);
      shown.timer = setTimeout(() => drop(shown, true), ms);
    },
  };
}
