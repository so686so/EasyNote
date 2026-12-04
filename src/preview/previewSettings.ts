// SPEC-001: the remembered state of the preview window.

export const DEFAULT_PREVIEW_WIDTH = 480;
export const MIN_PREVIEW_WIDTH = 320;

export interface PreviewSettings {
  open: boolean;
  /** Width of the preview window in px. */
  width: number;
  /** The side of the main window the user wants it on. */
  side: PreviewSide;
  /** The side was chosen with the button: it is kept even without room there (3.2). */
  pinned: boolean;
}

export type PreviewSide = "left" | "right";

export function parsePreviewSettings(raw: unknown): PreviewSettings {
  const settings: PreviewSettings = {
    open: false,
    width: DEFAULT_PREVIEW_WIDTH,
    side: "left",
    pinned: false,
  };
  if (typeof raw !== "object" || raw === null) return settings;
  const { open, width, side, pinned } = raw as Record<string, unknown>;
  if (side === "right") settings.side = "right";
  settings.pinned = pinned === true;
  settings.open = open === true;
  if (typeof width === "number" && Number.isFinite(width) && width >= MIN_PREVIEW_WIDTH && width <= 4000) {
    settings.width = Math.round(width);
  }
  return settings;
}
