// SPEC-029 3.1 / 3.2: wrapping text in markdown markers (bold, italic, inline code) and in
// typed symbols. Works on plain text only; no markdown parser is involved.
import {
  type ChangeSpec,
  EditorSelection,
  type EditorState,
  type SelectionRange,
  type TransactionSpec,
} from "@codemirror/state";
import { EditorView, type Command } from "@codemirror/view";

export const BOLD = "**";
export const ITALIC = "*";
export const CODE = "`";

/** SPEC-029 3.2: typing one of these over a selection wraps it. Value = closing symbol. */
export const TYPED_PAIRS: Readonly<Record<string, string>> = {
  "*": "*",
  "`": "`",
  '"': '"',
  "'": "'",
  "(": ")",
  "[": "]",
  "{": "}",
  "<": ">",
};

/** Number of `ch` in a row, going outward from `pos` (dir -1: before it, 1: after it). */
function run(state: EditorState, pos: number, dir: 1 | -1, ch: string): number {
  let n = 0;
  if (dir < 0) while (pos - n > 0 && state.sliceDoc(pos - n - 1, pos - n) === ch) n++;
  else while (pos + n < state.doc.length && state.sliceDoc(pos + n, pos + n + 1) === ch) n++;
  return n;
}

/**
 * Whether `count` marker characters on each side mean "wrapped in `marker`".
 * Bold and italic share `*`: one star is italic, two bold, three both.
 */
function countsAsWrapped(marker: string, count: number): boolean {
  if (marker === BOLD) return count >= 2;
  if (marker === ITALIC) return count % 2 === 1;
  return count >= marker.length;
}

type Side = "out" | "in";
interface Wrapped {
  /** Where the opening marker is: just outside the span, or at its own start. */
  left: Side;
  /** Where the closing marker is: just outside the span, or at its own end. */
  right: Side;
}

/**
 * How the span [from, to) is wrapped in `marker`, or null when it is not. Each marker may
 * sit just outside the span or at its own end. (After wrapping several lines the selection
 * runs from inside the first pair to inside the last, so the sides can differ.)
 */
function wrapKind(state: EditorState, from: number, to: number, marker: string): Wrapped | null {
  const ch = marker[0];
  const leftRun = { out: run(state, from, -1, ch), in: run(state, from, 1, ch) };
  const rightRun = { out: run(state, to, 1, ch), in: run(state, to, -1, ch) };
  const combos: Wrapped[] = [
    { left: "out", right: "out" },
    { left: "in", right: "in" },
    { left: "out", right: "in" },
    { left: "in", right: "out" },
  ];
  for (const combo of combos) {
    const count = Math.min(leftRun[combo.left], rightRun[combo.right]);
    // Markers inside the span must leave room for each other (`**` is not a wrapped text).
    const inside = (combo.left === "in" ? count : 0) + (combo.right === "in" ? count : 0);
    if (inside <= to - from && countsAsWrapped(marker, count)) return combo;
  }
  return null;
}

/** The parts of a selection to wrap: one per line, without surrounding blanks. */
function segments(state: EditorState, from: number, to: number): { from: number; to: number }[] {
  const result: { from: number; to: number }[] = [];
  for (let pos = from; pos <= to; ) {
    const line = state.doc.lineAt(pos);
    const a = Math.max(from, line.from);
    const b = Math.min(to, line.to);
    const text = state.sliceDoc(a, b);
    const trimmed = text.trim();
    if (trimmed) {
      const start = a + text.indexOf(trimmed[0]);
      result.push({ from: start, to: start + trimmed.length });
    }
    pos = line.to + 1;
  }
  return result;
}

function toggleSpans(
  state: EditorState,
  spans: { from: number; to: number }[],
  marker: string,
): ChangeSpec[] {
  const kinds = spans.map((s) => wrapKind(state, s.from, s.to, marker));
  const unwrap = kinds.every((k) => k !== null);
  const len = marker.length;
  const changes: ChangeSpec[] = [];
  spans.forEach((s, i) => {
    const kind = kinds[i];
    if (!unwrap) {
      if (kind === null) changes.push({ from: s.from, insert: marker }, { from: s.to, insert: marker });
    } else if (kind) {
      changes.push(
        kind.left === "out" ? { from: s.from - len, to: s.from } : { from: s.from, to: s.from + len },
        kind.right === "out" ? { from: s.to, to: s.to + len } : { from: s.to - len, to: s.to },
      );
    }
  });
  return changes;
}

function toggleRange(state: EditorState, range: SelectionRange, marker: string) {
  const len = marker.length;
  if (range.empty) {
    const word = state.wordAt(range.head);
    if (!word) {
      // Not on a word: an empty pair to type into, or remove the empty pair again.
      if (wrapKind(state, range.head, range.head, marker)) {
        return {
          changes: { from: range.head - len, to: range.head + len },
          range: EditorSelection.cursor(range.head - len),
        };
      }
      return {
        changes: { from: range.head, insert: marker + marker },
        range: EditorSelection.cursor(range.head + len),
      };
    }
    const changes = state.changes(toggleSpans(state, [{ from: word.from, to: word.to }], marker));
    // The cursor stays beside the same character, inside the markers.
    return { changes, range: EditorSelection.cursor(changes.mapPos(range.head, range.head === word.from ? 1 : -1)) };
  }

  const spans = segments(state, range.from, range.to);
  if (!spans.length) return { range };
  const changes = state.changes(toggleSpans(state, spans, marker));
  // The text between the markers stays selected, so the same key takes them off again.
  const from = changes.mapPos(spans[0].from, 1);
  const to = changes.mapPos(spans[spans.length - 1].to, -1);
  return {
    changes,
    range: range.anchor <= range.head ? EditorSelection.range(from, to) : EditorSelection.range(to, from),
  };
}

/** Wraps every selection (or the word at the cursor) in `marker`, or takes the marker off. */
export function toggleWrap(state: EditorState, marker: string): TransactionSpec {
  return {
    ...state.changeByRange((range) => toggleRange(state, range, marker)),
    scrollIntoView: true,
    userEvent: "input",
  };
}

export const wrapCommand =
  (marker: string): Command =>
  (view) => {
    if (view.state.readOnly) return false;
    view.dispatch(view.state.update(toggleWrap(view.state, marker)));
    return true;
  };

/**
 * SPEC-029 3.2: `open` typed over selections puts them between `open` and its closing
 * symbol. Null when nothing is selected or the symbol is not a wrapping one.
 */
export function wrapTyped(state: EditorState, open: string): TransactionSpec | null {
  const close = TYPED_PAIRS[open];
  if (close === undefined || state.selection.ranges.every((r) => r.empty)) return null;
  return {
    ...state.changeByRange((range) => {
      if (range.empty) {
        return {
          changes: { from: range.head, insert: open },
          range: EditorSelection.cursor(range.head + open.length),
        };
      }
      const shift = open.length;
      return {
        changes: [
          { from: range.from, insert: open },
          { from: range.to, insert: close },
        ],
        range: EditorSelection.range(range.anchor + shift, range.head + shift),
      };
    }),
    scrollIntoView: true,
    userEvent: "input.type",
  };
}

/** Editor extension for `wrapTyped`. Text that is still being composed (한글) is left alone. */
export const typedWrap = EditorView.inputHandler.of((view, _from, _to, text) => {
  if (view.composing || view.state.readOnly) return false;
  const spec = wrapTyped(view.state, text);
  if (!spec) return false;
  view.dispatch(view.state.update(spec));
  return true;
});
