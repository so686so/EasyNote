import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { nextOccurrence } from "./selectNext";

// cat(0-3) Cat(4-7) category(8-16) cat(17-20) / cat(21-24)
const doc = Text.of(["cat Cat category cat", "cat"]);

describe("nextOccurrence", () => {
  it("finds the next place, also inside a longer word", () => {
    expect(nextOccurrence(doc, "cat", 3, [{ from: 0, to: 3 }])).toEqual({ from: 8, to: 11 });
  });
  it("is case sensitive", () => {
    expect(nextOccurrence(doc, "Cat", 0, [])).toEqual({ from: 4, to: 7 });
    expect(nextOccurrence(doc, "CAT", 0, [])).toBeNull();
  });
  it("continues from the top after the last occurrence", () => {
    expect(nextOccurrence(doc, "cat", 24, [{ from: 21, to: 24 }])).toEqual({ from: 0, to: 3 });
  });
  it("skips places that are already selected and stops when none is left", () => {
    const taken = [
      { from: 0, to: 3 },
      { from: 8, to: 11 },
      { from: 17, to: 20 },
    ];
    expect(nextOccurrence(doc, "cat", 20, taken)).toEqual({ from: 21, to: 24 });
    expect(nextOccurrence(doc, "cat", 24, [...taken, { from: 21, to: 24 }])).toBeNull();
  });
  it("matches text that spans a line break", () => {
    const two = Text.of(["ab", "cd ab", "cd"]);
    expect(nextOccurrence(two, "ab\ncd", 5, [{ from: 0, to: 5 }])).toEqual({ from: 6, to: 11 });
  });
  it("matches 한글", () => {
    const ko = Text.of(["메모 메모장"]);
    expect(nextOccurrence(ko, "메모", 2, [{ from: 0, to: 2 }])).toEqual({ from: 3, to: 5 });
  });
});
