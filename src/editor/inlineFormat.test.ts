import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { inlineFormatRanges } from "./inlineFormat";
import { markdownLanguage } from "./markdownLanguage";

/** Ranges as `kind:text` for a document with the cursor at `cursor`. */
function ranges(doc: string, cursor: number): string[] {
  const state = EditorState.create({
    doc,
    selection: { anchor: cursor },
    extensions: [markdownLanguage],
  });
  ensureSyntaxTree(state, doc.length, 5000);
  return inlineFormatRanges(state, 0, doc.length).map(
    (r) => `${r.kind}:${doc.slice(r.from, r.to)}`,
  );
}

describe("inlineFormatRanges (REQ-61, for SPEC-037)", () => {
  // The cursor sits at the end of the text, away from the constructs under test.
  it("styles emphasis, strong and code and hides their marks", () => {
    const doc = "a *기울임* **굵게** `코드` 끝";
    expect(ranges(doc, doc.length)).toEqual([
      "em:*기울임*",
      "hide:*",
      "hide:*",
      "strong:**굵게**",
      "hide:**",
      "hide:**",
      "code:`코드`",
      "hide:`",
      "hide:`",
    ]);
  });

  it("shows the marks again while the cursor touches the construct", () => {
    const doc = "a **굵게** b";
    expect(ranges(doc, 5)).toEqual(["strong:**굵게**"]);
    // Right before the opening mark and right after the closing one count as touching.
    expect(ranges(doc, 2)).toEqual(["strong:**굵게**"]);
    expect(ranges(doc, 8)).toEqual(["strong:**굵게**"]);
    expect(ranges(doc, 0)).toEqual(["strong:**굵게**", "hide:**", "hide:**"]);
  });

  it("leaves list bullets, unclosed marks and code blocks alone", () => {
    const doc = "* 항목\n**열림\n\n```\n*x* `y`\n```\n\n끝";
    expect(ranges(doc, doc.length)).toEqual([]);
  });

  it("combines strong and emphasis", () => {
    const doc = "***둘 다*** 끝";
    const found = ranges(doc, doc.length);
    // The outer pair is listed first, then the inner one: all six stars are hidden.
    expect(found.filter((r) => r.startsWith("hide:"))).toEqual([
      "hide:*",
      "hide:*",
      "hide:**",
      "hide:**",
    ]);
    expect(found.some((r) => r.startsWith("em:"))).toBe(true);
    expect(found.some((r) => r.startsWith("strong:"))).toBe(true);
  });

  it("turns a rule line into a guide line unless the cursor is on it", () => {
    const doc = "위\n\n---\n\n아래";
    expect(ranges(doc, 0)).toEqual(["rule:", "hide:---"]);
    expect(ranges(doc, 4)).toEqual([]);
  });

  it("treats --- right under a text line as a rule too", () => {
    const doc = "글자\n---\n끝";
    expect(ranges(doc, doc.length)).toEqual(["rule:", "hide:---"]);
  });
});
