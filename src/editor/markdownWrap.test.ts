import { describe, expect, it } from "vitest";
import { EditorSelection, EditorState, type TransactionSpec } from "@codemirror/state";
import { BOLD, CODE, ITALIC, toggleWrap, wrapTyped } from "./markdownWrap";

/** `[` and `]` mark a selection, `|` a cursor. Returns the result in the same notation. */
function run(marked: string, action: (state: EditorState) => TransactionSpec | null): string {
  const ranges: { anchor: number; head: number }[] = [];
  let doc = "";
  let open = -1;
  for (const ch of marked) {
    if (ch === "[") open = doc.length;
    else if (ch === "]") ranges.push({ anchor: open, head: doc.length });
    else if (ch === "|") ranges.push({ anchor: doc.length, head: doc.length });
    else doc += ch;
  }
  let state = EditorState.create({
    doc,
    selection: EditorSelection.create(ranges.map((r) => EditorSelection.range(r.anchor, r.head))),
    extensions: [EditorState.allowMultipleSelections.of(true)],
  });
  const spec = action(state);
  if (spec) state = state.update(spec).state;
  let out = state.doc.toString();
  for (const r of [...state.selection.ranges].reverse()) {
    out = r.empty
      ? `${out.slice(0, r.head)}|${out.slice(r.head)}`
      : `${out.slice(0, r.from)}[${out.slice(r.from, r.to)}]${out.slice(r.to)}`;
  }
  return out;
}
const wrap = (marked: string, marker: string) => run(marked, (s) => toggleWrap(s, marker));
// Typed symbols include `[`, so those tests select with explicit positions instead.
const typed = (doc: string, from: number, to: number, symbol: string) => {
  let state = EditorState.create({ doc, selection: { anchor: from, head: to } });
  const spec = wrapTyped(state, symbol);
  if (spec) state = state.update(spec).state;
  const { from: a, to: b } = state.selection.main;
  return { doc: state.doc.toString(), selected: state.sliceDoc(a, b), handled: spec !== null };
};

describe("toggleWrap with a selection", () => {
  it("wraps and keeps the inner text selected; the same key unwraps", () => {
    expect(wrap("a [메모] b", BOLD)).toBe("a **[메모]** b");
    expect(wrap("a **[메모]** b", BOLD)).toBe("a [메모] b");
    expect(wrap("a [메모] b", ITALIC)).toBe("a *[메모]* b");
    expect(wrap("a *[메모]* b", ITALIC)).toBe("a [메모] b");
    expect(wrap("a [x y] b", CODE)).toBe("a `[x y]` b");
    expect(wrap("a `[x y]` b", CODE)).toBe("a [x y] b");
  });
  it("unwraps when the selection includes the markers", () => {
    expect(wrap("a [**메모**] b", BOLD)).toBe("a [메모] b");
    expect(wrap("[`code`]", CODE)).toBe("[code]");
  });
  it("leaves blanks at the ends outside the markers", () => {
    expect(wrap("a[ 메모 ]b", BOLD)).toBe("a **[메모]** b");
  });
  it("tells bold and italic apart by the number of stars", () => {
    expect(wrap("**[메모]**", ITALIC)).toBe("***[메모]***");
    expect(wrap("***[메모]***", BOLD)).toBe("*[메모]*");
    expect(wrap("***[메모]***", ITALIC)).toBe("**[메모]**");
    expect(wrap("*[메모]*", BOLD)).toBe("***[메모]***");
  });
  it("wraps each line on its own and skips blank lines", () => {
    expect(wrap("[one\n\n  two]", BOLD)).toBe("**[one**\n\n  **two]**");
    expect(wrap("**[one**\n\n  **two]**", BOLD)).toBe("[one\n\n  two]");
  });
  it("wraps only the lines that are not wrapped yet", () => {
    expect(wrap("[**one**\ntwo]", BOLD)).toBe("[**one**\n**two]**");
  });
  it("applies to every selection", () => {
    expect(wrap("[cat] dog [cat]", BOLD)).toBe("**[cat]** dog **[cat]**");
  });
  it("does nothing to a selection of blanks only", () => {
    expect(wrap("a[  ]b", BOLD)).toBe("a[  ]b");
  });
});

describe("toggleWrap without a selection", () => {
  it("wraps the word at the cursor and keeps the cursor beside the same character", () => {
    expect(wrap("가 메|모 나", BOLD)).toBe("가 **메|모** 나");
    expect(wrap("가 |메모 나", BOLD)).toBe("가 **|메모** 나");
    expect(wrap("가 메모| 나", BOLD)).toBe("가 **메모|** 나");
    expect(wrap("some wo|rd", CODE)).toBe("some `wo|rd`");
  });
  it("unwraps a wrapped word", () => {
    expect(wrap("가 **메|모** 나", BOLD)).toBe("가 메|모 나");
    expect(wrap("*wo|rd*", ITALIC)).toBe("wo|rd");
  });
  it("inserts an empty pair away from words, and removes it again", () => {
    expect(wrap("가 | 나", BOLD)).toBe("가 **|** 나");
    expect(wrap("가 **|** 나", BOLD)).toBe("가 | 나");
    expect(wrap("|", ITALIC)).toBe("*|*");
    expect(wrap("*|*", ITALIC)).toBe("|");
  });
});

describe("wrapTyped", () => {
  it("wraps the selection in the typed symbol and its partner", () => {
    expect(typed("a 메모 b", 2, 4, "(")).toEqual({ doc: "a (메모) b", selected: "메모", handled: true });
    expect(typed("a 메모 b", 2, 4, "[").doc).toBe("a [메모] b");
    expect(typed("a 메모 b", 2, 4, "{").doc).toBe("a {메모} b");
    expect(typed("a 메모 b", 2, 4, "<").doc).toBe("a <메모> b");
    expect(typed("a 메모 b", 2, 4, '"').doc).toBe('a "메모" b');
    expect(typed("a 메모 b", 2, 4, "'").doc).toBe("a '메모' b");
    expect(typed("a 메모 b", 2, 4, "`").doc).toBe("a `메모` b");
    expect(typed("a 메모 b", 2, 4, "*").doc).toBe("a *메모* b");
  });
  it("typing the symbol again wraps once more", () => {
    expect(typed("a *메모* b", 3, 5, "*").doc).toBe("a **메모** b");
  });
  it("keeps the direction of the selection", () => {
    const state = EditorState.create({ doc: "abc", selection: { anchor: 3, head: 0 } });
    const next = state.update(wrapTyped(state, "(")!).state;
    expect(next.selection.main.anchor).toBe(4);
    expect(next.selection.main.head).toBe(1);
  });
  it("leaves other symbols and empty selections to normal typing", () => {
    expect(typed("abc", 0, 3, ")").handled).toBe(false);
    expect(typed("abc", 0, 3, "a").handled).toBe(false);
    expect(typed("abc", 1, 1, "(").handled).toBe(false);
  });
});
