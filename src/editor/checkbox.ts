// SPEC-029 3.3: Alt+C switches `- [ ]` and `- [x]`, and makes a checkbox where there is none.
import type { ChangeSpec, EditorState, TransactionSpec } from "@codemirror/state";
import type { Command } from "@codemirror/view";
import { parseListLine } from "./listLine";


interface Parsed {
  /** Where a new checkbox goes (after the indent and the list marker). */
  boxAt: number;
  hasMarker: boolean;
  /** Offset of the character between the brackets, or -1 without a checkbox. */
  stateAt: number;
  checked: boolean;
}

function parse(text: string): Parsed {
  const item = parseListLine(text);
  if (!item) {
    return { boxAt: /^[ \t]*/.exec(text)![0].length, hasMarker: false, stateAt: -1, checked: false };
  }
  const boxAt = item.indent.length + item.marker.length + item.gap.length;
  return {
    boxAt,
    hasMarker: true,
    stateAt: item.checked === null ? -1 : boxAt + 1,
    checked: item.checked === true,
  };
}

/** The checkbox change for the lines the selections touch, or null when there is nothing to do. */
export function toggleCheckboxes(state: EditorState): TransactionSpec | null {
  const numbers = new Set<number>();
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number;
    let last = state.doc.lineAt(range.to).number;
    // A selection that ends at the very start of a line does not include that line.
    if (last > first && range.to === state.doc.line(last).from) last--;
    for (let n = first; n <= last; n++) numbers.add(n);
  }
  let lines = [...numbers].sort((a, b) => a - b).map((n) => state.doc.line(n));
  // Blank lines are skipped, unless a blank line is all there is.
  if (lines.length > 1) lines = lines.filter((line) => line.text.trim());
  if (!lines.length) return null;

  const parsed = lines.map((line) => parse(line.text));
  const missing = parsed.some((p) => p.stateAt < 0);
  const check = parsed.some((p) => !p.checked);
  const changes: ChangeSpec[] = [];
  lines.forEach((line, i) => {
    const p = parsed[i];
    if (missing) {
      if (p.stateAt < 0) {
        changes.push({ from: line.from + p.boxAt, insert: p.hasMarker ? "[ ] " : "- [ ] " });
      }
    } else if (p.checked !== check) {
      const at = line.from + p.stateAt;
      changes.push({ from: at, to: at + 1, insert: check ? "x" : " " });
    }
  });
  if (!changes.length) return null;
  const set = state.changes(changes);
  // Cursors stay beside the same text (after a checkbox added at their position).
  return { changes: set, selection: state.selection.map(set, 1), scrollIntoView: true, userEvent: "input" };
}

export const toggleCheckbox: Command = (view) => {
  if (view.state.readOnly) return false;
  const spec = toggleCheckboxes(view.state);
  if (spec) view.dispatch(view.state.update(spec));
  return true;
};
