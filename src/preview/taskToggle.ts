// SPEC-001 3.6: a checkbox pressed in the preview changes its line in the editor.
import type { EditorState, TransactionSpec } from "@codemirror/state";

// Quote marks, indent, a list marker, then the checkbox.
const TASK_LINE = /^((?:[ \t]*>)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+)\[([ xX])\]/;

/** The change that flips the checkbox on a line (0-based), or null when it has none. */
export function toggleTaskAt(state: EditorState, line: number): TransactionSpec | null {
  if (!Number.isInteger(line) || line < 0 || line >= state.doc.lines) return null;
  const target = state.doc.line(line + 1);
  const match = TASK_LINE.exec(target.text);
  if (!match) return null;
  const at = target.from + match[1].length + 1;
  return {
    changes: { from: at, to: at + 1, insert: match[2] === " " ? "x" : " " },
    userEvent: "input.preview",
  };
}
