import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { markdownLanguage } from "../markdownLanguage";
import { classifyLine, LONG_LINE, paintRange } from "./classify";
import { rulesOf, withItem, withMinRule } from "./rules";

const defaults = rulesOf({});

/** The painted pieces of one line as [text, class] pairs. */
function line(text: string, rules = defaults): [string, string][] {
  return classifyLine(text, rules).map((p) => [text.slice(p.from, p.to), p.cls]);
}

/** The painted pieces of a whole document. */
function doc(text: string, rules = defaults): [string, string][] {
  const state = EditorState.create({ doc: text, extensions: [markdownLanguage] });
  ensureSyntaxTree(state, state.doc.length, 5000);
  return paintRange(state, 0, state.doc.length, rules).map((p) => [text.slice(p.from, p.to), p.cls]);
}

describe("separators (SPEC-037 3.2 rank 3, AC-2)", () => {
  it("knows a run of one symbol of at least the minimum length", () => {
    expect(line("=====")).toEqual([["=====", "cs-sep-eq"]]);
    expect(line("  -----  ")).toEqual([["-----", "cs-sep-dash"]]);
    expect(line("·····")).toEqual([["·····", "cs-sep-mid"]]);
    expect(line("........")).toEqual([["........", "cs-sep-dot"]]);
    expect(line("****")).toEqual([]);
    expect(line("==-==")).toEqual([]);
  });

  it("follows the minimum length setting", () => {
    expect(line("****", rulesOf(withMinRule({}, 3)))).toEqual([["****", "cs-sep-star"]]);
    expect(line("###", rulesOf(withMinRule({}, 3)))).toEqual([["###", "cs-sep-hash"]]);
  });

  it("ends with its own line: the line between two separators is plain text", () => {
    const three = rulesOf(withMinRule({}, 3));
    expect(doc("===\nTitle\n---", three)).toEqual([["===", "cs-sep-eq"], ["---", "cs-sep-dash"]]);
  });

  it("opens no block with a run of ~ (the lines after it keep their own rules)", () => {
    expect(doc("~~~~~~~~\n@ a\n-----\nb")).toEqual([["~~~~~~~~", "cs-sep-tilde"], ["@", "cs-p1-at"], ["-----", "cs-sep-dash"]]);
    // A real block after it is still a block.
    expect(doc("~~~~~~~~\n```\n제목\n---\n본문\n```")).toEqual([
      ["~~~~~~~~", "cs-sep-tilde"], ["```", "cs-blk-fence"], ["제목", "cs-blk-title"], ["---", "cs-blk-sep"], ["본문", "cs-blk-body"], ["```", "cs-blk-fence"],
    ]);
    // A table after it is still a table, up to a blank line (2026-12-09: the header lost its colour).
    expect(doc("~~~~~~~~\n| 이름 | 값 |\n|---|---|\n| a | 1 |\n\n| b |")).toEqual([
      ["~~~~~~~~", "cs-sep-tilde"], ["|", "cs-tbl-mark"], ["이름", "cs-tbl-head"], ["|", "cs-tbl-mark"], ["값", "cs-tbl-head"], ["|", "cs-tbl-mark"],
      ["|---|---|", "cs-tbl-mark"], ["|", "cs-tbl-mark"], ["|", "cs-tbl-mark"], ["1", "cs-num"], ["|", "cs-tbl-mark"],
    ]);
    // Between two separators as well; a row over a lone --- is no table (--- is short of 5).
    expect(doc("~~~~~~~~\na | b\n---\n~~~~~~~~\n| x |\n|:-:|")).toEqual([
      ["~~~~~~~~", "cs-sep-tilde"], ["~~~~~~~~", "cs-sep-tilde"], ["|", "cs-tbl-mark"], ["x", "cs-tbl-head"], ["|", "cs-tbl-mark"], ["|:-:|", "cs-tbl-mark"],
    ]);
    // Shorter than the minimum it is a fence, as in markdown.
    expect(doc("~~~\n@ a\n~~~")).toEqual([["~~~", "cs-blk-fence"], ["@ a", "cs-blk-body"], ["~~~", "cs-blk-fence"]]);
  });

  it("puts a separator before a prefix (3.6)", () => {
    expect(line("#####")).toEqual([["#####", "cs-sep-hash"]]);
    expect(line("# 제목")).toEqual([["#", "cs-p1-hash"]]);
  });
});

describe("prefixes (3.2 ranks 5 and 6, AC-3)", () => {
  it("paints every one-letter prefix followed by a space", () => {
    for (const [symbol, id] of [["#", "hash"], ["@", "at"], ["!", "bang"], ["~", "tilde"], ["&", "amp"], ["$", "dollar"],
      ["+", "plus"], ["=", "eq"], [">", "gt"], ["?", "q"], [":", "colon"], ["-", "dash"], ["*", "star"]]) {
      expect(line(`${symbol} 메모`), symbol).toEqual([[symbol, `cs-p1-${id}`]]);
    }
    expect(line("@메모")).toEqual([]);
  });

  it("paints the two-letter prefixes of every group", () => {
    expect(line(">> a")).toEqual([[">>", "cs-p2-arrow-1"]]);
    expect(line("<= a")).toEqual([["<=", "cs-p2-arrow-8"]]);
    expect(line(">_ a")).toEqual([[">_", "cs-p2-angle-3"]]);
    expect(line("|| a")).toEqual([["||", "cs-p2-misc-1"]]);
    expect(line("!? a")).toEqual([["!?", "cs-p2-misc-7"]]);
  });

  it("knows numbered prefixes (3.3: several digits, one letter)", () => {
    expect(line("1. a")).toEqual([["1.", "cs-p2-number-1"]]);
    expect(line("12. a")).toEqual([["12.", "cs-p2-number-1"]]);
    expect(line("B. a")).toEqual([["B.", "cs-p2-number-2"]]);
    expect(line("c. a")).toEqual([["c.", "cs-p2-number-3"]]);
    expect(line("3) a")).toEqual([["3)", "cs-p2-number-4"]]);
    expect(line("A) a")).toEqual([["A)", "cs-p2-number-5"]]);
    expect(line("a) a")).toEqual([["a)", "cs-p2-number-6"]]);
    expect(line("ab. a")).toEqual([]);
  });

  it("takes -> before - (3.6) and allows indentation", () => {
    expect(line("-> a")).toEqual([["->", "cs-p2-arrow-2"]]);
    expect(line("- a")).toEqual([["-", "cs-p1-dash"]]);
    expect(line("    @ a")).toEqual([["@", "cs-p1-at"]]);
  });

  it("paints the rest of the line when the whole line is on", () => {
    const rules = rulesOf(withItem({}, "p1-at", { line: true }));
    expect(line("@ 회의 42", rules)).toEqual([["@ 회의 42", "cs-p1-at"]]);
  });

  it("leaves a switched-off prefix to the rules below it", () => {
    const rules = rulesOf(withItem({}, "p2-arrow-2", { on: false }));
    expect(line("-> a", rules)).toEqual([]);
  });
});

describe("checkboxes (3.2 rank 4, AC-5)", () => {
  it("paints the box at the head of a line or after - ", () => {
    expect(line("[ ] a")).toEqual([["[ ]", "cs-cb-empty"]]);
    expect(line("[o] a")).toEqual([["[o]", "cs-cb-o"]]);
    expect(line("- [?] a")).toEqual([["[?]", "cs-cb-q"]]);
    expect(line("  * [ ] a")).toEqual([["[ ]", "cs-cb-empty"]]);
  });

  it("paints the whole line of [x] and [-] by default", () => {
    expect(line("[x] 끝냄")).toEqual([["[x] 끝냄", "cs-cb-x"]]);
    expect(line("- [-] 취소")).toEqual([["[-] 취소", "cs-cb-dash"]]);
  });

  it("is no checkbox in the middle of a line (a wrapping pair instead)", () => {
    expect(line("a [x] b")).toEqual([["[", "cs-w-square"], ["x", "cs-w-square-in"], ["]", "cs-w-square"]]);
  });
});

describe("wrapping pairs (3.2 rank 7, AC-6)", () => {
  it("paints pairs that close on the same line, the inner pair winning", () => {
    expect(line("[ a ]")).toEqual([["[", "cs-w-square"], [" a ", "cs-w-square-in"], ["]", "cs-w-square"]]);
    expect(line("( b [c] )")).toEqual([
      ["(", "cs-w-round"], [" b ", "cs-w-round-in"], ["[", "cs-w-square"], ["c", "cs-w-square-in"],
      ["]", "cs-w-square"], [" ", "cs-w-round-in"], [")", "cs-w-round"],
    ]);
    expect(line('"d"')).toEqual([['"', "cs-w-dq"], ["d", "cs-w-dq-in"], ['"', "cs-w-dq"]]);
    expect(line("<a> {b} `c` 'd'").map(([, cls]) => cls)).toEqual([
      "cs-w-angle", "cs-w-angle-in", "cs-w-angle", "cs-w-curly", "cs-w-curly-in", "cs-w-curly",
      "cs-w-bt", "cs-w-bt-in", "cs-w-bt", "cs-w-sq", "cs-w-sq-in", "cs-w-sq",
    ]);
  });

  it("leaves unpaired symbols and quotes inside words alone", () => {
    expect(line("it's")).toEqual([]);
    expect(line("a ( b")).toEqual([]);
    expect(line(`5'10"`)).toEqual([["5", "cs-num"], ["10", "cs-num"]]);
    expect(line(`"it's"`)).toEqual([['"', "cs-w-dq"], ["it's", "cs-w-dq-in"], ['"', "cs-w-dq"]]);
  });

  it("paints over a line colour", () => {
    expect(line("[x] (a)")).toEqual([
      ["[x] ", "cs-cb-x"], ["(", "cs-w-round"], ["a", "cs-w-round-in"], [")", "cs-w-round"],
    ]);
  });
});

describe("hex values and numbers (3.2 ranks 8 and 9, AC-7, AC-10)", () => {
  it("paints a hex value in its own colour", () => {
    expect(line("#00FF00 #123456")).toEqual([["#00FF00", "hex:#00FF00"], ["#123456", "hex:#123456"]]);
    expect(line("#ABC a#00ff00 #00ff00a")).toEqual([]);
  });

  it("paints numbers that are not part of a word", () => {
    expect(line("값 42와 3.14, v2 abc123")).toEqual([["42", "cs-num"], ["3.14", "cs-num"]]);
  });

  it("leaves numbers in the line colour on a whole-line line", () => {
    expect(line("[x] 42")).toEqual([["[x] 42", "cs-cb-x"]]);
  });

  it("paints no number inside a pair", () => {
    expect(line("(42)")).toEqual([["(", "cs-w-round"], ["42", "cs-w-round-in"], [")", "cs-w-round"]]);
  });

  it("skips wrapping and numbers on a very long line, keeps the prefix and hex values", () => {
    const text = `@ (1) #00ff00 ${"가".repeat(LONG_LINE)}`;
    expect(line(text).map(([piece, cls]) => [piece.slice(0, 7), cls])).toEqual([["@", "cs-p1-at"], ["#00ff00", "hex:#00ff00"]]);
  });
});

describe("blocks and tables (3.2 ranks 1 and 2, AC-8, AC-9)", () => {
  it("paints fences, title, inner separator and body of a block", () => {
    expect(doc("```\n제목\n---\n본문 42\n```")).toEqual([
      ["```", "cs-blk-fence"], ["제목", "cs-blk-title"], ["---", "cs-blk-sep"], ["본문 42", "cs-blk-body"], ["```", "cs-blk-fence"],
    ]);
    expect(doc("~~~\n@ a\n~~~")).toEqual([["~~~", "cs-blk-fence"], ["@ a", "cs-blk-body"], ["~~~", "cs-blk-fence"]]);
  });

  it("leaves the body of a block in a known language to the language colours", () => {
    expect(doc("```python\nx = 1\n```")).toEqual([["```python", "cs-blk-fence"], ["```", "cs-blk-fence"]]);
  });

  it("paints the bars and delimiter row of a table and its header text", () => {
    expect(doc("| a | b |\n|---|---|\n| 1 | x |")).toEqual([
      ["|", "cs-tbl-mark"], ["a", "cs-tbl-head"], ["|", "cs-tbl-mark"], ["b", "cs-tbl-head"], ["|", "cs-tbl-mark"],
      ["|---|---|", "cs-tbl-mark"],
      ["|", "cs-tbl-mark"], ["1", "cs-num"], ["|", "cs-tbl-mark"], ["|", "cs-tbl-mark"],
    ]);
  });
});

describe("the user's example document (AC-1)", () => {
  it("paints each rule with its default", () => {
    const text = [
      "=====", "회의 메모", "-----", "# 할 일", "@ 김 대리", "-> 다음 단계", "1. 첫째", "[o] 진행", "[x] 끝냄",
      "글 (괄호) #569cd6 와 42", "```", "제목", "---", "본문", "```",
    ].join("\n");
    const classes = doc(text).map(([, cls]) => cls);
    for (const cls of ["cs-sep-eq", "cs-sep-dash", "cs-p1-hash", "cs-p1-at", "cs-p2-arrow-2", "cs-p2-number-1",
      "cs-cb-o", "cs-cb-x", "cs-w-round", "cs-w-round-in", "hex:#569cd6", "cs-num", "cs-blk-fence", "cs-blk-title", "cs-blk-sep", "cs-blk-body"]) {
      expect(classes, cls).toContain(cls);
    }
  });
});

describe("the user's example list (2026-12-08)", () => {
  const sep = (c: string) => c.repeat(46);
  const lines = [
    sep("="), "Title", sep("-"), "Seperators", sep("*"), sep("~"), sep("#"), sep("."), sep("·"),
    "", "# Sample", "@ Sample", ": Sample | Text Writing", "- Sample / Text Writing", "* Sample / Text Writing",
    "", ">> Sample_2", "<> Sample_2", "1. Sample_2", "a) Sample_2", "|| Sample_2", "!? Sample_2",
    "", "[ ] Empty", "[o] Success", "[x] Success for markdown", "[-] Failed", "[?] Unknown",
    "", "#00FF00", "#123456",
    "", "[ Wrapping ]", "< Warpping >", "{ Warpping }", "( Wrapping )", '" Wrapping "', "' Wrapping '", "` Wrapping `",
    "", "```", "block title", "---", "block body", "```",
  ];
  const text = lines.join("\n");
  const state = EditorState.create({ doc: text, extensions: [markdownLanguage] });
  ensureSyntaxTree(state, state.doc.length, 5000);
  const paints = paintRange(state, 0, state.doc.length, defaults);
  /** The classes painted on one line of the list. */
  const on = (lineText: string) => {
    const l = state.doc.line(lines.indexOf(lineText) + 1);
    return paints.filter((p) => p.from >= l.from && p.to <= l.to).map((p) => p.cls);
  };

  it("paints each separator with its own colour and nothing after them as a block", () => {
    expect(on(sep("~"))).toEqual(["cs-sep-tilde"]);
    expect(on(sep("#"))).toEqual(["cs-sep-hash"]);
    expect(on(sep("."))).toEqual(["cs-sep-dot"]);
    expect(on(sep("·"))).toEqual(["cs-sep-mid"]);
    expect(on("Title")).toEqual([]);
    expect(on("Seperators")).toEqual([]);
    expect(paints.filter((p) => p.cls === "cs-blk-title").map((p) => text.slice(p.from, p.to))).toEqual(["block title"]);
  });

  it("paints the prefixes, checkboxes, hex values, pairs and the block", () => {
    expect(on("@ Sample")).toEqual(["cs-p1-at"]);
    expect(on(": Sample | Text Writing")).toEqual(["cs-p1-colon"]);
    expect(on(">> Sample_2")).toEqual(["cs-p2-arrow-1"]);
    expect(on("a) Sample_2")).toEqual(["cs-p2-number-6"]);
    expect(on("[x] Success for markdown")).toEqual(["cs-cb-x"]);
    expect(on("#00FF00")).toEqual(["hex:#00FF00"]);
    expect(on("' Wrapping '")).toEqual(["cs-w-sq", "cs-w-sq-in", "cs-w-sq"]);
    expect(on("block body")).toEqual(["cs-blk-body"]);
  });
});
