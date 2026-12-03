// How a list line starts: indentation, list marker, optional checkbox.
// Shared by the checkbox toggle (SPEC-029) and list continuation (SPEC-016).
// Plain text only: `---`, `***` and `**bold**` have no blank after the marker, so they
// are not list lines.

const LINE = /^([ \t]*)([-*+]|\d+[.)])([ \t]+)(?:\[([ xX])\](?=[ \t]|$)([ \t]*))?/;

export interface ListLine {
  indent: string;
  /** `-`, `*`, `+`, `1.`, `1)` */
  marker: string;
  /** Blanks between the marker and what follows. */
  gap: string;
  /** Checkbox state, or null without a checkbox. */
  checked: boolean | null;
  /** Blanks after the checkbox (empty without one). */
  boxGap: string;
  /** Offset where the item's own text starts. */
  textAt: number;
}

export function parseListLine(text: string): ListLine | null {
  const m = LINE.exec(text);
  if (!m) return null;
  return {
    indent: m[1],
    marker: m[2],
    gap: m[3],
    checked: m[4] === undefined ? null : m[4] !== " ",
    boxGap: m[5] ?? "",
    textAt: m[0].length,
  };
}

/** The marker for the item after this one: numbers go up by one. */
export function nextMarker(marker: string): string {
  const m = /^(\d+)([.)])$/.exec(marker);
  return m ? `${Number(m[1]) + 1}${m[2]}` : marker;
}
