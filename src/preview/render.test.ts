import { describe, expect, it } from "vitest";
import { createRenderer } from "./render";

const render = createRenderer();
const FENCE = "`".repeat(3);

describe("preview rendering (SPEC-001 3.3)", () => {
  it("draws headings, emphasis, strike-through and inline code", () => {
    expect(render("# 제목")).toContain("<h1");
    expect(render("###### six")).toContain("<h6");
    const html = render("**굵게** *기울임* ~~취소~~ `code`");
    expect(html).toContain("<strong>굵게</strong>");
    expect(html).toContain("<em>기울임</em>");
    expect(html).toContain("<s>취소</s>");
    expect(html).toContain("<code>code</code>");
  });
  it("draws lists, quotes, rules and code blocks", () => {
    expect(render("- a\n  - b\n1. c")).toMatch(/<ul>[\s\S]*<ul>[\s\S]*<ol>/);
    expect(render("> 인용")).toContain("<blockquote");
    expect(render("a\n\n---\n\nb")).toContain("<hr");
    expect(render("***")).toContain("<hr");
    expect(render(`${FENCE}js\nlet a = 1 < 2;\n${FENCE}`)).toContain("let a = 1 &lt; 2;");
  });
  it("draws tables with the alignment of the delimiter row", () => {
    const html = render("| a | b |\n| :-- | --: |\n| c | d |");
    expect(html).toContain("<table>");
    expect(html).toContain('<th style="text-align:left">a</th>');
    expect(html).toContain('<td style="text-align:right">d</td>');
  });
  it("links plain addresses and shows the address on hover", () => {
    expect(render("https://example.com")).toContain('<a href="https://example.com" title="https://example.com">');
    expect(render("[글](https://example.com/a)")).toContain('title="https://example.com/a"');
    expect(render('[글](https://example.com "설명")')).toContain('title="설명"');
    expect(render("[x](javascript:alert(1))")).not.toContain("<a");
  });
  it("breaks lines only where markdown says so", () => {
    expect(render("a\nb")).not.toContain("<br");
    expect(render("a  \nb")).toContain("<br");
    expect(render(`a${String.fromCharCode(92)}\nb`)).toContain("<br");
  });
  it("shows tags as text and never as elements (AC-4)", () => {
    const html = render('<script>alert(1)</script>\n\n<b>bold</b> <img src=x onerror="alert(1)">');
    expect(html).not.toMatch(/<script|<b>|<img/);
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;b&gt;bold&lt;/b&gt;");
  });
  it("follows the standard for a text line over --- or === (AC-13)", () => {
    expect(render("제목\n===")).toContain("<h1");
    expect(render("제목\n---")).toContain("<h2");
    expect(render("글\n\n---")).toMatch(/<p[^>]*>글<\/p>\s*<hr/);
  });
});

describe("images (SPEC-001 3.5)", () => {
  it("loads web addresses only", () => {
    expect(render("![고양이](https://example.com/cat.png)")).toContain(
      '<img src="https://example.com/cat.png" alt="고양이">',
    );
    expect(render("![그림](C:/photos/a.png)")).toContain('<span class="image-missing">[이미지: 그림]</span>');
    expect(render("![그림](./a.png)")).not.toContain("<img");
    expect(render("![a<b](x.png)")).toContain("[이미지: a&lt;b]");
  });
});

describe("task lists (SPEC-001 3.6)", () => {
  it("puts a checkbox with its source line in place of the brackets", () => {
    const html = render("- [ ] 할 일\n- [x] 한 일\n- 보통");
    expect(html).toContain('<input type="checkbox" class="task-box" data-task-line="0">할 일');
    expect(html).toContain('<input type="checkbox" class="task-box" data-task-line="1" checked>한 일');
    expect(html.match(/task-item/g)).toHaveLength(2);
  });
  it("finds nested and numbered items, and leaves other brackets alone", () => {
    const html = render("1. [X] a\n   - [ ] b\n\n[ ] not a list\n\n- [link] c");
    expect(html).toContain('data-task-line="0" checked');
    expect(html).toContain('data-task-line="1"');
    expect(html.match(/task-box/g)).toHaveLength(2);
    expect(html).toContain("[ ] not a list");
  });
});

describe("source lines for the scroll sync (SPEC-001 3.4)", () => {
  it("marks blocks with their first line and the line after their last", () => {
    const html = render("# a\n\nb\nc\n\n- d\n- e\n\n| x | y |\n| - | - |\n| 1 | 2 |\n\n" + `${FENCE}\ncode\n${FENCE}\n\n---`);
    expect(html).toContain('<h1 data-line="0" data-end="1">');
    expect(html).toContain('<p data-line="2" data-end="4">');
    expect(html).toContain('<li data-line="5" data-end="6">');
    expect(html).toContain('<li data-line="6" data-end="8">');
    expect(html).toContain('<tr data-line="8" data-end="9">');
    expect(html).toContain('<tr data-line="10" data-end="11">');
    expect(html).toContain('<code data-line="12" data-end="15">');
    expect(html).toContain('<hr data-line="16" data-end="17">');
  });
});
