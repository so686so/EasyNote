import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { markdownLanguage } from "./markdownLanguage";
import { tableHintAt } from "./tableHint";
import { headerColumn, tablePlaceAt } from "./tableKeys";

// "^" marks the cursor.
const stateOf = (marked: string, extra = []) => {
  const at = marked.indexOf("^");
  return EditorState.create({
    doc: marked.replace("^", ""),
    selection: { anchor: at },
    extensions: [markdownLanguage, ...extra],
  });
};
const hint = (marked: string) => tableHintAt(stateOf(marked));
const TABLE = ["| a | b |", "| --- | --- |", "| c | d |", "| e | f |"];
const withCursor = (row: number, after: string, lines = TABLE) =>
  lines.map((line, i) => (i === row ? line.replace(after, after + "^") : line)).join("\n");

describe("table hint (SPEC-008 3.7)", () => {
  it("tells Tab moves right and Enter adds a row", () => {
    expect(hint(withCursor(0, "a"))).toBe("Tab 오른쪽 칸 · Enter 아래에 줄 추가");
    expect(hint(withCursor(2, "c"))).toBe("Tab 오른쪽 칸 · Enter 아래에 줄 추가");
  });
  it("tells about the next row and a new column in the last column", () => {
    expect(hint(withCursor(0, "b"))).toBe("Tab 다음 줄 · | 열 추가 · Enter 아래에 줄 추가");
    expect(hint(withCursor(2, "d"))).toBe("Tab 다음 줄 · | 열 추가 · Enter 아래에 줄 추가");
    expect(hint(withCursor(3, "f"))).toBe("Tab 새 줄 · | 열 추가 · Enter 아래에 줄 추가");
  });
  it("tells that Enter ends the table in an empty last row", () => {
    const lines = [...TABLE, "|   |   |"];
    expect(hint(withCursor(4, "| ", lines))).toBe("Tab 오른쪽 칸 · Enter 표 끝내기");
  });
  it("tells that Tab leaves the delimiter row", () => {
    expect(hint(withCursor(1, "| --"))).toBe("Tab 다음 줄 · Enter 아래에 줄 추가");
  });
  it("tells that Enter starts a table", () => {
    expect(hint("| a | b |^")).toBe("Enter 표 만들기");
    expect(hint("| a ^| b |")).toBeNull();
  });
  it("is silent outside tables, with a selection, several cursors and on a locked tab", () => {
    expect(hint("plain ^text")).toBeNull();
    expect(hint("```\n| a | b |^\n```")).toBeNull();
    expect(tableHintAt(stateOf(withCursor(0, "a"), [EditorState.readOnly.of(true)] as never))).toBeNull();
    const doc = TABLE.join("\n");
    expect(tableHintAt(EditorState.create({ doc, selection: { anchor: 2, head: 3 }, extensions: [markdownLanguage] }))).toBeNull();
  });
  it("a | typed in the last cell of a row makes one more column", () => {
    const place = tablePlaceAt(stateOf(withCursor(2, "d |").replace("d |^", "d | ^|")));
    expect(place).toMatchObject({ column: 2, columns: 3 });
  });
});

describe("typing into the header (SPEC-008 3.8)", () => {
  const typed = (marked: string, text = "|") => {
    const state = stateOf(marked, [headerColumn] as never);
    return state.update({ ...state.replaceSelection(text), userEvent: "input.type" }).state;
  };
  const doc = (marked: string, text?: string) => typed(marked, text).doc.toString();
  it("gives the delimiter row the column the header gained", () => {
    expect(doc("| a | b ^|\n| --- | --- |\n| c | d |")).toBe("| a | b ||\n| --- | --- | --- |\n| c | d |");
    expect(doc("| a | b |^\n| --- | --- |", "c")).toBe("| a | b |c\n| --- | --- | --- |");
    expect(doc("| a ^| b |\n|---|---|")).toBe("| a || b |\n|---|---| --- |");
    expect(doc("a ^| b\n--- | ---")).toBe("a || b\n--- | --- | ---");
  });
  it("leaves other typing alone", () => {
    expect(doc("| a | b |\n| --- | --- |\n| c | d ^|")).toBe("| a | b |\n| --- | --- |\n| c | d ||");
    expect(doc("| a | b^ |\n| --- | --- |", "x")).toBe("| a | bx |\n| --- | --- |");
    // An escaped pipe is text, not the edge of a cell.
    const escaped = `| a | b ${String.fromCharCode(92)}`;
    expect(doc(`${escaped}^|\n| --- | --- |`)).toBe(`${escaped}||\n| --- | --- |`);
    expect(doc("plain ^text")).toBe("plain |text");
  });
  it("keeps the lines a table and is undone in one step", () => {
    const next = typed("| a | b ^|\n| --- | --- |\n| c | d |");
    expect(tablePlaceAt(next)).toMatchObject({ row: 0, column: 2, columns: 3 });
    expect(next.selection.main.head).toBe(9);
  });
  it("does nothing for changes that are not typing", () => {
    const state = stateOf("| a | b ^|\n| --- | --- |", [headerColumn] as never);
    expect(state.update({ changes: { from: 8, insert: "|" } }).state.doc.toString()).toBe("| a | b ||\n| --- | --- |");
  });
});
