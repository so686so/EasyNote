// SPEC-037 3.2: which parts of a line each rule colours. Line rules (separator, title,
// checkbox, two- and one-letter prefixes) take one per line, by rank; the character rules
// (wrapping, hex values, numbers) paint over them. Blocks and tables come from the markdown
// syntax tree. Pure functions: the view plugin turns the result into marks.
import { syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import { codeLanguage } from "../codeLanguages";
import { type CustomRules, GROUP_SYMBOLS, type GroupId } from "./rules";

/** A coloured stretch: `cls` is `cs-<item>`, `cs-<item>-in`, or `hex:<colour>` for a hex value. */
export interface Paint {
  from: number;
  to: number;
  cls: string;
}

/** 3.2: lines longer than this get no wrapping and number colours. */
export const LONG_LINE = 2000;

const SEPARATORS: Record<string, string> = {
  "=": "sep-eq", "-": "sep-dash", "*": "sep-star", "~": "sep-tilde", "#": "sep-hash", ".": "sep-dot", "·": "sep-mid",
};

const P1: Record<string, string> = {
  "#": "p1-hash", "@": "p1-at", "!": "p1-bang", "~": "p1-tilde", "&": "p1-amp", "$": "p1-dollar", "+": "p1-plus",
  "=": "p1-eq", ">": "p1-gt", "?": "p1-q", ":": "p1-colon", "-": "p1-dash", "*": "p1-star",
};

/** Two-letter prefixes other than the number group, symbol to item. */
const P2 = new Map<string, string>();
for (const group of ["arrow", "angle", "misc"] as GroupId[]) {
  GROUP_SYMBOLS[group].forEach((symbol, index) => P2.set(symbol, `p2-${group}-${index + 1}`));
}

const BOXES: Record<string, string> = { " ": "cb-empty", o: "cb-o", x: "cb-x", "-": "cb-dash", "?": "cb-q" };

const OPENERS: Record<string, string> = { "[": "w-square", "<": "w-angle", "{": "w-curly", "(": "w-round" };
const CLOSERS: Record<string, string> = { "]": "w-square", ">": "w-angle", "}": "w-curly", ")": "w-round" };
const QUOTES: Record<string, string> = { '"': "w-dq", "'": "w-sq", "`": "w-bt" };

const CHECKBOX = /^(?:[-*] )?\[([ ox?-])\](?=[ \t]|$)/;
const NUMBERED = /^(?:(\d+)|([A-Z])|([a-z]))([.)])(?=[ \t]|$)/;
// SPEC-004 3.3: the same hex values the colour swatches find.
const HEX = /(?<![0-9A-Za-z])#[0-9A-Fa-f]{6}(?![0-9A-Za-z])/g;
// Not part of a word: `v2` and `abc123` are not numbers (3.2). Hangul next to it is fine (`42와`).
const NUMBER = /(?<![A-Za-z0-9_.])\d+(?:\.\d+)?(?![A-Za-z0-9_])/g;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

const spaceAfter = (text: string, at: number) => at >= text.length || text[at] === " " || text[at] === "\t";
const isWordChar = (ch: string | undefined) => ch !== undefined && LETTER_OR_DIGIT.test(ch);

/** The separator item of a line (3.2 rank 3), or null. */
export function separatorOf(text: string, rules: CustomRules): string | null {
  const body = text.trim();
  if (body.length < rules.minRule) return null;
  const id = SEPARATORS[body[0]];
  if (!id || !rules.on(id)) return null;
  for (let i = 1; i < body.length; i++) if (body[i] !== body[0]) return null;
  return id;
}

/** The prefix at the head of a line (checkbox, then two letters, then one), from `at`. */
function prefixOf(text: string, at: number, rules: CustomRules): { id: string; from: number; to: number } | null {
  const rest = text.slice(at, at + 24);
  const box = CHECKBOX.exec(rest);
  if (box) {
    const id = BOXES[box[1]];
    if (rules.on(id)) return { id, from: at + box[0].length - 3, to: at + box[0].length };
  }
  const numbered = NUMBERED.exec(rest);
  if (numbered) {
    const dot = numbered[4] === ".";
    const kind = numbered[1] ? 1 : numbered[2] ? 2 : 3;
    const id = `p2-number-${kind + (dot ? 0 : 3)}`;
    if (rules.on(id)) return { id, from: at, to: at + numbered[0].length };
  }
  const two = P2.get(rest.slice(0, 2));
  if (two && spaceAfter(text, at + 2) && rules.on(two)) return { id: two, from: at, to: at + 2 };
  const one = P1[rest[0]];
  if (one && spaceAfter(text, at + 1) && rules.on(one)) return { id: one, from: at, to: at + 1 };
  return null;
}

/**
 * Paints one line. `hard` places (symbols) keep their colour; soft ones (a line colour) take
 * wrapping and hex colours over them; numbers go only where nothing is painted yet.
 */
class LinePaint {
  readonly cls: (string | undefined)[];
  readonly hard: Uint8Array;
  lineColored = false;
  scanFrom = 0;

  constructor(readonly text: string, readonly rules: CustomRules) {
    this.cls = new Array(text.length);
    this.hard = new Uint8Array(text.length);
  }

  fill(from: number, to: number, cls: string, hard = false) {
    for (let i = from; i < to; i++) {
      if (this.hard[i]) continue;
      this.cls[i] = cls;
      if (hard) this.hard[i] = 1;
    }
  }

  /** 3.2 rank 7: pairs on this line, inside pairs painted last so they win. */
  wrapping() {
    const { text, hard, rules } = this;
    const stacks: Record<string, number[]> = {};
    const open: Record<string, number | undefined> = {};
    const pairs: [number, number, string][] = [];
    for (let i = this.scanFrom; i < text.length; i++) {
      if (hard[i]) continue;
      const ch = text[i];
      const opener = OPENERS[ch];
      if (opener) {
        if (rules.on(opener)) (stacks[opener] ??= []).push(i);
        continue;
      }
      const closer = CLOSERS[ch];
      if (closer) {
        const start = stacks[closer]?.pop();
        if (start !== undefined) pairs.push([start, i, closer]);
        continue;
      }
      const quote = QUOTES[ch];
      if (!quote || !rules.on(quote)) continue;
      const start = open[quote];
      // `it's` and `5'10"`: a quote next to a letter or digit on its outer side is no pair.
      if (start !== undefined) {
        if (!isWordChar(text[i + 1])) {
          pairs.push([start, i, quote]);
          open[quote] = undefined;
        }
      } else if (!isWordChar(text[i - 1])) {
        open[quote] = i;
      }
    }
    pairs.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
    for (const [start, end, id] of pairs) {
      this.fill(start + 1, end, `cs-${id}-in`);
      this.fill(start, start + 1, `cs-${id}`);
      this.fill(end, end + 1, `cs-${id}`);
    }
  }

  hexValues() {
    if (!this.rules.on("hex")) return;
    for (const match of this.text.slice(this.scanFrom).matchAll(HEX)) {
      const from = this.scanFrom + match.index!;
      this.fill(from, from + 7, `hex:${match[0]}`);
    }
  }

  numbers() {
    if (this.lineColored || !this.rules.on("num")) return;
    for (const match of this.text.slice(this.scanFrom).matchAll(NUMBER)) {
      const from = this.scanFrom + match.index!;
      const to = from + match[0].length;
      let free = true;
      for (let i = from; i < to && free; i++) if (this.cls[i] !== undefined) free = false;
      if (free) this.fill(from, to, "cs-num");
    }
  }

  characterRules() {
    this.wrapping();
    this.hexValues();
    this.numbers();
  }

  runs(offset = 0): Paint[] {
    const out: Paint[] = [];
    const { cls } = this;
    for (let i = 0; i < cls.length; ) {
      const value = cls[i];
      let j = i + 1;
      while (j < cls.length && cls[j] === value) j++;
      if (value !== undefined) out.push({ from: offset + i, to: offset + j, cls: value });
      i = j;
    }
    return out;
  }
}

/**
 * A line over LONG_LINE: only the line rules and hex values, built without a per-letter
 * table so that one huge line does not slow typing (3.2).
 */
function longLine(text: string, rules: CustomRules, head: Paint[], restFrom: number, restCls: string | null): Paint[] {
  const out = [...head];
  let at = restFrom;
  const plain = (to: number) => {
    if (restCls && to > at) out.push({ from: at, to, cls: restCls });
  };
  if (rules.on("hex")) {
    for (const match of text.slice(restFrom).matchAll(HEX)) {
      const from = restFrom + match.index!;
      plain(from);
      out.push({ from, to: from + 7, cls: `hex:${match[0]}` });
      at = from + 7;
    }
  }
  plain(text.length);
  return out;
}

/** 3.2 ranks 3 to 9 for a line outside blocks and tables; offsets within the line. */
export function classifyLine(text: string, rules: CustomRules): Paint[] {
  const indent = text.length - text.trimStart().length;
  const sep = separatorOf(text, rules);
  if (sep) return [{ from: indent, to: text.trimEnd().length, cls: `cs-${sep}` }];

  let head: Paint[] = [];
  let restFrom = 0;
  let restCls: string | null = null;
  const prefix = prefixOf(text, indent, rules);
  if (prefix) {
    head = [{ from: prefix.from, to: prefix.to, cls: `cs-${prefix.id}` }];
    restFrom = prefix.to;
    if (rules.line(prefix.id)) restCls = `cs-${prefix.id}`;
  }

  if (text.length > LONG_LINE) return longLine(text, rules, head, restFrom, restCls);
  const line = new LinePaint(text, rules);
  for (const paint of head) line.fill(paint.from, paint.to, paint.cls, true);
  if (restCls) {
    line.fill(restFrom, text.trimEnd().length, restCls);
    line.lineColored = true;
  }
  line.scanFrom = restFrom;
  line.characterRules();
  return line.runs();
}

const BLOCK_SEPARATOR = /^\s*-{3,}\s*$/;

/** 3.2 rank 2: a table line. `|` and the delimiter row are symbols; the header text has its colour. */
function tableLine(text: string, rules: CustomRules, row: number): Paint[] {
  const line = new LinePaint(text, rules);
  const mark = rules.on("tbl-mark") ? "cs-tbl-mark" : null;
  if (row === 1) {
    if (mark) line.fill(text.length - text.trimStart().length, text.trimEnd().length, mark, true);
    return line.runs();
  }
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "|" || text[i - 1] === "\\") continue;
    if (mark) line.fill(i, i + 1, mark, true);
    else line.hard[i] = 1;
  }
  if (row === 0 && rules.on("tbl-head")) {
    for (let i = 0; i < text.length; i++) if (!line.hard[i] && text[i] !== " " && text[i] !== "\t") line.fill(i, i + 1, "cs-tbl-head");
    line.lineColored = true;
  }
  if (text.length <= LONG_LINE) line.characterRules();
  else line.hexValues();
  return line.runs();
}

/** A block by line numbers. `tree`: the markdown tree knows it (so a language block is coloured by its grammar). */
interface Block {
  kind: "block";
  first: number;
  last: number;
  closes: boolean;
  info: string;
  tree: boolean;
}
interface Table {
  kind: "table";
  first: number;
  last: number;
}
type Region = Block | Table;

const FENCE_LINE = /^\s*(`{3,}|~{3,})(.*)$/;

// A table's delimiter row (GFM): cells of dashes with optional colons, at least one `|`.
const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/**
 * Blocks and tables between lines `from` and `limit`, opened at or before `to`. Used inside a
 * markdown block that a separator line opened (3.2: a separator ends with its own line, so
 * `~~~~~~~~` opens no block), where the tree sees only code. A block is found by its fences; a
 * table by a row with `|` followed by a delimiter row, running to a blank line or a line
 * without `|`.
 */
function scanRegions(state: EditorState, from: number, to: number, limit: number, rules: CustomRules): Region[] {
  const doc = state.doc;
  const out: Region[] = [];
  for (let n = from; n <= Math.min(to, limit); n++) {
    const text = doc.line(n).text;
    if (n < limit && text.includes("|")) {
      const next = doc.line(n + 1).text;
      if (next.includes("|") && TABLE_DELIMITER.test(next)) {
        let last = n + 1;
        while (last < limit && doc.line(last + 1).text.includes("|") && doc.line(last + 1).text.trim()) last++;
        out.push({ kind: "table", first: n, last });
        n = last;
        continue;
      }
    }
    const open = FENCE_LINE.exec(text);
    if (!open || separatorOf(text, rules) || (open[1][0] === "`" && open[2].includes("`"))) continue;
    let close = 0;
    for (let m = n + 1; m <= limit && !close; m++) {
      const fence = FENCE_LINE.exec(doc.line(m).text);
      if (fence && fence[1][0] === open[1][0] && fence[1].length >= open[1].length && !fence[2].trim()) close = m;
    }
    out.push({ kind: "block", first: n, last: close || limit, closes: close > 0, info: open[2].trim(), tree: false });
    n = close || limit;
  }
  return out;
}

/** The paints of the lines in `from`..`to` of a document, positions in the document. */
export function paintRange(state: EditorState, from: number, to: number, rules: CustomRules): Paint[] {
  const doc = state.doc;
  const toLine = doc.lineAt(to).number;
  const regions: Region[] = [];
  syntaxTree(state).iterate({
    from,
    to,
    enter(node) {
      if (node.name === "Paragraph") return false;
      if (node.name !== "FencedCode" && node.name !== "Table") return;
      const first = doc.lineAt(node.from);
      const last = doc.lineAt(node.to);
      if (node.name === "Table") {
        regions.push({ kind: "table", first: first.number, last: last.number });
      } else if (separatorOf(first.text, rules)) {
        // A run of ~ is a separator line, not a fence: what the tree took for its code is text.
        regions.push(...scanRegions(state, first.number + 1, toLine, last.number, rules));
      } else {
        const fence = FENCE_LINE.exec(first.text);
        const closes = last.number > first.number && FENCE_LINE.test(last.text) && !FENCE_LINE.exec(last.text)![2].trim();
        regions.push({ kind: "block", first: first.number, last: last.number, closes, info: fence ? fence[2].trim() : "", tree: true });
      }
      return false;
    },
  });

  const out: Paint[] = [];
  const add = (paints: Paint[], offset: number) => {
    for (const paint of paints) out.push({ from: paint.from + offset, to: paint.to + offset, cls: paint.cls });
  };
  let regionAt = 0;
  // A block's first `---` line, found once per block.
  const blockSeparators = new Map<number, number>();
  for (let n = doc.lineAt(from).number; n <= toLine; n++) {
    const line = doc.line(n);
    while (regionAt < regions.length && regions[regionAt].last < n) regionAt++;
    const region = regionAt < regions.length && regions[regionAt].first <= n ? regions[regionAt] : null;
    if (!region) add(classifyLine(line.text, rules), line.from);
    else if (region.kind === "table") add(tableLine(line.text, rules, n - region.first), line.from);
    else add(blockLine(state, region, n, rules, blockSeparators), line.from);
  }
  return out;
}

/** 3.2 rank 1: fences, then title / inner separator / body, or nothing for a known language. */
function blockLine(state: EditorState, block: Block, lineNumber: number, rules: CustomRules, separators: Map<number, number>): Paint[] {
  const doc = state.doc;
  const text = doc.line(lineNumber).text;
  const whole = (id: string): Paint[] => {
    const start = text.length - text.trimStart().length;
    const end = text.trimEnd().length;
    return rules.on(id) && end > start ? [{ from: start, to: end, cls: `cs-${id}` }] : [];
  };
  if (lineNumber === block.first || (block.closes && lineNumber === block.last)) return whole("blk-fence");
  // SPEC-034: a block that names a language it knows takes the language colours.
  if (block.tree && codeLanguage(block.info)) return [];
  let separator = separators.get(block.first);
  if (separator === undefined) {
    separator = 0;
    const end = block.closes ? block.last - 1 : block.last;
    for (let n = block.first + 1; n <= end; n++) {
      if (BLOCK_SEPARATOR.test(doc.line(n).text)) {
        separator = n;
        break;
      }
    }
    separators.set(block.first, separator);
  }
  if (!separator || lineNumber > separator) return whole("blk-body");
  return whole(lineNumber === separator ? "blk-sep" : "blk-title");
}
