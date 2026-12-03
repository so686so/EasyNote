import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { normalizeLineBreaks } from "./lineBreaks";

describe("normalizeLineBreaks (SPEC-002 3.2)", () => {
  it("turns CRLF, CR and LF, also mixed, into one break each", () => {
    expect(normalizeLineBreaks("a\r\nb\rc\nd")).toBe("a\nb\nc\nd");
  });

  it("treats CR CR LF as a single break", () => {
    expect(normalizeLineBreaks("a\r\r\nb\r\r\nc")).toBe("a\nb\nc");
  });

  it("keeps blank lines and a break at the end", () => {
    expect(normalizeLineBreaks("a\r\n\r\nb")).toBe("a\n\nb");
    expect(normalizeLineBreaks("a\n\nb\n")).toBe("a\n\nb\n");
    expect(normalizeLineBreaks("줄 하나\r\n")).toBe("줄 하나\n");
  });

  it("turns the unusual separators into breaks", () => {
    expect(normalizeLineBreaks("a\u2028b\u2029c\u0085d\u000be\u000cf")).toBe("a\nb\nc\nd\ne\nf");
  });

  it("leaves text without line breaks, tabs and other blanks alone", () => {
    expect(normalizeLineBreaks("")).toBe("");
    expect(normalizeLineBreaks("한 줄\t탭  ​끝")).toBe("한 줄\t탭  ​끝");
  });

  it("gives the editor the same lines as the original text had", () => {
    const lines = (text: string) => EditorState.create({ doc: normalizeLineBreaks(text) }).doc.lines;
    expect(lines("a\r\nb\rc\nd")).toBe(4);
    expect(lines("a\r\r\nb\r\r\nc")).toBe(3);
    expect(lines("a\u2028b\u000bc")).toBe(3);
  });
});
