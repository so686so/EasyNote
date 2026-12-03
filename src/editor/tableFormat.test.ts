import { describe, expect, it } from "vitest";
import { cellIndexAt, displayWidth, formatTable, hasOuterPipes, isDelimiterRow, splitRow } from "./tableFormat";

/** An escaped pipe, written without a backslash in this file. */
const ESCAPED = `${String.fromCharCode(92)}|`;

describe("displayWidth (SPEC-008 3.2)", () => {
  it("counts 한글, 한자, かな, fullwidth signs and emoji as two columns", () => {
    expect(displayWidth("abc 123")).toBe(7);
    expect(displayWidth("한글")).toBe(4);
    expect(displayWidth("漢字かな")).toBe(8);
    expect(displayWidth("ＡＢ！")).toBe(6);
    expect(displayWidth("😀")).toBe(2);
    expect(displayWidth("가a나b")).toBe(6);
  });
  it("counts accented letters and signs as one, combining marks as none", () => {
    expect(displayWidth("café")).toBe(4);
    expect(displayWidth(`e${String.fromCharCode(0x301)}`)).toBe(1);
    expect(displayWidth("")).toBe(0);
  });
});

describe("splitRow", () => {
  it("splits at pipes and trims the cells", () => {
    expect(splitRow("| a |  b  |c|")).toEqual(["a", "b", "c"]);
    expect(splitRow("  | a | b |  ")).toEqual(["a", "b"]);
  });
  it("accepts rows without the pipes at the ends", () => {
    expect(splitRow("a | b")).toEqual(["a", "b"]);
    expect(splitRow("| a | b")).toEqual(["a", "b"]);
    expect(splitRow("a | b |")).toEqual(["a", "b"]);
  });
  it("keeps empty cells", () => {
    expect(splitRow("| a |  | c |")).toEqual(["a", "", "c"]);
    expect(splitRow("|  |  |")).toEqual(["", ""]);
    expect(splitRow("|")).toEqual([]);
  });
  it("does not split at an escaped pipe", () => {
    expect(splitRow(`| a ${ESCAPED} b | c |`)).toEqual([`a ${ESCAPED} b`, "c"]);
  });
});

describe("cellIndexAt, hasOuterPipes, isDelimiterRow", () => {
  it("tells the cell of an offset", () => {
    const line = "| ab | cd |";
    expect(cellIndexAt(line, 0)).toBe(0);
    expect(cellIndexAt(line, 3)).toBe(0);
    expect(cellIndexAt(line, 5)).toBe(0);
    expect(cellIndexAt(line, 6)).toBe(1);
    expect(cellIndexAt(line, line.length)).toBe(2);
    expect(cellIndexAt("ab | cd", 1)).toBe(0);
    expect(cellIndexAt("ab | cd", 5)).toBe(1);
    expect(cellIndexAt("  | ab | cd |", 9)).toBe(1);
  });
  it("tells whether a line has a pipe at both ends", () => {
    expect(hasOuterPipes("| a | b |")).toBe(true);
    expect(hasOuterPipes("a | b |")).toBe(false);
    expect(hasOuterPipes(`| a ${ESCAPED}`)).toBe(false);
    expect(hasOuterPipes("|")).toBe(false);
  });
  it("recognises delimiter rows", () => {
    expect(isDelimiterRow(splitRow("|---|:--|:-:|--:|"))).toBe(true);
    expect(isDelimiterRow(splitRow("| a | --- |"))).toBe(false);
    expect(isDelimiterRow([])).toBe(false);
  });
});

describe("formatTable (SPEC-008 3.2)", () => {
  const format = (...lines: string[]) => formatTable(lines).lines;

  it("lines up the sample of the spec, 한글 counted as two columns", () => {
    expect(format("| 이름 | 설명 |", "|---|---|", "| LucidNote | 가벼운 메모장 |")).toEqual([
      "| 이름      | 설명          |",
      "| --------- | ------------- |",
      "| LucidNote | 가벼운 메모장 |",
    ]);
  });

  it("makes columns at least three wide", () => {
    expect(format("|a|b|", "|-|-|", "|1|2|")).toEqual(["| a   | b   |", "| --- | --- |", "| 1   | 2   |"]);
  });

  it("keeps the colons and puts the text on that side", () => {
    expect(format("|왼쪽|가운데|오른쪽|", "|:--|:-:|--:|", "|a|b|c|", "|aaaa|bbbbb|ccccccc|")).toEqual([
      "| 왼쪽 | 가운데 |  오른쪽 |",
      "| :--- | :----: | ------: |",
      "| a    |   b    |       c |",
      "| aaaa | bbbbb  | ccccccc |",
    ]);
  });

  it("fills short rows, widens for long rows and adds the pipes at the ends", () => {
    expect(format("a | b", "--- | ---", "1", "1 | 2 | 3")).toEqual([
      "| a   | b   |     |",
      "| --- | --- | --- |",
      "| 1   |     |     |",
      "| 1   | 2   | 3   |",
    ]);
  });

  it("does not split at an escaped pipe", () => {
    expect(format(`| a ${ESCAPED} b | c |`, "|---|---|")).toEqual([`| a ${ESCAPED} b | c   |`, "| ------ | --- |"]);
  });

  it("gives every line the indentation of the first", () => {
    expect(format("  | a | b |", "|---|---|", " | 1 | 2 |")).toEqual([
      "  | a   | b   |",
      "  | --- | --- |",
      "  | 1   | 2   |",
    ]);
  });

  it("leaves an aligned table as it is", () => {
    const aligned = ["| 이름      | 설명 |", "| :-------- | ---: |", "| LucidNote |   가 |"];
    expect(format(...aligned)).toEqual(aligned);
  });

  it("reports where the text of each cell is", () => {
    const layout = formatTable(["| a | 한글 |", "|---|--:|", "| | b |"]);
    expect(layout.columns).toBe(2);
    expect(layout.lines[2]).toBe("|     |    b |");
    expect(layout.cells[0]).toEqual([{ from: 2, to: 3 }, { from: 8, to: 10 }]);
    expect(layout.cells[2]).toEqual([{ from: 2, to: 2 }, { from: 11, to: 12 }]);
  });
});
