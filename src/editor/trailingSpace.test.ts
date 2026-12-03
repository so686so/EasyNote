import { describe, expect, it } from "vitest";
import { EditorSelection, EditorState } from "@codemirror/state";
import { removableTail, trimChange } from "./trailingSpace";

describe("removableTail", () => {
  it("finds nothing on lines without blanks at the end", () => {
    expect(removableTail("")).toBeNull();
    expect(removableTail("글자")).toBeNull();
    expect(removableTail("  글자")).toBeNull();
  });
  it("removes a single space", () => {
    expect(removableTail("글자 ")).toEqual({ runFrom: 2, from: 2 });
  });
  it("keeps two spaces (markdown line break)", () => {
    expect(removableTail("글자  ")).toBeNull();
    expect(removableTail("글자     ")).toEqual({ runFrom: 2, from: 4 });
  });
  it("removes everything when a tab is among the blanks", () => {
    expect(removableTail("글자\t")).toEqual({ runFrom: 2, from: 2 });
    expect(removableTail("글자 \t ")).toEqual({ runFrom: 2, from: 2 });
    expect(removableTail("글자  \t")).toEqual({ runFrom: 2, from: 2 });
  });
  it("clears lines of blanks only", () => {
    expect(removableTail("    ")).toEqual({ runFrom: 0, from: 0 });
    expect(removableTail(" \t")).toEqual({ runFrom: 0, from: 0 });
    expect(removableTail("  ")).toEqual({ runFrom: 0, from: 0 });
  });
});

/** Trims with cursors at the given positions; returns the text and the number of lines cleaned. */
function trim(doc: string, cursors: number[] = [0]) {
  const state = EditorState.create({
    doc,
    selection: EditorSelection.create(cursors.map((c) => EditorSelection.cursor(c))),
    extensions: [EditorState.allowMultipleSelections.of(true)],
  });
  const change = trimChange(state);
  if (!change) return { doc, lines: 0 };
  return { doc: state.update({ changes: change.changes }).state.doc.toString(), lines: change.lines };
}

describe("trimChange", () => {
  it("cleans every line by the rules and keeps the line breaks", () => {
    expect(trim("머리\n글자 \n글자  \n글자     \n글자\t\n    \n끝")).toEqual({
      doc: "머리\n글자\n글자  \n글자  \n글자\n\n끝",
      lines: 4,
    });
  });
  it("removes only blanks, never text", () => {
    const doc = "a b  c \n\td e\t\n  \nf";
    const strip = (s: string) => s.replace(/[ \t]/g, "");
    expect(strip(trim(doc, [doc.length]).doc)).toBe(strip(doc));
  });
  it("leaves the blanks a cursor touches", () => {
    // cursor at the end of "단어 " (position 3)
    expect(trim("단어 \n다음 ", [3])).toEqual({ doc: "단어 \n다음", lines: 1 });
    // at the start of the blanks, and in the middle of them
    expect(trim("단어   ", [2]).lines).toBe(0);
    expect(trim("단어   ", [3]).lines).toBe(0);
    // a cursor elsewhere on the line does not protect them
    expect(trim("단어 ", [1])).toEqual({ doc: "단어", lines: 1 });
  });
  it("leaves a line of blanks the cursor is on", () => {
    expect(trim("a\n    \nb", [4])).toEqual({ doc: "a\n    \nb", lines: 0 });
  });
  it("protects the blanks at every cursor", () => {
    expect(trim("a \nb \nc ", [2, 5])).toEqual({ doc: "a \nb \nc", lines: 1 });
  });
  it("returns null when there is nothing to clean", () => {
    expect(trimChange(EditorState.create({ doc: "a\nb  \n" }))).toBeNull();
  });
  it("handles the last line and CRLF-free empty documents", () => {
    expect(trim("", [0]).lines).toBe(0);
    expect(trim("끝 ", [0]).doc).toBe("끝");
  });
});
