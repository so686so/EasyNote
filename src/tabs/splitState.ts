// SPEC-012: the numbers of a split window: the share of each half, and what the session keeps.
import { TAB_COUNT } from "./tabNames";

/** Which half of a split window. */
export type PaneSide = "left" | "right";

/** SPEC-012 3.8: neither half gets narrower than this. */
export const PANE_MIN = 240;
/** Width of the line between the halves. */
export const DIVIDER = 1;
/** SPEC-012 3.11: the narrowest text area that can be split. */
export const SPLIT_MIN = PANE_MIN * 2 + DIVIDER;
export const DEFAULT_RATIO = 0.5;

/** The share of the left half for a text area that wide, with both halves at least `PANE_MIN`. */
export function clampRatio(ratio: number, width: number): number {
  const room = width - DIVIDER;
  if (!Number.isFinite(ratio) || room < PANE_MIN * 2) return DEFAULT_RATIO;
  const least = PANE_MIN / room;
  return Math.min(1 - least, Math.max(least, ratio));
}

/** The ratio of a session: a number between 0 and 1, or half and half. */
export function parseRatio(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value >= 1) return DEFAULT_RATIO;
  return Math.min(0.9, Math.max(0.1, value));
}

/** SPEC-012 3.3: the half of an unsplit text area a point is over. */
export function halfAt(x: number, left: number, width: number): PaneSide {
  return x - left < width / 2 ? "left" : "right";
}

/** SPEC-012 3.9: the split as the session keeps it. Tab ids 1..5, as everywhere in the session. */
export interface SavedSplit {
  left: number;
  right: number;
  /** Share of the left half. */
  ratio: number;
  focus: PaneSide;
}

/** Null for a session without a split, or with one that names a tab there is not. */
export function parseSavedSplit(raw: unknown): SavedSplit | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const { left, right, ratio, focus } = raw as Record<string, unknown>;
  const isTab = (id: unknown): id is number => typeof id === "number" && Number.isInteger(id) && id >= 1 && id <= TAB_COUNT;
  if (!isTab(left) || !isTab(right)) return null;
  return { left, right, ratio: parseRatio(ratio), focus: focus === "left" ? "left" : "right" };
}

/** SPEC-012 3.1: the split belongs to the tab of its left half (`host`). Tab ids as the caller counts them. */
export interface SplitPair {
  host: number;
  right: number;
  focus: PaneSide;
}

/** Whether the split is on the screen: only while its left tab is the tab of the tab bar. */
export const splitShown = (active: number, split: SplitPair | null): boolean => split !== null && split.host === active;

/**
 * SPEC-012 3.2, 3.4: the button, the key or the slice. A split on the screen ends; otherwise
 * the tab shown is split with itself (a split of another tab is gone with that).
 */
export function toggledSplit(active: number, split: SplitPair | null): SplitPair | null {
  return splitShown(active, split) ? null : { host: active, right: active, focus: "right" };
}

/** SPEC-012 3.3: a tab dropped on a half of the text. The half it lands on gets the keyboard. */
export function droppedSplit(active: number, split: SplitPair | null, id: number, side: PaneSide): { active: number; split: SplitPair } {
  if (side === "right") return { active, split: { host: active, right: id, focus: "right" } };
  // The tab that stays on the right: the one there now, or the tab that was shown alone.
  const right = splitShown(active, split) ? split!.right : active;
  return { active: id, split: { host: id, right, focus: "left" } };
}

/**
 * SPEC-012 3.5: the half of the split a tab is on, or null when it is not in the split. A tab
 * on both halves is on the one with the keyboard.
 */
export function sideInSplit(id: number, split: SplitPair | null): PaneSide | null {
  if (!split) return null;
  if (split.host === id && split.right === id) return split.focus;
  return split.host === id ? "left" : split.right === id ? "right" : null;
}
