// The only place where shortcuts are declared (CLAUDE.md rule).
// Each entry must match a shortcut written in a spec.
import {
  copyLineDown,
  copyLineUp,
  historyKeymap,
  undoDepth,
  indentLess,
  indentMore,
  insertBlankLine,
  moveLineDown,
  moveLineUp,
  standardKeymap,
} from "@codemirror/commands";
import { EditorSelection } from "@codemirror/state";
import { indentUnit } from "@codemirror/language";
import type { Command, KeyBinding } from "@codemirror/view";
import { addCursorCommand } from "./addCursor";
import { toggleCheckbox } from "./checkbox";
import { pinJumpCommand, toggleMarkCommand, togglePinCommand } from "./lineMarks";
import { continueListCommand, indentListCommand } from "./listContinue";
import { BOLD, CODE, ITALIC, wrapCommand } from "./markdownWrap";
import { foldSectionCommand, unfoldSectionCommand } from "./sectionFold";
import { selectNextMatch } from "./selectNext";
import { endLinkFields, nextLinkField, previousLinkField } from "./linkFields";
import { acceptSuggestion, rejectSuggestion } from "./wordSuggest";
import { nextTableCell, previousTableCell, tableEnterCommand } from "./tableKeys";

/** Commands that live outside the editor module and are wired in at startup. */
export interface KeymapActions {
  toggleLineWrap: Command;
  /** Ctrl+Z with nothing left to undo (SPEC-038 3.8). False leaves the key to the history. */
  undoAtStart: Command;
}

/** SPEC-000 3.3: Tab inserts one indent unit; with a selection it indents the selected lines. */
const insertIndent: Command = (view) => {
  const { state } = view;
  if (state.readOnly) return false;
  if (state.selection.ranges.some((r) => !r.empty)) return indentMore(view);
  view.dispatch(
    state.update(state.replaceSelection(state.facet(indentUnit)), {
      scrollIntoView: true,
      userEvent: "input",
    }),
  );
  return true;
};

/** SPEC-009 3.1: opens an empty line above the current one, with the same indentation. */
export const insertBlankLineAbove: Command = (view) => {
  const { state } = view;
  if (state.readOnly) return false;
  view.dispatch(
    state.update(
      state.changeByRange((range) => {
        const line = state.doc.lineAt(range.head);
        const indent = /^[ \t]*/.exec(line.text)![0];
        return {
          changes: { from: line.from, insert: indent + state.lineBreak },
          range: EditorSelection.cursor(line.from + indent.length),
        };
      }),
      { scrollIntoView: true, userEvent: "input" },
    ),
  );
  return true;
};

/**
 * SPEC-010 3.2: with several selections, Esc keeps only the main one (the last one added).
 * With a single selection it does nothing, so other Esc handlers can take the key.
 */
export const keepMainSelection: Command = (view) => {
  const { selection } = view.state;
  if (selection.ranges.length < 2) return false;
  view.dispatch({ selection: EditorSelection.create([selection.main]), scrollIntoView: true });
  return true;
};

/** Shortcuts that work while the editor has focus. */
export function buildKeymap(actions: KeymapActions): readonly KeyBinding[] {
  return [
    // SPEC-000 3.4
    // On a locked tab (SPEC-031) the key is swallowed: left to the browser it would move
    // the keyboard focus out of the text.
    {
      key: "Tab",
      // SPEC-017: Tab takes a suggested word. SPEC-005 3.5: in a link put in by the palette
      // it goes to the address. SPEC-008: inside a table it moves to the next cell. SPEC-056:
      // on a list line it indents the whole line. Elsewhere it indents at the cursor.
      // Shift+Tab takes one level off the lines of the cursors, list lines included.
      run: (view) =>
        view.state.readOnly ||
        acceptSuggestion(view) ||
        nextLinkField(view) ||
        nextTableCell(view) ||
        indentListCommand(view) ||
        insertIndent(view),
      shift: (view) => view.state.readOnly || previousLinkField(view) || previousTableCell(view) || indentLess(view),
    },
    { key: "Alt-z", run: actions.toggleLineWrap },
    // SPEC-009 3.1 (copy and cut of the current line without a selection, and pasting
    // it back as a whole line, are built into the editor)
    { key: "Mod-Enter", run: insertBlankLine, shift: insertBlankLineAbove },
    { key: "Alt-ArrowUp", run: moveLineUp, shift: copyLineUp },
    { key: "Alt-ArrowDown", run: moveLineDown, shift: copyLineDown },
    // SPEC-010: add the next occurrence of the selection; Esc goes back to one selection.
    // (Ctrl+U, undo the last added selection, comes with the history keymap below.)
    { key: "Mod-d", run: selectNextMatch, preventDefault: true },
    // SPEC-017: Esc first turns a suggested word down.
    { key: "Escape", run: rejectSuggestion },
    // SPEC-005 3.5: then the Tab stops of a link end.
    { key: "Escape", run: endLinkFields },
    { key: "Escape", run: keepMainSelection },
    // SPEC-029 3.1: bold, italic, inline code (wrap, or unwrap when already wrapped)
    { key: "Mod-b", run: wrapCommand(BOLD), preventDefault: true },
    { key: "Mod-i", run: wrapCommand(ITALIC), preventDefault: true },
    { key: "Mod-`", run: wrapCommand(CODE), preventDefault: true },
    // SPEC-022 3.4: mark and pin the line(s) of the cursor. SPEC-047 3.3: between pinned lines.
    { key: "Mod-h", run: toggleMarkCommand, preventDefault: true },
    { key: "Mod-m", run: togglePinCommand, preventDefault: true },
    { key: "Mod-PageDown", run: pinJumpCommand(1), preventDefault: true },
    { key: "Mod-PageUp", run: pinJumpCommand(-1), preventDefault: true },
    // SPEC-047 3.1: a cursor on the line below / above. (Ctrl+Alt+Left / Right are left free:
    // they are meant for moving between tabs.)
    { key: "Mod-Alt-ArrowDown", run: addCursorCommand(1), preventDefault: true },
    { key: "Mod-Alt-ArrowUp", run: addCursorCommand(-1), preventDefault: true },
    // SPEC-024 3.3: fold and unfold the section of the cursor (as in VS Code). No hint tags:
    // Ctrl+Shift alone switches the input method (SPEC-043).
    { key: "Mod-Shift-[", run: foldSectionCommand, preventDefault: true },
    { key: "Mod-Shift-]", run: unfoldSectionCommand, preventDefault: true },
    // SPEC-029 3.3: checkbox on the current line(s)
    { key: "Alt-c", run: toggleCheckbox, preventDefault: true },
    // SPEC-016: Enter continues a list. Other lines, and Shift+Enter, fall through to the
    // ordinary line break of the standard keymap.
    // SPEC-008 3.3: in a table Enter adds a row (tables inside lists are not handled, so
    // the two never apply to the same line).
    { key: "Enter", run: tableEnterCommand },
    { key: "Enter", run: continueListCommand },
    // SPEC-038 3.8: Ctrl+Z at the start of the history of a tab that was linked over a memo.
    { key: "Mod-z", run: (view) => undoDepth(view.state) === 0 && actions.undoAtStart(view) },
    // Undo/redo: Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z
    ...historyKeymap,
    // Cursor movement, selection, Enter, Backspace/Delete, Ctrl+A, Ctrl+Home/End
    ...standardKeymap,
  ];
}

// --- Window-level shortcuts ---
// These must also work when focus is outside the editor (for example in a tab name input),
// so they are matched on the window instead of in the editor keymap.

export type GlobalShortcut =
  | { type: "nextTab" }
  | { type: "prevTab" }
  | { type: "selectTab"; index: number }
  | { type: "renameTab" }
  | { type: "saveNow" }
  | { type: "openFile" }
  | { type: "fontSize"; change: 1 | -1 | "reset" }
  | { type: "toggleOnTop" }
  | { type: "find" }
  | { type: "gotoLine" }
  | { type: "findNext" }
  | { type: "findPrev" }
  | { type: "toggleLock" }
  | { type: "linkButton" }
  | { type: "highlightMode" }
  | { type: "repair" }
  | { type: "locationBack" }
  | { type: "locationForward" }
  | { type: "palette"; system?: true }
  | { type: "preview" }
  | { type: "searchTabs" }
  | { type: "help" }
  | { type: "about" }
  | { type: "toggleSplit" }
  | { type: "paneFocus"; side: "left" | "right" };

export interface ShortcutKey {
  key: string;
  code: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export function matchGlobalShortcut(e: ShortcutKey): GlobalShortcut | null {
  if (e.altKey) {
    // SPEC-012 3.6: the keyboard to the left or right half of a split window.
    if (e.ctrlKey && !e.shiftKey) {
      if (e.key === "ArrowLeft") return { type: "paneFocus", side: "left" };
      if (e.key === "ArrowRight") return { type: "paneFocus", side: "right" };
    }
    // SPEC-033 3.2: back / forward through the places the cursor has been.
    if (!e.ctrlKey && !e.shiftKey) {
      if (e.key === "ArrowLeft") return { type: "locationBack" };
      if (e.key === "ArrowRight") return { type: "locationForward" };
      // SPEC-043 3.1: the tab lock and the highlight mode (the key right of `;`).
      if (e.code === "KeyL" || (!e.code && e.key.toLowerCase() === "l")) return { type: "toggleLock" };
      if (e.code === "Quote" || (!e.code && e.key === "'")) return { type: "highlightMode" };
      // Repair of broken characters (SPEC-003).
      if (e.code === "KeyR" || (!e.code && e.key.toLowerCase() === "r")) return { type: "repair" };
    }
    return null;
  }

  // SPEC-013 3.3
  if (e.key === "F1" && !e.ctrlKey && !e.shiftKey) return { type: "help" };
  // SPEC-011 3.5
  if (e.key === "F2" && !e.ctrlKey && !e.shiftKey) return { type: "renameTab" };
  // SPEC-063 3.1: the 정보 window. Alt+F4 stays the key of the system that closes the window.
  if (e.key === "F4" && !e.ctrlKey && !e.shiftKey && !e.altKey) return { type: "about" };
  // SPEC-015 3.4
  if (e.key === "F3" && !e.ctrlKey) return { type: e.shiftKey ? "findPrev" : "findNext" };

  if (!e.ctrlKey) return null;

  // SPEC-012 3.2: the window split in two, and back.
  if (!e.shiftKey && (e.code === "Backslash" || (!e.code && e.key === "\\"))) return { type: "toggleSplit" };

  // SPEC-011 3.4
  if (e.key === "Tab") return { type: e.shiftKey ? "prevTab" : "nextTab" };

  // SPEC-032 3.4: search in all tabs.
  if (e.shiftKey && (e.code === "KeyF" || (!e.code && e.key.toLowerCase() === "f"))) {
    return { type: "searchTabs" };
  }
  // SPEC-040 3.3: the palette with `>` in it. No hint is shown for it (Ctrl+Shift, see below).
  if (e.shiftKey && (e.code === "KeyP" || (!e.code && e.key.toLowerCase() === "p"))) {
    return { type: "palette", system: true };
  }

  // SPEC-019 3.2: Ctrl++ (the `=` key, with or without Shift) and the number pad.
  if (e.code === "Equal" || e.code === "NumpadAdd" || (!e.code && (e.key === "+" || e.key === "="))) {
    return { type: "fontSize", change: 1 };
  }
  if (!e.shiftKey) {
    if (e.code === "Minus" || e.code === "NumpadSubtract" || (!e.code && e.key === "-")) {
      return { type: "fontSize", change: -1 };
    }
    if (e.code === "Digit0" || e.code === "Numpad0" || (!e.code && e.key === "0")) {
      return { type: "fontSize", change: "reset" };
    }
    // SPEC-005 3.4: the palette. The physical key, so that it works in 한글 input mode too.
    if (e.code === "Slash" || e.code === "NumpadDivide" || (!e.code && e.key === "/")) return { type: "palette" };
    // SPEC-001 3.6: the preview window. The key right of `;`.
    if (e.code === "Quote" || (!e.code && e.key === "'")) return { type: "preview" };
    // SPEC-015 3.4
    if (e.code === "KeyF" || (!e.code && e.key.toLowerCase() === "f")) return { type: "find" };
    // SPEC-043 3.1: the same as pressing the link button (SPEC-038 3.3).
    if (e.code === "KeyL" || (!e.code && e.key.toLowerCase() === "l")) return { type: "linkButton" };
    if (e.code === "KeyG" || (!e.code && e.key.toLowerCase() === "g")) return { type: "gotoLine" };
    // SPEC-043 3.1: always on top (SPEC-020). Not Ctrl+Shift+T: Ctrl+Shift alone is the
    // Windows key for the next input method, so nothing is hinted under it.
    if (e.code === "KeyP" || (!e.code && e.key.toLowerCase() === "p")) return { type: "toggleOnTop" };
    // SPEC-014 3.2: save the current tab now.
    if (e.code === "KeyS" || (!e.code && e.key.toLowerCase() === "s")) return { type: "saveNow" };
    // SPEC-038 3.1: pick a file to link or to take the text from.
    if (e.code === "KeyO" || (!e.code && e.key.toLowerCase() === "o")) return { type: "openFile" };
    // `code` is the physical key, so it works on any layout. Input injected by other
    // programs can arrive without a `code`, so `key` is the fallback.
    const digit = /^Digit([1-5])$/.exec(e.code) ?? /^([1-5])$/.exec(e.key);
    if (digit) return { type: "selectTab", index: Number(digit[1]) - 1 };
  }
  return null;
}

// --- Shortcut hints (SPEC-043 3.3) ---
// The letters shown next to a function while its modifier is held. They are written here,
// next to the declarations above, so that the two cannot drift apart.

export type HintGroup = "ctrl" | "alt" | "ctrlAlt";

export const SHORTCUT_HINTS = {
  ctrl: {
    tabs: ["1", "2", "3", "4", "5"],
    mark: "H",
    pin: "M",
    preview: "'",
    link: "L",
    onTop: "P",
    palette: "/",
    open: "O",
    pinJump: "PgUp PgDn",
    split: "\\",
  },
  alt: { wrap: "Z", repair: "R", lock: "L", mode: "'" },
  // Left and right: the keyboard between the halves of a split window (SPEC-012).
  ctrlAlt: { addCursor: "↑ ↓", paneTabs: "← →" },
} as const;

/**
 * Which hints the modifiers held call for. None with Shift: Ctrl+Shift and Alt+Shift let go
 * alone are the Windows keys for the next input method, so nobody should be made to hold them.
 */
export function hintGroup(e: { ctrlKey: boolean; altKey: boolean; shiftKey: boolean }): HintGroup | null {
  if (e.shiftKey) return null;
  if (e.ctrlKey && e.altKey) return "ctrlAlt";
  if (e.ctrlKey) return "ctrl";
  if (e.altKey) return "alt";
  return null;
}
