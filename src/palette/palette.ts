// SPEC-005: the palette window (Ctrl+/): an input and the list of items under it. Loaded on
// the first use (main.ts), so none of this is in the first bundle.
import type { EditorView } from "@codemirror/view";
import { clearSuggestion } from "../editor/wordSuggest";
import { resolve, type Entry } from "./commands";
import type { SystemActions } from "./system";

export interface Palette {
  /** Opens the palette (with `text` in the input), or closes it when it is open. */
  toggle(text?: string): void;
  close(): void;
  isOpen(): boolean;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function createPalette(host: HTMLElement, view: () => EditorView, system: SystemActions): Palette {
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
    const resolved = resolve(query, new Date(), system);
    entries = resolved.entries;
    // SPEC-040: the first one that can be used, so that Enter does something.
    active = Math.max(0, entries.findIndex((entry) => !entry.disabled));
    list.textContent = "";
    if (!entries.length) {
      list.append(el("div", "palette-empty", resolved.empty));
      return;
    }
    const hint = resolved.hint;
    entries.forEach((entry, i) => {
      const row = el("div", entry.disabled ? "palette-item palette-disabled" : "palette-item");
      row.setAttribute("role", "option");
      if (entry.disabled) row.setAttribute("aria-disabled", "true");
      row.append(
        el("span", "palette-name", entry.name),
        el("span", "palette-key", entry.key),
        el("span", "palette-preview", entry.preview),
      );
      // The mouse picks a line when it moves, not when the list changes under it.
      row.addEventListener("mousemove", () => {
        if (active !== i && !entry.disabled) {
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
    if (hint) list.append(el("div", "palette-hint", hint));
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
    if (root.contains(document.activeElement)) view().focus();
  };

  const accept = () => {
    const entry = entries[active];
    if (!entry || entry.disabled) return;
    close();
    view().focus();
    if (entry.run) {
      // SPEC-040: with the palette closed and the focus back in the text, as for a shortcut.
      entry.run();
      return;
    }
    const spec = entry.edit(view().state, new Date());
    if (spec) view().dispatch(view().state.update(spec));
  };

  const show = (text: string) => {
    open = true;
    clearSuggestion(view());
    input.value = text;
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
      // Entries that cannot be used are passed over (unless there are no others).
      const step = key === "ArrowDown" ? 1 : -1;
      let next = active;
      do next = (next + step + entries.length) % entries.length;
      while (entries[next].disabled && next !== active);
      active = next;
      mark();
    } else if (key === "Tab") {
      // The focus stays in the palette.
      e.preventDefault();
      e.stopPropagation();
    }
  });

  return {
    toggle(text = "") {
      if (open) close();
      else show(text);
    },
    close,
    isOpen: () => open,
  };
}
