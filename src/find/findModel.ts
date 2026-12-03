// SPEC-015: search logic without any UI. Plain text only (no regular expressions).
// SPEC-036 adds searching only inside emphasised text.
import { SearchCursor } from "@codemirror/search";
import type { Text } from "@codemirror/state";

export interface Span {
  from: number;
  to: number;
}

/** An emphasised span (SPEC-036): the whole of it, and the part between its marks. */
export interface EmphasisSpan extends Span {
  innerFrom: number;
  innerTo: number;
}

/** What is being searched for. Shared by all tabs. */
export interface FindQuery {
  text: string;
  caseSensitive: boolean;
  /**
   * SPEC-036: set while only emphasised text is searched. Returns the emphasised spans
   * touching a range, in document order and not overlapping. With an empty `text` the
   * spans themselves are the matches; otherwise only text inside their content matches.
   */
  emphasis?: (from: number, to: number) => readonly EmphasisSpan[];
}

/** Counting stops here; the label then shows `999+`. */
export const MATCH_LIMIT = 1000;

const lower = (s: string) => s.toLowerCase();

function cursor(doc: Text, query: FindQuery, from: number, to: number) {
  return new SearchCursor(doc, query.text, from, to, query.caseSensitive ? undefined : lower);
}

/** Matches between `from` and `to`, in document order, at most `limit`. */
export function findMatches(
  doc: Text,
  query: FindQuery,
  from = 0,
  to = doc.length,
  limit = Infinity,
): Span[] {
  const found: Span[] = [];
  const spans = query.emphasis?.(from, to);
  if (!query.text) {
    for (const s of spans ?? []) {
      if (found.length >= limit) break;
      if (s.from >= from && s.to <= to) found.push({ from: s.from, to: s.to });
    }
    return found;
  }
  const c = cursor(doc, query, from, to);
  let i = 0;
  for (c.next(); !c.done && found.length < limit; c.next()) {
    const { from: mFrom, to: mTo } = c.value;
    if (spans) {
      // Both lists are in document order: spans that end before this match are done with.
      while (i < spans.length && spans[i].innerTo < mTo) i++;
      if (i === spans.length) break;
      if (spans[i].innerFrom > mFrom) continue;
    }
    found.push({ from: mFrom, to: mTo });
  }
  return found;
}

/** Matches that touch `from`..`to`, for drawing: one that starts just above is included. */
export function matchesTouching(doc: Text, query: FindQuery, from: number, to: number): Span[] {
  if (!query.text) return (query.emphasis?.(from, to) ?? []).map((s) => ({ from: s.from, to: s.to }));
  return findMatches(doc, query, Math.max(0, from - query.text.length), to);
}

/** First match starting at or after `from`; continues from the top of the document. */
export function nextMatch(doc: Text, query: FindQuery, from: number): Span | null {
  return findMatches(doc, query, from, doc.length, 1)[0] ?? findMatches(doc, query, 0, from, 1)[0] ?? null;
}

/** Last match ending at or before `before`; continues from the end of the document. */
export function prevMatch(doc: Text, query: FindQuery, before: number): Span | null {
  const all = findMatches(doc, query);
  if (!all.length) return null;
  for (let i = all.length - 1; i >= 0; i--) if (all[i].to <= before) return all[i];
  return all[all.length - 1];
}

/** `3/12`, `12개`, `결과 없음`, or with too many matches `999+`. */
export function countLabel(matches: readonly Span[], selection: Span, capped: boolean): string {
  if (!matches.length) return "결과 없음";
  const index = matches.findIndex((m) => m.from === selection.from && m.to === selection.to);
  const total = capped ? `${MATCH_LIMIT - 1}+` : String(matches.length);
  return index >= 0 ? `${index + 1}/${total}` : `${total}개`;
}

/**
 * Line to go to for the text typed into the "go to line" box: clamped to the document,
 * or null when the text is not a number.
 */
export function parseLineNumber(text: string, lines: number): number | null {
  const trimmed = text.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  return Math.min(Math.max(Number(trimmed), 1), lines);
}
