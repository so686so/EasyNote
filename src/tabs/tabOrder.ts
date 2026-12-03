// Pure helpers for tab order, dragging and wheel switching (SPEC-018).

/** Moves the item at `from` to `to`, shifting the items in between. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const result = [...items];
  const [item] = result.splice(from, 1);
  result.splice(to, 0, item);
  return result;
}

/** True when `order` holds each of 0..count-1 exactly once. */
export function isValidOrder(order: unknown, count: number): order is number[] {
  if (!Array.isArray(order) || order.length !== count) return false;
  const seen = new Set<number>();
  for (const value of order) {
    if (!Number.isInteger(value) || value < 0 || value >= count || seen.has(value)) return false;
    seen.add(value);
  }
  return true;
}

/** How far a dragged tab may move: it stays inside the tab bar. */
export function clampDragOffset(
  offset: number,
  position: number,
  tabWidth: number,
  count: number,
): number {
  return Math.min(Math.max(offset, -position * tabWidth), (count - 1 - position) * tabWidth);
}

/** Slot the dragged tab would land in, from where its left edge currently is. */
export function dropPosition(
  position: number,
  offset: number,
  tabWidth: number,
  count: number,
): number {
  if (tabWidth <= 0) return position;
  const slot = Math.round((position * tabWidth + offset) / tabWidth);
  return Math.min(Math.max(slot, 0), count - 1);
}

/**
 * How many tab widths (-1, 0 or 1) the tab at `position` shifts to make room while the
 * tab from `from` is hovering over slot `target`.
 */
export function shiftFor(position: number, from: number, target: number): number {
  if (position === from) return 0;
  if (target > from && position > from && position <= target) return -1;
  if (target < from && position >= target && position < from) return 1;
  return 0;
}

const WHEEL_STEP = 80;
const WHEEL_IDLE_RESET_MS = 250;
const LINE_HEIGHT_PX = 40;
const WHEEL_NOTCH_MIN_MS = 30;

/**
 * Turns wheel events into single tab steps. A mouse wheel notch gives one step; small
 * touchpad deltas must add up first, and one gesture never yields a burst of steps.
 */
export function createWheelStepper() {
  let accumulated = 0;
  let lastEventAt = 0;
  let lastStepAt = -Infinity;

  /** Returns -1 (previous), 1 (next) or 0. `deltaMode` 1 means the delta is in lines. */
  return (deltaY: number, deltaMode: number, now: number): -1 | 0 | 1 => {
    const delta = deltaMode === 1 ? deltaY * LINE_HEIGHT_PX : deltaY;
    // A full mouse wheel notch arrives as one large delta: step at once, but no faster
    // than one tab per 30ms so a quick spin does not fly past the tab that was wanted.
    if (Math.abs(delta) >= WHEEL_STEP) {
      accumulated = 0;
      lastEventAt = now;
      if (now - lastStepAt < WHEEL_NOTCH_MIN_MS) return 0;
      lastStepAt = now;
      return delta > 0 ? 1 : -1;
    }
    if (now - lastEventAt > WHEEL_IDLE_RESET_MS) accumulated = 0;
    lastEventAt = now;
    accumulated += delta;
    if (Math.abs(accumulated) < WHEEL_STEP) return 0;

    const step = accumulated > 0 ? 1 : -1;
    accumulated = 0;
    // A touchpad swipe keeps sending deltas: allow at most one step per 150ms.
    if (now - lastStepAt < 150) return 0;
    lastStepAt = now;
    return step;
  };
}
