// SPEC-016: Enter on a list line continues the list; on an empty item it ends the list.
import { EditorSelection, type EditorState, type TransactionSpec } from "@codemirror/state";
import type { Command } from "@codemirror/view";
import { nextMarker, parseListLine } from "./listLine";

/** One level of indentation at the start of `indent`: a tab, or up to four spaces. */
function oneLevel(indent: string): number {
  if (indent[0] === "\t") return 1;
  return Math.min(4, /^ */.exec(indent)![0].length) || 1;
}

/**
 * The change Enter makes, or null when no cursor is in the text of a list item (then the
 * ordinary line break applies).
 */
export function continueList(state: EditorState): TransactionSpec | null {
  let handled = false;
  const spec = state.changeByRange((range) => {
    const line = state.doc.lineAt(range.from);
    const item = parseListLine(line.text);
    // Inside or before the marker it is an ordinary line break.
    if (!item || range.from < line.from + item.textAt) {
      return {
        changes: { from: range.from, to: range.to, insert: state.lineBreak },
        range: EditorSelection.cursor(range.from + state.lineBreak.length),
      };
    }
    handled = true;

    // SPEC-016 3.2: an item without text ends the list (or goes one level out).
    if (range.empty && !line.text.slice(item.textAt).trim()) {
      if (item.indent) {
        const cut = oneLevel(item.indent);
        return {
          changes: { from: line.from, to: line.from + cut },
          range: EditorSelection.cursor(range.head - cut),
        };
      }
      return {
        changes: { from: line.from, to: line.to },
        range: EditorSelection.cursor(line.from),
      };
    }

    // A new item is never checked.
    const box = item.checked === null ? "" : `[ ]${item.boxGap || " "}`;
    const insert = state.lineBreak + item.indent + nextMarker(item.marker) + item.gap + box;
    return {
      changes: { from: range.from, to: range.to, insert },
      range: EditorSelection.cursor(range.from + insert.length),
    };
  });
  return handled ? { ...spec, scrollIntoView: true, userEvent: "input" } : null;
}

export const continueListCommand: Command = (view) => {
  if (view.state.readOnly) return false;
  const spec = continueList(view.state);
  if (!spec) return false;
  view.dispatch(view.state.update(spec));
  return true;
};
