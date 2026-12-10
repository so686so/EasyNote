import { describe, expect, it } from "vitest";
import { buildKeymap, hintGroup, matchGlobalShortcut, SHORTCUT_HINTS, type ShortcutKey } from "./keymap";

const press = (key: string, code: string, mods: Partial<ShortcutKey> = {}): ShortcutKey => ({
  key,
  code,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe("matchGlobalShortcut", () => {
  it("maps Ctrl+\\ to the split and Ctrl+Alt+Left / Right to its halves (SPEC-012)", () => {
    expect(matchGlobalShortcut(press("\\", "Backslash", { ctrlKey: true }))).toEqual({ type: "toggleSplit" });
    expect(matchGlobalShortcut(press("\\", "Backslash", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("ArrowLeft", "ArrowLeft", { ctrlKey: true, altKey: true }))).toEqual({ type: "paneFocus", side: "left" });
    expect(matchGlobalShortcut(press("ArrowRight", "ArrowRight", { ctrlKey: true, altKey: true }))).toEqual({ type: "paneFocus", side: "right" });
    expect(matchGlobalShortcut(press("ArrowLeft", "ArrowLeft", { altKey: true }))).toEqual({ type: "locationBack" });
    expect(SHORTCUT_HINTS.ctrl.split).toBe("\\");
  });
  it("maps Ctrl+Tab and Ctrl+Shift+Tab to next and previous tab", () => {
    expect(matchGlobalShortcut(press("Tab", "Tab", { ctrlKey: true }))).toEqual({ type: "nextTab" });
    expect(matchGlobalShortcut(press("Tab", "Tab", { ctrlKey: true, shiftKey: true }))).toEqual({
      type: "prevTab",
    });
  });

  it("maps Ctrl+1..5 to a tab index", () => {
    expect(matchGlobalShortcut(press("1", "Digit1", { ctrlKey: true }))).toEqual({
      type: "selectTab",
      index: 0,
    });
    expect(matchGlobalShortcut(press("5", "Digit5", { ctrlKey: true }))).toEqual({
      type: "selectTab",
      index: 4,
    });
    expect(matchGlobalShortcut(press("6", "Digit6", { ctrlKey: true }))).toBeNull();
    // No physical key code (injected input): falls back to the character.
    expect(matchGlobalShortcut(press("3", "", { ctrlKey: true }))).toEqual({
      type: "selectTab",
      index: 2,
    });
  });

  it("maps Ctrl+S to save, also in 한글 input mode", () => {
    expect(matchGlobalShortcut(press("s", "KeyS", { ctrlKey: true }))).toEqual({ type: "saveNow" });
    expect(matchGlobalShortcut(press("ㄴ", "KeyS", { ctrlKey: true }))).toEqual({ type: "saveNow" });
    expect(matchGlobalShortcut(press("s", "", { ctrlKey: true }))).toEqual({ type: "saveNow" });
    expect(matchGlobalShortcut(press("s", "KeyS", { ctrlKey: true, shiftKey: true }))).toBeNull();
  });

  it("maps Ctrl+O to opening a file, also in 한글 input mode (SPEC-038)", () => {
    expect(matchGlobalShortcut(press("o", "KeyO", { ctrlKey: true }))).toEqual({ type: "openFile" });
    expect(matchGlobalShortcut(press("ㅐ", "KeyO", { ctrlKey: true }))).toEqual({ type: "openFile" });
    expect(matchGlobalShortcut(press("o", "", { ctrlKey: true }))).toEqual({ type: "openFile" });
    expect(matchGlobalShortcut(press("o", "KeyO", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("o", "KeyO"))).toBeNull();
  });

  it("maps Ctrl with +, - and 0 to font size changes", () => {
    const ctrl = { ctrlKey: true };
    const larger = { type: "fontSize", change: 1 };
    expect(matchGlobalShortcut(press("=", "Equal", ctrl))).toEqual(larger);
    expect(matchGlobalShortcut(press("+", "Equal", { ctrlKey: true, shiftKey: true }))).toEqual(larger);
    expect(matchGlobalShortcut(press("+", "NumpadAdd", ctrl))).toEqual(larger);
    expect(matchGlobalShortcut(press("+", "", ctrl))).toEqual(larger);
    expect(matchGlobalShortcut(press("-", "Minus", ctrl))).toEqual({ type: "fontSize", change: -1 });
    expect(matchGlobalShortcut(press("-", "NumpadSubtract", ctrl))).toEqual({
      type: "fontSize",
      change: -1,
    });
    expect(matchGlobalShortcut(press("0", "Digit0", ctrl))).toEqual({
      type: "fontSize",
      change: "reset",
    });
    expect(matchGlobalShortcut(press("0", "Numpad0", ctrl))).toEqual({
      type: "fontSize",
      change: "reset",
    });
    expect(matchGlobalShortcut(press("_", "Minus", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("=", "Equal", { ctrlKey: true, altKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("=", "Equal"))).toBeNull();
  });

  it("maps Ctrl+Shift+F to the search in all tabs, apart from Ctrl+F", () => {
    const mods = { ctrlKey: true, shiftKey: true };
    expect(matchGlobalShortcut(press("F", "KeyF", mods))).toEqual({ type: "searchTabs" });
    expect(matchGlobalShortcut(press("ㄹ", "KeyF", mods))).toEqual({ type: "searchTabs" });
    expect(matchGlobalShortcut(press("f", "KeyF", { ctrlKey: true }))).toEqual({ type: "find" });
  });

  it("maps Ctrl+P to always on top, also in 한글 input mode (SPEC-043 3.1)", () => {
    const mods = { ctrlKey: true };
    expect(matchGlobalShortcut(press("p", "KeyP", mods))).toEqual({ type: "toggleOnTop" });
    expect(matchGlobalShortcut(press("ㅔ", "KeyP", mods))).toEqual({ type: "toggleOnTop" });
    expect(matchGlobalShortcut(press("p", "", mods))).toEqual({ type: "toggleOnTop" });
    // The key it had before. (Ctrl+Shift+P is the command window, SPEC-040.)
    expect(matchGlobalShortcut(press("T", "KeyT", { ctrlKey: true, shiftKey: true }))).toBeNull();
  });

  it("maps the find shortcuts", () => {
    expect(matchGlobalShortcut(press("f", "KeyF", { ctrlKey: true }))).toEqual({ type: "find" });
    expect(matchGlobalShortcut(press("ㄹ", "KeyF", { ctrlKey: true }))).toEqual({ type: "find" });
    expect(matchGlobalShortcut(press("g", "KeyG", { ctrlKey: true }))).toEqual({ type: "gotoLine" });
    expect(matchGlobalShortcut(press("F3", "F3"))).toEqual({ type: "findNext" });
    expect(matchGlobalShortcut(press("F3", "F3", { shiftKey: true }))).toEqual({ type: "findPrev" });
  });

  it("maps Ctrl+' to the preview, also in 한글 input mode (SPEC-001)", () => {
    expect(matchGlobalShortcut(press("'", "Quote", { ctrlKey: true }))).toEqual({ type: "preview" });
    expect(matchGlobalShortcut(press("Process", "Quote", { ctrlKey: true }))).toEqual({ type: "preview" });
    expect(matchGlobalShortcut(press("'", "Quote", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("'", "Quote"))).toBeNull();
  });
  it("maps Ctrl+Shift+P to the palette with > in it, and leaves Ctrl+P alone (SPEC-040)", () => {
    expect(matchGlobalShortcut(press("P", "KeyP", { ctrlKey: true, shiftKey: true }))).toEqual({ type: "palette", system: true });
    expect(matchGlobalShortcut(press("ㅖ", "KeyP", { ctrlKey: true, shiftKey: true }))).toEqual({ type: "palette", system: true });
    expect(matchGlobalShortcut(press("p", "KeyP", { ctrlKey: true }))).toEqual({ type: "toggleOnTop" });
  });
  it("maps Ctrl+/ to the palette, also in 한글 input mode (SPEC-005)", () => {
    expect(matchGlobalShortcut(press("/", "Slash", { ctrlKey: true }))).toEqual({ type: "palette" });
    expect(matchGlobalShortcut(press("Process", "Slash", { ctrlKey: true }))).toEqual({ type: "palette" });
    expect(matchGlobalShortcut(press("/", "Slash"))).toBeNull();
    expect(matchGlobalShortcut(press("?", "Slash", { ctrlKey: true, shiftKey: true }))).toBeNull();
  });

  it("maps F2 to rename", () => {
    expect(matchGlobalShortcut(press("F2", "F2"))).toEqual({ type: "renameTab" });
  });

  it("maps F1 to the help (SPEC-013)", () => {
    expect(matchGlobalShortcut(press("F1", "F1"))).toEqual({ type: "help" });
    expect(matchGlobalShortcut({ ...press("F1", "F1"), ctrlKey: true })).toBeNull();
  });

  it("ignores plain Tab, plain digits and Alt combinations", () => {
    expect(matchGlobalShortcut(press("Tab", "Tab"))).toBeNull();
    expect(matchGlobalShortcut(press("Tab", "Tab", { shiftKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("1", "Digit1"))).toBeNull();
    expect(matchGlobalShortcut(press("1", "Digit1", { ctrlKey: true, altKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("z", "KeyZ", { ctrlKey: true }))).toBeNull();
  });

  it("maps Ctrl+H to replace (SPEC-015 3.2)", () => {
    // SPEC-022: Ctrl+H marks a line now; it is an editor key, not a window shortcut.
    expect(matchGlobalShortcut(press("h", "KeyH", { ctrlKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("ㅗ", "KeyH", { ctrlKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("h", "KeyH", { ctrlKey: true, shiftKey: true }))).toBeNull();
  });

  it("maps Alt+L to the tab lock and Ctrl+L to the link button (SPEC-043 3.1)", () => {
    expect(matchGlobalShortcut(press("l", "KeyL", { altKey: true }))).toEqual({ type: "toggleLock" });
    expect(matchGlobalShortcut(press("ㅣ", "KeyL", { altKey: true }))).toEqual({ type: "toggleLock" });
    expect(matchGlobalShortcut(press("l", "", { altKey: true }))).toEqual({ type: "toggleLock" });
    expect(matchGlobalShortcut(press("l", "KeyL", { altKey: true, shiftKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("l", "KeyL", { ctrlKey: true }))).toEqual({ type: "linkButton" });
    expect(matchGlobalShortcut(press("ㅣ", "KeyL", { ctrlKey: true }))).toEqual({ type: "linkButton" });
    expect(matchGlobalShortcut(press("l", "KeyL", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("l", "KeyL", { ctrlKey: true, altKey: true }))).toBeNull();
  });

  it("maps Alt+' to the highlight mode and Alt+R to the repair (SPEC-043 3.1)", () => {
    expect(matchGlobalShortcut(press("'", "Quote", { altKey: true }))).toEqual({ type: "highlightMode" });
    expect(matchGlobalShortcut(press("'", "", { altKey: true }))).toEqual({ type: "highlightMode" });
    expect(matchGlobalShortcut(press("'", "Quote", { ctrlKey: true }))).toEqual({ type: "preview" });
    expect(matchGlobalShortcut(press("r", "KeyR", { altKey: true }))).toEqual({ type: "repair" });
    expect(matchGlobalShortcut(press("ㄱ", "KeyR", { altKey: true }))).toEqual({ type: "repair" });
    expect(matchGlobalShortcut(press("r", "", { altKey: true }))).toEqual({ type: "repair" });
    expect(matchGlobalShortcut(press("R", "KeyR", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("r", "KeyR", { ctrlKey: true }))).toBeNull();
  });
  it("names the hints of the modifiers held (SPEC-043 3.3)", () => {
    const held = (ctrlKey: boolean, altKey: boolean, shiftKey: boolean) => hintGroup({ ctrlKey, altKey, shiftKey });
    expect(held(true, false, false)).toBe("ctrl");
    expect(held(false, true, false)).toBe("alt");
    expect(held(true, false, true)).toBeNull();
    expect(held(true, true, true)).toBeNull();
    expect(held(true, true, false)).toBe("ctrlAlt");
    expect(held(false, false, true)).toBeNull();
    expect(held(false, true, true)).toBeNull();
    expect(held(false, false, false)).toBeNull();
  });

  it("maps Alt+Left and Alt+Right to location back and forward (SPEC-033)", () => {
    expect(matchGlobalShortcut(press("ArrowLeft", "ArrowLeft", { altKey: true }))).toEqual({
      type: "locationBack",
    });
    expect(matchGlobalShortcut(press("ArrowRight", "ArrowRight", { altKey: true }))).toEqual({
      type: "locationForward",
    });
    expect(matchGlobalShortcut(press("ArrowLeft", "ArrowLeft"))).toBeNull();
    expect(
      matchGlobalShortcut(press("ArrowLeft", "ArrowLeft", { altKey: true, shiftKey: true })),
    ).toBeNull();
    expect(matchGlobalShortcut(press("ArrowUp", "ArrowUp", { altKey: true }))).toBeNull();
  });
});

describe("editor keys of SPEC-047", () => {
  const keys = buildKeymap({ toggleLineWrap: () => false, undoAtStart: () => false }).map((b) => b.key);
  it("moves between pinned lines with Ctrl+PageUp / PageDown and adds cursors with Ctrl+Alt+Up / Down", () => {
    expect(keys).toContain("Mod-PageUp");
    expect(keys).toContain("Mod-PageDown");
    expect(keys.filter((k) => k === "Mod-Alt-ArrowUp" || k === "Mod-Alt-ArrowDown")).toHaveLength(2);
  });
  it("shows the new keys in the hints", () => {
    expect(SHORTCUT_HINTS.ctrl.pinJump).toBe("PgUp PgDn");
    expect(SHORTCUT_HINTS.ctrlAlt.addCursor).toBe("↑ ↓");
  });
});
