import { foldedRanges } from "@codemirror/language";
import { EditorState, type TransactionSpec } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import {
  findSections,
  foldAllOff,
  foldSectionOff,
  isFolded,
  isRuleLine,
  parseSavedFolds,
  savedFolds,
  sectionFolding,
  unfoldAllOff,
  unfoldSectionOff,
  withSavedFolds,
} from "./sectionFold";

const TEXT = ["first", "a", "", "---", "", "second", "b", "c", "===", "third"].join("\n");

const make = (doc = TEXT, cursor = 0) =>
  EditorState.create({ doc, selection: { anchor: cursor }, extensions: sectionFolding });
const lineEnd = (state: EditorState, n: number) => state.doc.line(n).to;
/** Folded ranges as "head line:last line". */
const folds = (state: EditorState) => {
  const out: string[] = [];
  foldedRanges(state).between(0, state.doc.length, (from, to) =>
    void out.push(`${state.doc.lineAt(from).number}:${state.doc.lineAt(to).number}`),
  );
  return out;
};
const apply = (state: EditorState, spec: TransactionSpec) => state.update(spec).state;

describe("rule lines (SPEC-024 3.1, AC-3)", () => {
  it("are three or more of the same mark", () => {
    for (const rule of ["---", "===", "***", "-----", "   ---", "--- ", "***\t"]) expect(isRuleLine(rule), rule).toBe(true);
  });
  it("are not anything else", () => {
    for (const text of ["--", "- - -", "--=", "    ---", "---a", "a---", ""]) expect(isRuleLine(text), text).toBe(false);
  });
});

describe("findSections (SPEC-024 3.1)", () => {
  it("splits the text at rule lines; the head is the first line with text", () => {
    expect(findSections(TEXT.split("\n"))).toEqual([
      { start: 1, end: 3, head: 1 },
      { start: 5, end: 8, head: 6 },
      { start: 10, end: 10, head: 10 },
    ]);
  });
  it("finds none in a text without rule lines", () => {
    expect(findSections(["a", "b", "c"])).toEqual([]);
  });
  it("does not take a rule inside a code fence", () => {
    expect(findSections(["a", "```", "---", "```", "b"])).toEqual([]);
    expect(findSections(["a", "```", "---", "```", "---", "b"])).toEqual([
      { start: 1, end: 4, head: 1 },
      { start: 6, end: 6, head: 6 },
    ]);
  });
  it("keeps an all blank section without a head, and leaves out the space between two rules", () => {
    expect(findSections(["---", "", "---", "---"])).toEqual([{ start: 2, end: 2, head: null }]);
  });
  it("looks through 50,000 lines quickly", () => {
    const lines = Array.from({ length: 50_000 }, (_, i) => (i % 40 === 0 ? "---" : `줄 ${i} 가나다 abc`));
    const start = performance.now();
    expect(findSections(lines)).toHaveLength(1250);
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe("folding commands (SPEC-024 3.2, 3.3)", () => {
  it("folds the section of the cursor below its head; the head and the rule stay", () => {
    const state = make(TEXT, lineEnd(make(), 7));
    expect(foldSectionOff(state)).toBeNull();
    expect(unfoldSectionOff(state)).toBe("접힌 구역이 아닙니다");
    const folded = withSavedFolds(state, [6]);
    expect(folds(folded)).toEqual(["6:8"]);
    expect(isFolded(folded, folded.doc.line(7).from)).toBe(true);
    expect(isFolded(folded, folded.doc.line(6).from)).toBe(false);
    expect(isFolded(folded, folded.doc.line(9).from)).toBe(false);
  });
  it("has nothing to fold in a one-line section or a text without rules", () => {
    expect(foldSectionOff(make(TEXT, TEXT.length))).toBe("접을 구역이 없습니다");
    expect(foldSectionOff(make("a\nb\nc", 0))).toBe("접을 구역이 없습니다");
    expect(foldAllOff(make("a\nb\nc"))).toBe("접을 구역이 없습니다");
  });
  it("on a rule line, takes the section below", () => {
    const onRule = make(TEXT, make().doc.line(4).from);
    expect(foldSectionOff(onRule)).toBeNull();
    // The cursor stays on the rule, outside the fold, and the section below is the one meant.
    expect(unfoldSectionOff(withSavedFolds(onRule, [6]))).toBeNull();
  });
  it("tells when all are folded or none is", () => {
    const state = make();
    expect(unfoldAllOff(state)).toBe("접힌 구역이 없습니다");
    const all = withSavedFolds(state, [1, 6]);
    expect(foldAllOff(all)).toBe("접을 구역이 없습니다");
    expect(unfoldAllOff(all)).toBeNull();
  });
});

describe("folds and edits (SPEC-024 3.5, 3.6)", () => {
  it("unfolds a section whose rule is deleted (AC-9)", () => {
    const state = withSavedFolds(make(), [1]);
    const rule = state.doc.line(4);
    expect(folds(apply(state, { changes: { from: rule.from, to: rule.to + 1 } }))).toEqual([]);
  });
  it("keeps the fold when text is typed at the end of the head", () => {
    const state = withSavedFolds(make(), [1]);
    const after = apply(state, { changes: { from: lineEnd(state, 1), insert: "!" }, userEvent: "input.type" });
    expect(after.doc.line(1).text).toBe("first!");
    expect(folds(after)).toEqual(["1:3"]);
  });
  it("unfolds instead of deleting with Delete at the end of the head", () => {
    const state = withSavedFolds(make(TEXT, lineEnd(make(), 1)), [1]);
    const at = lineEnd(state, 1);
    const after = apply(state, { changes: { from: at, to: at + 1 }, userEvent: "delete.forward" });
    expect(after.doc.toString()).toBe(TEXT);
    expect(folds(after)).toEqual([]);
  });
  it("unfolds instead of deleting with Backspace in front of the rule below", () => {
    const state = withSavedFolds(make(TEXT, make().doc.line(4).from), [1]);
    const at = state.doc.line(4).from;
    const after = apply(state, { changes: { from: at - 1, to: at }, userEvent: "delete.backward" });
    expect(after.doc.toString()).toBe(TEXT);
    expect(folds(after)).toEqual([]);
  });
  it("lets a selection be deleted as usual", () => {
    const state = withSavedFolds(make(), [1]);
    const after = apply(state, { selection: { anchor: 0, head: state.doc.line(6).from } });
    const deleted = apply(after, { changes: { from: 0, to: after.doc.line(6).from }, userEvent: "delete.selection" });
    expect(deleted.doc.line(1).text).toBe("second");
  });
  it("unfolds when the cursor goes into the folded lines (find, go to line)", () => {
    const state = withSavedFolds(make(), [6]);
    expect(folds(apply(state, { selection: { anchor: state.doc.line(7).from + 1 } }))).toEqual([]);
  });
  it("works on a locked tab: the text does not change (AC-10)", () => {
    const locked = EditorState.create({ doc: TEXT, extensions: [sectionFolding, EditorState.readOnly.of(true)] });
    const folded = withSavedFolds(locked, [1, 6]);
    expect(folds(folded)).toEqual(["1:3", "6:8"]);
    expect(folded.doc.toString()).toBe(TEXT);
  });
});

describe("folds in the session (SPEC-024 3.5, AC-8)", () => {
  it("saves the head lines of the folded sections and puts them back", () => {
    const state = withSavedFolds(make(), [1, 6]);
    expect(savedFolds(state)).toEqual([1, 6]);
    expect(folds(withSavedFolds(make(), savedFolds(state)))).toEqual(["1:3", "6:8"]);
  });
  it("drops saved lines that are no longer heads (the file changed outside)", () => {
    expect(folds(withSavedFolds(make(), [2, 6, 10, 99]))).toEqual(["6:8"]);
    expect(folds(withSavedFolds(make("no rules\nat all"), [1]))).toEqual([]);
  });
  it("reads only whole numbers from 1, without repeats, in order", () => {
    expect(parseSavedFolds([6, 1, 6, 0, -2, 1.5, "3", null])).toEqual([1, 6]);
    expect(parseSavedFolds(undefined)).toEqual([]);
    expect(parseSavedFolds("1,2")).toEqual([]);
    expect(parseSavedFolds(Array.from({ length: 2000 }, (_, i) => i + 1))).toHaveLength(1000);
  });
});
