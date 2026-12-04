// SPEC-038: what is known about a file linked to a tab, and small helpers for paths.

export type Eol = "lf" | "crlf";
export type Encoding = "utf8" | "utf16le" | "utf16be" | "cp949";

/** When the file was last changed and how long it is (to notice changes from outside). */
export interface FileStamp {
  modified: number;
  size: number;
}

/** The part of a link that is remembered in the session file. */
export interface SavedLink {
  path: string;
  /** Line breaks and byte order mark the file had, written back the same way. */
  eol: Eol;
  bom: boolean;
  encoding: Encoding;
}

/** A file as the app read it. The text has `\n` line breaks. */
export interface FileText extends Omit<SavedLink, "path"> {
  text: string;
  stamp: FileStamp;
}

const ENCODINGS: readonly string[] = ["utf8", "utf16le", "utf16be", "cp949"];

export function parseSavedLink(raw: unknown): SavedLink | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { path, eol, bom, encoding } = raw as Record<string, unknown>;
  if (typeof path !== "string" || !path.trim()) return null;
  return {
    path,
    eol: eol === "crlf" ? "crlf" : "lf",
    bom: bom === true,
    encoding: typeof encoding === "string" && ENCODINGS.includes(encoding) ? (encoding as Encoding) : "utf8",
  };
}

/** `C:\notes\todo.md` -> `todo.md` */
export const fileName = (path: string): string => path.split(/[\\/]/).pop() || path;

/** Windows paths: the case of letters and the kind of slash do not matter. */
export const samePath = (a: string, b: string): boolean =>
  a.replace(/\//g, "\\").toLowerCase() === b.replace(/\//g, "\\").toLowerCase();

export const sameStamp = (a: FileStamp | null, b: FileStamp | null): boolean =>
  a !== null && b !== null && a.modified === b.modified && a.size === b.size;

/** What to tell the user when a file could not be opened. */
export function readErrorNotice(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message === "too-large") return "5 MB가 넘는 파일은 열지 않습니다";
  if (message === "not-text") return "글로 읽을 수 없는 파일입니다 (UTF-8, UTF-16, CP949가 아닙니다)";
  return `파일을 열지 못했습니다: ${message}`;
}