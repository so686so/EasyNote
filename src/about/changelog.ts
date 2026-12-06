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
