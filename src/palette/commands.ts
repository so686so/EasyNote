// SPEC-005 3.2, 3.3: what the palette offers and how the typed text finds it.
//
// How to add to the palette (SPEC-005 6):
//  - a command with a name (like "table"): one more object in COMMANDS;
//  - a kind of input that is read as a whole (like a sum, SPEC-006): one more function in
//    READERS. The first reader that takes the text decides what the list shows.
import type { EditorState, TransactionSpec } from "@codemirror/state";
import { calculate, looksLikeCalc } from "./calc";
import { insertImage, insertLink, insertTable, insertText, tableSizeOf } from "./insert";
import { hasHangul, toKeys } from "./jamo";
import { searchSystem, SYSTEM_PREFIX, type SystemActions } from "./system";

/** One line of the list. */
export interface Entry {
  id: string;
  /** 한글 name shown first. */
  name: string;
  /** Shown beside the name in the code font: the English name, or "=" for a sum. */
  key: string;
  /** A short look at what goes into the text, on the right. */
  preview: string;
  /** The change to the text; null when there is nothing to change. */
  edit(state: EditorState, now: Date): TransactionSpec | null;
  /** SPEC-040: a function of the app is run and the text is left alone. */
  run?: () => void;
  /** Shown faint; it cannot be picked (the preview says why). */
  disabled?: boolean;
}

/** What the list shows for the typed text; `empty` is said when there are no entries. */
export interface Resolved {
  entries: Entry[];
  empty: string;
  /** A faint line under the entries. */
  hint?: string;
}

/** A command found by its name. Words typed behind the name are its arguments. */
export interface Command {
  id: string;
  name: string;
  /** English names; the first one is shown, all of them are searched. */
  keys: readonly string[];
  /** False when the command cannot be used with these arguments (it is then not listed). */
  accepts(args: readonly string[]): boolean;
  preview(args: readonly string[], now: Date): string;
  edit(state: EditorState, args: readonly string[], now: Date): TransactionSpec | null;
}

const noArgs = (args: readonly string[]) => args.length === 0;
const two = (value: number) => String(value).padStart(2, "0");

/** SPEC-005 3.2: `2026-12-04 14:30:05` in local time. */
export function nowText(at: Date): string {
  const date = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  return `${date} ${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`;
}

export const COMMANDS: readonly Command[] = [
  {
    id: "table",
    name: "표",
    keys: ["table"],
    accepts: (args) => tableSizeOf(args) !== null,
    preview: (args) => {
      const size = tableSizeOf(args)!;
      return `${size.columns}열 × ${size.rows}줄`;
    },
    edit: (state, args) => insertTable(state, tableSizeOf(args)!),
  },
  {
    id: "link",
    name: "링크",
    keys: ["link"],
    accepts: noArgs,
    preview: () => "[글](주소)",
    edit: (state) => insertLink(state),
  },
  {
    id: "image",
    name: "이미지",
    keys: ["image"],
    accepts: noArgs,
    preview: () => "![글](주소)",
    edit: (state) => insertImage(state),
  },
  {
    id: "now",
    name: "지금",
    keys: ["now", "date", "time"],
    accepts: noArgs,
    preview: (_args, now) => nowText(now),
    edit: (state, _args, now) => insertText(state, nowText(now)),
  },
];

/**
 * SPEC-005 3.3: the commands for the typed text. The first word is looked for in the names
 * (names that start with it first, names that hold it next); the rest are arguments.
 */
export function searchCommands(text: string, now: Date): Entry[] {
  const [word = "", ...args] = text.trim().toLowerCase().split(/\s+/);
  const starts: Entry[] = [];
  const holds: Entry[] = [];
  for (const command of COMMANDS) {
    if (!command.accepts(args)) continue;
    const names = [command.name, ...command.keys].map((name) => name.toLowerCase());
    const hit = names.find((name) => name.startsWith(word)) ?? names.find((name) => name.includes(word));
    if (hit === undefined) continue;
    const entry: Entry = {
      id: command.id,
      name: command.name,
      // The English name that was found, so that "date" shows "date".
      key: command.keys.find((key) => key === hit) ?? command.keys[0],
      preview: command.preview(args, now),
      edit: (state, at) => command.edit(state, args, at),
    };
    (hit.startsWith(word) ? starts : holds).push(entry);
  }
  return [...starts, ...holds];
}

/** Reads the typed text as a whole; null when it is not this reader's kind of input. */
type Reader = (text: string, now: Date, system?: SystemActions) => Resolved | null;

/** SPEC-040: behind `>`, the functions of the app by name. */
const readSystem: Reader = (text, _now, system) => {
  if (!system || !text.startsWith(SYSTEM_PREFIX)) return null;
  const word = text.slice(SYSTEM_PREFIX.length);
  let found = searchSystem(word, system);
  if (!found.length && hasHangul(word)) found = searchSystem(toKeys(word), system);
  return { entries: found.map((entry) => ({ ...entry, edit: () => null })), empty: "일치하는 명령이 없습니다" };
};

/** SPEC-006: a sum. Enter puts the result into the text. */
const readCalc: Reader = (text) => {
  if (!looksLikeCalc(text)) return null;
  const result = calculate(text);
  if (!result.ok) {
    return { entries: [], empty: result.reason === "zero" ? "0으로 나눌 수 없습니다" : "계산할 수 없는 식입니다" };
  }
  const shown = text.replace(/\s*=$/, "");
  const withSum = `${shown} = ${result.text}`;
  return {
    entries: [
      { id: "calc", name: "계산 결과", key: "=", preview: result.text, edit: (state) => insertText(state, result.text) },
      { id: "calc-sum", name: "식과 결과", key: "=", preview: withSum, edit: (state) => insertText(state, withSum) },
    ],
    empty: "",
  };
};

const NO_MATCH = "일치하는 항목이 없습니다";
export const SYSTEM_HINT = "> 앱 기능 실행";

/** Commands by name; 한글 that finds nothing is read as the keys that typed it (SPEC-007). */
const readCommands: Reader = (text, now, system) => {
  let entries = searchCommands(text, now);
  if (!entries.length && hasHangul(text)) entries = searchCommands(toKeys(text), now);
  return { entries, empty: NO_MATCH, hint: text === "" && system ? SYSTEM_HINT : undefined };
};

const READERS: readonly Reader[] = [readSystem, readCalc, readCommands];

/** What the palette lists for `query`. Without `system` the commands behind `>` are left out. */
export function resolve(query: string, now: Date, system?: SystemActions): Resolved {
  const text = query.trim();
  for (const read of READERS) {
    const resolved = read(text, now, system);
    if (resolved) return resolved;
  }
  return { entries: [], empty: NO_MATCH };
}
