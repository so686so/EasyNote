// SPEC-005: the palette window (Ctrl+/): an input and the list of items under it. Loaded on
// the first use (main.ts), so none of this is in the first bundle.
import type { EditorView } from "@codemirror/view";
import { clearSuggestion } from "../editor/wordSuggest";
import { resolve, type Entry } from "./commands";

export interface Palette {
  /** Opens the palette, or closes it when it is open. */
  toggle(): void;
  close(): void;
  isOpen(): boolean;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function createPalette(host: HTMLElement, view: EditorView): Palette {
  const root = el("div", "palette");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "명령 팔레트");
  const input = el("input", "palette-input");
  input.type = "text";
  input.spellcheck = false;
  input.placeholder = "table · link · image · now · 3+4";
  input.setAttribute("aria-label", "명령 찾기");
  const list = el("div", "palette-list");
  list.setAttribute("role", "listbox");
  root.append(input, list);
  host.append(root);

  let open = false;
  let entries: Entry[] = [];
  let active = 0;
  let shownQuery: string | null = null;
  /** Enter was pressed while 한글 was being composed: the item goes in when composing ends. */
  let enterAfterComposing = false;

  const mark = () => {
    list.querySelectorAll(".palette-item").forEach((row, i) => {
      const on = i === active;
      row.classList.toggle("palette-active", on);
      row.setAttribute("aria-selected", String(on));
      if (on) row.scrollIntoView({ block: "nearest" });
    });
  };

  const render = () => {
    const query = input.value.trim();
    // The same text again (composing ended, a key that changed nothing): keep the choice.
    if (query === shownQuery) return;
    shownQuery = query;
    const resolved = resolve(query, new Date());
    entries = resolved.entries;
    active = 0;
    list.textContent = "";
    if (!entries.length) {
      list.append(el("div", "palette-empty", resolved.empty));
      return;
    }
    entries.forEach((entry, i) => {
      const row = el("div", "palette-item");
      row.setAttribute("role", "option");
      row.append(
        el("span", "palette-name", entry.name),
        el("span", "palette-key", entry.key),
        el("span", "palette-preview", entry.preview),
      );
      // The mouse picks a line when it moves, not when the list changes under it.
      row.addEventListener("mousemove", () => {
        if (active !== i) {
          active = i;
          mark();
        }
      });
      // Keeps the focus in the input until the item is put in.
      row.addEventListener("mousedown", (e) => e.preventDefault());
      row.addEventListener("click", () => {
        active = i;
        accept();
      });
      list.append(row);
    });
    mark();
  };

  const onOutside = (event: MouseEvent) => {
    if (!root.contains(event.target as Node)) close();
  };

  const close = () => {
    if (!open) return;
    open = false;
    enterAfterComposing = false;
    root.classList.remove("palette-open");
    document.removeEventListener("mousedown", onOutside, true);
    if (root.contains(document.activeElement)) view.focus();
  };

  const accept = () => {
    const entry = entries[active];
    if (!entry) return;
    close();
    const spec = entry.edit(view.state, new Date());
    if (spec) view.dispatch(view.state.update(spec));
    view.focus();
  };

  const show = () => {
    open = true;
    clearSuggestion(view);
    input.value = "";
    shownQuery = null;
    render();
    list.scrollTop = 0;
    root.classList.add("palette-open");
    document.addEventListener("mousedown", onOutside, true);
    input.focus();
  };

  input.addEventListener("input", render);
  input.addEventListener("compositionend", () => {
    if (!enterAfterComposing) return;
    enterAfterComposing = false;
    // The input holds the finished text only after this event.
    setTimeout(() => {
      if (!open) return;
      render();
      accept();
    }, 0);
  });

  root.addEventListener("keydown", (e) => {
    // While 한글 is composed the key arrives as "Process"; the physical key tells which it is.
    const key = e.key === "Process" || e.isComposing ? e.code.replace(/^Numpad/, "") : e.key;
    if (key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (key === "Enter") {
      e.stopPropagation();
      if (e.isComposing) {
        enterAfterComposing = true;
        return;
      }
      e.preventDefault();
      // The Enter that ended a composition can arrive once more: it is already being handled.
      if (!enterAfterComposing) accept();
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      if (!entries.length) return;
      active = (active + (key === "ArrowDown" ? 1 : -1) + entries.length) % entries.length;
      mark();
    } else if (key === "Tab") {
      // The focus stays in the palette.
      e.preventDefault();
      e.stopPropagation();
    }
  });

  return {
    toggle() {
      if (open) close();
      else show();
    },
    close,
    isOpen: () => open,
  };
}
