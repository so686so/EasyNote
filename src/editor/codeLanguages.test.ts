import { EditorSelection, EditorState } from "@codemirror/state";
import { highlightTree, type Tag, tags as t } from "@lezer/highlight";
import { beforeAll, describe, expect, it } from "vitest";
import { emphasisSpans } from "../find/emphasisSpans";
import { codeLanguage, loadCodeLanguage } from "./codeLanguages";
import { csvSeparator } from "./codeLanguages/tags";
import { codeHighlighter, markdownHighlight, markdownLanguage } from "./markdownLanguage";
import { moveTableCell } from "./tableKeys";

const GRAMMARS = [
  "json", "xml", "yaml", "csv", "cpp", "java", "python", "shell", "csharp", "javascript",
  "jsx", "typescript", "tsx", "cmake", "html", "makefile", "powershell", "rust", "sql",
];

beforeAll(async () => {
  await Promise.all(GRAMMARS.map(loadCodeLanguage));
});

/**
 * The classes of every highlighted stretch, by its text without surrounding spaces. A text
 * that shows up more than once lists each different class set once.
 */
function spans(doc: string): Map<string, string> {
  const tree = markdownLanguage.parser.parse(doc);
  const seen = new Map<string, Set<string>>();
  highlightTree(tree, [markdownHighlight, codeHighlighter], (from, to, classes) => {
    const text = doc.slice(from, to).trim();
    if (!seen.has(text)) seen.set(text, new Set());
    seen.get(text)!.add(classes);
  });
  return new Map([...seen].map(([text, sets]) => [text, [...sets].join(" | ")]));
}

const codeClass = (tag: Tag) => codeHighlighter.style([tag])!;

/** A fenced block in the given language, and the class each listed word must get. */
function expectColours(info: string, code: string, words: [string, Tag][]) {
  const got = spans(`# 제목\n\n\`\`\`${info}\n${code}\n\`\`\`\n`);
  for (const [word, tag] of words) {
    expect(got.get(word), `${info}: ${word}`).toBe(codeClass(tag));
  }
}

describe("language names (SPEC-034 3.2)", () => {
  it("knows the aliases, ignores case and anything after the first word", () => {
    expect(codeLanguage("py")).toBe("python");
    expect(codeLanguage("PY")).toBe("python");
    expect(codeLanguage("Js")).toBe("javascript");
    expect(codeLanguage('js title="a.js"')).toBe("javascript");
    expect(codeLanguage("c++")).toBe("cpp");
    expect(codeLanguage("c#")).toBe("csharp");
    expect(codeLanguage("yml")).toBe("yaml");
    expect(codeLanguage("ps1")).toBe("powershell");
    expect(codeLanguage("tsx")).toBe("tsx");
  });

  it("gives nothing for an unknown or missing name", () => {
    expect(codeLanguage("foo")).toBeNull();
    expect(codeLanguage("")).toBeNull();
    expect(codeLanguage("constructor")).toBeNull();
  });
});

describe("colours inside blocks (SPEC-034 3.3)", () => {
  it("JSON", () =>
    expectColours("json", '{"a": 1, "b": true, "c": null}', [
      ['"a"', t.propertyName], ["1", t.number], ["true", t.bool], ["null", t.null],
    ]));
  it("XML", () =>
    expectColours("xml", '<a href="x"><!-- 주석 --></a>', [
      ["a", t.tagName], ["href", t.attributeName], ['"x"', t.string], ["<!-- 주석 -->", t.comment],
    ]));
  it("YAML", () =>
    expectColours("yml", 'key: "값" # 주석', [['"값"', t.string], ["# 주석", t.comment]]));
  it("C and C++", () => {
    expectColours("c", "int main() { return 0; } // 주석", [
      ["return", t.controlKeyword], ["0", t.number], ["// 주석", t.comment],
    ]);
    expectColours("c++", 'auto s = "x";', [['"x"', t.string]]);
  });
  it("Java", () =>
    expectColours("java", 'class A { String s = "x"; } // 주석', [
      ["class", t.definitionKeyword], ['"x"', t.string], ["// 주석", t.comment],
    ]));
  it("Python", () =>
    expectColours("python", 'def f():\n    return "x"  # 주석', [
      ["def", t.definitionKeyword], ["return", t.controlKeyword], ['"x"', t.string], ["# 주석", t.comment],
    ]));
  it("shell", () =>
    expectColours("bash", 'if true; then echo "x"; fi # 주석', [
      ["if", t.keyword], ["# 주석", t.comment],
    ]));
  it("C#", () =>
    expectColours("cs", 'public class A { string s = "x"; } // 주석', [
      ["public", t.keyword], ['"x"', t.string], ["// 주석", t.comment],
    ]));
  it("JavaScript and JSX", () => {
    expectColours("js", 'const a = "x"; // 주석', [
      ["const", t.definitionKeyword], ['"x"', t.string], ["// 주석", t.comment],
    ]);
    expectColours("jsx", "const a = <div className=\"x\" />;", [["div", t.tagName]]);
  });
  it("TypeScript and TSX", () => {
    expectColours("ts", "let a: number = 1;", [["number", t.typeName], ["1", t.number]]);
    expectColours("tsx", "const a: string = <b />;", [["string", t.typeName], ["b", t.tagName]]);
  });
  it("CMake", () => expectColours("cmake", 'set(A "x") # 주석', [["# 주석", t.comment]]));
  it("HTML", () =>
    expectColours("html", '<div class="a"><!-- 주석 --></div>', [
      ["div", t.tagName], ["class", t.attributeName], ['"a"', t.string], ["<!-- 주석 -->", t.comment],
    ]));
  it("PowerShell", () =>
    expectColours("powershell", '$a = "x" # 주석', [["# 주석", t.comment]]));
  it("Rust", () =>
    expectColours("rust", 'fn main() { let s = "x"; } // 주석', [
      ["fn", t.keyword], ['"x"', t.string], ["// 주석", t.comment],
    ]));
  it("SQL", () =>
    expectColours("sql", "SELECT a FROM t -- 주석\nWHERE b = 'x'", [
      ["SELECT", t.keyword], ["'x'", t.string], ["-- 주석", t.comment],
    ]));
});

describe("hand-made grammars (SPEC-034 3.3)", () => {
  it("CSV: columns take turns, quoted commas stay in the column", () => {
    expectColours("csv", 'a,"b,c",3,d,e,f,g', [
      ["a", t.propertyName], ['"b,c"', t.string], ["3", t.number], ["d", t.function(t.variableName)],
      ["e", t.typeName], ["f", t.controlKeyword], ["g", t.propertyName], [",", csvSeparator],
    ]);
  });

  it("Makefile: comments, targets, variables, assignments, directives", () => {
    expectColours("makefile", "CC := gcc\nall: main.o\n\t$(CC) -o app # 주석\nifeq ($(OS),Windows_NT)\nendif", [
      ["CC", t.variableName], ["all", t.function(t.variableName)], ["$(CC)", t.variableName],
      ["# 주석", t.comment], ["ifeq", t.keyword], ["endif", t.keyword],
    ]);
  });
});

describe("blocks and the markdown around them (SPEC-034 3.1, 3.4)", () => {
  it("leaves the markdown colours outside the block alone", () => {
    const got = spans("# 제목\n\n```js\nconst a = 1;\n```\n\n**굵게**");
    expect(got.get("제목")).toBe(markdownHighlight.style([t.heading1]));
    expect(got.get("굵게")).toBe(markdownHighlight.style([t.strong]));
    expect(got.get("js")).toBe(markdownHighlight.style([t.labelName]));
  });

  it("keeps an unknown or missing language in the one code colour", () => {
    const code = markdownHighlight.style([t.monospace]);
    expect(spans("```foo\nconst a = 1;\n```\n").get("const a = 1;")).toBe(code);
    expect(spans("```\nconst a = 1;\n```\n").get("const a = 1;")).toBe(code);
  });

  it("draws a comment in a block with the code colour, not the markdown one", () => {
    const got = spans("```html\n<!-- 주석 -->\n```\n");
    expect(got.get("<!-- 주석 -->")).toBe(codeClass(t.comment));
  });

  it("does not find emphasis inside a code block", () => {
    const doc = "```python\nx = 2 ** 3 ** 4  # **굵게**\n```\n";
    expect(emphasisSpans(markdownLanguage.parser.parse(doc), 0, doc.length)).toEqual([]);
  });

  it("does not treat a table inside a code block as a table", () => {
    const doc = "```sql\n| a | b |\n```\n";
    const state = EditorState.create({
      doc,
      selection: EditorSelection.cursor(doc.indexOf("a")),
      extensions: [markdownLanguage],
    });
    expect(moveTableCell(state, 1)).toBeNull();
  });
});
