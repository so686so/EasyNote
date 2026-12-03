import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { countLabel, findMatches, nextMatch, parseLineNumber, prevMatch } from "./findModel";

// cat(0-3) Cat(4-7) category(8-16) / cat(17-20)
const doc = Text.of(["cat Cat category", "cat"]);
const loose = { text: "cat", caseSensitive: false };
const strict = { text: "cat", caseSensitive: true };

describe("findMatches", () => {
  it("ignores case by default", () => {
    expect(findMatches(doc, loose).map((m) => m.from)).toEqual([0, 4, 8, 17]);
  });
  it("can be case sensitive", () => {
    expect(findMatches(doc, strict).map((m) => m.from)).toEqual([0, 8, 17]);
  });
  it("returns nothing for an empty query and respects the limit", () => {
    expect(findMatches(doc, { text: "", caseSensitive: false })).toEqual([]);
    expect(findMatches(doc, loose, 0, doc.length, 2)).toHaveLength(2);
  });
  it("finds 한글", () => {
    expect(findMatches(Text.of(["메모 메모장"]), { text: "메모", caseSensitive: false })).toEqual([
      { from: 0, to: 2 },
      { from: 3, to: 5 },
    ]);
  });
});

describe("nextMatch / prevMatch", () => {
  it("goes forward and wraps to the top", () => {
    expect(nextMatch(doc, strict, 3)).toEqual({ from: 8, to: 11 });
    expect(nextMatch(doc, strict, 20)).toEqual({ from: 0, to: 3 });
  });
  it("stays on a match that starts exactly at the position", () => {
    expect(nextMatch(doc, strict, 8)).toEqual({ from: 8, to: 11 });
  });
  it("goes backward and wraps to the end", () => {
    expect(prevMatch(doc, strict, 8)).toEqual({ from: 0, to: 3 });
    expect(prevMatch(doc, strict, 0)).toEqual({ from: 17, to: 20 });
  });
  it("returns null without matches", () => {
    expect(nextMatch(doc, { text: "dog", caseSensitive: false }, 0)).toBeNull();
    expect(prevMatch(doc, { text: "dog", caseSensitive: false }, 5)).toBeNull();
  });
});

describe("countLabel", () => {
  const matches = [
    { from: 0, to: 3 },
    { from: 8, to: 11 },
  ];
  it("shows position and total", () => {
    expect(countLabel(matches, { from: 8, to: 11 }, false)).toBe("2/2");
  });
  it("shows only the total when the selection is not a match", () => {
    expect(countLabel(matches, { from: 5, to: 5 }, false)).toBe("2개");
  });
  it("shows no results and the capped form", () => {
    expect(countLabel([], { from: 0, to: 0 }, false)).toBe("결과 없음");
    expect(countLabel(matches, { from: 0, to: 3 }, true)).toBe("1/999+");
  });
});

describe("parseLineNumber", () => {
  it("clamps to the document", () => {
    expect(parseLineNumber("120", 240)).toBe(120);
    expect(parseLineNumber(" 9999 ", 240)).toBe(240);
    expect(parseLineNumber("0", 240)).toBe(1);
    expect(parseLineNumber("-3", 240)).toBe(1);
  });
  it("rejects anything that is not a whole number", () => {
    expect(parseLineNumber("", 240)).toBeNull();
    expect(parseLineNumber("12a", 240)).toBeNull();
    expect(parseLineNumber("1.5", 240)).toBeNull();
  });
});
