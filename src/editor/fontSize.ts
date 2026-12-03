// SPEC-019: editor font size limits.

export const DEFAULT_FONT_SIZE = 14;
export const MIN_FONT_SIZE = 8;
export const MAX_FONT_SIZE = 32;

/** Keeps a size inside the allowed range. */
export function clampFontSize(size: number): number {
  return Math.min(Math.max(Math.round(size), MIN_FONT_SIZE), MAX_FONT_SIZE);
}

/** A stored value that is not a number in range falls back to the default. */
export function parseFontSize(value: unknown): number {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_FONT_SIZE &&
    value <= MAX_FONT_SIZE
    ? value
    : DEFAULT_FONT_SIZE;
}

/** Toast text shown after a change. */
export function fontSizeLabel(size: number): string {
  return `글자 크기 ${size}px${size === DEFAULT_FONT_SIZE ? " (기본)" : ""}`;
}
