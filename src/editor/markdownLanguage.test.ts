import { describe, expect, it } from "vitest";
import { markdownLanguage } from "./markdownLanguage";

/** Names of all syntax nodes in the text, in document order. */
function nodes(text: string): string[] {
  const names: string[] = [];
  markdownLanguage.parser.parse(text).iterate({
    enter: (node) => {
      names.push(node.name);
    },
  });
  return names;
}

describe("markdown syntax tree (SPEC-004)", () => {
  it("does not turn the line above --- or === into a heading", () => {
    expect(nodes("글자\n---\n")).not.toContain("SetextHeading2");
    expect(nodes("글자\n---\n")).toContain("HorizontalRule");
    expect(nodes("글자\n===\n")).not.toContain("SetextHeading1");
  });

  it("knows headings, strong, emphasis and inline code", () => {
    const names = nodes("# 제목\n\n**굵게** *기울임* `코드`\n");
    for (const name of ["ATXHeading1", "StrongEmphasis", "Emphasis", "InlineCode"]) {
      expect(names).toContain(name);
    }
  });

  it("leaves an unclosed ** alone", () => {
    expect(nodes("**굵게\n")).not.toContain("StrongEmphasis");
  });

  it("knows the GFM additions: table, strikethrough, checkbox, bare address", () => {
    const names = nodes("| a | b |\n|---|---|\n| 1 | 2 |\n\n~~취소~~\n\n- [ ] 할 일\n\nhttps://example.com\n");
    for (const name of ["Table", "TableHeader", "Strikethrough", "TaskMarker", "URL"]) {
      expect(names).toContain(name);
    }
  });

  it("tells a list bullet from emphasis", () => {
    const names = nodes("* 항목\n* *기울임*\n");
    expect(names.filter((n) => n === "ListMark")).toHaveLength(2);
    expect(names.filter((n) => n === "Emphasis")).toHaveLength(1);
  });
});
