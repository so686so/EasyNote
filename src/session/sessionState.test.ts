import { describe, expect, it } from "vitest";
import { defaultSessionState, parseSessionState } from "./sessionState";

describe("parseSessionState", () => {
  it("reads the split window, and no split from an older or damaged session (SPEC-012 3.9)", () => {
    expect(parseSessionState({ split: { left: 2, right: 5, ratio: 0.35, focus: "left" } }).split).toEqual({ left: 2, right: 5, ratio: 0.35, focus: "left" });
    expect(parseSessionState({ activeTab: 3 }).split).toBeNull();
    expect(parseSessionState({ split: { left: 0, right: 9 } }).split).toBeNull();
  });
  it("returns defaults for missing or damaged data", () => {
    expect(parseSessionState(null)).toEqual(defaultSessionState());
    expect(parseSessionState("garbage")).toEqual(defaultSessionState());
    expect(parseSessionState([])).toEqual(defaultSessionState());
    expect(parseSessionState({ tabs: "no", settings: 3, activeTab: "x" })).toEqual(
      defaultSessionState(),
    );
  });

  it("reads valid values", () => {
    const state = parseSessionState({
      version: 1,
      activeTab: 3,
      tabs: [
        { id: 1, name: "업무", cursor: 12, scrollLine: 40 },
        { id: 3, name: null, cursor: 5, scrollLine: 2, marks: [7, 3, 3], pins: [2, "x"], link: { path: "C:\\n.md", eol: "crlf" } },
      ],
      settings: { lineWrap: false },
    });
    expect(state.activeTab).toBe(3);
    expect(state.tabs[0]).toEqual({ id: 1, name: "업무", cursor: 12, scrollLine: 40, protected: false, marks: [], pins: [], folds: [], link: null });
    expect(state.tabs[2]).toEqual({ id: 3, name: null, cursor: 5, scrollLine: 2, protected: false, marks: [3, 7], pins: [2], folds: [], link: { path: "C:\\n.md", eol: "crlf", bom: false, encoding: "utf8" } });
    expect(state.tabs[1]).toEqual({ id: 2, name: null, cursor: 0, scrollLine: 1, protected: false, marks: [], pins: [], folds: [], link: null });
    expect(state.settings.lineWrap).toBe(false);
  });

  it("reads folded sections; a session without them reads as before (SPEC-024)", () => {
    const state = parseSessionState({
      tabs: [
        { id: 1, folds: [12, 3, 3, 0, "x"] },
        { id: 2, cursor: 4 },
        { id: 3, folds: "bad" },
      ],
    });
    expect(state.tabs[0].folds).toEqual([3, 12]);
    expect(state.tabs[1].folds).toEqual([]);
    expect(state.tabs[1].cursor).toBe(4);
    expect(state.tabs[2].folds).toEqual([]);
  });

  it("keeps folded sections through a save and a read", () => {
    const saved = defaultSessionState();
    saved.tabs[4].folds = [1, 20];
    saved.tabs[4].marks = [5];
    const back = parseSessionState(JSON.parse(JSON.stringify(saved)));
    expect(back.tabs[4].folds).toEqual([1, 20]);
    expect(back.tabs[4].marks).toEqual([5]);
    expect(back).toEqual(saved);
  });

  it("reads the tab lock; anything but true means unlocked (SPEC-031)", () => {
    const state = parseSessionState({
      tabs: [
        { id: 1, protected: true },
        { id: 2, protected: "yes" },
        { id: 3 },
      ],
    });
    expect(state.tabs.map((t) => t.protected)).toEqual([true, false, false, false, false]);
  });

  it("ignores unknown fields, unknown tabs and invalid values", () => {
    const state = parseSessionState({
      activeTab: 9,
      future: { anything: true },
      tabs: [
        { id: 7, name: "없는 탭" },
        { id: 2, name: "   ", cursor: -4, scrollLine: 0, extra: 1 },
        "broken",
      ],
      settings: { lineWrap: "yes", fontSize: 180, theme: "light" },
    });
    expect(state).toEqual(defaultSessionState());
  });

  it("reads always on top; anything but true means off", () => {
    expect(parseSessionState({ settings: { alwaysOnTop: true } }).settings.alwaysOnTop).toBe(true);
    expect(parseSessionState({ settings: { alwaysOnTop: "yes" } }).settings.alwaysOnTop).toBe(false);
    expect(parseSessionState({ settings: {} }).settings.alwaysOnTop).toBe(false);
  });

  it("reads the highlight mode; missing means markdown (SPEC-004)", () => {
    const mode = (settings: unknown) => parseSessionState({ settings }).settings.highlightMode;
    expect(mode({ highlightMode: "custom" })).toBe("custom");
    expect(mode({ highlightMode: "nope" })).toBe("markdown");
    expect(mode({})).toBe("markdown");
    expect(mode({ highlight: false })).toBe("off");
    expect(parseSessionState({}).settings.highlightMode).toBe("markdown");
  });

  it("reads the word suggestion languages; missing means English only (SPEC-017 3.6)", () => {
    const read = (settings: unknown) => parseSessionState({ settings }).settings.wordSuggest;
    expect(read({})).toEqual({ english: true, hangul: false });
    expect(read({ wordSuggest: { english: false, hangul: true } })).toEqual({ english: false, hangul: true });
    expect(read({ wordSuggest: "on" })).toEqual({ english: true, hangul: false });
  });

  it("reads the font, the see-through background and tab lock on/off (SPEC-025)", () => {
    const read = (settings: unknown) => parseSessionState({ settings }).settings;
    expect(read({})).toMatchObject({ fontFamily: null, glass: true, tabLock: true, updateCheck: true });
    expect(read({ updateCheck: false })).toMatchObject({ updateCheck: false });
    expect(read({ updateCheck: "no" })).toMatchObject({ updateCheck: true });
    expect(read({ fontFamily: " 나눔고딕코딩 ", glass: false, tabLock: false })).toMatchObject({
      fontFamily: "나눔고딕코딩",
      glass: false,
      tabLock: false,
    });
    // Anything else falls back: a name that could break the CSS value, and values not false.
    expect(read({ fontFamily: 'x"; color: red', glass: "no", tabLock: 0 })).toMatchObject({
      fontFamily: null,
      glass: true,
      tabLock: true,
    });
  });

  it("unlocks every tab when tab lock is switched off (SPEC-025 3.5)", () => {
    const tabs = [{ id: 1, protected: true }, { id: 2, protected: true }];
    expect(parseSessionState({ tabs }).tabs.filter((t) => t.protected)).toHaveLength(2);
    expect(parseSessionState({ tabs, settings: { tabLock: false } }).tabs.some((t) => t.protected)).toBe(false);
  });

  it("reads the Custom Syntax rules; a session without them reads as before (SPEC-037 AC-14)", () => {
    const read = (customSyntax: unknown) => parseSessionState({ settings: { customSyntax } }).settings.customSyntax;
    expect(parseSessionState({ settings: {} }).settings.customSyntax).toEqual({});
    expect(read({ minRule: 3, items: { num: { on: false }, nope: { on: false }, "p1-at": { color: "bad" } } }))
      .toEqual({ minRule: 3, items: { num: { on: false } } });
    expect(read("x")).toEqual({});
    // The other settings are untouched by a damaged value.
    expect(parseSessionState({ settings: { customSyntax: 5, glass: false } }).settings.glass).toBe(false);
  });

  it("reads the font size", () => {
    expect(parseSessionState({ settings: { fontSize: 18 } }).settings.fontSize).toBe(18);
    expect(parseSessionState({ settings: { fontSize: "big" } }).settings.fontSize).toBe(14);
  });

  it("reads a valid tab order and rejects a damaged one", () => {
    expect(parseSessionState({ order: [2, 3, 1, 4, 5] }).order).toEqual([2, 3, 1, 4, 5]);
    expect(parseSessionState({ order: [2, 2, 1, 4, 5] }).order).toEqual([1, 2, 3, 4, 5]);
    expect(parseSessionState({ order: [1, 2, 3, 4] }).order).toEqual([1, 2, 3, 4, 5]);
    expect(parseSessionState({ order: [0, 1, 2, 3, 4] }).order).toEqual([1, 2, 3, 4, 5]);
    expect(parseSessionState({ order: "21345" }).order).toEqual([1, 2, 3, 4, 5]);
  });

  it("limits a stored name to 20 characters", () => {
    const state = parseSessionState({ tabs: [{ id: 1, name: "가".repeat(30) }] });
    expect(state.tabs[0].name).toBe("가".repeat(20));
  });

  it("reads the recently linked files; a session without them reads as before (SPEC-049)", () => {
    const old = parseSessionState({ activeTab: 2, tabs: [{ id: 1, link: null }] });
    expect(old.recentLinks).toEqual([]);
    expect(old.activeTab).toBe(2);
    expect(parseSessionState({ recentLinks: "C:\\a.md" }).recentLinks).toEqual([]);
    const state = parseSessionState({ recentLinks: ["C:\\a.md", 7, "c:\\A.md", "D:\\b.txt"] });
    expect(state.recentLinks).toEqual(["C:\\a.md", "D:\\b.txt"]);
    const many = Array.from({ length: 13 }, (_, i) => `C:\\n${i}.md`);
    expect(parseSessionState({ recentLinks: many }).recentLinks).toEqual(many.slice(0, 10));
    // Through a save and a read.
    expect(parseSessionState(JSON.parse(JSON.stringify(state))).recentLinks).toEqual(state.recentLinks);
  });
});
