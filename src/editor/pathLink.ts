// SPEC-021 3.1, 3.2: what is written where the text was Ctrl+clicked (or hovered with Ctrl):
// an address that starts with `name://`, or a file or folder path written inside a pair of
// brackets or quotes, or alone in a cell of a markdown table. Pure functions; whether a local
// path exists is asked of the system afterwards, once, when the popup is about to open.

/** The kind of target, as far as the text alone tells. */
export type TargetKind = "web" | "rtsp" | "address" | "local";

export interface FoundTarget {
  kind: TargetKind;
  /** Offsets in the line of the text taken as the target. */
  from: number;
  to: number;
  /** What is opened: the address, or the path text. */
  target: string;
  /** Local relative path (`./`, `../`), to be joined to the folder of the linked file. On a
   *  tab that is not linked it cannot be placed (3.7: drawn orange, a warning when clicked). */
  relative: boolean;
}

/** SPEC-021 3.2: what the file at the end of a path or address holds, by its extension. */
export type MediaKind = "image" | "video" | null;

const IMAGE = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "ico"]);
const VIDEO = new Set(["mp4", "mkv", "avi", "mov", "webm", "wmv"]);

export function mediaKind(target: string): MediaKind {
  const bare = target.replace(/[?#].*$/, "");
  const ext = /\.([A-Za-z0-9]+)$/.exec(bare)?.[1]?.toLowerCase();
  if (!ext) return null;
  if (IMAGE.has(ext)) return "image";
  if (VIDEO.has(ext)) return "video";
  return null;
}

/** An address ends at a space, at signs that cannot be in one, or at a closing sign of a pair. */
const NOT_IN_ADDRESS = /[\s<>"`'{}|]/;
/** Where an address may begin: the start of the line, a space or an opening sign. */
const BOUNDARY = /[\s([{<"'`=|]/;
const TRAILING_SIGNS = ".,;:)]'`!";
const count = (text: string, ch: string) => text.split(ch).length - 1;

/** Drops sentence signs from the end; a `)` or `]` stays when it closes one opened inside. */
function trimEnd(text: string): string {
  let out = text;
  while (out.length && TRAILING_SIGNS.includes(out[out.length - 1])) {
    const last = out[out.length - 1];
    if (last === ")" && count(out, "(") >= count(out, ")")) break;
    if (last === "]" && count(out, "[") >= count(out, "]")) break;
    out = out.slice(0, -1);
  }
  return out;
}

const kindOfScheme = (scheme: string): TargetKind =>
  scheme === "file" ? "local" : scheme === "http" || scheme === "https" ? "web" : scheme.startsWith("rtsp") ? "rtsp" : "address";

/** 3.1 주소: the `name://` address at `at`, written anywhere (no pair needed). */
function addressAt(text: string, at: number): FoundTarget | null {
  const pattern = /([A-Za-z][A-Za-z0-9+.-]*):\/\//g;
  let best: FoundTarget | null = null;
  for (let m = pattern.exec(text); m && m.index <= at; m = pattern.exec(text)) {
    const from = m.index;
    if (from > 0 && !BOUNDARY.test(text[from - 1])) continue;
    let end = from;
    while (end < text.length && !NOT_IN_ADDRESS.test(text[end])) end++;
    const to = from + trimEnd(text.slice(from, end)).length;
    if (at <= to && to > from + m[0].length) {
      best = { kind: kindOfScheme(m[1].toLowerCase()), from, to, target: text.slice(from, to), relative: false };
    }
  }
  return best;
}

/** The start of a file or folder path: drive, network, environment variable, file:, relative. */
function localForm(text: string): { relative: boolean } | null {
  if (/^([A-Za-z]:[\\/]|\\\\[^\\\s]|%[A-Za-z_][A-Za-z0-9_]*%|file:)/i.test(text)) return { relative: false };
  if (/^\.\.?[\\/]/.test(text)) return { relative: true };
  return null;
}

const OPENERS: Record<string, string> = { "(": ")", "[": "]", "{": "}", "<": ">" };
const CLOSERS: Record<string, string> = { ")": "(", "]": "[", "}": "{", ">": "<" };
const QUOTES = "'\"`";
const isWordChar = (ch: string | undefined) => !!ch && /[\p{L}\p{N}_]/u.test(ch);

/** Every pair of brackets or quotes in the line, as [open, close] offsets. */
function pairs(text: string): [number, number][] {
  const out: [number, number][] = [];
  const stack: number[] = [];
  const openQuote: Record<string, number> = {};
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch in OPENERS) stack.push(i);
    else if (ch in CLOSERS) {
      for (let k = stack.length - 1; k >= 0; k--) {
        if (text[stack[k]] === CLOSERS[ch]) {
          out.push([stack[k], i]);
          stack.length = k;
          break;
        }
      }
    } else if (QUOTES.includes(ch)) {
      // An apostrophe inside a word (don't) is not a quote.
      if (ch === "'" && isWordChar(text[i - 1]) && isWordChar(text[i + 1])) continue;
      if (openQuote[ch] === undefined) openQuote[ch] = i;
      else {
        out.push([openQuote[ch], i]);
        delete openQuote[ch];
      }
    }
  }
  return out;
}

/** A local path that is the whole of `text.slice(from, to)` (spaces around it left out). */
function wholeLocal(text: string, from: number, to: number): FoundTarget | null {
  const inner = text.slice(from, to);
  const trimmed = inner.trim();
  const form = trimmed && localForm(trimmed);
  if (!form) return null;
  const start = from + inner.indexOf(trimmed);
  return { kind: "local", from: start, to: start + trimmed.length, target: trimmed, relative: form.relative };
}

/** 3.1 경로 1: inside the innermost pair around `at` whose inside is a path. */
function pairedLocalAt(text: string, at: number): FoundTarget | null {
  const around = pairs(text)
    .filter(([open, close]) => open < at && at <= close)
    .sort((a, b) => a[1] - a[0] - (b[1] - b[0]));
  for (const [open, close] of around) {
    const found = wholeLocal(text, open + 1, close);
    if (found) return found;
  }
  return null;
}

/** 3.1 경로 2: the cell of a markdown table row that holds `at`, when it is a path. */
function tableCellAt(text: string, at: number): FoundTarget | null {
  if (!/^\s*\|/.test(text)) return null;
  const bars: number[] = [];
  for (let i = 0; i < text.length; i++) if (text[i] === "|") bars.push(i);
  for (let k = 0; k < bars.length; k++) {
    const from = bars[k] + 1;
    const to = k + 1 < bars.length ? bars[k + 1] : text.length;
    if (at >= from && at <= to) return wholeLocal(text, from, to);
  }
  return null;
}

/** The target that is written at offset `at` of `text` (one line), or null (3.5). */
export function findTarget(text: string, at: number): FoundTarget | null {
  // A pair first: a `file:` path in quotes may hold spaces, which would end it as an address.
  return pairedLocalAt(text, at) ?? addressAt(text, at) ?? tableCellAt(text, at);
}
