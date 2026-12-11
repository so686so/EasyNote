// SPEC-041 3.4: CHANGELOG.md, read into versions and their lines. Only what that file uses
// is understood (`## version (date)`, `### group`, `- item`); any other line is shown as
// plain text, so a slip in the file never empties the window.

export interface LogLine {
  kind: "item" | "group" | "text";
  text: string;
}

export interface Release {
  /** Empty for lines that come before the first version. */
  version: string;
  date: string;
  lines: LogLine[];
}

const VERSION = /^##\s+v?(\d+(?:\.\d+)*[\w.-]*)\s*(?:\(([^)]*)\))?\s*$/;
const GROUP = /^###\s+(.+)$/;
const ITEM = /^[-*]\s+(.+)$/;

const numbers = (version: string) => version.split(".").map(Number);
const compare = (a: string, b: string) => {
  const [x, y] = [numbers(a), numbers(b)];
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};

/**
 * SPEC-062 3.2: the releases to show after an update to `current`: those after `after` up to
 * `current`, the newest first as written. `after` null gives the release of `current` alone.
 * 3.4: an update from 0.x into 1.x shows the 1.x releases only (1.0.0 sums 0.x up).
 */
export function releasesSince(releases: Release[], after: string | null, current: string): Release[] {
  const plain = /^\d+\.\d+\.\d+$/;
  if (!plain.test(current)) return [];
  if (after === null || !plain.test(after)) return releases.filter((release) => release.version === current);
  const crossedOne = numbers(after)[0] === 0 && numbers(current)[0] >= 1;
  return releases.filter(
    (release) =>
      plain.test(release.version) &&
      compare(release.version, after) > 0 &&
      compare(release.version, current) <= 0 &&
      !(crossedOne && numbers(release.version)[0] === 0),
  );
}

/**
 * SPEC-066 3.4: the versions before 1.0.0 were steps of the development and are not shown.
 * Lines before the first version stay.
 */
export function shownReleases(releases: Release[]): Release[] {
  return releases.filter((release) => !release.version || numbers(release.version)[0] >= 1);
}

export function parseChangelog(text: string): Release[] {
  const releases: Release[] = [];
  let current: Release | undefined;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    // The title of the file is the title of the window already.
    if (!line || /^#\s/.test(line)) continue;
    const version = VERSION.exec(line);
    if (version) {
      current = { version: version[1], date: version[2]?.trim() ?? "", lines: [] };
      releases.push(current);
      continue;
    }
    if (!current) {
      current = { version: "", date: "", lines: [] };
      releases.push(current);
    }
    const group = GROUP.exec(line);
    const item = ITEM.exec(line);
    if (group) current.lines.push({ kind: "group", text: group[1].trim() });
    else if (item) current.lines.push({ kind: "item", text: item[1].trim() });
    else current.lines.push({ kind: "text", text: line });
  }
  return releases;
}

/** SPEC-063 3.4: a piece of a line; `strong` pieces are the key features. */
export interface LinePart {
  text: string;
  strong: boolean;
}

/**
 * SPEC-063 3.4: what stands between two `**` in a line of CHANGELOG.md is a key feature
 * (shown in the mode colour). A `**` without its pair stays as written.
 */
export function splitStrong(text: string): LinePart[] {
  const parts: LinePart[] = [];
  const push = (piece: string, strong: boolean) => {
    if (!piece) return;
    const last = parts[parts.length - 1];
    if (last && last.strong === strong) last.text += piece;
    else parts.push({ text: piece, strong });
  };
  let at = 0;
  while (at < text.length) {
    const open = text.indexOf("**", at);
    const close = open < 0 ? -1 : text.indexOf("**", open + 2);
    // Nothing between the marks ("****") is no feature either.
    if (open < 0 || close < 0 || close === open + 2) {
      push(text.slice(at), false);
      break;
    }
    push(text.slice(at, open), false);
    push(text.slice(open + 2, close), true);
    at = close + 2;
  }
  return parts;
}

/** How many items a release has (the number in its head, SPEC-063 3.4). */
export function itemCount(release: Release): number {
  return release.lines.filter((line) => line.kind === "item").length;
}
