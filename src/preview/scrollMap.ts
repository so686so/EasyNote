// SPEC-001 3.4: the table that pairs source lines with heights in the drawn page.
// Lines are 0-based and may have a fraction (2.5 = half way through the third line).

export interface Block {
  /** First source line of the block. */
  from: number;
  /** Line after its last one. */
  to: number;
  /** Top and bottom of its drawing, measured from the top of the page. */
  top: number;
  bottom: number;
}

export interface Point {
  line: number;
  y: number;
}

/**
 * Points sorted by line with heights that never go back up, from (0, 0) to the end of the
 * text at the full height. Blocks may nest (a list item holds paragraphs) and overlap.
 */
export function buildPoints(blocks: readonly Block[], lineCount: number, height: number): Point[] {
  const raw: Point[] = [{ line: 0, y: 0 }];
  for (const block of blocks) {
    if (block.to <= block.from) continue;
    raw.push({ line: block.from, y: block.top }, { line: block.to, y: block.bottom });
  }
  raw.sort((a, b) => a.line - b.line || a.y - b.y);

  const points: Point[] = [];
  let highest = 0;
  for (const point of raw) {
    const y = Math.min(Math.max(point.y, highest), height);
    highest = y;
    const last = points[points.length - 1];
    // Where a block ends and the next one starts on the same line, the start counts. The
    // very first line stays at the top of the page.
    if (last && last.line === point.line) last.y = point.line === 0 ? 0 : y;
    else points.push({ line: point.line, y });
  }
  const end = Math.max(lineCount, points[points.length - 1].line);
  const last = points[points.length - 1];
  if (last.line === end) last.y = Math.max(last.y, height);
  else points.push({ line: end, y: height });
  return points;
}

/** Height in the page that shows this source line. */
export function yOfLine(points: readonly Point[], line: number): number {
  if (line <= points[0].line) return points[0].y;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (line <= b.line) return a.y + ((line - a.line) / (b.line - a.line)) * (b.y - a.y);
  }
  return points[points.length - 1].y;
}

/** Source line drawn at this height. Where several lines share a height, the first one. */
export function lineOfY(points: readonly Point[], y: number): number {
  if (y <= points[0].y) return points[0].line;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (y <= b.y) return b.y === a.y ? a.line : a.line + ((y - a.y) / (b.y - a.y)) * (b.line - a.line);
  }
  return points[points.length - 1].line;
}
