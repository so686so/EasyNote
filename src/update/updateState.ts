// SPEC-061, SPEC-062: what the session keeps about updates, and the decisions made from it.
// Pure: the reading of latest.json and the installing are in Rust (src-tauri/src/update.rs).

/** A newer version found by the last look, with the notes of its release. */
export interface FoundUpdate {
  version: string;
  notes: string;
}

export interface UpdateState {
  /** SPEC-062: the version whose changes were shown (or that was installed first). */
  lastSeen: string | null;
  /** When latest.json was last read (ms since 1970), 0 for never. A failed read does not count. */
  checkedAt: number;
  /** SPEC-061 3.3: the version turned down with "이 버전 알람 건너뛰기". */
  skipped: string | null;
  /** The version whose toast was shown: one toast for each version. */
  noticed: string | null;
  /** The newest version the last look found, kept so that the button is back after a restart. */
  found: FoundUpdate | null;
}

/** SPEC-061 3.1: at most one look a day at the start, some seconds after the window. */
export const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;
export const CHECK_DELAY_MS = 5000;

const VERSION = /^\d+\.\d+\.\d+$/;

export const isVersion = (value: unknown): value is string => typeof value === "string" && VERSION.test(value);

/** Negative, zero or positive, as `a` is lower than, the same as or higher than `b`. */
export function compareVersions(a: string, b: string): number {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

export function defaultUpdateState(): UpdateState {
  return { lastSeen: null, checkedAt: 0, skipped: null, noticed: null, found: null };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Tolerant like the rest of the session: anything odd falls back to the default. */
export function parseUpdateState(raw: unknown): UpdateState {
  const state = defaultUpdateState();
  if (!isRecord(raw)) return state;
  if (isVersion(raw.lastSeen)) state.lastSeen = raw.lastSeen;
  if (typeof raw.checkedAt === "number" && Number.isFinite(raw.checkedAt) && raw.checkedAt > 0) {
    state.checkedAt = Math.floor(raw.checkedAt);
  }
  if (isVersion(raw.skipped)) state.skipped = raw.skipped;
  if (isVersion(raw.noticed)) state.noticed = raw.noticed;
  if (isRecord(raw.found) && isVersion(raw.found.version)) {
    state.found = { version: raw.found.version, notes: typeof raw.found.notes === "string" ? raw.found.notes : "" };
  }
  return state;
}

/** SPEC-061 3.1: whether the start looks for a new version now. A clock set back looks again. */
export function dueForCheck(state: UpdateState, now: number, enabled: boolean): boolean {
  if (!enabled) return false;
  return state.checkedAt === 0 || now - state.checkedAt >= CHECK_EVERY_MS || now < state.checkedAt;
}

/** The found version when it is newer than the build, whether it was skipped or not. */
export function newer(state: UpdateState, current: string): FoundUpdate | null {
  const found = state.found;
  return found && isVersion(current) && compareVersions(found.version, current) > 0 ? found : null;
}

/**
 * SPEC-061 3.3: the version the status bar offers by itself: newer than the build and not
 * turned down. A skipped version stays quiet until a higher one is out.
 */
export function offered(state: UpdateState, current: string): FoundUpdate | null {
  const found = newer(state, current);
  if (!found) return null;
  if (state.skipped && compareVersions(found.version, state.skipped) <= 0) return null;
  return found;
}

/** SPEC-062 3.1 and 3.3: what the start does about the "what is new" popup. */
export type NewsPlan =
  /** Nothing to show; `lastSeen` is (or becomes) the version of the build. */
  | { show: false; lastSeen: string }
  /** Show the changes after `after` (null: only those of this version). */
  | { show: true; after: string | null };

export function planNews(lastSeen: string | null, current: string, hadSession: boolean): NewsPlan {
  // A first installation is not an update.
  if (!hadSession) return { show: false, lastSeen: current };
  // A session of a version before this feature: only the version at hand.
  if (lastSeen === null) return { show: true, after: null };
  if (compareVersions(current, lastSeen) > 0) return { show: true, after: lastSeen };
  // The same version, or an older installer run again.
  return { show: false, lastSeen: current };
}

/**
 * The particle after a version follows how its last digit is read: 영, 일, 삼, 육, 칠, 팔 end
 * in a consonant ("0.3.1이", "0.3.1은"), 이, 사, 오, 구 do not ("0.3.2가", "0.3.2는").
 */
export function withParticle(version: string, afterConsonant: string, afterVowel: string): string {
  return `${version}${/[013678]$/.test(version) ? afterConsonant : afterVowel}`;
}

/** "0.3.1로", "0.3.0으로": 로 also follows the ㄹ of 일, 칠, 팔. */
export function toVersion(version: string): string {
  return `${version}${/[036]$/.test(version) ? "으로" : "로"}`;
}
