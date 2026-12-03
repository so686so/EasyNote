/** Status bar cursor label, e.g. `줄 12, 열 5 (34자 선택)`. Line and column are 1-based. */
export function formatCursor(
  line: number,
  column: number,
  selectedChars: number,
  places = 1,
): string {
  const position = `줄 ${line}, 열 ${column}`;
  // SPEC-010: with several cursors or selections, show how many places are being edited.
  if (places > 1) return `${position} (${places}곳 선택)`;
  return selectedChars > 0 ? `${position} (${selectedChars}자 선택)` : position;
}

/** Number of characters (code points, so 한글 and emoji count as 1 each). */
export function charCount(text: string): number {
  let count = 0;
  for (const _ of text) count++;
  return count;
}
