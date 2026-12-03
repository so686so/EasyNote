// SPEC-002: text that is pasted or dropped gets one kind of line break, whatever the
// program it came from used.
import { EditorView } from "@codemirror/view";

// Longest first, so that CR CR LF (a line break converted twice) is one break and not two.
// Besides CR and LF: line and paragraph separator, next line, and the vertical tab and
// form feed that Word puts in for Shift+Enter and for a page break.
const LINE_BREAK = /\r\r\n|\r\n?|[\u2028\u2029\u0085\v\f]/g;

/** `text` with every line break turned into a single `\n`. Blank lines are kept. */
export function normalizeLineBreaks(text: string): string {
  return text.replace(LINE_BREAK, "\n");
}

/** Applies to paste and to text dropped on the editor, before it reaches the document. */
export const pasteLineBreaks = EditorView.clipboardInputFilter.of((text) => normalizeLineBreaks(text));
