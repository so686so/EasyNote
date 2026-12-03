// SPEC-008: Tab, Shift+Tab and Enter inside a markdown table. Each key lines the columns up
// (tableFormat.ts) and moves to another cell or row in the same transaction.
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import { EditorSelection, EditorState, type Line, type SelectionRange, type TransactionSpec } from "@codemirror/state";
import type { Command } from "@codemirror/view";
import { cellIndexAt, formatTable, hasOuterPipes, isDelimiterRow, splitRow, type TableLayout } from "./tableFormat";

interface Table {
  /** Start of the first line and end of the last line of the table. */
  from: number;
  to: number;
  lines: string[];
  /** The line of the table that the cursor is on. */
  row: number;
}

/** A row without cells: the layout fills it up to the width of the table. */
const EMPTY_ROW = "|";

const treeAt = (state: EditorState, pos: number) => ensureSyntaxTree(state, pos, 100) ?? syntaxTree(state);

/** The only selection when it stays on one line, otherwise null (then the keys act as before). */
function singleRange(state: EditorState): { range: SelectionRange; line: Line } | null {
  if (state.selection.ranges.length !== 1) return null;
  const range = state.selection.main;
  const line = state.doc.lineAt(range.head);
  return range.from >= line.from && range.to <= line.to ? { range, line } : null;
}

/** The table that `line` is part of. Tables inside quotes and lists are left alone (3.5). */
function tableAt(state: EditorState, line: Line): Table | null {
  const indent = line.length - line.text.trimStart().length;
  for (let node: ReturnType<typeof syntaxTree>["topNode"] | null = treeAt(state, line.to).resolveInner(line.from + indent, 1); node; node = node.parent) {
    if (node.name !== "Table") continue;
    if (node.parent?.name !== "Document") return null;
    const first = state.doc.lineAt(node.from);
    let last = state.doc.lineAt(node.to);
    if (last.from === node.to && last.number > first.number) last = state.doc.line(last.number - 1);
    const row = line.number - first.number;
    if (last.number - first.number < 1 || line.number > last.number) return null;
    return { from: first.from, to: last.to, lines: state.sliceDoc(first.from, last.to).split("\n"), row };
  }
  return null;
}

/** Replaces `from`..`to` by `lines` (only the part that differs) and selects `row`/`from`..`to`. */
function replaceLines(
  state: EditorState,
  from: number,
  to: number,
  lines: readonly string[],
  target: { row: number; from: number; to: number },
): TransactionSpec {
  const before = state.sliceDoc(from, to);
  const after = lines.join("\n");
  let offset = from;
  for (let i = 0; i < target.row; i++) offset += lines[i].length + 1;
  const selection = EditorSelection.single(offset + target.from, offset + target.to);
  // An aligned table is not touched: the move leaves no entry in the undo history.
  if (before === after) return { selection, scrollIntoView: true };

  let start = 0;
  const limit = Math.min(before.length, after.length);
  while (start < limit && before.charCodeAt(start) === after.charCodeAt(start)) start++;
  let end = 0;
  while (end < limit - start && before.charCodeAt(before.length - 1 - end) === after.charCodeAt(after.length - 1 - end)) end++;
  return {
    changes: { from: from + start, to: to - end, insert: after.slice(start, after.length - end) },
    selection,
    scrollIntoView: true,
    userEvent: "input",
  };
}

const cellTarget = (layout: TableLayout, row: number, column: number) => ({ row, ...layout.cells[row][column] });

/** SPEC-008 3.1: Tab (`direction` 1) or Shift+Tab (-1); null when the cursor is not in a table. */
export function moveTableCell(state: EditorState, direction: 1 | -1): TransactionSpec | null {
  const at = singleRange(state);
  if (!at) return null;
  const { range, line } = at;
  const column = cellIndexAt(line.text, range.from - line.from);
  // A selection that spans cells indents the line, as it did before.
  if (column !== cellIndexAt(line.text, range.to - line.from)) return null;
  const table = tableAt(state, line);
  if (!table) return null;

  const lines = [...table.lines];
  let layout = formatTable(lines);
  const last = layout.columns - 1;
  let row = table.row;
  let col = Math.min(column, last) + direction;
  // The delimiter row (line 1) holds no text: it is stepped over.
  if (row === 1) {
    row = direction > 0 ? 2 : 0;
    col = direction > 0 ? 0 : last;
  } else if (col > last) {
    row += row === 0 ? 2 : 1;
    col = 0;
  } else if (col < 0) {
    if (row === 0) col = 0;
    else {
      row -= row === 2 ? 2 : 1;
      col = last;
    }
  }
  if (row >= lines.length) {
    lines.push(EMPTY_ROW);
    layout = formatTable(lines);
  }
  return replaceLines(state, table.from, table.to, layout.lines, cellTarget(layout, row, col));
}

/** Blocks in which a line of cells is not the start of a table. */
const NOT_A_TABLE_PLACE = new Set(["FencedCode", "CodeBlock", "Blockquote", "ListItem", "HTMLBlock", "CommentBlock"]);

/** SPEC-008 3.3: Enter at the end of a `| a | b |` line that is no table yet starts one. */
function startTable(state: EditorState, range: SelectionRange, line: Line): TransactionSpec | null {
  if (!range.empty || range.head < line.from + line.text.trimEnd().length) return null;
  if (!hasOuterPipes(line.text) || splitRow(line.text).length < 2) return null;
  if (line.number < state.doc.lines && isDelimiterRow(splitRow(state.doc.line(line.number + 1).text))) return null;

  const indent = line.length - line.text.trimStart().length;
  let paragraph = false;
  for (let node: ReturnType<typeof syntaxTree>["topNode"] | null = treeAt(state, line.to).resolveInner(line.from + indent, 1); node; node = node.parent) {
    if (NOT_A_TABLE_PLACE.has(node.name)) return null;
    // A table header must be the first line of its paragraph.
    if (node.name === "Paragraph") paragraph = node.from >= line.from;
  }
  if (!paragraph) return null;

  const layout = formatTable([line.text, EMPTY_ROW.padEnd(2, "-"), EMPTY_ROW]);
  return replaceLines(state, line.from, line.to, layout.lines, cellTarget(layout, 2, 0));
}

/** SPEC-008 3.3: Enter; null when the ordinary Enter applies. */
export function tableEnter(state: EditorState): TransactionSpec | null {
  const at = singleRange(state);
  if (!at) return null;
  const table = tableAt(state, at.line);
  if (!table) return startTable(state, at.range, at.line);

  const lines = [...table.lines];
  const { row } = table;
  // An empty last row ends the table: the row goes and the cursor is on an empty line.
  if (row >= 2 && row === lines.length - 1 && splitRow(lines[row]).every((cell) => !cell)) {
    lines.pop();
    const layout = formatTable(lines);
    return replaceLines(state, table.from, table.to, [...layout.lines, ""], { row: lines.length, from: 0, to: 0 });
  }
  // A new row below; below the delimiter row when the cursor is in the header.
  const added = Math.max(row, 1) + 1;
  lines.splice(added, 0, EMPTY_ROW);
  const layout = formatTable(lines);
  return replaceLines(state, table.from, table.to, layout.lines, cellTarget(layout, added, 0));
}

/** Where the cursor is in its table (SPEC-008 3.7). */
export interface TablePlace {
  /** Line of the table, from 0: the header is 0 and the delimiter row 1. */
  row: number;
  rows: number;
  column: number;
  columns: number;
  /** The cursor is in the last row and that row has no text: Enter ends the table. */
  emptyLastRow: boolean;
}

/**
 * The place of a single cursor in a table; "start" at the end of a line that Enter would turn
 * into a table; null anywhere else (also with a selection or several cursors).
 */
export function tablePlaceAt(state: EditorState): TablePlace | "start" | null {
  const at = singleRange(state);
  if (!at || !at.range.empty) return null;
  const { range, line } = at;
  // Most lines hold no cell at all: they are answered without looking at the syntax tree.
  if (!line.text.includes("|")) return null;
  const table = tableAt(state, line);
  if (!table) return startTable(state, range, line) ? "start" : null;

  const cells = table.lines.map(splitRow);
  const columns = Math.max(1, ...cells.map((row, i) => (i === 1 ? 0 : row.length)));
  const { row } = table;
  const rows = table.lines.length;
  return {
    row,
    rows,
    column: Math.max(0, Math.min(cellIndexAt(line.text, range.head - line.from), columns - 1)),
    columns,
    emptyLastRow: row >= 2 && row === rows - 1 && cells[row].every((cell) => !cell),
  };
}

/**
 * SPEC-008 3.8: typing that gives the header more cells than the delimiter row has (a `|`,
 * or text behind the last one) also gives the delimiter row the missing columns. Without it
 * the two rows would no longer fit and the lines would stop being a table.
 *
 * It rides along in the same transaction, so the typing itself (한글 being composed
 * included) is handled as always and one undo takes both back.
 */
export const headerColumn = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !tr.isUserEvent("input")) return tr;
  const before = tr.startState;
  const at = singleRange(before);
  if (!at || !at.line.text.includes("|") || at.line.number >= before.doc.lines) return tr;
  const { line } = at;
  // Only typing inside the header line itself.
  let inside = true;
  tr.changes.iterChanges((from, to, _a, _b, inserted) => {
    if (from < line.from || to > line.to || inserted.lines > 1) inside = false;
  });
  if (!inside) return tr;
  const table = tableAt(before, line);
  if (!table || table.row !== 0) return tr;

  const header = tr.newDoc.lineAt(tr.changes.mapPos(line.from, -1));
  const missing = splitRow(header.text).length - splitRow(table.lines[1]).length;
  if (missing <= 0) return tr;
  const rule = tr.newDoc.line(header.number + 1);
  const insert = (hasOuterPipes(rule.text) ? " --- |" : " | ---").repeat(missing);
  return [tr, { changes: { from: rule.from + rule.text.trimEnd().length, insert }, sequential: true }];
});

const command =
  (change: (state: EditorState) => TransactionSpec | null): Command =>
  (view) => {
    if (view.state.readOnly) return false;
    const spec = change(view.state);
    if (!spec) return false;
    view.dispatch(view.state.update(spec));
    return true;
  };

export const nextTableCell = command((state) => moveTableCell(state, 1));
export const previousTableCell = command((state) => moveTableCell(state, -1));
export const tableEnterCommand = command(tableEnter);
