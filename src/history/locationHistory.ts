// SPEC-033: the places the cursor has been, shared by all tabs (Alt+Left / Alt+Right).
// Pure logic: the caller decides what counts as a far move and where the cursor is.

export interface Location {
  /** Fixed tab id (does not change when tabs are reordered). */
  tab: number;
  /** Document position inside that tab. */
  pos: number;
}

export const HISTORY_LIMIT = 500;

export interface LocationHistory {
  /** The entry that follows the cursor, or null before the first `record`. */
  current(): Location | null;
  /**
   * Reports where the cursor is now. A far move starts a new entry (and drops the entries
   * ahead, like following a link after going back in a browser); a near one only moves
   * the current entry.
   */
  record(location: Location, far: boolean): void;
  /** Steps back; entries for which `skip` is true are passed over. Null at the start. */
  back(skip?: (location: Location) => boolean): Location | null;
  /** Steps forward again after `back`. Null at the end. */
  forward(skip?: (location: Location) => boolean): Location | null;
  /** Moves the recorded positions of one tab after its document changed. */
  mapTab(tab: number, map: (pos: number) => number): void;
  size(): number;
}

export function createLocationHistory(limit = HISTORY_LIMIT): LocationHistory {
  const entries: Location[] = [];
  let index = -1;

  const move = (delta: 1 | -1, skip?: (location: Location) => boolean): Location | null => {
    let next = index + delta;
    while (next >= 0 && next < entries.length && skip?.(entries[next])) next += delta;
    if (next < 0 || next >= entries.length) return null;
    index = next;
    return { ...entries[index] };
  };

  return {
    current: () => (index >= 0 ? { ...entries[index] } : null),
    record(location, far) {
      if (index >= 0 && !far) {
        entries[index] = { ...location };
        return;
      }
      entries.length = index + 1;
      entries.push({ ...location });
      if (entries.length > limit) entries.splice(0, entries.length - limit);
      index = entries.length - 1;
    },
    back: (skip) => move(-1, skip),
    forward: (skip) => move(1, skip),
    mapTab(tab, map) {
      for (const entry of entries) {
        if (entry.tab === tab) entry.pos = map(entry.pos);
      }
    },
    size: () => entries.length,
  };
}
