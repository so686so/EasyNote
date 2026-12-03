import { describe, expect, it } from "vitest";
import { matchGlobalShortcut, type ShortcutKey } from "./keymap";

const press = (key: string, code: string, mods: Partial<ShortcutKey> = {}): ShortcutKey => ({
  key,
  code,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe("matchGlobalShortcut", () => {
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

  it("maps Ctrl+Shift+T to always on top, also in 한글 input mode", () => {
    const mods = { ctrlKey: true, shiftKey: true };
    expect(matchGlobalShortcut(press("T", "KeyT", mods))).toEqual({ type: "toggleOnTop" });
    expect(matchGlobalShortcut(press("ㅆ", "KeyT", mods))).toEqual({ type: "toggleOnTop" });
    expect(matchGlobalShortcut(press("T", "", mods))).toEqual({ type: "toggleOnTop" });
    expect(matchGlobalShortcut(press("t", "KeyT", { ctrlKey: true }))).toBeNull();
  });

  it("maps the find shortcuts", () => {
    expect(matchGlobalShortcut(press("f", "KeyF", { ctrlKey: true }))).toEqual({ type: "find" });
    expect(matchGlobalShortcut(press("ㄹ", "KeyF", { ctrlKey: true }))).toEqual({ type: "find" });
    expect(matchGlobalShortcut(press("g", "KeyG", { ctrlKey: true }))).toEqual({ type: "gotoLine" });
    expect(matchGlobalShortcut(press("F3", "F3"))).toEqual({ type: "findNext" });
    expect(matchGlobalShortcut(press("F3", "F3", { shiftKey: true }))).toEqual({ type: "findPrev" });
    // Ctrl+Shift+F is kept for the all-tabs search (SPEC-032).
    expect(matchGlobalShortcut(press("F", "KeyF", { ctrlKey: true, shiftKey: true }))).toBeNull();
  });

  it("maps Ctrl+' to the preview, also in 한글 input mode (SPEC-001)", () => {
    expect(matchGlobalShortcut(press("'", "Quote", { ctrlKey: true }))).toEqual({ type: "preview" });
    expect(matchGlobalShortcut(press("Process", "Quote", { ctrlKey: true }))).toEqual({ type: "preview" });
    expect(matchGlobalShortcut(press("'", "Quote", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("'", "Quote"))).toBeNull();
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

  it("ignores plain Tab, plain digits and Alt combinations", () => {
    expect(matchGlobalShortcut(press("Tab", "Tab"))).toBeNull();
    expect(matchGlobalShortcut(press("Tab", "Tab", { shiftKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("1", "Digit1"))).toBeNull();
    expect(matchGlobalShortcut(press("1", "Digit1", { ctrlKey: true, altKey: true }))).toBeNull();
    expect(matchGlobalShortcut(press("z", "KeyZ", { ctrlKey: true }))).toBeNull();
  });

  it("maps Ctrl+H to replace (SPEC-015 3.2)", () => {
    expect(matchGlobalShortcut(press("h", "KeyH", { ctrlKey: true }))).toEqual({ type: "replace" });
    expect(matchGlobalShortcut(press("ㅗ", "KeyH", { ctrlKey: true }))).toEqual({ type: "replace" });
    expect(matchGlobalShortcut(press("h", "KeyH", { ctrlKey: true, shiftKey: true }))).toBeNull();
  });

  it("maps Ctrl+L to the tab lock (SPEC-031)", () => {
    expect(matchGlobalShortcut(press("l", "KeyL", { ctrlKey: true }))).toEqual({ type: "toggleLock" });
    expect(matchGlobalShortcut(press("ㅣ", "KeyL", { ctrlKey: true }))).toEqual({ type: "toggleLock" });
    expect(matchGlobalShortcut(press("l", "KeyL", { ctrlKey: true, shiftKey: true }))).toBeNull();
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
