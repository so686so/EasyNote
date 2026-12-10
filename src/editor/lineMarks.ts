// SPEC-022: marked lines (a coloured line number and a faint line background) and pinned
// lines (a thin line above and below; shown in the band at the top once scrolled past).
// Neither changes the text, so they work on a locked tab and switching them is not part of the
// undo history. What an edit takes away does come back when that edit is undone.
import { invertedEffects } from "@codemirror/commands";
import {
  type ChangeDesc,
  type ChangeSet,
  type EditorState,
  type Extension,
  Facet,
  RangeSet,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type Text,
  type Transaction,
  type TransactionSpec,
} from "@codemirror/state";
import {
  type Command,
  Decoration,
  type DecorationSet,
  EditorView,
  GutterMarker,
  gutterLineClass,
  showTooltip,
  type ViewUpdate,
} from "@codemirror/view";
import { hintNote } from "./hintNote";
import type { ScrollMarkSource } from "./scrollMarks";

export type LineKind = "marks" | "pins";
const KINDS = ["marks", "pins"] as const;

/** SPEC-022 3.6: at most this many marked, and this many pinned, lines in a tab. */
export const LINE_LIMITS: Record<LineKind, number> = { marks: 100, pins: 30 };

/** Line numbers (1-based), as they are saved in the session. */
export interface SavedLines {
  marks: number[];
  pins: number[];
}

/**
 * Where line starts end up after a change. A line that was deleted as a whole drops out;
 * one joined to the line above stays with the joined line as long as some of it is left.
 */
export function mapLineStarts(starts: readonly number[], changes: ChangeDesc, before: Text, after: Text): number[] {
  const mapped = new Set<number>();
  for (const start of starts) {
    const old = before.lineAt(Math.min(start, before.length));
    const a = changes.mapPos(old.from, -1);
    const end = changes.mapPos(old.to, 1);
    // The line break in front of it is gone: joined to the line above. The mark stays with
    // the joined line as long as some of the text is left.
    const joinedUp = old.from > 0 && changes.mapPos(old.from - 1, 1) === a;
    // Deleted together with the line break behind it: the next line has moved up to this
    // place, and that is not the line that was marked.
    const nextCameUp = old.to < before.length && changes.mapPos(old.to + 1, -1) === a;
    if (joinedUp ? end === a : nextCameUp) continue;
    // Text put in right at its start (a line pasted above it, an undo) goes in front of it.
    mapped.add(after.lineAt(changes.mapPos(old.from, 1)).from);
  }
  return [...mapped].sort((x, y) => x - y);
}

/**
 * SPEC-022 3.1: Alt+Up / Down swaps a block of lines with the line next to it. The editor does
 * that by deleting the neighbour and putting its text in again on the other side, so the plain
 * mapping would drop what the neighbour carried. Here every line keeps its own.
 * `null` when the change does not look like such a swap.
 */
export function mapMovedLines(starts: readonly number[], changes: ChangeSet, before: Text, after: Text): number[] | null {
  if (before.lines !== after.lines) return null;
  // Line ranges that were turned around; `forward` when the last line went to the front.
  const regions: { first: number; last: number; forward: boolean }[] = [];
  const open: { first: number; forward: boolean }[] = [];
  changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
    const first = before.lineAt(fromA).number;
    const last = before.lineAt(toA).number;
    const begun = open.pop();
    if (begun) regions.push({ ...begun, last });
    // Down: the neighbour is put in above the block, then deleted below it. Up: the reverse.
    else if (fromA === toA) open.push({ first, forward: true });
    else if (!inserted.length) open.push({ first, forward: false });
    // An empty line that moves: the two changes touch and arrive as one.
    else regions.push({ first, last, forward: before.sliceString(fromA, fromA + 1) === "\n" });
  });
  if (open.length || !regions.length) return null;
  const mapped = new Set<number>();
  for (const start of starts) {
    let line = before.lineAt(Math.min(start, before.length)).number;
    const region = regions.find((r) => line >= r.first && line <= r.last);
    if (region?.forward) line = line === region.last ? region.first : line + 1;
    else if (region) line = line === region.first ? region.last : line - 1;
    mapped.add(after.line(line).from);
  }
  return [...mapped].sort((x, y) => x - y);
}

/**
 * SPEC-022 3.1: the key applied to several lines. If any of them is not yet in the list all
 * are added, otherwise all are removed. `null` when adding would pass the limit.
 */
export function toggleLines(current: readonly number[], lines: readonly number[], limit = Infinity): number[] | null {
  const have = new Set(current);
  const all = lines.every((line) => have.has(line));
  for (const line of lines) {
    if (all) have.delete(line);
    else have.add(line);
  }
  if (!all && have.size > limit) return null;
  return [...have].sort((x, y) => x - y);
}

/** Line numbers read from the session file: whole numbers from 1, no repeats, in order. */
export function parseSavedLines(raw: unknown, kind: LineKind): number[] {
  if (!Array.isArray(raw)) return [];
  const lines = new Set<number>();
  for (const item of raw) {
    if (typeof item === "number" && Number.isInteger(item) && item >= 1) lines.add(item);
  }
  return [...lines].sort((x, y) => x - y).slice(0, LINE_LIMITS[kind]);
}

interface Value {
  /** Start positions of the lines, in order. */
  marks: readonly number[];
  pins: readonly number[];
  lines: DecorationSet;
  gutter: RangeSet<GutterMarker>;
}

class ClassMarker extends GutterMarker {
  constructor(readonly elementClass: string) {
    super();
  }
}
const names = (marked: boolean, pinned: boolean, where: "Line" | "Gutter") =>
  [marked ? `cm-marked${where}` : "", pinned ? `cm-pinned${where}` : ""].filter(Boolean).join(" ");
const gutterMarkers = new Map<string, ClassMarker>();
const lineDecorations = new Map<string, Decoration>();

function build(marks: readonly number[], pins: readonly number[]): Value {
  const lines = new RangeSetBuilder<Decoration>();
  const gutter = new RangeSetBuilder<GutterMarker>();
  const marked = new Set(marks);
  const pinned = new Set(pins);
  for (const pos of [...new Set([...marks, ...pins])].sort((x, y) => x - y)) {
    const lineClass = names(marked.has(pos), pinned.has(pos), "Line");
    const gutterClass = names(marked.has(pos), pinned.has(pos), "Gutter");
    let decoration = lineDecorations.get(lineClass);
    if (!decoration) lineDecorations.set(lineClass, (decoration = Decoration.line({ class: lineClass })));
    let marker = gutterMarkers.get(gutterClass);
    if (!marker) gutterMarkers.set(gutterClass, (marker = new ClassMarker(gutterClass)));
    lines.add(pos, pos, decoration);
    gutter.add(pos, pos, marker);
  }
  return { marks, pins, lines: lines.finish(), gutter: gutter.finish() };
}

const setLines = StateEffect.define<{ kind: LineKind; starts: number[] }>();
/**
 * The same, kept in the undo history: Ctrl+Z puts back what was there and Ctrl+Y takes it
 * away again (SPEC-040: "clear all" can be taken back).
 */
const swapLines = StateEffect.define<{ kind: LineKind; starts: number[] }>();

/**
 * Applied when an edit is undone (or done again): lines that lost their mark to that edit
 * get it back (`add`), and a line the way back would mark by mistake does not (`drop`).
 */
const restoreLines = StateEffect.define<{ kind: LineKind; add: number[]; drop: number[] }>({
  map: (value, changes) => ({
    kind: value.kind,
    add: value.add.map((pos) => changes.mapPos(pos, 1)),
    drop: value.drop.map((pos) => changes.mapPos(pos, 1)),
  }),
});

/** Where the lines are after the changes of a transaction (its effects not counted). */
function mapThrough(starts: readonly number[], tr: Transaction): readonly number[] {
  if (!starts.length || !tr.docChanged) return starts;
  const before = tr.startState.doc;
  const moved = tr.isUserEvent("move.line") ? mapMovedLines(starts, tr.changes, before, tr.newDoc) : null;
  return moved ?? mapLineStarts(starts, tr.changes, before, tr.newDoc);
}

const withLines = (starts: readonly number[], add: readonly number[], kind: LineKind): readonly number[] => {
  const all = new Set(starts);
  for (const pos of add) if (all.size < LINE_LIMITS[kind]) all.add(pos);
  return all.size === starts.length ? starts : [...all].sort((x, y) => x - y);
};

// SPEC-022 3.1: a line cut without a selection (Ctrl+X on the line) takes its mark and pin
// along, and gets them back where it is pasted, in any tab. One cut is remembered; text that
// is pasted counts as that cut when it is the same text, put in as whole lines.
let carried: { text: string; lines: { marks: boolean; pins: boolean }[] } | null = null;

function carry(state: EditorState, value: Value): typeof carried {
  const numbers: number[] = [];
  for (const range of state.selection.ranges) {
    const line = state.doc.lineAt(range.head).number;
    if (numbers[numbers.length - 1] !== line) numbers.push(line);
  }
  const marks = new Set(value.marks);
  const pins = new Set(value.pins);
  const lines = numbers.map((n) => {
    const { from } = state.doc.line(n);
    return { marks: marks.has(from), pins: pins.has(from) };
  });
  if (!lines.some((line) => line.marks || line.pins)) return null;
  return { text: numbers.map((n) => state.doc.line(n).text).join("\n"), lines };
}

/** Starts of the lines a paste brought back that were marked (or pinned) when they were cut. */
function pastedLines(tr: Transaction, kind: LineKind): number[] {
  const found: number[] = [];
  if (!carried || !tr.docChanged || !tr.isUserEvent("input.paste")) return found;
  const { text, lines } = carried;
  tr.changes.iterChanges((fromA, toA, fromB, _toB, inserted) => {
    if (fromA !== toA || inserted.length !== text.length + 1) return;
    if (tr.startState.doc.lineAt(fromA).from !== fromA || inserted.toString() !== `${text}\n`) return;
    const first = tr.newDoc.lineAt(fromB).number;
    lines.forEach((line, index) => {
      if (line[kind]) found.push(tr.newDoc.line(first + index).from);
    });
  });
  return found;
}

const field = StateField.define<Value>({
  create: () => build([], []),
  update(value, tr) {
    const next = { marks: value.marks, pins: value.pins };
    for (const kind of KINDS) {
      next[kind] = withLines(mapThrough(next[kind], tr), pastedLines(tr, kind), kind);
    }
    for (const effect of tr.effects) {
      if (effect.is(setLines) || effect.is(swapLines)) next[effect.value.kind] = effect.value.starts;
      if (!effect.is(restoreLines)) continue;
      const { kind, add, drop } = effect.value;
      const lineStart = (pos: number) => tr.newDoc.lineAt(Math.min(pos, tr.newDoc.length)).from;
      const gone = new Set(drop.map(lineStart));
      const kept = gone.size ? next[kind].filter((pos) => !gone.has(pos)) : next[kind];
      next[kind] = withLines(kept, add.map(lineStart), kind);
    }
    return next.marks === value.marks && next.pins === value.pins ? value : build(next.marks, next.pins);
  },
  provide: (f) => [
    EditorView.decorations.from(f, (value) => value.lines),
    gutterLineClass.from(f, (value) => value.gutter),
  ],
});

// What an edit takes from the marks and pins comes back with Ctrl+Z, and goes again with
// Ctrl+Y: the positions are kept with the edit in the undo history (a few numbers at most).
const restoreOnUndo = invertedEffects.of((tr) => {
  const before = tr.startState.field(field, false);
  const swaps = before ? tr.effects.filter((effect) => effect.is(swapLines)) : [];
  if (swaps.length) return swaps.map((effect) => swapLines.of({ kind: effect.value.kind, starts: [...before![effect.value.kind]] }));
  const value = tr.docChanged ? before : undefined;
  if (!value || (!value.marks.length && !value.pins.length)) return [];
  const effects = [];
  for (const kind of KINDS) {
    const old = value[kind];
    if (!old.length) continue;
    // There and back again: what does not come back by itself has to be put back.
    const back = new Set(mapLineStarts(mapThrough(old, tr), tr.changes.invertedDesc, tr.newDoc, tr.startState.doc));
    const had = new Set(old);
    const add = old.filter((pos) => !back.has(pos));
    const drop = [...back].filter((pos) => !had.has(pos));
    if (add.length || drop.length) effects.push(restoreLines.of({ kind, add, drop }));
  }
  return effects;
});

export interface LineMarksConfig {
  /** A short notice for the user (a toast). Notices with the same key replace each other. */
  notify: (text: string, key?: string) => void;
  /** The line number was right-clicked: the main window shows the choices. */
  onMenu: (view: EditorView, line: number) => void;
}
const config = Facet.define<LineMarksConfig, LineMarksConfig | null>({
  combine: (values) => values[0] ?? null,
});

const startsOf = (state: EditorState, kind: LineKind) => state.field(field, false)?.[kind] ?? [];
const toNumbers = (state: EditorState, starts: readonly number[]) => starts.map((pos) => state.doc.lineAt(pos).number);
const toStarts = (doc: Text, lines: readonly number[]) =>
  lines.filter((line) => line >= 1 && line <= doc.lines).map((line) => doc.line(line).from);

/** Marked and pinned lines of a state, as line numbers. */
export function savedLines(state: EditorState): SavedLines {
  return { marks: toNumbers(state, startsOf(state, "marks")), pins: toNumbers(state, startsOf(state, "pins")) };
}

/** Puts saved marks and pins into a new state (numbers past the end are dropped). */
export function withSavedLines(state: EditorState, saved: Partial<SavedLines> | undefined): EditorState {
  const effects = (["marks", "pins"] as const)
    .filter((kind) => saved?.[kind]?.length)
    .map((kind) => setLines.of({ kind, starts: toStarts(state.doc, saved![kind]!) }));
  return effects.length ? state.update({ effects }).state : state;
}

/** SPEC-012 3.7: what gives a state these marked and pinned lines (the same tab shown in both halves). */
export function savedLinesSpec(state: EditorState, saved: SavedLines): TransactionSpec {
  return {
    effects: (["marks", "pins"] as const).map((kind) => setLines.of({ kind, starts: toStarts(state.doc, saved[kind]) })),
  };
}

/** Start positions of the pinned lines, in order (for the band). */
export const pinnedStarts = (state: EditorState): readonly number[] => startsOf(state, "pins");
export const isLineIn = (state: EditorState, kind: LineKind, line: number): boolean =>
  line >= 1 && line <= state.doc.lines && startsOf(state, kind).includes(state.doc.line(line).from);
export const pinCount = (state: EditorState): number => startsOf(state, "pins").length;

/** True when a transaction of this update changed the marks or the pins. */
export function lineMarksChanged(update: ViewUpdate): boolean {
  return update.startState.field(field, false) !== update.state.field(field, false);
}

const LIMIT_NOTICE: Record<LineKind, string> = {
  marks: `더 하이라이트할 수 없습니다 (${LINE_LIMITS.marks}줄까지)`,
  pins: `더 고정할 수 없습니다 (${LINE_LIMITS.pins}줄까지)`,
};

/** Switches the mark or the pin of these lines (1-based numbers). */
export function toggleLineNumbers(view: EditorView, kind: LineKind, lines: readonly number[]): boolean {
  const { state } = view;
  if (!state.field(field, false)) return false;
  const next = toggleLines(startsOf(state, kind), toStarts(state.doc, lines), LINE_LIMITS[kind]);
  if (!next) {
    state.facet(config)?.notify(LIMIT_NOTICE[kind]);
    return true;
  }
  view.dispatch({ effects: setLines.of({ kind, starts: next }) });
  return true;
}

/** Every line a selection touches. A selection that ends at the start of a line leaves it out. */
function selectedLines(state: EditorState): number[] {
  const lines = new Set<number>();
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number;
    const end = state.doc.lineAt(range.to);
    const last = !range.empty && end.from === range.to && end.number > first ? end.number - 1 : end.number;
    for (let line = first; line <= last; line++) lines.add(line);
  }
  return [...lines];
}

/** SPEC-043 3.3: true when the key would take the mark (or the pin) off the line(s) of the cursor. */
export function cursorLinesAllIn(state: EditorState, kind: LineKind): boolean {
  const have = new Set(startsOf(state, kind));
  return toStarts(state.doc, selectedLines(state)).every((pos) => have.has(pos));
}

/** SPEC-022 3.4: Ctrl+H marks, Ctrl+M pins, the line(s) of the cursor. */
export const toggleMarkCommand: Command = (view) => toggleLineNumbers(view, "marks", selectedLines(view.state));
export const togglePinCommand: Command = (view) => toggleLineNumbers(view, "pins", selectedLines(view.state));

export const markCount = (state: EditorState): number => startsOf(state, "marks").length;

/** Takes every mark or pin off the tab; Ctrl+Z puts them back. Returns how many there were. */
export function clearLines(view: EditorView, kind: LineKind): number {
  const count = startsOf(view.state, kind).length;
  const spec = clearLinesSpec(view.state, kind);
  if (spec) view.dispatch(spec);
  return count;
}
/** The transaction of `clearLines`; null when there is nothing to take off. */
export function clearLinesSpec(state: EditorState, kind: LineKind): TransactionSpec | null {
  return startsOf(state, kind).length ? { effects: swapLines.of({ kind, starts: [] }) } : null;
}
/** SPEC-022 3.3: "모두 해제". Returns how many pins there were. */
export const clearPins = (view: EditorView): number => clearLines(view, "pins");

/** SPEC-022 3.2 (keys from SPEC-047): Ctrl+PageDown / PageUp, to the nearest pinned line below or above the cursor. */
export const pinJumpCommand =
  (direction: 1 | -1): Command =>
  (view) => {
    const { state } = view;
    const here = state.doc.lineAt(state.selection.main.head).from;
    const pins = startsOf(state, "pins");
    const target = direction > 0 ? pins.find((pos) => pos > here) : [...pins].reverse().find((pos) => pos < here);
    if (target === undefined) {
      state.facet(config)?.notify(direction > 0 ? "다음 고정 줄이 없습니다" : "이전 고정 줄이 없습니다");
      return true;
    }
    goToPinnedLine(view, target);
    return true;
  };

const FLASH_MS = 200;
let flashing: Animation | null = null;

/**
 * SPEC-022 3.2: puts the cursor on a pinned line and lights the line up in blue for a moment,
 * so the eye finds it. Going to another pinned line ends the light of the one before.
 */
export function goToPinnedLine(view: EditorView, pos: number): void {
  view.dispatch({
    selection: { anchor: pos },
    effects: EditorView.scrollIntoView(pos, { y: "center" }),
    userEvent: "select",
  });
  flashing?.cancel();
  flashing = null;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { node } = view.domAtPos(pos);
  const line = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(".cm-line");
  if (!line) return;
  const color = getComputedStyle(line).getPropertyValue("--pin-flash").trim() || "rgb(110 170 255 / 45%)";
  // Lit, then back to what the line looked like (no end frame: the line's own background).
  flashing = line.animate(
    [
      { backgroundColor: color, offset: 0 },
      { backgroundColor: color, offset: 0.6 },
    ],
    { duration: FLASH_MS },
  );
}

/** Line number gutter: the second press of a double click marks the line. */
export function gutterMouseDown(view: EditorView, lineFrom: number, event: MouseEvent): boolean {
  if (event.button !== 0 || event.detail !== 2) return false;
  event.preventDefault();
  return toggleLineNumbers(view, "marks", [view.state.doc.lineAt(lineFrom).number]);
}

/** Line number gutter: a right click asks the main window for the choices. */
export function gutterContextMenu(view: EditorView, lineFrom: number, event: Event): boolean {
  const menu = view.state.facet(config)?.onMenu;
  if (!menu) return false;
  event.preventDefault();
  menu(view, view.state.doc.lineAt(lineFrom).number);
  return true;
}

/** Scroll bar ticks of the marked lines. */
export const lineMarkSource: ScrollMarkSource = {
  className: "cm-scrollMark-line",
  spans: (view) => startsOf(view.state, "marks").map((pos) => ({ from: pos, to: pos })),
};

// SPEC-022 3.2: on a pinned line a faint note tells how to release it.
const pinHint = showTooltip.compute([field, "selection"], (state) => {
  const { main, ranges } = state.selection;
  if (ranges.length > 1 || !main.empty) return null;
  const pinned = startsOf(state, "pins").includes(state.doc.lineAt(main.head).from);
  return pinned ? hintNote("Ctrl+M: 줄 고정 해제", main.head) : null;
});

const CUT_NOTICE: Record<LineKind, (count: number) => string> = {
  marks: (count) => `하이라이트 ${count}줄이 해제되었습니다`,
  pins: (count) => `고정 ${count}줄이 해제되었습니다`,
};

// SPEC-022 3.1: a cut of whole lines remembers what they carried; a cut of a selection tells
// how many marks and pins went with it.
export function afterCut(tr: Transaction): void {
  if (!tr.docChanged || !tr.isUserEvent("delete.cut")) return;
  const before = tr.startState.field(field);
  if (tr.startState.selection.ranges.every((range) => range.empty)) {
    carried = carry(tr.startState, before);
    return;
  }
  carried = null;
  const after = tr.state.field(field);
  for (const kind of KINDS) {
    const lost = before[kind].length - after[kind].length;
    if (lost > 0) tr.state.facet(config)?.notify(CUT_NOTICE[kind](lost), `lineMarks-cut-${kind}`);
  }
}
const watchCuts = EditorView.updateListener.of((update) => update.transactions.forEach(afterCut));

// Something else is on the clipboard now.
const forgetOnCopy = EditorView.domEventHandlers({
  copy: () => {
    carried = null;
    return false;
  },
});

export function lineMarks(options: LineMarksConfig): Extension {
  return [field, config.of(options), pinHint, restoreOnUndo, watchCuts, forgetOnCopy];
}
