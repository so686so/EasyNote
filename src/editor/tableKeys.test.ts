import { EditorSelection, EditorState, type TransactionSpec } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { markdownLanguage } from "./markdownLanguage";
import { moveTableCell, tableEnter } from "./tableKeys";

/**
 * `^` marks the cursor; two of them mark a selection. Returns the text after the key with
 * the selection marked the same way, or null when the key is not handled.
 */
function press(marked: string, key: (state: EditorState) => TransactionSpec | null): string | null {
  const marks: number[] = [];
  let doc = "";
  for (const ch of marked) {
    if (ch === "^") marks.push(doc.length);
    else doc += ch;
  }
  let state = EditorState.create({
    doc,
    selection: EditorSelection.single(marks[0], marks[1] ?? marks[0]),
    extensions: [markdownLanguage],
  });
  const spec = key(state);
  if (!spec) return null;
  state = state.update(spec).state;
  const { from, to } = state.selection.main;
  const text = state.doc.toString();
  return from === to
    ? `${text.slice(0, from)}^${text.slice(from)}`
    : `${text.slice(0, from)}^${text.slice(from, to)}^${text.slice(to)}`;
}
const tab = (marked: string) => press(marked, (state) => moveTableCell(state, 1));
const shiftTab = (marked: string) => press(marked, (state) => moveTableCell(state, -1));
const enter = (marked: string) => press(marked, tableEnter);
const text = (...lines: string[]) => lines.join("\n");

describe("Tab in a table (SPEC-008 3.1)", () => {
  it("lines the table up and selects the next cell", () => {
    expect(tab(text("| 이름^ | 설명 |", "|---|---|", "| LucidNote | 가벼운 메모장 |"))).toBe(
      text("| 이름      | ^설명^          |", "| --------- | ------------- |", "| LucidNote | 가벼운 메모장 |"),
    );
  });

  it("steps over the delimiter row", () => {
    expect(tab(text("| a   | b^   |", "| --- | --- |", "| 1   | 2   |"))).toBe(
      text("| a   | b   |", "| --- | --- |", "| ^1^   | 2   |"),
    );
    expect(tab(text("| a   | b   |", "| -^-- | --- |", "| 1   | 2   |"))).toBe(
      text("| a   | b   |", "| --- | --- |", "| ^1^   | 2   |"),
    );
  });

  it("moves from a selected cell and puts the cursor into an empty cell", () => {
    expect(tab(text("| a   | b   |", "| --- | --- |", "| ^1^   |     |"))).toBe(
      text("| a   | b   |", "| --- | --- |", "| 1   | ^    |"),
    );
  });

  it("adds a row after the last cell", () => {
    expect(tab(text("| a   | b   |", "| --- | --- |", "| 1   | 2^   |", "", "끝"))).toBe(
      text("| a   | b   |", "| --- | --- |", "| 1   | 2   |", "| ^    |     |", "", "끝"),
    );
    expect(tab(text("| a | b |", "|---|---|^"))).toBe(text("| a   | b   |", "| --- | --- |", "| ^    |     |"));
  });

  it("works on a table without pipes at the ends", () => {
    expect(tab(text("a^ | b", "--- | ---", "1 | 2"))).toBe(text("| a   | ^b^   |", "| --- | --- |", "| 1   | 2   |"));
  });

  it("is not handled outside tables", () => {
    expect(tab("plain^ text")).toBeNull();
    expect(tab("| a | b |^")).toBeNull();
    expect(tab(text("```", "| a^ | b |", "|---|---|", "```"))).toBeNull();
    expect(tab(text("> | a^ | b |", "> |---|---|"))).toBeNull();
    expect(tab(text("- | a^ | b |", "  |---|---|"))).toBeNull();
  });

  it("is not handled with a selection across cells or lines", () => {
    expect(tab(text("| ^a | b^ |", "|---|---|"))).toBeNull();
    expect(tab(text("| ^a | b |", "|---|---|", "| 1^ | 2 |"))).toBeNull();
  });
});

describe("Shift+Tab in a table", () => {
  it("goes to the cell before, also across rows", () => {
    expect(shiftTab(text("| a   | b^   |", "| --- | --- |", "| 1   | 2   |"))).toBe(
      text("| ^a^   | b   |", "| --- | --- |", "| 1   | 2   |"),
    );
    expect(shiftTab(text("| a   | b   |", "| --- | --- |", "| 1^   | 2   |"))).toBe(
      text("| a   | ^b^   |", "| --- | --- |", "| 1   | 2   |"),
    );
  });
  it("stays in the first cell", () => {
    expect(shiftTab(text("|a^|b|", "|-|-|"))).toBe(text("| ^a^   | b   |", "| --- | --- |"));
  });
});

describe("Enter in a table (SPEC-008 3.3)", () => {
  it("adds a row below without splitting the cell", () => {
    expect(enter(text("| a | b |", "|---|---|", "| 1^1 | 2 |", "| 3 | 4 |"))).toBe(
      text("| a   | b   |", "| --- | --- |", "| 11  | 2   |", "| ^    |     |", "| 3   | 4   |"),
    );
  });
  it("adds the row below the delimiter row from the header and from the delimiter row", () => {
    const after = text("| a   | b   |", "| --- | --- |", "| ^    |     |", "| 1   | 2   |");
    expect(enter(text("| a^ | b |", "|---|---|", "| 1 | 2 |"))).toBe(after);
    expect(enter(text("| a | b |", "|---|---|^", "| 1 | 2 |"))).toBe(after);
  });
  it("ends the table on an empty last row", () => {
    expect(enter(text("| a   | b   |", "| --- | --- |", "| 1   | 2   |", "| ^    |     |"))).toBe(
      text("| a   | b   |", "| --- | --- |", "| 1   | 2   |", "^"),
    );
    expect(enter(text("| a | b |", "|---|---|", "|^|", "", "끝"))).toBe(
      text("| a   | b   |", "| --- | --- |", "^", "", "끝"),
    );
  });
  it("adds a row on an empty row in the middle", () => {
    expect(enter(text("| a | b |", "|---|---|", "| ^ | |", "| 3 | 4 |"))).toBe(
      text("| a   | b   |", "| --- | --- |", "|     |     |", "| ^    |     |", "| 3   | 4   |"),
    );
  });
  it("starts a table at the end of a line of cells", () => {
    expect(enter("| 이름 | 설명 |^")).toBe(text("| 이름 | 설명 |", "| ---- | ---- |", "| ^     |      |"));
    expect(enter(text("앞", "", "| a | b | c |^", "", "뒤"))).toBe(
      text("앞", "", "| a   | b   | c   |", "| --- | --- | --- |", "| ^    |     |     |", "", "뒤"),
    );
  });
  it("is not handled where no table can start", () => {
    expect(enter("| a | b^ |")).toBeNull();
    expect(enter("| a |^")).toBeNull();
    expect(enter("a | b^")).toBeNull();
    expect(enter(text("글", "| a | b |^"))).toBeNull();
    expect(enter(text("```", "| a | b |^", "```"))).toBeNull();
    expect(enter(text("- | a | b |^"))).toBeNull();
    expect(enter("plain^")).toBeNull();
  });
});
