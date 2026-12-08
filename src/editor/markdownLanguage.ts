// SPEC-004: markdown parsing and the colours of each construct.
//
// The parser is wrapped by hand instead of using @codemirror/lang-markdown, which pulls in
// the HTML, CSS and JavaScript grammars and the autocomplete package.
import { defineLanguageFacet, HighlightStyle, Language, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { type Highlighter, styleTags, Tag, tags as t } from "@lezer/highlight";
import { GFM, parseCode, parser as baseParser } from "@lezer/markdown";
import { codeParser } from "./codeLanguages";
import { csvSeparator } from "./codeLanguages/tags";

/** List bullets and numbers get their own colour, apart from the other syntax marks. */
const listMark = Tag.define();

const parser = baseParser.configure([
  GFM,
  {
    // SPEC-004 3.1: a `---` or `===` line never turns the line above into a heading.
    remove: ["SetextHeading"],
    props: [
      styleTags({
        ListMark: listMark,
        "HTMLBlock HTMLTag ProcessingInstruction ProcessingInstructionBlock": t.comment,
      }),
    ],
  },
  // SPEC-034: a fenced block that names a known language is parsed by that grammar.
  parseCode({ codeParser }),
]);

/** The markdown language: the syntax tree is kept even while highlighting is switched off. */
export const markdownLanguage = new Language(defineLanguageFacet({}), parser, [], "markdown");

/** The markdown document node: code grammars mounted inside it have their own top node. */
const markdownTop = parser.nodeSet.types.find((type) => type.isTop)!;

// Colours are CSS variables (theme.css) so that the settings window (SPEC-025) only has to
// change values. Scoped to the markdown tree, so a comment or atom inside a code block takes
// the code colours below instead (SPEC-034). Later rules win where several apply to the same text, so the order matters:
// containers first, then inline styles, then addresses and syntax marks.
export const markdownHighlight = HighlightStyle.define([
  { tag: t.quote, color: "var(--md-quote)" },
  { tag: t.link, color: "var(--md-link)" },
  // Table header cells: bold only. The numbered heading tags below add the colour.
  { tag: t.heading, fontWeight: "bold" },
  {
    tag: [t.heading1, t.heading2, t.heading3, t.heading4, t.heading5, t.heading6],
    color: "var(--md-heading)",
    fontWeight: "bold",
  },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strong, color: "var(--md-strong)", fontWeight: "bold" },
  { tag: t.strikethrough, color: "var(--md-mark)", textDecoration: "line-through" },
  { tag: [t.monospace, t.labelName], color: "var(--md-code)" },
  { tag: t.url, color: "var(--md-mark)", textDecoration: "underline" },
  { tag: [listMark, t.atom], color: "var(--md-list)" },
  {
    tag: [t.processingInstruction, t.contentSeparator, t.comment],
    color: "var(--md-mark)",
  },
], { scope: markdownTop });

// SPEC-034 3.3: colours inside a fenced block whose language grammar is loaded. Text no rule
// matches keeps the body colour (the block's one orange is a markdown rule, left outside).
const codeStyle = HighlightStyle.define([
  {
    tag: [t.keyword, t.definitionKeyword, t.modifier, t.operatorKeyword, t.moduleKeyword, t.self],
    color: "var(--code-keyword)",
  },
  { tag: t.controlKeyword, color: "var(--code-control)" },
  { tag: [t.string, t.character, t.regexp], color: "var(--code-string)" },
  { tag: t.number, color: "var(--code-number)" },
  { tag: t.comment, color: "var(--code-comment)" },
  { tag: [t.variableName, t.propertyName, t.attributeName], color: "var(--code-variable)" },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName],
    color: "var(--code-function)",
  },
  { tag: [t.typeName, t.className, t.namespace], color: "var(--code-type)" },
  { tag: t.tagName, color: "var(--code-tag)" },
  { tag: [t.bool, t.null, t.atom], color: "var(--code-constant)" },
  { tag: csvSeparator, color: "var(--md-mark)" },
]);

/** The code colours apply to every tree but the markdown one. */
export const codeHighlighter: Highlighter = {
  style: (tags) => codeStyle.style(tags),
  scope: (type) => type !== markdownTop,
};

/** The stylesheet of the code colours (a custom highlighter does not mount it by itself). */
export const codeStyleModule: Extension = codeStyle.module ? EditorView.styleModule.of(codeStyle.module) : [];

/** What the Markdown Syntax mode adds: markdown colours, and code colours inside blocks. */
export const markdownHighlighting: Extension = [
  syntaxHighlighting(markdownHighlight),
  syntaxHighlighting(codeHighlighter),
  codeStyleModule,
];
