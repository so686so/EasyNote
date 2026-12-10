// SPEC-016: Enter on a list line continues the list; on an empty item it ends the list.
import { indentUnit } from "@codemirror/language";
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

/**
 * SPEC-056: Tab on a list line that holds only its marker (`- `, `1. `, `- [ ] `, nothing
 * after) indents the whole line by one unit, wherever the cursor is. Only when every cursor
 * is on such a line and nothing is selected; otherwise null and Tab inserts its ordinary
 * indentation (a line with text gets a tab where the cursor is).
 */
export function indentListLines(state: EditorState): TransactionSpec | null {
  if (state.selection.ranges.some((range) => !range.empty)) return null;
  const starts = new Set<number>();
  for (const range of state.selection.ranges) {
    const line = state.doc.lineAt(range.head);
    const item = parseListLine(line.text);
    if (!item || line.text.slice(item.textAt).trim()) return null;
    starts.add(line.from);
  }
  const unit = state.facet(indentUnit);
  const changes = state.changes([...starts].map((from) => ({ from, insert: unit })));
  return {
    changes,
    // A cursor at the start of the line goes along with the text.
    selection: state.selection.map(changes, 1),
    scrollIntoView: true,
    userEvent: "input.indent",
  };
}

export const indentListCommand: Command = (view) => {
  if (view.state.readOnly) return false;
  const spec = indentListLines(view.state);
  if (!spec) return false;
  view.dispatch(spec);
  return true;
};
