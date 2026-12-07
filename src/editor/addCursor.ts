// SPEC-047: Ctrl+Alt+Up / Down add a cursor on the line above or below, as in VS Code.
// The engine has its own addCursorAbove/Below, but it lines the cursors up by the pixel
// position on screen and does not keep them at the ends of lines, so the column is worked
// out here as VS Code does: in cells, 한글 and other wide characters taking two, a tab
// reaching to the next tab stop.
import { foldedRanges } from "@codemirror/language";
import {
  EditorSelection,
  type EditorState,
  StateEffect,
  StateField,
  type TransactionSpec,
} from "@codemirror/state";
import { type Command, EditorView } from "@codemirror/view";

/**
 * Two cells for the characters VS Code counts as wide (its isFullWidthCharacter and
 * isEmojiImprecise): CJK and 한글, full-width forms, and emoji.
 */
function cells(code: number): 1 | 2 {
  const wide =
    (code >= 0x2e80 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff01 && code <= 0xff5e) ||
    (code >= 0x1f1e6 && code <= 0x1f1ff) ||
    code === 0x231a ||
    code === 0x231b ||
    code === 0x23f0 ||
    code === 0x23f3 ||
    (code >= 0x2600 && code <= 0x27bf) ||
    code === 0x2b50 ||
    code === 0x2b55 ||
    (code >= 0x1f300 && code <= 0x1f64f) ||
    (code >= 0x1f680 && code <= 0x1f6fc) ||
    (code >= 0x1f7e0 && code <= 0x1f7f0) ||
    (code >= 0x1f900 && code <= 0x1f9ff) ||
    (code >= 0x1fa70 && code <= 0x1faf6);
  return wide ? 2 : 1;
}

/** The cell after `cell` once a character takes its place (a tab reaches the next stop). */
const after = (cell: number, code: number, tabSize: number): number =>
  code === 9 ? cell + tabSize - (cell % tabSize) : cell + cells(code);

/** The cell column of `offset` in `text`. */
export function cellColumn(text: string, offset: number, tabSize: number): number {
  let cell = 0;
  for (let i = 0; i < offset && i < text.length; ) {
    const code = text.codePointAt(i)!;
    cell = after(cell, code, tabSize);
    i += code > 0xffff ? 2 : 1;
  }
  return cell;
}

/**
 * The offset in `text` nearest to the cell column `goal`: the line end when the line is
 * shorter, and the nearer edge when the goal falls inside a wide character or a tab (the
 * one before on a tie), as in VS Code.
 */
export function offsetAtCell(text: string, goal: number, tabSize: number): number {
  let cell = 0;
  for (let i = 0; i < text.length; ) {
    if (cell >= goal) return i;
    const code = text.codePointAt(i)!;
    const next = after(cell, code, tabSize);
    const size = code > 0xffff ? 2 : 1;
    if (next > goal) return next - goal < goal - cell ? i + size : i;
    cell = next;
    i += size;
  }
  return text.length;
}

/** Where the added cursors go: a column, or the end of every line. */
export type CursorGoal = number | "end";

const setGoal = StateEffect.define<CursorGoal>();

/**
 * 3.2: the column of the first cursor, kept while the presses go on, so that a short line
 * on the way does not pull the cursors after it to its length. Anything else that moves
 * the cursors or changes the text forgets it.
 */
export const addCursorGoal = StateField.define<CursorGoal | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(setGoal)) return effect.value;
    return tr.selection || tr.docChanged ? null : value;
  },
});

/** The number of the next line in `direction` that is not hidden in a fold; null past the edge. */
function nextVisibleLine(state: EditorState, lineNo: number, direction: 1 | -1): number | null {
  let n = lineNo + direction;
  const folds = foldedRanges(state);
  while (n >= 1 && n <= state.doc.lines) {
    const start = state.doc.line(n).from;
    let foldFrom = -1;
    let foldTo = -1;
    folds.between(start, start, (from, to) => {
      if (start > from && start <= to) [foldFrom, foldTo] = [from, to];
    });
    if (foldFrom < 0) return n;
    // Down: past the last folded line. Up: the head line of the fold, which stays in view.
    n = direction > 0 ? state.doc.lineAt(foldTo).number + 1 : state.doc.lineAt(foldFrom).number;
  }
  return null;
}

/**
 * The transaction that adds one cursor beyond the topmost (up) or bottommost (down) one.
 * Null when there is no line left that way. The main cursor stays where it was, so Esc
 * goes back to it (as in VS Code).
 */
export function addCursorSpec(state: EditorState, direction: 1 | -1): TransactionSpec | null {
  const { ranges, mainIndex } = state.selection;
  const edge = ranges.reduce((best, range) =>
    direction > 0 ? (range.head > best.head ? range : best) : range.head < best.head ? range : best,
  );
  const edgeLine = state.doc.lineAt(edge.head);
  const target = nextVisibleLine(state, edgeLine.number, direction);
  if (target === null) return null;

  let goal = state.field(addCursorGoal, false) ?? null;
  if (goal === null) {
    // A cursor at the end of a line that has text keeps the new ones at line ends. On an empty
    // line the end is also the start, so that line is taken as column 0.
    goal =
      edge.head === edgeLine.to && edgeLine.length > 0
        ? "end"
        : cellColumn(edgeLine.text, edge.head - edgeLine.from, state.tabSize);
  }
  const line = state.doc.line(target);
  const pos = goal === "end" ? line.to : line.from + offsetAtCell(line.text, goal, state.tabSize);

  // Cursors that fall on the same place are merged by the selection itself.
  const selection = EditorSelection.create([...ranges, EditorSelection.cursor(pos)], mainIndex);
  return {
    selection,
    effects: [setGoal.of(goal), EditorView.scrollIntoView(pos)],
    userEvent: "select",
  };
}

export const addCursorCommand =
  (direction: 1 | -1): Command =>
  (view) => {
    const spec = addCursorSpec(view.state, direction);
    if (spec) view.dispatch(spec);
    // At the top or bottom of the text nothing happens, and the key goes nowhere else.
    return true;
  };
