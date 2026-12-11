// SPEC-066 3.2: the short piece of text in each box of 색상. It is drawn with the variables the
// editor paints with, so a colour changed in the window shows in its box at once. The pieces of
// 공용 코드 문법 and Markdown Syntax are written out by hand (what the editor does with that
// text); Custom Syntax goes through the classifier, so a rule that is off loses its colour.
import { classifyLine } from "../editor/customSyntax/classify";
import { type CustomRules, itemById } from "../editor/customSyntax/rules";

export type SamplePage = "code" | "markdown" | "custom";

export interface SamplePart {
  text: string;
  /** A CSS colour (a variable with its default); none: the colour of plain text. */
  color?: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
}

type Line = SamplePart[];

const part = (text: string, key?: string, more: Omit<SamplePart, "text" | "color"> = {}): SamplePart => ({
  text,
  ...(key ? { color: `var(--${key})` } : {}),
  ...more,
});

const CODE: Line[] = [
  [part("```", "md-mark"), part("c++", "md-code")],
  [part("int", "code-type"), part(" "), part("main", "code-function"), part("()")],
  [part("{")],
  [part("    "), part("return", "code-control"), part(" "), part("0", "code-number"), part(";")],
  [part("}")],
  [part("```", "md-mark")],
];

const bold = { bold: true };
const MARKDOWN: Line[] = [
  [part("#", "md-mark", bold), part(" Markdown", "md-heading", bold)],
  [
    part("-", "md-list"), part(" "),
    part("**", "md-mark", bold), part("MD", "md-strong", bold), part("**", "md-mark", bold), part(" "),
    part("*", "md-mark", { italic: true }), part("Syntax", undefined, { italic: true }), part("*", "md-mark", { italic: true }), part(" "),
    part("`", "md-mark"), part("Mode", "md-code"), part("`", "md-mark"),
  ],
  [
    part("|", "md-mark"), part(" Table ", undefined, bold), part("|", "md-mark"), part(" "),
    part("~~MD~~", "md-mark", { bold: true, strike: true }), part(" "), part("|", "md-mark"),
  ],
  [part("| ----- | ------ |", "md-mark")],
  [part("|", "md-mark"), part("       "), part("|", "md-mark"), part(" Sample "), part("|", "md-mark")],
];

export const CUSTOM_TEXT = [
  "===================",
  "@ Sample [ Text ]",
  "! Sample < Text >",
  "& Sample { Text }",
  "*******************",
];

/** The colour of a class the classifier gives (`cs-<item>`, `cs-<item>-in`, `hex:<colour>`). */
function customColor(cls: string): string | undefined {
  if (cls.startsWith("hex:")) return cls.slice(4);
  const inner = cls.endsWith("-in");
  const id = cls.slice(3, inner ? -3 : undefined);
  const item = itemById(id);
  const fallback = inner ? item?.inner : item?.color;
  return fallback ? `var(--${cls}, ${fallback})` : undefined;
}

function customLine(text: string, rules: CustomRules): Line {
  // A later stretch lies inside an earlier one (the letters between brackets on a coloured line).
  const colors: (string | undefined)[] = new Array(text.length).fill(undefined);
  for (const paint of classifyLine(text, rules)) {
    const color = customColor(paint.cls);
    for (let i = paint.from; i < paint.to; i++) colors[i] = color;
  }
  const line: Line = [];
  for (let i = 0; i < text.length; i++) {
    const last = line[line.length - 1];
    if (last && last.color === colors[i]) last.text += text[i];
    else line.push(colors[i] ? { text: text[i], color: colors[i] } : { text: text[i] });
  }
  return line;
}

export function sampleLines(page: SamplePage, rules: CustomRules): Line[] {
  if (page === "code") return CODE;
  if (page === "markdown") return MARKDOWN;
  return CUSTOM_TEXT.map((text) => customLine(text, rules));
}
