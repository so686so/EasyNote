import { describe, expect, it } from "vitest";
import { clampRatio, DEFAULT_RATIO, droppedSplit, halfAt, PANE_MIN, parseRatio, parseSavedSplit, SPLIT_MIN, sideInSplit, splitShown, toggledSplit } from "./splitState";

describe("clampRatio (SPEC-012 3.8)", () => {
  it("keeps a ratio that leaves both halves their least width", () => {
    expect(clampRatio(0.5, 1001)).toBe(0.5);
    expect(clampRatio(0.3, 1001)).toBe(0.3);
  });
  it("stops at the least width of either half", () => {
    expect(clampRatio(0.1, 1001)).toBeCloseTo(PANE_MIN / 1000);
    expect(clampRatio(0.95, 1001)).toBeCloseTo(1 - PANE_MIN / 1000);
  });
  it("is half and half where there is room for nothing else", () => {
    expect(clampRatio(0.2, SPLIT_MIN)).toBe(DEFAULT_RATIO);
    expect(clampRatio(0.2, 300)).toBe(DEFAULT_RATIO);
    expect(clampRatio(Number.NaN, 1001)).toBe(DEFAULT_RATIO);
  });
});

describe("parseRatio", () => {
  it("takes a number between 0 and 1", () => {
    expect(parseRatio(0.4)).toBe(0.4);
  });
  it("falls back to half and half", () => {
    for (const bad of [undefined, null, "0.4", 0, 1, -1, 2, Number.NaN]) expect(parseRatio(bad)).toBe(DEFAULT_RATIO);
  });
  it("keeps away from the edges", () => {
    expect(parseRatio(0.01)).toBe(0.1);
    expect(parseRatio(0.99)).toBe(0.9);
  });
});

describe("halfAt (SPEC-012 3.3)", () => {
  it("tells the left half from the right", () => {
    expect(halfAt(120, 100, 400)).toBe("left");
    expect(halfAt(299, 100, 400)).toBe("left");
    expect(halfAt(300, 100, 400)).toBe("right");
  });
});

describe("parseSavedSplit (SPEC-012 3.9)", () => {
  it("reads the two tabs, the ratio and the half in use", () => {
    expect(parseSavedSplit({ left: 2, right: 4, ratio: 0.3, focus: "left" })).toEqual({ left: 2, right: 4, ratio: 0.3, focus: "left" });
  });
  it("takes the same tab on both halves", () => {
    expect(parseSavedSplit({ left: 3, right: 3 })).toEqual({ left: 3, right: 3, ratio: DEFAULT_RATIO, focus: "right" });
  });
  it("is no split for a session without one or with a tab there is not", () => {
    for (const bad of [undefined, null, [], "x", {}, { left: 0, right: 2 }, { left: 1, right: 6 }, { left: 1.5, right: 2 }, { left: "1", right: 2 }]) {
      expect(parseSavedSplit(bad)).toBeNull();
    }
  });
});

describe("toggledSplit (SPEC-012 3.2, 3.4)", () => {
  it("splits the tab shown with itself, the keyboard on the right", () => {
    expect(toggledSplit(2, null)).toEqual({ host: 2, right: 2, focus: "right" });
  });
  it("ends the split on the screen", () => {
    expect(toggledSplit(2, { host: 2, right: 4, focus: "left" })).toBeNull();
  });
  it("replaces the split of another tab: there is one at a time (3.1)", () => {
    expect(toggledSplit(1, { host: 2, right: 4, focus: "left" })).toEqual({ host: 1, right: 1, focus: "right" });
  });
});

describe("droppedSplit (SPEC-012 3.3)", () => {
  it("unsplit, right half: the tab shown stays left, the dragged one goes right", () => {
    expect(droppedSplit(0, null, 3, "right")).toEqual({ active: 0, split: { host: 0, right: 3, focus: "right" } });
  });
  it("unsplit, left half: the dragged tab becomes the tab of the bar, the one shown goes right", () => {
    expect(droppedSplit(0, null, 3, "left")).toEqual({ active: 3, split: { host: 3, right: 0, focus: "left" } });
  });
  it("split, right half: only the right tab changes", () => {
    expect(droppedSplit(0, { host: 0, right: 1, focus: "left" }, 3, "right")).toEqual({ active: 0, split: { host: 0, right: 3, focus: "right" } });
  });
  it("split, left half: the dragged tab is the new left tab, the right one stays", () => {
    expect(droppedSplit(0, { host: 0, right: 1, focus: "right" }, 3, "left")).toEqual({ active: 3, split: { host: 3, right: 1, focus: "left" } });
  });
  it("the tab shown dropped on itself is that tab twice", () => {
    expect(droppedSplit(2, null, 2, "right").split).toEqual({ host: 2, right: 2, focus: "right" });
    expect(droppedSplit(2, null, 2, "left").split).toEqual({ host: 2, right: 2, focus: "left" });
  });
  it("while another tab than the split one is shown, it counts as unsplit", () => {
    expect(droppedSplit(4, { host: 0, right: 1, focus: "right" }, 3, "left")).toEqual({ active: 3, split: { host: 3, right: 4, focus: "left" } });
  });
});

describe("splitShown (SPEC-012 3.1)", () => {
  it("is true only while the left tab of the split is the tab of the bar", () => {
    expect(splitShown(0, { host: 0, right: 1, focus: "left" })).toBe(true);
    expect(splitShown(1, { host: 0, right: 1, focus: "left" })).toBe(false);
    expect(splitShown(0, null)).toBe(false);
  });
});

describe("sideInSplit (SPEC-012 3.5)", () => {
  const pair = { host: 0, right: 3, focus: "left" as const };
  it("tells the half a tab of the split is on", () => {
    expect(sideInSplit(0, pair)).toBe("left");
    expect(sideInSplit(3, pair)).toBe("right");
  });
  it("is null for a tab that is not in the split, and without a split", () => {
    expect(sideInSplit(2, pair)).toBeNull();
    expect(sideInSplit(0, null)).toBeNull();
  });
  it("puts a tab on both halves on the one with the keyboard", () => {
    expect(sideInSplit(1, { host: 1, right: 1, focus: "right" })).toBe("right");
    expect(sideInSplit(1, { host: 1, right: 1, focus: "left" })).toBe("left");
  });
});
