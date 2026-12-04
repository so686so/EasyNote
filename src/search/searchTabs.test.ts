import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { excerpt, searchTabs, summaryLabel } from "./searchTabs";

const doc = (...lines: string[]) => Text.of(lines);

describe("searchTabs (SPEC-032)", () => {
  const tabs = [
    { id: 2, doc: doc("apple pie", "", "  Apple and apple") },
    { id: 0, doc: doc("nothing here") },
    { id: 4, doc: doc("사과 apple", "한글 사과") },
  ];

  it("finds the text in every tab, in the order given, one row per line", () => {
    const result = searchTabs(tabs, "apple", false);
    expect(result.tabs.map((t) => [t.id, t.count])).toEqual([
      [2, 3],
      [4, 1],
    ]);
    expect(result.total).toBe(4);
    expect(result.more).toBe(false);
    const [first, second] = result.tabs[0].lines;
    expect(first).toEqual({ line: 1, from: 0, to: 5, text: "apple pie", marks: [[0, 5]] });
    // Two matches on one line: one row, both marked, leading blanks dropped.
    expect(second.line).toBe(3);
    expect(second.text).toBe("Apple and apple");
    expect(second.marks).toEqual([
      [0, 5],
      [10, 15],
    ]);
    // The row leads to the first match of its line.
    expect(tabs[0].doc.sliceString(second.from, second.to)).toBe("Apple");
  });

  it("can tell upper from lower case", () => {
    const result = searchTabs(tabs, "Apple", true);
    expect(result.total).toBe(1);
    expect(result.tabs[0].lines[0].line).toBe(3);
  });

  it("finds 한글", () => {
    const result = searchTabs(tabs, "사과", false);
    expect(result.tabs.map((t) => [t.id, t.count])).toEqual([[4, 2]]);
  });

  it("returns nothing for an empty query", () => {
    expect(searchTabs(tabs, "", false)).toEqual({ tabs: [], total: 0, more: false });
  });

  it("keeps counting after the row limit", () => {
    const many = [
      { id: 0, doc: doc(...Array.from({ length: 6 }, () => "x x")) },
      { id: 1, doc: doc("x") },
    ];
    const result = searchTabs(many, "x", false, 4);
    expect(result.more).toBe(true);
    expect(result.total).toBe(13);
    expect(result.tabs[0].lines).toHaveLength(4);
    // The tab without rows left is still listed, with its count.
    expect(result.tabs[1]).toEqual({ id: 1, count: 1, lines: [] });
  });
});

describe("excerpt (SPEC-032 3.3)", () => {
  it("brings a match far into the line forward", () => {
    const line = "0123456789012345678901234 needle tail";
    const { text, marks } = excerpt(line, [[26, 32]]);
    expect(text.startsWith("…")).toBe(true);
    expect(text.slice(marks[0][0], marks[0][1])).toBe("needle");
    expect(text.endsWith("tail")).toBe(true);
  });

  it("cuts a very long line and the marks beyond the cut", () => {
    const line = "ab" + "x".repeat(400) + "ab";
    const { text, marks } = excerpt(line, [
      [0, 2],
      [402, 404],
    ]);
    expect(text.length).toBe(201);
    expect(text.endsWith("…")).toBe(true);
    expect(marks).toEqual([[0, 2]]);
  });

  it("never cuts a character in half", () => {
    const line = "😀".repeat(20) + "needle";
    const { text, marks } = excerpt(line, [[40, 46]]);
    expect(text.slice(marks[0][0], marks[0][1])).toBe("needle");
    expect(text).toBe("…" + "😀".repeat(5) + "needle");
  });
});

describe("summaryLabel", () => {
  it("names tabs and places", () => {
    expect(summaryLabel({ tabs: [], total: 0, more: false }, "")).toBe("");
    expect(summaryLabel({ tabs: [], total: 0, more: false }, "x")).toBe("결과 없음");
    const two = { id: 0, count: 6, lines: [] };
    expect(summaryLabel({ tabs: [two, two], total: 12, more: false }, "x")).toBe("2개 탭, 12곳");
    expect(summaryLabel({ tabs: [two], total: 12345, more: true }, "x")).toBe("1개 탭, 9,999+곳");
  });
});
