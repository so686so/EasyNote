// SPEC-024: folding the sections between rule lines (---, ===, ***). A section keeps its first
// line with text (its head) and the rule lines; what is below the head is folded.
// Folding does not change the text: it works on a locked tab and is not part of the undo history.
import { codeFolding, foldEffect, foldedRanges, foldGutter, foldService, unfoldEffect } from "@codemirror/language";
import { EditorState, type Extension, type StateEffect, type Text } from "@codemirror/state";
import { type Command, type EditorView, type ViewUpdate } from "@codemirror/view";

/** SPEC-024 3.1: three or more of the same mark, up to three blanks in front, blanks behind. */
const RULE = /^ {0,3}([-=*])\1{2,}[ \t]*$/;
const FENCE = /^ {0,3}```/;

export const isRuleLine = (text: string): boolean => RULE.test(text);

/** Lines between two rules (1-based line numbers). `head` is null when they are all blank. */
export interface Section {
  start: number;
  end: number;
  head: number | null;
}

/** True when there is something below the head to fold. */
export const canFoldSection = (section: Section): boolean => section.head !== null && section.end > section.head;

/**
 * SPEC-024 3.1: the sections of a text, in order. No rule line, no sections. Rule lines belong
 * to no section; lines inside a code fence are never rules.
 */
export function findSections(lines: Iterable<string>): Section[] {
  const sections: Section[] = [];
  let fenced = false;
  let sawRule = false;
  let current: Section = { start: 1, end: 0, head: null };
  let number = 0;
  for (const text of lines) {
    number++;
    if (FENCE.test(text)) fenced = !fenced;
    else if (!fenced && RULE.test(text)) {
      sawRule = true;
      if (current.end >= current.start) sections.push(current);
      current = { start: number + 1, end: number, head: null };
      continue;
    }
    current.end = number;
    if (current.head === null && text.trim() !== "") current.head = number;
  }
  if (!sawRule) return [];
  if (current.end >= current.start) sections.push(current);
  return sections;
}

interface Found {
  sections: Section[];
  byHead: Map<number, Section>;
}

// One look through a text is shared by everything that asks about it (the gutter asks for
// every line on screen after each change).
const cache = new WeakMap<Text, Found>();

function sectionsOf(doc: Text): Found {
  let found = cache.get(doc);
  if (!found) {
    const sections = findSections(doc.iterLines());
    const byHead = new Map<number, Section>();
    for (const section of sections) if (canFoldSection(section)) byHead.set(section.head!, section);
    found = { sections, byHead };
    cache.set(doc, found);
  }
  return found;
}

/** The text range a section folds: from the end of its head to the end of its last line. */
function foldRange(doc: Text, section: Section): { from: number; to: number } {
  return { from: doc.line(section.head!).to, to: doc.line(section.end).to };
}

/** SPEC-024 3.3: the section of the cursor; on a rule line, the section below it. */
function sectionAt(state: EditorState): Section | null {
  const { doc } = state;
  const line = doc.lineAt(state.selection.main.head);
  const target = isRuleLine(line.text) ? line.number + 1 : line.number;
  return sectionsOf(doc).sections.find((s) => target >= s.start && target <= s.end) ?? null;
}

function foldOf(state: EditorState, section: Section | null): { from: number; to: number } | null {
  if (!section || !canFoldSection(section)) return null;
  const range = foldRange(state.doc, section);
  let found: { from: number; to: number } | null = null;
  foldedRanges(state).between(range.from, range.from, (from, to) => {
    if (from === range.from) found = { from, to };
  });
  return found;
}

/** Why the section of the cursor cannot be folded now; null when it can. */
export function foldSectionOff(state: EditorState): string | null {
  const section = sectionAt(state);
  if (!section || !canFoldSection(section)) return "접을 구역이 없습니다";
  return foldOf(state, section) ? "이미 접혀 있습니다" : null;
}
/** Why the section of the cursor cannot be unfolded now; null when it can. */
export const unfoldSectionOff = (state: EditorState): string | null =>
  foldOf(state, sectionAt(state)) ? null : "접힌 구역이 아닙니다";

/** SPEC-024 3.3: Ctrl+Shift+[ folds the section of the cursor; the cursor goes to the end of its head. */
export const foldSectionCommand: Command = (view) => {
  if (foldSectionOff(view.state)) return true;
  const range = foldRange(view.state.doc, sectionAt(view.state)!);
  view.dispatch({ effects: foldEffect.of(range), selection: { anchor: range.from }, userEvent: "select" });
  return true;
};
/** SPEC-024 3.3: Ctrl+Shift+] unfolds it. */
export const unfoldSectionCommand: Command = (view) => {
  const range = foldOf(view.state, sectionAt(view.state));
  if (range) view.dispatch({ effects: unfoldEffect.of(range) });
  return true;
};

const foldedCount = (state: EditorState): number => foldedRanges(state).size;

/** Ranges of the sections that can be folded and are not yet. */
function unfolded(state: EditorState): { from: number; to: number }[] {
  const taken = new Set<number>();
  foldedRanges(state).between(0, state.doc.length, (from) => void taken.add(from));
  return [...sectionsOf(state.doc).byHead.values()]
    .map((section) => foldRange(state.doc, section))
    .filter((range) => !taken.has(range.from));
}

export const foldAllOff = (state: EditorState): string | null => (unfolded(state).length ? null : "접을 구역이 없습니다");
export const unfoldAllOff = (state: EditorState): string | null => (foldedCount(state) ? null : "접힌 구역이 없습니다");

/** SPEC-024 3.3: folds every section of the tab that can be folded. Returns how many. */
export function foldAll(view: EditorView): number {
  const ranges = unfolded(view.state);
  if (ranges.length) view.dispatch({ effects: ranges.map((range) => foldEffect.of(range)) });
  return ranges.length;
}
/** Unfolds every folded section of the tab. Returns how many. */
export function unfoldAll(view: EditorView): number {
  const effects: StateEffect<unknown>[] = [];
  foldedRanges(view.state).between(0, view.state.doc.length, (from, to) => void effects.push(unfoldEffect.of({ from, to })));
  if (effects.length) view.dispatch({ effects });
  return effects.length;
}

/** SPEC-024 3.5: true when a position is hidden in a folded section (the band leaves such pins out). */
export function isFolded(state: EditorState, pos: number): boolean {
  let hidden = false;
  foldedRanges(state).between(pos, pos, (from, to) => {
    if (pos > from && pos <= to) hidden = true;
  });
  return hidden;
}

/** Folded sections of a state as the line numbers of their heads, as they are saved in the session. */
export function savedFolds(state: EditorState): number[] {
  const heads: number[] = [];
  foldedRanges(state).between(0, state.doc.length, (from) => void heads.push(state.doc.lineAt(from).number));
  return heads;
}

/** SPEC-024 3.6: puts saved folds into a new state. A line that is no longer the head of a section is skipped. */
export function withSavedFolds(state: EditorState, heads: readonly number[] | undefined): EditorState {
  if (!heads?.length) return state;
  const { byHead } = sectionsOf(state.doc);
  const effects = heads.filter((head) => byHead.has(head)).map((head) => foldEffect.of(foldRange(state.doc, byHead.get(head)!)));
  return effects.length ? state.update({ effects }).state : state;
}

/** SPEC-012 3.7: what gives a state exactly these folds (the same tab shown in both halves). */
export function savedFoldsSpec(state: EditorState, heads: readonly number[]): { effects: StateEffect<unknown>[] } {
  const effects: StateEffect<unknown>[] = [];
  foldedRanges(state).between(0, state.doc.length, (from, to) => void effects.push(unfoldEffect.of({ from, to })));
  const { byHead } = sectionsOf(state.doc);
  for (const head of heads) if (byHead.has(head)) effects.push(foldEffect.of(foldRange(state.doc, byHead.get(head)!)));
  return { effects };
}

/** Most folds kept for one tab; more than any real text has. */
const SAVED_LIMIT = 1000;

/** Head line numbers read from the session file: whole numbers from 1, no repeats, in order. */
export function parseSavedFolds(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const heads = new Set<number>();
  for (const item of raw) if (typeof item === "number" && Number.isInteger(item) && item >= 1) heads.add(item);
  return [...heads].sort((x, y) => x - y).slice(0, SAVED_LIMIT);
}

/** True when a transaction of this update folded or unfolded something. */
export function foldsChanged(update: ViewUpdate): boolean {
  return foldedRanges(update.startState) !== foldedRanges(update.state);
}

// SPEC-024 3.5: Delete at the end of a folded head, or Backspace in front of the rule below it,
// unfolds the section instead of taking away hidden text.
const unfoldBeforeDelete = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !(tr.isUserEvent("delete.forward") || tr.isUserEvent("delete.backward"))) return tr;
  if (!tr.startState.selection.ranges.every((range) => range.empty)) return tr;
  const folded = foldedRanges(tr.startState);
  if (!folded.size) return tr;
  const touched: StateEffect<unknown>[] = [];
  tr.changes.iterChangedRanges((fromA, toA) => {
    folded.between(fromA, toA, (from, to) => {
      if (fromA <= to && toA >= from) touched.push(unfoldEffect.of({ from, to }));
    });
  });
  return touched.length ? { effects: touched } : tr;
});

// SPEC-024 3.6: a folded section whose range changed (a rule taken away or put in, its head
// deleted) is unfolded, so that no text stays hidden that no longer belongs to the section.
const unfoldChangedSections = EditorState.transactionExtender.of((tr) => {
  if (!tr.docChanged) return null;
  const folded = foldedRanges(tr.startState);
  if (!folded.size) return null;
  const { byHead } = sectionsOf(tr.newDoc);
  const effects: StateEffect<unknown>[] = [];
  folded.map(tr.changes).between(0, tr.newDoc.length, (from, to) => {
    const section = byHead.get(tr.newDoc.lineAt(from).number);
    const range = section && foldRange(tr.newDoc, section);
    if (!range || range.from !== from || range.to !== to) effects.push(unfoldEffect.of({ from, to }));
  });
  return effects.length ? { effects } : null;
});

/** SPEC-024 3.2: `… 12줄` behind the head of a folded section; a click unfolds it. */
function placeholder(_view: EditorView, onclick: (event: Event) => void, count: number): HTMLElement {
  const element = document.createElement("span");
  element.className = "cm-foldPlaceholder";
  element.textContent = `… ${count}줄`;
  element.addEventListener("mousedown", (event) => event.preventDefault());
  element.addEventListener("click", onclick);
  return element;
}

/** SPEC-024 3.4: the button beside the line numbers. The open one is shown only while the mouse is over them. */
function marker(open: boolean): HTMLElement {
  const element = document.createElement("span");
  element.className = open ? "cm-foldMarker cm-foldMarker-open" : "cm-foldMarker cm-foldMarker-closed";
  element.textContent = open ? "⌄" : "›";
  return element;
}

export const sectionFolding: Extension = [
  foldService.of((state, lineStart) => {
    const section = sectionsOf(state.doc).byHead.get(state.doc.lineAt(lineStart).number);
    return section ? foldRange(state.doc, section) : null;
  }),
  codeFolding({
    preparePlaceholder: (state, range) => state.doc.lineAt(range.to).number - state.doc.lineAt(range.from).number,
    placeholderDOM: placeholder,
  }),
  foldGutter({ markerDOM: marker }),
  unfoldBeforeDelete,
  unfoldChangedSections,
];
