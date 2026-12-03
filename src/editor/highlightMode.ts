// SPEC-004 3.2: the highlight modes the button in the editor corner cycles through.

export const HIGHLIGHT_MODES = ["off", "markdown", "custom"] as const;
export type HighlightMode = (typeof HIGHLIGHT_MODES)[number];

export const DEFAULT_HIGHLIGHT_MODE: HighlightMode = "markdown";

export const HIGHLIGHT_MODE_LABELS: Record<HighlightMode, string> = {
  off: "None Syntax",
  markdown: "Markdown Syntax",
  custom: "Custom Syntax",
};

export function nextHighlightMode(mode: HighlightMode): HighlightMode {
  return HIGHLIGHT_MODES[(HIGHLIGHT_MODES.indexOf(mode) + 1) % HIGHLIGHT_MODES.length];
}

/**
 * Reads the mode from saved settings. `legacyOn` is the on/off switch written by the first
 * build of SPEC-004 (`highlight: false` meant off). A mode that no longer exists
 * ("inline", removed the same day) reads as the default.
 */
export function parseHighlightMode(value: unknown, legacyOn?: unknown): HighlightMode {
  if (HIGHLIGHT_MODES.includes(value as HighlightMode)) return value as HighlightMode;
  return legacyOn === false ? "off" : DEFAULT_HIGHLIGHT_MODE;
}

/** What the toast says after switching. The custom mode has no rules yet (SPEC-037). */
export function highlightModeNotice(mode: HighlightMode): string {
  const note = mode === "custom" ? " (아직 규칙이 없습니다)" : "";
  return `${HIGHLIGHT_MODE_LABELS[mode]}${note}`;
}
