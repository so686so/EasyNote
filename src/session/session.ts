// SPEC-014: decides when to save and keeps track of failures. Storage itself is behind
// `SessionBackend` (Rust commands in the app, a fake in tests).

export const SAVE_IDLE_MS = 1000;
export const SAVE_MAX_WAIT_MS = 10_000;
export const RETRY_MS = 5000;

/**
 * How long to wait before saving: 1s after the last change, but never more than 10s
 * after the first unsaved change (SPEC-014 3.2).
 */
export function nextSaveDelay(now: number, firstChangeAt: number, lastChangeAt: number): number {
  const due = Math.min(lastChangeAt + SAVE_IDLE_MS, firstChangeAt + SAVE_MAX_WAIT_MS);
  return Math.max(0, due - now);
}

export interface SessionBackend {
  saveTab(id: number, content: string): Promise<void>;
  saveState(state: unknown): Promise<void>;
}

export interface SessionOptions {
  backend: SessionBackend;
  tabIds: readonly number[];
  /** Tabs that must never be written (their file could not be read or set aside). */
  lockedTabIds?: readonly number[];
  getTabContent(id: number): string;
  getState(): unknown;
  /** Called with an error message while any save is failing, and with null once all succeed. */
  onFailureChange(message: string | null): void;
  now?: () => number;
}

export interface Session {
  markTabDirty(id: number): void;
  markStateDirty(): void;
  /** Saves one tab now if it has unsaved changes. */
  flushTab(id: number): Promise<void>;
  /** Saves everything unsaved now. Resolves to true when nothing is failing afterwards. */
  flushAll(): Promise<boolean>;
  hasFailure(): boolean;
}

const STATE_KEY = "state";
type Key = number | typeof STATE_KEY;

interface Entry {
  dirty: boolean;
  firstChangeAt: number;
  timer: ReturnType<typeof setTimeout> | null;
  /** Writes for one target run one after another so an older save cannot land last. */
  queue: Promise<void>;
}

export function createSession(options: SessionOptions): Session {
  const now = options.now ?? Date.now;
  const locked = new Set(options.lockedTabIds ?? []);
  const entries = new Map<Key, Entry>();
  const failures = new Map<Key, string>();

  for (const key of [...options.tabIds, STATE_KEY] as Key[]) {
    entries.set(key, { dirty: false, firstChangeAt: 0, timer: null, queue: Promise.resolve() });
  }

  const reportFailures = () => {
    const first = failures.values().next();
    options.onFailureChange(first.done ? null : first.value);
  };

  const schedule = (key: Key, delay: number) => {
    const entry = entries.get(key)!;
    if (entry.timer !== null) clearTimeout(entry.timer);
    entry.timer = setTimeout(() => {
      entry.timer = null;
      void save(key);
    }, delay);
  };

  const save = (key: Key): Promise<void> => {
    const entry = entries.get(key)!;
    if (entry.timer !== null) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
    if (!entry.dirty) return entry.queue;

    entry.queue = entry.queue.then(async () => {
      if (!entry.dirty) return; // an earlier queued save already covered it
      // Cleared before writing: a change made during the write marks it dirty again.
      entry.dirty = false;
      try {
        if (key === STATE_KEY) await options.backend.saveState(options.getState());
        else await options.backend.saveTab(key, options.getTabContent(key));
        if (failures.delete(key)) reportFailures();
      } catch (error) {
        if (!entry.dirty) {
          entry.dirty = true;
          entry.firstChangeAt = now();
        }
        failures.set(key, error instanceof Error ? error.message : String(error));
        reportFailures();
        if (entry.timer === null) schedule(key, RETRY_MS);
      }
    });
    return entry.queue;
  };

  const markDirty = (key: Key) => {
    if (typeof key === "number" && locked.has(key)) return;
    const entry = entries.get(key);
    if (!entry) return;
    const time = now();
    if (!entry.dirty) {
      entry.dirty = true;
      entry.firstChangeAt = time;
    }
    schedule(key, nextSaveDelay(time, entry.firstChangeAt, time));
  };

  return {
    markTabDirty: markDirty,
    markStateDirty: () => markDirty(STATE_KEY),
    flushTab: (id) => (entries.has(id) ? save(id) : Promise.resolve()),
    async flushAll() {
      await Promise.all([...entries.keys()].map(save));
      return failures.size === 0;
    },
    hasFailure: () => failures.size > 0,
  };
}
