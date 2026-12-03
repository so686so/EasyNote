// SPEC-008: the text side of markdown tables: splitting a row into cells, measuring a cell
// in screen columns and laying a table out so that its columns line up.
// Pure functions: SPEC-027 (pasting a table) uses formatTable as well.

const BACKSLASH = 92;
const PIPE = 124;

type Ranges = readonly (readonly [number, number])[];

/** Characters drawn two columns wide (East Asian Wide and Fullwidth, emoji). */
const WIDE: Ranges = [
  [0x1100, 0x115f],
  [0x2e80, 0x303e],
  [0x3041, 0x33ff],
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xa000, 0xa4cf],
  [0xa960, 0xa97f],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe30, 0xfe4f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x1f300, 0x1f64f],
  [0x1f680, 0x1f6ff],
  [0x1f900, 0x1f9ff],
  [0x20000, 0x3fffd],
];
/** Characters that take no column of their own (combining marks, joiners, selectors). */
const ZERO: Ranges = [
  [0x300, 0x36f],
  [0x1160, 0x11ff],
  [0x200b, 0x200f],
  [0xfe00, 0xfe0f],
];

const within = (code: number, ranges: Ranges) => ranges.some(([from, to]) => code >= from && code <= to);

/** SPEC-008 3.2: the width of `text` in screen columns of a fixed-width font. */
export function displayWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (code < 0x300) width++;
    else if (!within(code, ZERO)) width += within(code, WIDE) ? 2 : 1;
  }
  return width;
}

/** Where the pipes that separate cells are. An escaped pipe is part of a cell. */
function pipesOf(text: string): number[] {
  const found: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === BACKSLASH) i++;
    else if (code === PIPE) found.push(i);
  }
  return found;
}

/** The cells of one table line, trimmed. The pipes at both ends are optional. */
export function splitRow(line: string): string[] {
  const text = line.trim();
  const pipes = pipesOf(text);
  const cells: string[] = [];
  let start = 0;
  for (const pipe of pipes) {
    cells.push(text.slice(start, pipe));
    start = pipe + 1;
  }
  cells.push(text.slice(start));
  if (pipes[0] === 0) cells.shift();
  if (cells.length && pipes[pipes.length - 1] === text.length - 1) cells.pop();
  return cells.map((cell) => cell.trim());
}

/** True when the line both starts and ends with a pipe that separates cells. */
export function hasOuterPipes(line: string): boolean {
  const text = line.trim();
  const pipes = pipesOf(text);
  return pipes.length >= 2 && pipes[0] === 0 && pipes[pipes.length - 1] === text.length - 1;
}

/** The index of the cell that the character offset `offset` of `line` is in. */
export function cellIndexAt(line: string, offset: number): number {
  const pipes = pipesOf(line);
  const indent = line.length - line.trimStart().length;
  const before = pipes.filter((pipe) => pipe < offset).length;
  return Math.max(0, before - (pipes[0] === indent ? 1 : 0));
}

const DELIMITER_CELL = /^:?-+:?$/;

/** True for the cells of a delimiter row (`---`, `:---`, `:---:`, `---:`). */
export function isDelimiterRow(cells: readonly string[]): boolean {
  return cells.length > 0 && cells.every((cell) => DELIMITER_CELL.test(cell));
}

export interface TableLayout {
  /** The lines of the table with their columns lined up. */
  lines: string[];
  /** For every line the place of each cell's text, counted from the start of the line. */
  cells: { from: number; to: number }[][];
  columns: number;
}

/**
 * SPEC-008 3.2: lays out a table. `lines[0]` is the header and `lines[1]` the delimiter row.
 * Rows that are short get empty cells; a row with more cells than the header widens the table.
 */
export function formatTable(lines: readonly string[]): TableLayout {
  const indent = /^[ \t]*/.exec(lines[0] ?? "")![0];
  const rows = lines.map(splitRow);
  const columns = Math.max(1, ...rows.map((row, i) => (i === 1 ? 0 : row.length)));

  const widths: number[] = [];
  const left: boolean[] = [];
  const right: boolean[] = [];
  for (let c = 0; c < columns; c++) {
    const mark = rows[1]?.[c] ?? "";
    left.push(mark.startsWith(":"));
    right.push(mark.length > 1 && mark.endsWith(":"));
    widths.push(Math.max(3, ...rows.map((row, i) => (i === 1 ? 0 : displayWidth(row[c] ?? "")))));
  }

  const layout: TableLayout = { lines: [], cells: [], columns };
  rows.forEach((row, r) => {
    let line = `${indent}|`;
    const places: { from: number; to: number }[] = [];
    for (let c = 0; c < columns; c++) {
      const start = line.length + 1;
      if (r === 1) {
        const dashes = widths[c] - Number(left[c]) - Number(right[c]);
        line += ` ${left[c] ? ":" : ""}${"-".repeat(dashes)}${right[c] ? ":" : ""} |`;
        places.push({ from: start, to: start + widths[c] });
        continue;
      }
      const text = row[c] ?? "";
      const gap = widths[c] - displayWidth(text);
      // Centre with both colons, right with the right one alone, otherwise left.
      const before = !right[c] ? 0 : left[c] ? Math.floor(gap / 2) : gap;
      line += ` ${" ".repeat(before)}${text}${" ".repeat(gap - before)} |`;
      places.push(text ? { from: start + before, to: start + before + text.length } : { from: start, to: start });
    }
    layout.lines.push(line);
    layout.cells.push(places);
  });
  return layout;
}
