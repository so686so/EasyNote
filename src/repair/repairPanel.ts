// SPEC-003: the "문자 복구" button of the status bar and the preview shown before broken
// text is repaired. The repair logic itself is loaded on the first press, or on the first
// text that holds a character broken text is made of (SPEC-058: the button shows only when
// the tab has broken characters).
import type { EditorState, Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { showProtectedNotice } from "../shell/protectedNotice";
import type { Toaster } from "../toast/toast";
import type { Repair } from "./mojibake";

export interface RepairPanel {
  /** Goes into the status bar. */
  button: HTMLButtonElement;
  /** Must be part of every tab's editor state: the preview closes when the text changes. */
  extension: Extension;
  /** Call after the editor switched to another tab. */
  close(): void;
  /** The same as pressing the button (SPEC-043: Alt+R). */
  toggle(): void;
  /** True while the preview of a repair is shown. */
  isOpen(): boolean;
  /** SPEC-058: checks the tab shown again (call after the editor switched to another tab). */
  refresh(): void;
}

/** SPEC-058 3.1: how long typing has to pause before the text is checked again. */
export const RECHECK_MS = 300;

let clue: RegExp | undefined;
/**
 * True when `text` holds a character that broken text is made of: one of the Windows-1252
 * characters of the bytes 0x80 to 0xFF, or U+FFFD. Without one there is nothing to find,
 * and the finding code is not loaded.
 */
export function mayHoldMojibake(text: string): boolean {
  if (!clue) {
    const decoder = new TextDecoder("windows-1252");
    let chars = "\uFFFD";
    // None of them is special inside a character class (all are 0x80 or above).
    for (let byte = 0x80; byte <= 0xff; byte++) chars += decoder.decode(Uint8Array.of(byte));
    clue = new RegExp(`[${chars}]`);
  }
  return clue.test(text);
}

/** Places listed in the preview; the rest is only counted. */
const PREVIEW_ROWS = 5;
/** Characters shown of one place. */
const PREVIEW_CHARS = 30;

const shorten = (text: string) => {
  const chars = [...text];
  return chars.length > PREVIEW_CHARS ? `${chars.slice(0, PREVIEW_CHARS).join("")}…` : text;
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = "",
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** `getView` is asked on every use: the panel is created before the editor is. */
export function createRepairPanel(getView: () => EditorView, toaster: Toaster): RepairPanel {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "repair-toggle";
  button.textContent = "문자 복구";
  button.setAttribute("aria-label", "깨진 문자 복구 (Alt+R)");

  let panel: HTMLElement | undefined;
  let pending: Repair[] = [];

  // SPEC-058: shown only when the tab shown has broken characters (also ones that cannot be
  // brought back: pressing then says so). The answer belongs to one editor state.
  let checked: EditorState | undefined;
  let timer = 0;
  const show = (visible: boolean) => {
    button.classList.toggle("repair-hidden", !visible);
    button.tabIndex = visible ? 0 : -1;
    button.setAttribute("aria-hidden", String(!visible));
  };
  show(false);
  const check = async () => {
    const view = getView();
    const state = view.state;
    // The preview is fixed to the button: it stays while the preview is up.
    if (state === checked || panel) return;
    const text = state.doc.toString();
    if (!mayHoldMojibake(text)) {
      checked = state;
      show(false);
      return;
    }
    const { findMojibake } = await import("./mojibake");
    if (getView().state !== state) return;
    const found = findMojibake(text);
    checked = state;
    show(found.repairs.length > 0 || found.lost);
  };
  const schedule = (ms: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void check(), ms);
  };

  const close = () => {
    if (!panel) return;
    panel.remove();
    panel = undefined;
    pending = [];
    document.removeEventListener("mousedown", onOutside, true);
    schedule(0);
  };

  function onOutside(event: MouseEvent) {
    const target = event.target as Node;
    if (!panel?.contains(target) && !button.contains(target)) close();
  }

  const apply = () => {
    const view = getView();
    const repairs = pending;
    close();
    if (!repairs.length) return;
    // One transaction: a single Ctrl+Z brings everything back.
    view.dispatch({
      changes: repairs.map((r) => ({ from: r.from, to: r.to, insert: r.fixed })),
      userEvent: "input.repair",
    });
    toaster.show(`${repairs.length}곳을 복구했습니다`);
    view.focus();
  };

  const open = (repairs: Repair[], lost: boolean) => {
    const view = getView();
    close();
    pending = repairs;
    const root = el("div", "repair-panel");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "깨진 문자 복구");
    root.append(el("div", "repair-title", `깨진 문자 ${repairs.length}곳`));

    const list = el("div", "repair-list");
    for (const r of repairs.slice(0, PREVIEW_ROWS)) {
      const row = el("div", "repair-row");
      row.append(
        el("span", "repair-broken", shorten(view.state.sliceDoc(r.from, r.to))),
        el("span", "repair-arrow", "→"),
        el("span", "repair-fixed", shorten(r.fixed)),
      );
      list.append(row);
    }
    root.append(list);
    if (repairs.length > PREVIEW_ROWS) {
      root.append(el("div", "repair-more", `외 ${repairs.length - PREVIEW_ROWS}곳`));
    }
    if (lost) root.append(el("div", "repair-lost", "복구할 수 없는 깨진 문자(�)가 남아 있습니다"));

    const applyButton = el("button", "repair-button repair-apply", "적용");
    applyButton.type = "button";
    applyButton.title = "적용 (Enter)";
    const cancelButton = el("button", "repair-button", "취소");
    cancelButton.type = "button";
    cancelButton.title = "취소 (Esc)";
    const actions = el("div", "repair-actions");
    actions.append(applyButton, cancelButton);
    root.append(actions);

    applyButton.addEventListener("click", apply);
    cancelButton.addEventListener("click", () => {
      close();
      view.focus();
    });
    root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
        view.focus();
      } else if (e.key === "Enter" && e.target !== cancelButton) {
        e.preventDefault();
        e.stopPropagation();
        apply();
      }
    });

    document.body.append(root);
    panel = root;
    document.addEventListener("mousedown", onOutside, true);
    // Rises into place (CLAUDE.md UI/UX rule); the class is added after the first paint.
    requestAnimationFrame(() => root.classList.add("repair-open"));
    applyButton.focus();
  };

  const run = async () => {
    const view = getView();
    if (view.state.readOnly) {
      showProtectedNotice(toaster);
      return;
    }
    const state = view.state;
    const selected = state.selection.ranges.filter((range) => !range.empty);
    // SPEC-003 3.1: inside the selection when there is one, otherwise the whole tab.
    const targets = selected.length ? selected : [{ from: 0, to: state.doc.length }];
    const { findMojibake } = await import("./mojibake");
    // The text may have changed while the code was being loaded (first press only).
    if (view.state !== state) return;

    const repairs: Repair[] = [];
    let lost = false;
    for (const target of targets) {
      const found = findMojibake(state.sliceDoc(target.from, target.to));
      lost ||= found.lost;
      for (const r of found.repairs) {
        repairs.push({ from: target.from + r.from, to: target.from + r.to, fixed: r.fixed });
      }
    }
    repairs.sort((a, b) => a.from - b.from);

    if (repairs.length) {
      open(repairs, lost);
    } else if (lost) {
      toaster.show("깨진 문자가 있지만 원래 글자를 알 수 없어 복구할 수 없습니다", {
        ms: 3200,
        warn: true,
      });
    } else {
      toaster.show("복구할 깨진 문자가 없습니다");
    }
  };

  const toggle = () => {
    const view = getView();
    if (panel) {
      close();
      view.focus();
      return;
    }
    // An unfinished 한글 composition is committed first (dropping focus does that).
    if (view.composing) {
      view.contentDOM.blur();
      setTimeout(() => void run(), 0);
    } else {
      void run();
    }
  };
  button.addEventListener("click", toggle);

  return {
    button,
    toggle,
    isOpen: () => !!panel,
    refresh: () => schedule(0),
    // The places were found in the text as it was: any change makes them stale.
    extension: EditorView.updateListener.of((update) => {
      if (update.docChanged || update.selectionSet) close();
      // SPEC-058 3.1: checked again when typing pauses; pasted text at once.
      if (update.docChanged) {
        schedule(update.transactions.some((tr) => tr.isUserEvent("input.paste")) ? 0 : RECHECK_MS);
      }
    }),
    close,
  };
}
