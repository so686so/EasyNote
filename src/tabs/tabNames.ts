// Pure helpers for tab names (SPEC-011 3.3, 3.5).

export const TAB_COUNT = 5;
export const MAX_NAME_LENGTH = 20;
/** The preview only looks at the start of the document so large tabs stay cheap. */
export const PREVIEW_SCAN_LINES = 50;

// Leading whitespace and markdown markers: headings, quotes, bullets, numbered lists.
const LEADING_MARKERS = /^\s*(?:(?:#{1,6}|>|[-*+])\s*|\d+[.)]\s+)*/;

function truncate(text: string): string {
  const chars = [...text];
  return chars.length > MAX_NAME_LENGTH ? chars.slice(0, MAX_NAME_LENGTH).join("") : text;
}

/** First line that still has text after its markdown markers are removed, or "" if none. */
export function previewName(lines: Iterable<string>): string {
  let scanned = 0;
  for (const line of lines) {
    if (scanned++ >= PREVIEW_SCAN_LINES) break;
    const text = line.replace(LEADING_MARKERS, "").trim();
    if (text) return truncate(text);
  }
  return "";
}

/** Cleans a name typed by the user. An empty result means "no custom name". */
export function normalizeName(input: string): string {
  return truncate(input.trim());
}

export function defaultName(index: number): string {
  return `메모 ${index + 1}`;
}

/** Index after moving `delta` steps, wrapping around at both ends. */
export function wrapIndex(current: number, delta: number, count: number = TAB_COUNT): number {
  return (((current + delta) % count) + count) % count;
}
