// SPEC-032: searching all tabs, without any UI. Plain text, like the find box (SPEC-015).
import { SearchCursor } from "@codemirror/search";
import type { Text } from "@codemirror/state";

/** Rows drawn in the list, over all tabs (SPEC-032 3.3). */
export const ROW_LIMIT = 500;
/** The summary shows `9,999+` above this. */
export const COUNT_LIMIT = 9999;
/** Longest text kept for one row; the sidebar cuts what does not fit. */
const ROW_CHARS = 200;
/** A match further into the line than this is brought forward (`…` in front). */
const LEAD_MAX = 16;
const LEAD_KEPT = 10;

export interface SearchTab {
  /** Fixed tab id. */
  id: number;
  doc: Text;
}

/** One line with at least one match. */
export interface LineHit {
  /** 1-based line number. */
  line: number;
  /** The first match of the line, as document positions. */
  from: number;
  to: number;
  /** The text to show, and the matches inside it. */
  text: string;
  marks: [number, number][];
}

export interface TabHits {
  id: number;
  /** Matches in this tab (not lines). */
  count: number;
  lines: LineHit[];
}

export interface SearchResult {
  /** Tabs with matches, in the order they were given. */
  tabs: TabHits[];
  total: number;
  /** Lines were left out of `tabs` because of the row limit. */
  more: boolean;
}

const lower = (s: string) => s.toLowerCase();
const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff;

/**
 * SPEC-032 3.3: the text of a row. Leading blanks are dropped, a match far into the line is
 * brought forward, and a very long line is cut. `marks` are offsets into the line.
 */
export function excerpt(line: string, marks: readonly [number, number][]): { text: string; marks: [number, number][] } {
  let start = line.length - line.trimStart().length;
  let lead = "";
  const first = marks[0]?.[0] ?? start;
  if (first - start > LEAD_MAX) {
    start = first - LEAD_KEPT;
    // Never between the two halves of one character.
    if (isLowSurrogate(line.charCodeAt(start))) start--;
    lead = "…";
  }
  let end = Math.min(line.length, start + ROW_CHARS);
  if (end < line.length && isLowSurrogate(line.charCodeAt(end))) end--;
  const tail = end < line.length ? "…" : "";
  const shift = lead.length - start;
  const shown: [number, number][] = [];
  for (const [from, to] of marks) {
    if (from >= end) break;
    shown.push([Math.max(from, start) + shift, Math.min(to, end) + shift]);
  }
  return { text: lead + line.slice(start, end) + tail, marks: shown };
}

/** Every match in every tab. Lines are kept up to `rowLimit` in all; counts are complete. */
export function searchTabs(
  tabs: readonly SearchTab[],
  query: string,
  caseSensitive: boolean,
  rowLimit = ROW_LIMIT,
): SearchResult {
  const result: SearchResult = { tabs: [], total: 0, more: false };
  if (!query) return result;
  let rows = 0;
  for (const { id, doc } of tabs) {
    const hits: TabHits = { id, count: 0, lines: [] };
    const cursor = new SearchCursor(doc, query, 0, doc.length, caseSensitive ? undefined : lower);
    let lineEnd = -1;
    let open: { hit: LineHit; lineFrom: number; text: string; marks: [number, number][] } | null = null;
    const closeLine = () => {
      if (!open) return;
      Object.assign(open.hit, excerpt(open.text, open.marks));
      open = null;
    };
    for (cursor.next(); !cursor.done; cursor.next()) {
      const { from, to } = cursor.value;
      hits.count++;
      if (from > lineEnd) {
        closeLine();
        const line = doc.lineAt(from);
        lineEnd = line.to;
        if (rows >= rowLimit) {
          result.more = true;
          continue;
        }
        rows++;
        const hit: LineHit = { line: line.number, from, to, text: "", marks: [] };
        hits.lines.push(hit);
        open = { hit, lineFrom: line.from, text: line.text, marks: [] };
      }
      open?.marks.push([from - open.lineFrom, Math.min(to, lineEnd) - open.lineFrom]);
    }
    closeLine();
    if (hits.count) {
      result.tabs.push(hits);
      result.total += hits.count;
    }
  }
  return result;
}

/** `3개 탭, 12곳`, `결과 없음`, or nothing for an empty query. */
export function summaryLabel(result: SearchResult, query: string): string {
  if (!query) return "";
  if (!result.total) return "결과 없음";
  const total = result.total > COUNT_LIMIT ? `${COUNT_LIMIT.toLocaleString("en-US")}+` : result.total.toLocaleString("en-US");
  return `${result.tabs.length}개 탭, ${total}곳`;
}
