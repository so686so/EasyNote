// SPEC-003: finds text that was read with the wrong encoding and works out what it was.
//
// A broken character is turned back into the byte it came from (Windows-1252, the encoding
// the text was wrongly read with) and the bytes are read again as UTF-8 (kind A) or as
// CP949 (kind B). The tables come from the TextDecoder built into the webview: nothing is
// bundled. Loaded on the first press of the button.

export interface Repair {
  from: number;
  to: number;
  /** The text that `from`..`to` should become. */
  fixed: string;
}

export interface MojibakeResult {
  repairs: Repair[];
  /** True when characters that cannot be brought back remain (lost on the way here). */
  lost: boolean;
}

type Kind = "utf8" | "cp949";

interface Candidate {
  from: number;
  to: number;
  /** Set when reading the bytes as UTF-8 works. */
  utf8?: string;
  /** Set when reading the bytes as CP949 works. */
  cp949?: string;
}

const REPLACEMENT = String.fromCharCode(0xfffd);
/** How U+FFFD itself looks after going through kind A: nothing can be recovered from it. */
const BROKEN_REPLACEMENT = String.fromCharCode(0xef, 0xbf, 0xbd);
/** A doubly broken text is repaired again, at most this many times in all (kind C). */
const MAX_ROUNDS = 3;

let byteOf: Map<number, number> | undefined;
let highChar: RegExp | undefined;
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
let cp949Decoder: TextDecoder | undefined;
const pairCache = new Map<number, string>();

/** Windows-1252 backwards: character code to byte, for the bytes 0x80 to 0xFF. */
function table(): Map<number, number> {
  if (byteOf) return byteOf;
  const decoder = new TextDecoder("windows-1252");
  byteOf = new Map();
  let chars = "";
  for (let byte = 0x80; byte <= 0xff; byte++) {
    // The five bytes Windows leaves undefined come out as the control character of the
    // same number, which is also what a wrongly read text contains.
    const char = decoder.decode(Uint8Array.of(byte));
    byteOf.set(char.charCodeAt(0), byte);
    chars += char;
  }
  highChar = new RegExp(`[${chars}]`);
  return byteOf;
}

function decodeUtf8(bytes: number[]): string | null {
  try {
    return utf8Decoder.decode(Uint8Array.from(bytes));
  } catch {
    return null;
  }
}

/** The character of a CP949 byte pair, or "" when the pair is not one. */
function decodePair(lead: number, trail: number): string {
  const key = lead * 256 + trail;
  let char = pairCache.get(key);
  if (char === undefined) {
    cp949Decoder ??= new TextDecoder("euc-kr", { fatal: true });
    try {
      char = cp949Decoder.decode(Uint8Array.of(lead, trail));
    } catch {
      char = "";
    }
    if (char.length !== 1 || char === REPLACEMENT) char = "";
    pairCache.set(key, char);
  }
  return char;
}

const isAsciiLetter = (code: number) => (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a);

/** Kind A from `start`: as many whole UTF-8 sequences as follow each other. */
function utf8At(line: string, start: number, bytes: Map<number, number>): { end: number; text: string } | null {
  let pos = start;
  let text = "";
  for (;;) {
    const lead = bytes.get(line.charCodeAt(pos));
    if (lead === undefined) break;
    const length = lead >= 0xf0 ? 4 : lead >= 0xe0 ? 3 : lead >= 0xc2 ? 2 : 0;
    if (!length || pos + length > line.length) break;
    const sequence = [lead];
    for (let i = 1; i < length; i++) {
      const next = bytes.get(line.charCodeAt(pos + i));
      if (next === undefined || next > 0xbf) break;
      sequence.push(next);
    }
    if (sequence.length !== length) break;
    const char = decodeUtf8(sequence);
    // Control characters and U+FFFD are not something a text was meant to say.
    if (char === null || char === REPLACEMENT || char.charCodeAt(0) < 0xa0) break;
    text += char;
    pos += length;
  }
  return pos > start ? { end: pos, text } : null;
}

/**
 * Kind B from `start`: as many CP949 pairs as follow each other. The second byte of a rare
 * syllable can be a plain letter, so those pairs alone prove nothing ("Äh", "¿Qué" are such
 * pairs): `common` tells whether a syllable of the common set (both bytes high) is among them.
 */
function cp949At(
  line: string,
  start: number,
  bytes: Map<number, number>,
): { end: number; text: string; common: boolean } | null {
  let pos = start;
  let text = "";
  let common = false;
  while (pos + 1 < line.length) {
    const lead = bytes.get(line.charCodeAt(pos));
    if (lead === undefined) break;
    const code = line.charCodeAt(pos + 1);
    const trail = bytes.get(code) ?? (isAsciiLetter(code) ? code : undefined);
    if (trail === undefined) break;
    const char = decodePair(lead, trail);
    if (!char) break;
    if (lead >= 0xb0 && lead <= 0xc8 && trail >= 0xa1) common = true;
    text += char;
    pos += 2;
  }
  return pos > start ? { end: pos, text, common } : null;
}

/** Only blanks and ASCII punctuation: two repairs with this between them are one place. */
const JOINER = /^[ -/:-@[-`{-~]*$/;

/** True when, past blanks and punctuation, CP949 text with a common syllable follows. */
function commonAhead(line: string, from: number, bytes: Map<number, number>): boolean {
  let pos = from;
  while (pos < line.length && JOINER.test(line[pos])) pos++;
  const next = cp949At(line, pos, bytes);
  return !!next && (next.common || commonAhead(line, next.end, bytes));
}

/** Scans one piece of a line (a piece never holds what U+FFFD turned into). */
function candidatesIn(line: string, offset: number, bytes: Map<number, number>, out: Candidate[]): void {
  let pos = 0;
  /** Where the last place that only reads as CP949 ended. */
  let cp949End = -1;
  while (pos < line.length) {
    if (!bytes.has(line.charCodeAt(pos))) {
      pos++;
      continue;
    }
    const a = utf8At(line, pos, bytes);
    let b = cp949At(line, pos, bytes);
    // Rare syllables alone count only next to text that is CP949 beyond doubt ("똠방각하 뷁").
    if (b && !b.common) {
      const besideCp949 = (cp949End >= 0 && JOINER.test(line.slice(cp949End, pos))) || commonAhead(line, b.end, bytes);
      if (a || !besideCp949) b = null;
    }
    if (!a && !b) {
      pos++;
      continue;
    }
    const aEnd = a?.end ?? 0;
    const bEnd = b?.end ?? 0;
    // The reading that explains more of the text wins; equal lengths are settled later.
    const end = Math.max(aEnd, bEnd);
    out.push({
      from: offset + pos,
      to: offset + end,
      utf8: aEnd === end ? a!.text : undefined,
      cp949: bEnd === end ? b!.text : undefined,
    });
    if (bEnd === end && aEnd !== end) cp949End = end;
    pos = end;
  }
}

function find(text: string, round: number): MojibakeResult {
  const bytes = table();
  const lost = text.includes(REPLACEMENT) || text.includes(BROKEN_REPLACEMENT);
  const candidates: Candidate[] = [];
  let offset = 0;
  for (const line of text.split("\n")) {
    if (highChar!.test(line)) {
      // What U+FFFD turned into is a wall: nothing is read across it (its last two
      // characters would otherwise read as a syllable of their own).
      let start = 0;
      for (const piece of line.split(BROKEN_REPLACEMENT)) {
        candidatesIn(piece, offset + start, bytes, candidates);
        start += piece.length + BROKEN_REPLACEMENT.length;
      }
    }
    offset += line.length + 1;
  }

  // A place that reads equally well both ways follows what the rest of the text is.
  let onlyUtf8 = 0;
  let onlyCp949 = 0;
  for (const c of candidates) {
    if (c.utf8 !== undefined && c.cp949 === undefined) onlyUtf8++;
    if (c.cp949 !== undefined && c.utf8 === undefined) onlyCp949++;
  }
  const preferred: Kind = onlyCp949 > onlyUtf8 ? "cp949" : "utf8";

  const repairs: Repair[] = [];
  for (const c of candidates) {
    const kind: Kind = c.utf8 !== undefined && c.cp949 !== undefined ? preferred : c.utf8 !== undefined ? "utf8" : "cp949";
    let fixed = kind === "utf8" ? c.utf8! : c.cp949!;
    // Kind C: what came out is broken text itself.
    if (kind === "utf8" && round < MAX_ROUNDS) fixed = repairText(fixed, round + 1);

    const previous = repairs[repairs.length - 1];
    const between = previous ? text.slice(previous.to, c.from) : "\n";
    if (previous && JOINER.test(between)) {
      previous.to = c.to;
      previous.fixed += between + fixed;
    } else {
      repairs.push({ from: c.from, to: c.to, fixed });
    }
  }
  return { repairs, lost };
}

function repairText(text: string, round: number): string {
  const { repairs } = find(text, round);
  let result = "";
  let pos = 0;
  for (const r of repairs) {
    result += text.slice(pos, r.from) + r.fixed;
    pos = r.to;
  }
  return result + text.slice(pos);
}

/**
 * The broken places of `text` with what they should be, in order and not overlapping.
 * Text that is fine is never part of a repair.
 */
export function findMojibake(text: string): MojibakeResult {
  return find(text, 1);
}
