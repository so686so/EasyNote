// SPEC-005 3.2: what the palette commands do to the text. Pure: a state goes in, the change
// comes out; palette.ts dispatches it.
import { EditorSelection, type EditorState, type TransactionSpec } from "@codemirror/state";
import { startLinkFields } from "../editor/linkFields";
import { formatTable } from "../editor/tableFormat";

const EVENT = "input.palette";

const isBlank = (text: string) => text.trim() === "";

/** Size of a table: columns, and rows counting the header row (SPEC-057). */
export interface TableSize {
  columns: number;
  rows: number;
}

export const DEFAULT_TABLE: TableSize = { columns: 3, rows: 3 };
const MAX_COLUMNS = 10;
const MAX_ROWS = 20;
const clamp = (value: number, max: number) => Math.min(max, Math.max(1, value));

/**
 * The size typed behind "table": nothing (the default), `4x3` or `4 3`. Null for anything
 * else. Values out of range become the nearest allowed one.
 */
export function tableSizeOf(args: readonly string[]): TableSize | null {
  if (!args.length) return DEFAULT_TABLE;
  const size = /^(\d{1,4})\s*[x×*\s]\s*(\d{1,4})$/.exec(args.join(" "));
  return size && { columns: clamp(Number(size[1]), MAX_COLUMNS), rows: clamp(Number(size[2]), MAX_ROWS) };
}

/**
 * A block goes on the line of the main cursor when it is empty, otherwise below it, with an
 * empty line between it and text next to it (a table needs that). `cursor` is where the
 * cursor goes, counted from the start of `block`.
 */
function insertBlock(state: EditorState, block: string, cursor: number): TransactionSpec {
  const { doc } = state;
  const line = doc.lineAt(state.selection.main.to);
  const blank = isBlank(line.text);
  const above = blank ? (line.number > 1 ? doc.line(line.number - 1) : null) : line;
  const below = line.number < doc.lines ? doc.line(line.number + 1) : null;

  let before = blank ? "" : "\n";
  if (above && !isBlank(above.text)) before += "\n";
  const after = below && !isBlank(below.text) ? "\n" : "";
  const from = blank ? line.from : line.to;
  return {
    changes: { from, to: line.to, insert: before + block + after },
    selection: EditorSelection.cursor(from + before.length + cursor),
    scrollIntoView: true,
    userEvent: EVENT,
  };
}

export function insertTable(state: EditorState, size: TableSize): TransactionSpec | null {
  if (state.readOnly) return null;
  const row = `|${" |".repeat(size.columns)}`;
  // The header row is one of the rows; the separator line is not counted.
  const layout = formatTable([row, "|-", ...Array.from({ length: size.rows - 1 }, () => row)]);
  return insertBlock(state, layout.lines.join("\n"), layout.cells[0][0].from);
}

/**
 * `[text](url)` at every cursor. Without a selection the cursor goes into the brackets; a
 * selection becomes the text and the cursor goes into the round brackets. Tab then moves
 * between the two (linkFields.ts).
 */
function link(state: EditorState, open: string): TransactionSpec | null {
  if (state.readOnly) return null;
  const selected = state.selection.main.to - state.selection.main.from;
  const change = state.changeByRange((range) => {
    const text = state.sliceDoc(range.from, range.to);
    const inside = range.from + open.length;
    return {
      changes: { from: range.from, to: range.to, insert: `${open}${text}]()` },
      range: EditorSelection.cursor(range.empty ? inside : inside + text.length + 2),
    };
  });
  // The opening square bracket of the main link, in the text as it is after the change.
  const head = change.selection.main.head;
  const bracket = selected ? head - selected - 3 : head - 1;
  return { ...change, effects: startLinkFields(bracket), scrollIntoView: true, userEvent: EVENT };
}

export const insertLink = (state: EditorState) => link(state, "[");
export const insertImage = (state: EditorState) => link(state, "![");

/** Puts `text` in at the main cursor, over the selection when there is one. */
export function insertText(state: EditorState, text: string): TransactionSpec | null {
  if (state.readOnly) return null;
  const main = state.selection.main;
  return {
    changes: { from: main.from, to: main.to, insert: text },
    selection: EditorSelection.cursor(main.from + text.length),
    scrollIntoView: true,
    userEvent: EVENT,
  };
}
