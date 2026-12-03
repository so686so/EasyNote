import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { markdownLanguage } from "../editor/markdownLanguage";
import { emphasisSpans } from "./emphasisSpans";
import { findMatches, matchesTouching, nextMatch, prevMatch, type FindQuery } from "./findModel";

const spansOf = (text: string) => emphasisSpans(markdownLanguage.parser.parse(text), 0, text.length);
/** The emphasised spans as text: whole span and, after `|`, its content. */
const found = (text: string) =>
  spansOf(text).map((s) => `${text.slice(s.from, s.to)}|${text.slice(s.innerFrom, s.innerTo)}`);

describe("emphasisSpans (SPEC-036 3.2)", () => {
  it("finds strong and emphasis in both notations", () => {
    expect(found("a **굵게** b __굵게__ c *기울임* d _기울임_")).toEqual([
      "**굵게**|굵게",
      "__굵게__|굵게",
      "*기울임*|기울임",
      "_기울임_|기울임",
    ]);
  });

  it("reports nested emphasis once, as the outermost span", () => {
    expect(found("***굵은 기울임***")).toEqual(["***굵은 기울임***|굵은 기울임"]);
    expect(found("**굵게 안의 *기울임* 글자**")).toEqual([
      "**굵게 안의 *기울임* 글자**|굵게 안의 *기울임* 글자",
    ]);
  });

  it("ignores list bullets, rules, unclosed marks and plain asterisks", () => {
    expect(found("* 목록 항목\n- 항목\n\n***\n\n**닫지 않은 굵게\n\n2 * 3 * 4 snake_case_name")).toEqual([]);
  });

  it("ignores code, escapes, strikethrough, headings and table headers", () => {
    const text = [
      "`코드 안의 *별표*`",
      "",
      "```",
      "*코드 블록*",
      "```",
      "",
      "\\*이스케이프\\* ~~취소선~~",
      "",
      "# 제목",
      "",
      "| 머리 | 줄 |",
      "| --- | --- |",
      "| a | b |",
    ].join("\n");
    expect(found(text)).toEqual([]);
  });

  it("finds emphasis inside list items, quotes and headings", () => {
    expect(found("* 항목 **굵게**\n\n> 인용 *기울임*\n\n# 제목 **굵게**")).toEqual([
      "**굵게**|굵게",
      "*기울임*|기울임",
      "**굵게**|굵게",
    ]);
  });

  it("finds emphasis that continues on the next line of a paragraph", () => {
    expect(found("가 **굵게\n이어짐** 나")).toEqual(["**굵게\n이어짐**|굵게\n이어짐"]);
  });

  it("returns only the spans touching the range", () => {
    const text = "**하나** 가운데 **둘**";
    const tree = markdownLanguage.parser.parse(text);
    expect(emphasisSpans(tree, 8, 10)).toEqual([]);
    expect(emphasisSpans(tree, 10, text.length).map((s) => s.from)).toEqual([11]);
  });
});

describe("emphasis-only find (SPEC-036)", () => {
  const query = (source: string, text: string): [Text, FindQuery] => {
    const tree = markdownLanguage.parser.parse(source);
    return [
      Text.of(source.split("\n")),
      { text, caseSensitive: false, emphasis: (from, to) => emphasisSpans(tree, from, to) },
    ];
  };
  const texts = (source: string, spans: { from: number; to: number }[]) =>
    spans.map((s) => source.slice(s.from, s.to));

  it("matches every emphasis, marks included, when the text is empty", () => {
    const source = "가 **굵게** 나 *기울임* 다";
    const [doc, q] = query(source, "");
    expect(texts(source, findMatches(doc, q))).toEqual(["**굵게**", "*기울임*"]);
    expect(findMatches(doc, q, 0, doc.length, 1)).toHaveLength(1);
  });

  it("matches the text only inside emphasis", () => {
    const source = "사과 **사과** *사과*";
    const [doc, q] = query(source, "사과");
    expect(findMatches(doc, q).map((m) => m.from)).toEqual([5, 11]);
    expect(findMatches(doc, { text: "사과", caseSensitive: false })).toHaveLength(3);
  });

  it("does not match across the edge of an emphasis or its own marks", () => {
    const source = "가 **나 다** 라 *x*";
    expect(findMatches(...query(source, "다 라"))).toEqual([]);
    expect(findMatches(...query(source, "*"))).toEqual([]);
    expect(findMatches(...query(source, "나 다"))).toEqual([{ from: 4, to: 7 }]);
  });

  it("walks forward and backward through emphasis and wraps", () => {
    const source = "**a** b *c*";
    const [doc, q] = query(source, "");
    expect(nextMatch(doc, q, 5)).toEqual({ from: 8, to: 11 });
    expect(nextMatch(doc, q, 11)).toEqual({ from: 0, to: 5 });
    expect(prevMatch(doc, q, 0)).toEqual({ from: 8, to: 11 });
  });

  it("draws a match that starts above the visible range", () => {
    const source = "**긴 굵게\n둘째 줄** 뒤";
    const [doc, q] = query(source, "");
    expect(matchesTouching(doc, q, 8, 10)).toEqual([{ from: 0, to: 13 }]);
    expect(findMatches(doc, q, 8, 10)).toEqual([]);
  });
});
