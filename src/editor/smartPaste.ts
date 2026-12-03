// SPEC-027: a pasted spreadsheet table becomes a markdown table, and a URL pasted over
// selected text becomes a link. The ordinary paste goes in first and is then replaced in a
// second step of the undo history: one Ctrl+Z gives the text as it was pasted.
import { isolateHistory } from "@codemirror/commands";
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import { EditorSelection, type EditorState, type Extension, type Transaction, type TransactionSpec } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { formatTable } from "./tableFormat";

const BACKSLASH = String.fromCharCode(92);
/** SPEC-027 3.5: larger tables are pasted as they are. */
const MAX_ROWS = 5000;

/** The rows of tab-separated text. A cell in double quotes can hold tabs and line breaks. */
function parseTsv(text: string): string[][] {
  const rows: string[][] = [[]];
  let pos = 0;
  for (;;) {
    let cell: string | undefined;
    if (text[pos] === '"') {
      // Quoted the way spreadsheets do it: a quote inside is doubled.
      let end = pos + 1;
      let value = "";
      for (; end < text.length; end++) {
        if (text[end] !== '"') value += text[end];
        else if (text[end + 1] === '"') value += text[end++];
        else break;
      }
      const after = text[end + 1];
      if (end < text.length && (after === undefined || after === "\t" || after === "\n")) {
        cell = value;
        pos = end + 1;
      }
    }
    if (cell === undefined) {
      let end = pos;
      while (end < text.length && text[end] !== "\t" && text[end] !== "\n") end++;
      cell = text.slice(pos, end);
      pos = end;
    }
    rows[rows.length - 1].push(cell);
    if (pos >= text.length) return rows;
    if (text[pos] === "\n") rows.push([]);
    pos++;
    if (pos >= text.length) {
      // The text ended with a separator: one more, empty, cell.
      rows[rows.length - 1].push("");
      return rows;
    }
  }
}

/** A cell as table text: on one line, trimmed, its pipes escaped. */
function tableCell(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  let cell = "";
  for (let i = 0; i < flat.length; i++) {
    if (flat[i] === BACKSLASH && i + 1 < flat.length) cell += flat[i] + flat[++i];
    else cell += flat[i] === "|" ? `${BACKSLASH}|` : flat[i];
  }
  return cell;
}

/**
 * SPEC-027 3.1: the lines of the markdown table for tab-separated `text`, or null when the
 * text is not a table: fewer than two rows, or a row without a tab.
 */
export function tableFromTsv(text: string): string[] | null {
  if (!text.includes("\t")) return null;
  const rows = parseTsv(text);
  while (rows.length && rows[rows.length - 1].every((cell) => !cell.trim())) rows.pop();
  if (rows.length < 2 || rows.length > MAX_ROWS || rows.some((row) => row.length < 2)) return null;
  const columns = Math.max(...rows.map((row) => row.length));
  const lines = rows.map((row) => `| ${row.map(tableCell).join(" | ")} |`);
  lines.splice(1, 0, `|${"---|".repeat(columns)}`);
  return formatTable(lines).lines;
}

/** SPEC-027 3.2: true when `text` is one http(s) address and nothing else. */
export function isSingleUrl(text: string): boolean {
  return /^https?:\/\/\S+$/.test(text.trim());
}

/** The markdown link that shows `selected` and leads to `url`. */
export function linkFor(selected: string, url: string): string {
  return `[${selected.replace(/[[\]]/g, (bracket) => BACKSLASH + bracket)}](${url.trim()})`;
}

/** True when `pos` is inside a block or inline construct with one of the given names. */
function inside(state: EditorState, pos: number, names: ReadonlySet<string>): boolean {
  const tree = ensureSyntaxTree(state, pos, 100) ?? syntaxTree(state);
  for (const side of [-1, 1] as const) {
    for (let node: ReturnType<typeof tree.resolveInner> | null = tree.resolveInner(pos, side); node; node = node.parent) {
      if (names.has(node.name)) return true;
    }
  }
  return false;
}

const NO_TABLE_INSIDE = new Set(["FencedCode", "CodeBlock", "Table"]);
const NO_LINK_INSIDE = new Set(["FencedCode", "CodeBlock", "InlineCode", "Link", "Image", "URL", "Autolink"]);

export type SmartPaste = { kind: "table" | "link"; spec: TransactionSpec };

/** SPEC-027 3.1: replaces a pasted table by a markdown table on lines of its own. */
function tableStep(paste: Transaction): TransactionSpec | null {
  const before = paste.startState;
  if (before.selection.ranges.length !== 1) return null;
  let place: { at: number; from: number; to: number; text: string } | null = null;
  let changes = 0;
  paste.changes.iterChanges((fromA, _toA, fromB, toB, inserted) => {
    changes++;
    place = { at: fromA, from: fromB, to: toB, text: inserted.toString() };
  });
  if (changes !== 1 || !place) return null;
  const { at, from, to, text } = place as { at: number; from: number; to: number; text: string };
  const table = tableFromTsv(text);
  if (!table || inside(before, at, NO_TABLE_INSIDE)) return null;

  const { doc } = paste.state;
  const first = doc.lineAt(from);
  const last = doc.lineAt(to);
  // A table needs an empty line above it, and it starts on a line of its own.
  let lead = "";
  if (doc.sliceString(first.from, from).trim()) lead = "\n\n";
  else if (first.number > 1 && doc.line(first.number - 1).text.trim()) lead = "\n";
  // The cursor goes to the line below the table, which is empty.
  const rest = doc.sliceString(to, last.to).trim() !== "";
  const emptyBelow = last.number < doc.lines && !doc.line(last.number + 1).text.trim();
  const tail = rest ? "\n\n" : emptyBelow ? "" : "\n";
  const body = lead + table.join("\n");
  return {
    changes: { from, to, insert: body + tail },
    selection: EditorSelection.cursor(from + body.length + 1),
  };
}

/** SPEC-027 3.2: turns a URL pasted over selected text into a link around that text. */
function linkStep(paste: Transaction): TransactionSpec | null {
  const before = paste.startState;
  const changes: { from: number; to: number; insert: string }[] = [];
  paste.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    const url = inserted.toString();
    const selected = before.sliceDoc(fromA, toA);
    if (!isSingleUrl(url) || !selected.trim() || selected.includes("\n") || isSingleUrl(selected)) return;
    if (!before.selection.ranges.some((range) => range.from === fromA && range.to === toA)) return;
    if (inside(before, fromA, NO_LINK_INSIDE) || inside(before, toA, NO_LINK_INSIDE)) return;
    changes.push({ from: fromB, to: toB, insert: linkFor(selected, url) });
  });
  if (!changes.length) return null;
  const set = paste.state.changes(changes);
  return { changes: set, selection: paste.state.selection.map(set, 1) };
}

/** What follows the paste transaction `paste`, or null when it stays as it is. */
export function smartPasteStep(paste: Transaction): SmartPaste | null {
  if (!paste.docChanged || !paste.isUserEvent("input.paste")) return null;
  const table = tableStep(paste);
  const spec = table ?? linkStep(paste);
  if (!spec) return null;
  return {
    kind: table ? "table" : "link",
    // A step of its own in the undo history; the name must not start with "input.paste".
    spec: { ...spec, annotations: isolateHistory.of("before"), userEvent: "input.convert", scrollIntoView: true },
  };
}

/** `onTable` is called after a pasted table was converted (SPEC-027 3.1: a toast). */
export function smartPaste(onTable: () => void): Extension {
  return EditorView.updateListener.of((update) => {
    for (const tr of update.transactions) {
      const step = smartPasteStep(tr);
      // Only when nothing came after the paste in the same update.
      if (!step || tr.state !== update.state) continue;
      // Dispatched after this update is over: the listeners that come after this one
      // (status bar, session) must see the paste first and the conversion second.
      const { view } = update;
      queueMicrotask(() => {
        if (view.state !== tr.state) return;
        view.dispatch(step.spec);
        if (step.kind === "table") onTable();
      });
      return;
    }
  });
}
