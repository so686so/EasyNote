import { history, undo } from "@codemirror/commands";
import { EditorSelection, EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { markdownLanguage } from "./markdownLanguage";
import { isSingleUrl, linkFor, smartPasteStep, tableFromTsv } from "./smartPaste";

const BACKSLASH = String.fromCharCode(92);
const text = (...lines: string[]) => lines.join("\n");

describe("tableFromTsv (SPEC-027 3.1)", () => {
  it("turns the sample of the spec into an aligned table", () => {
    expect(tableFromTsv("이름\t수량\t비고\n사과\t3\t빨강\n바나나\t12\n")).toEqual([
      "| 이름   | 수량 | 비고 |",
      "| ------ | ---- | ---- |",
      "| 사과   | 3    | 빨강 |",
      "| 바나나 | 12   |      |",
    ]);
  });
  it("needs two rows and a tab in every row", () => {
    expect(tableFromTsv("a\tb")).toBeNull();
    expect(tableFromTsv("a\tb\n")).toBeNull();
    expect(tableFromTsv("a\tb\nplain\nc\td")).toBeNull();
    expect(tableFromTsv("no tabs\nat all")).toBeNull();
    expect(tableFromTsv("")).toBeNull();
  });
  it("keeps empty cells and ignores empty lines at the end", () => {
    expect(tableFromTsv("a\t\tc\n\t2\t\n\n\n")).toEqual([
      "| a   |     | c   |",
      "| --- | --- | --- |",
      "|     | 2   |     |",
    ]);
  });
  it("escapes pipes and trims cells", () => {
    expect(tableFromTsv(`a|b\t c \n${BACKSLASH}|\td`)).toEqual([
      `| a${BACKSLASH}|b | c   |`,
      "| ---- | --- |",
      `| ${BACKSLASH}|   | d   |`,
    ]);
  });
  it("reads quoted spreadsheet cells with line breaks and quotes", () => {
    expect(tableFromTsv('a\tb\n"두 줄\n칸"\t"말 ""인용"""\n')).toEqual([
      "| a        | b         |",
      "| -------- | --------- |",
      '| 두 줄 칸 | 말 "인용" |',
    ]);
    // A quote that is not closed before the separator is an ordinary character.
    expect(tableFromTsv('"a\tb\nc\td')).toEqual(['| "a  | b   |', "| --- | --- |", "| c   | d   |"]);
  });
  it("gives up on tables over 5,000 rows", () => {
    expect(tableFromTsv("a\tb\n".repeat(5000))).toHaveLength(5001);
    expect(tableFromTsv("a\tb\n".repeat(5001))).toBeNull();
  });
});

describe("isSingleUrl, linkFor (SPEC-027 3.2)", () => {
  it("accepts one http(s) address", () => {
    expect(isSingleUrl("https://example.com/a?b=1#c")).toBe(true);
    expect(isSingleUrl("  http://example.com\n")).toBe(true);
    expect(isSingleUrl("https://example.com 그리고")).toBe(false);
    expect(isSingleUrl("example.com")).toBe(false);
    expect(isSingleUrl("mailto:a@example.com")).toBe(false);
    expect(isSingleUrl("https://")).toBe(false);
  });
  it("builds the link and escapes brackets in the text", () => {
    expect(linkFor("저장소", "https://example.com ")).toBe("[저장소](https://example.com)");
    expect(linkFor("a [b] c", "https://x.y")).toBe(`[a ${BACKSLASH}[b${BACKSLASH}] c](https://x.y)`);
  });
});

/**
 * Pastes `pasted` into `marked` (`^` marks the cursor, a pair of them a selection; several
 * pairs give several selections). Returns the text after the paste and after the step that
 * follows it (null when none follows), with `^` at the cursors, and the text after one undo.
 */
function paste(marked: string, pasted: string) {
  const marks: number[] = [];
  let doc = "";
  for (const ch of marked) {
    if (ch === "^") marks.push(doc.length);
    else doc += ch;
  }
  const ranges = [];
  if (marks.length === 1) ranges.push(EditorSelection.cursor(marks[0]));
  else for (let i = 0; i < marks.length; i += 2) ranges.push(EditorSelection.range(marks[i], marks[i + 1]));
  let state = EditorState.create({
    doc,
    selection: EditorSelection.create(ranges),
    extensions: [markdownLanguage, history(), EditorState.allowMultipleSelections.of(true)],
  });
  const tr = state.update({ ...state.replaceSelection(pasted), userEvent: "input.paste" });
  state = tr.state;
  const plain = state.doc.toString();
  const step = smartPasteStep(tr);
  if (!step) return { plain, kind: null, after: null, undone: null };
  state = state.update(step.spec).state;
  let after = state.doc.toString();
  for (const range of [...state.selection.ranges].reverse()) {
    after = `${after.slice(0, range.head)}^${after.slice(range.head)}`;
  }
  let undone = "";
  undo({ state, dispatch: (t) => (undone = t.state.doc.toString()) });
  return { plain, kind: step.kind, after, undone };
}

const TSV = "a\tb\n1\t2\n";
const TABLE = ["| a   | b   |", "| --- | --- |", "| 1   | 2   |"];

describe("pasting a table (SPEC-027 3.1, 3.3)", () => {
  it("replaces the pasted text by the table, the cursor on the line below", () => {
    const result = paste("^", TSV);
    expect(result.kind).toBe("table");
    expect(result.after).toBe(text(...TABLE, "^"));
    expect(result.undone).toBe(TSV);
  });
  it("gives the table lines of its own, with empty lines around it", () => {
    expect(paste(text("위 글^", "아래 글"), TSV).after).toBe(text("위 글", "", ...TABLE, "^", "아래 글"));
    expect(paste("앞^뒤", TSV).after).toBe(text("앞", "", ...TABLE, "^", "뒤"));
    expect(paste(text("위 글", "^", "", "아래 글"), TSV).after).toBe(text("위 글", "", ...TABLE, "^", "아래 글"));
    expect(paste(text("위 글", "", "^", "", "아래 글"), "a\tb\n1\t2").after).toBe(
      text("위 글", "", ...TABLE, "^", "아래 글"),
    );
  });
  it("replaces a selection", () => {
    expect(paste(text("^지울 글^", "", "끝"), TSV).after).toBe(text(...TABLE, "^", "끝"));
  });
  it("leaves the paste alone in code blocks, in tables and with several cursors", () => {
    expect(paste(text("```", "^", "```"), TSV).kind).toBeNull();
    expect(paste(text("| x | y |", "|---|---|", "| ^ | |"), TSV).kind).toBeNull();
    expect(paste(text("^one^", "^two^"), "a\tb\nc\td").kind).toBeNull();
    expect(paste("^", "한 줄\t뿐").kind).toBeNull();
  });
});

describe("pasting a URL over a selection (SPEC-027 3.2, 3.3)", () => {
  const URL = "https://example.com/a";
  it("makes a link, the cursor behind it", () => {
    const result = paste("보기: ^LucidNote 저장소^ 끝", URL);
    expect(result.kind).toBe("link");
    expect(result.after).toBe(`보기: [LucidNote 저장소](${URL})^ 끝`);
    expect(result.undone).toBe(`보기: ${URL} 끝`);
  });
  it("makes a link of every selection", () => {
    expect(paste("^하나^ 그리고 ^둘^", URL).after).toBe(`[하나](${URL})^ 그리고 [둘](${URL})^`);
  });
  it("pastes as usual without a selection, over a URL, over several lines, in code and in links", () => {
    expect(paste("글^", URL).kind).toBeNull();
    expect(paste("^https://old.example^", URL).kind).toBeNull();
    expect(paste(text("^첫 줄", "둘째 줄^"), URL).kind).toBeNull();
    expect(paste("`^code^`", URL).kind).toBeNull();
    expect(paste(text("```", "^code^", "```"), URL).kind).toBeNull();
    expect(paste("[^글^](https://old.example)", URL).kind).toBeNull();
    expect(paste("^   ^", URL).kind).toBeNull();
  });
  it("pastes as usual when the text is not a single URL", () => {
    expect(paste("^글^", "https://example.com 그리고 글").kind).toBeNull();
    expect(paste("^글^", "그냥 글").kind).toBeNull();
  });
});

describe("other changes", () => {
  it("only follows a paste", () => {
    const state = EditorState.create({ doc: "", extensions: [markdownLanguage] });
    expect(smartPasteStep(state.update({ ...state.replaceSelection(TSV), userEvent: "input.drop" }))).toBeNull();
    expect(smartPasteStep(state.update({ ...state.replaceSelection(TSV), userEvent: "input.type" }))).toBeNull();
  });
});
