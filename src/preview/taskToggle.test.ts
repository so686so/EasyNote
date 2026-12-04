import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { sendDelay } from "./controller";
import { parsePreviewSettings } from "./previewSettings";
import { toggleTaskAt } from "./taskToggle";

const after = (doc: string, line: number) => {
  const state = EditorState.create({ doc });
  const spec = toggleTaskAt(state, line);
  return spec ? state.update(spec).state.doc.toString() : null;
};

describe("checkbox pressed in the preview (SPEC-001 3.6)", () => {
  it("flips the checkbox of that line", () => {
    expect(after("- [ ] a\n- [x] b", 0)).toBe("- [x] a\n- [x] b");
    expect(after("- [ ] a\n- [x] b", 1)).toBe("- [ ] a\n- [ ] b");
    expect(after("1. [X] a", 0)).toBe("1. [ ] a");
  });
  it("finds the checkbox behind an indent and quote marks", () => {
    expect(after("- a\n  * [ ] b", 1)).toBe("- a\n  * [x] b");
    expect(after("> - [ ] q", 0)).toBe("> - [x] q");
  });
  it("does nothing for a line without a checkbox or outside the text", () => {
    expect(after("- a", 0)).toBeNull();
    expect(after("[ ] a", 0)).toBeNull();
    expect(after("- [ ] a", 3)).toBeNull();
    expect(after("- [ ] a", -1)).toBeNull();
  });
});

describe("preview settings (SPEC-001 3.1, 3.2)", () => {
  it("starts closed and 480 px wide", () => {
    expect(parsePreviewSettings(undefined)).toEqual({ open: false, width: 480, side: "left", pinned: false });
    expect(parsePreviewSettings({ open: "yes", width: "wide" })).toEqual({ open: false, width: 480, side: "left", pinned: false });
  });
  it("reads a saved state and turns down widths out of range", () => {
    expect(parsePreviewSettings({ open: true, width: 612.4 })).toEqual({ open: true, width: 612, side: "left", pinned: false });
    expect(parsePreviewSettings({ open: true, width: 580, side: "right" })).toEqual({ open: true, width: 580, side: "right", pinned: false });
    // 3.2: a side chosen with the button is kept without room. Anything but true means not chosen.
    expect(parsePreviewSettings({ side: "right", pinned: true }).pinned).toBe(true);
    expect(parsePreviewSettings({ side: "right", pinned: "yes" }).pinned).toBe(false);
    expect(parsePreviewSettings({ side: "over" }).side).toBe("left");
    expect(parsePreviewSettings({ open: true, width: 10 }).width).toBe(480);
  });
  it("waits longer before drawing a big text again (3.7)", () => {
    expect(sendDelay(2_000)).toBe(150);
    expect(sendDelay(500_000)).toBe(500);
    expect(sendDelay(5_000_000)).toBe(1000);
  });
});
