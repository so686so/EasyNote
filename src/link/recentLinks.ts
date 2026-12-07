// SPEC-049: the files linked lately, offered again by the picker before the file dialog.
import { samePath } from "./linkFile";

/** 3.4: how many paths the session remembers. */
export const RECENT_MAX = 10;
/** 3.1: rows of the picker. */
export const PICKER_ROWS = 5;
/** 3.1: the preview shows this many lines of this many characters. */
export const PREVIEW_LINES = 8;
export const PREVIEW_WIDTH = 40;

/** `recentLinks` of session.json: paths, newest first. Anything else is dropped. */
export function parseRecentLinks(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  let list: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !item.trim() || list.some((path) => samePath(path, item))) continue;
    list = [...list, item];
  }
  return list.slice(0, RECENT_MAX);
}

/** The path was just linked: it goes to the top, once. */
export function addRecent(list: readonly string[], path: string): string[] {
  return [path, ...list.filter((item) => !samePath(item, path))].slice(0, RECENT_MAX);
}

export function removeRecent(list: readonly string[], paths: readonly string[]): string[] {
  return list.filter((item) => !paths.some((path) => samePath(item, path)));
}

/** 3.4: what the picker may show, newest first: not the files linked to a tab now. */
export function recentCandidates(list: readonly string[], linked: readonly string[]): string[] {
  return list.filter((item) => !linked.some((path) => samePath(item, path)));
}

/** The name and the folder of a path, for a row of the picker. */
export function splitPath(path: string): { name: string; folder: string } {
  const cut = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/"));
  if (cut < 0) return { name: path, folder: "" };
  const folder = path.slice(0, cut);
  // The folder of a file at the top of a drive keeps its backslash ("C:\").
  return { name: path.slice(cut + 1), folder: folder === "" || /^[a-z]:$/i.test(folder) ? path.slice(0, cut + 1) : folder };
}

/** 3.1: a long folder keeps its start and its end, with `…` in the middle. */
export function shortenPath(folder: string, max: number): string {
  const chars = [...folder];
  if (chars.length <= max) return folder;
  const tail = Math.ceil((max - 1) / 2);
  const head = max - 1 - tail;
  return chars.slice(0, head).join("") + "…" + chars.slice(chars.length - tail).join("");
}

/** 3.1: the top of a file as the preview shows it. A cut line or a cut file ends in `…`. */
export function previewLines(text: string, lines = PREVIEW_LINES, width = PREVIEW_WIDTH): string[] {
  const all = text.replace(/\r\n?/g, "\n").split("\n");
  // The line break at the end of a file is not a line of its own.
  if (all.length > 1 && all[all.length - 1] === "") all.pop();
  const shown = all.slice(0, lines).map((line) => {
    const chars = [...line.replace(/\t/g, "  ")];
    return chars.length > width ? chars.slice(0, width - 1).join("") + "…" : chars.join("");
  });
  if (all.length > lines) shown[lines - 1] = "…";
  return shown;
}
