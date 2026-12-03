// SPEC-004: markdown parsing and the colours of each construct.
//
// The parser is wrapped by hand instead of using @codemirror/lang-markdown, which pulls in
// the HTML, CSS and JavaScript grammars and the autocomplete package.
import { defineLanguageFacet, HighlightStyle, Language } from "@codemirror/language";
import { styleTags, Tag, tags as t } from "@lezer/highlight";
import { GFM, parser as baseParser } from "@lezer/markdown";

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
]);

/** The markdown language: the syntax tree is kept even while highlighting is switched off. */
export const markdownLanguage = new Language(defineLanguageFacet({}), parser, [], "markdown");

// Colours are CSS variables (theme.css) so that the settings window (SPEC-025) only has to
// change values. Later rules win where several apply to the same text, so the order matters:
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
]);
