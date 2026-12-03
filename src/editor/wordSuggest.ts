// SPEC-017: suggests the rest of a word that is already in the tab, as faint text behind
// the cursor. Tab takes it, Esc turns it down, and a tap on Ctrl shows the next candidate.
// No word list is kept: the text is searched when a character is typed.
import { Facet, StateEffect, StateField, type EditorState, type Extension, type Transaction } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  showTooltip,
  ViewPlugin,
  WidgetType,
  type Command,
  type DecorationSet,
  type Tooltip,
} from "@codemirror/view";

import { DEFAULT_SUGGEST_LANGUAGES, suggestLanguageOf, type SuggestLanguages } from "./suggestLanguages";

/**
 * SPEC-017 3.6: which languages get suggestions. The editor sets it from the saved settings
 * (a compartment in editor.ts), so that the settings window only has to change one value.
 */
export const suggestLanguages = Facet.define<SuggestLanguages, SuggestLanguages>({
  combine: (values) => values[0] ?? DEFAULT_SUGGEST_LANGUAGES,
});

const ALL_LANGUAGES: SuggestLanguages = { english: true, hangul: true };

/** Characters typed before a suggestion is made. */
const MIN_PREFIX = 2;

const WORD_CHAR = /[\p{L}\p{N}_]/u;
const ONLY_DIGITS = /^\p{N}+$/u;
const isWordChar = (char: string | undefined) => char !== undefined && WORD_CHAR.test(char);

/** Start of the word that ends at `cursor`. */
function wordStart(text: string, cursor: number): number {
  let start = cursor;
  while (start > 0 && isWordChar(text[start - 1])) start--;
  return start;
}

/**
 * SPEC-017 3.2: what can be suggested behind `cursor`: the rest of every word of `text` that
 * starts with the word being typed (upper and lower case alike), the nearest first. Words
 * that would put the same characters in count once. Nothing when the language of the word
 * being typed is switched off in `languages`.
 */
export function suggestionsAt(text: string, cursor: number, languages = ALL_LANGUAGES): string[] {
  if (isWordChar(text[cursor])) return [];
  const start = wordStart(text, cursor);
  if (cursor - start < MIN_PREFIX) return [];
  if (!languages[suggestLanguageOf(text.slice(start, cursor))]) return [];
  // Not while an address is being typed.
  let token = start;
  while (token > 0 && !/\s/.test(text[token - 1])) token--;
  if (text.slice(token, start).includes("://")) return [];

  // Lower case can change the length of a few characters; then case is not ignored.
  const lower = text.toLowerCase();
  const haystack = lower.length === text.length ? lower : text;
  const prefix = haystack.slice(start, cursor);

  const nearest = new Map<string, number>();
  for (let at = haystack.indexOf(prefix); at >= 0; at = haystack.indexOf(prefix, at + 1)) {
    if (at === start || isWordChar(text[at - 1])) continue;
    let end = at + prefix.length;
    while (isWordChar(text[end])) end++;
    if (end === at + prefix.length || ONLY_DIGITS.test(text.slice(at, end))) continue;
    const rest = text.slice(at + prefix.length, end);
    // Half a step is taken off before the cursor: at the same distance that side wins.
    const distance = at < start ? start - end - 0.5 : at - cursor;
    const known = nearest.get(rest);
    if (known === undefined || distance < known) nearest.set(rest, distance);
  }
  return [...nearest.entries()].sort((a, b) => a[1] - b[1]).map(([rest]) => rest);
}

/** The first of suggestionsAt, or null. */
export function suggestionAt(text: string, cursor: number): string | null {
  return suggestionsAt(text, cursor)[0] ?? null;
}

interface Suggestion {
  /** The candidates, nearest first; empty when nothing is shown. */
  items: readonly string[];
  /** The candidate shown. */
  index: number;
  /** The cursor position the faint text is shown at. */
  pos: number;
  /** Start of the word whose suggestion was turned down with Esc, or -1. */
  rejected: number;
  /** The note above the faint text. */
  tooltip: Tooltip | null;
}

/**
 * SPEC-017 3.3: "1/3 · Ctrl 다음 · Tab 완성 · Esc 취소" above the cursor (below it when there
 * is no room); only the keys when there is a single candidate.
 */
function countNote(items: readonly string[], index: number, pos: number): Tooltip | null {
  if (!items.length) return null;
  const keys = "Tab 완성 · Esc 취소";
  const text = items.length > 1 ? `${index + 1}/${items.length} · Ctrl 다음 · ${keys}` : keys;
  return {
    pos,
    above: true,
    create: () => {
      const dom = document.createElement("div");
      dom.className = "cm-word-suggestion-count";
      dom.textContent = text;
      return { dom };
    },
  };
}

const make = (items: readonly string[], index: number, pos: number, rejected: number): Suggestion => ({
  items,
  index,
  pos,
  rejected,
  tooltip: countNote(items, index, pos),
});
const none = (rejected: number) => make([], 0, 0, rejected);

const rejectEffect = StateEffect.define<null>();
const clearEffect = StateEffect.define<null>();
const nextEffect = StateEffect.define<null>();
/** The effect that shows the next candidate (for tests; the app uses nextSuggestion). */
export const nextCandidate = () => nextEffect.of(null);

function compute(tr: Transaction, rejected: number): Suggestion {
  const { state } = tr;
  const range = state.selection.main;
  if (state.readOnly || state.selection.ranges.length !== 1 || !range.empty) return none(rejected);
  const text = state.doc.toString();
  // Turned down: nothing more for this word. Another word forgets about it.
  if (wordStart(text, range.head) === rejected) return none(rejected);
  return make(suggestionsAt(text, range.head, state.facet(suggestLanguages)), 0, range.head, -1);
}

/** Exported so that other notes (the table hint) can step aside for a suggestion. */
export const suggestionField = StateField.define<Suggestion>({
  create: () => none(-1),
  update(value, tr) {
    const rejected = value.rejected < 0 ? -1 : tr.changes.mapPos(value.rejected, -1);
    for (const effect of tr.effects) {
      if (effect.is(rejectEffect)) {
        const head = tr.state.selection.main.head;
        const line = tr.state.doc.lineAt(head);
        return none(line.from + wordStart(line.text, head - line.from));
      }
      if (effect.is(clearEffect)) return none(rejected);
      if (effect.is(nextEffect) && value.items.length > 1) {
        return make(value.items, (value.index + 1) % value.items.length, value.pos, value.rejected);
      }
    }
    // Only typing and deleting make a suggestion; anything else removes it.
    if (tr.docChanged && (tr.isUserEvent("input.type") || tr.isUserEvent("delete"))) return compute(tr, rejected);
    if (tr.docChanged || tr.selection) {
      return value.items.length || rejected !== value.rejected ? none(rejected) : value;
    }
    return value;
  },
  provide: (field) => [
    EditorView.decorations.from(field, (value): DecorationSet =>
      value.items.length
        ? Decoration.set(Decoration.widget({ widget: new GhostText(value.items[value.index]), side: 1 }).range(value.pos))
        : Decoration.none,
    ),
    showTooltip.from(field, (value) => value.tooltip),
  ],
});

class GhostText extends WidgetType {
  constructor(readonly text: string) {
    super();
  }
  eq(other: GhostText) {
    return other.text === this.text;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-word-suggestion";
    span.textContent = this.text;
    return span;
  }
  ignoreEvent() {
    return false;
  }
}

const valueOf = (state: EditorState) => state.field(suggestionField, false);

/** The text suggested in `state` right now, or "". */
export const currentSuggestion = (state: EditorState): string => {
  const value = valueOf(state);
  return value?.items[value.index] ?? "";
};

/** How many candidates there are in `state` and which one is shown (from 1); 0 when none. */
export const suggestionCount = (state: EditorState): { shown: number; of: number } => {
  const value = valueOf(state);
  return value?.items.length ? { shown: value.index + 1, of: value.items.length } : { shown: 0, of: 0 };
};

/** SPEC-017 3.1: Tab puts the suggested text in. Not handled when nothing is suggested. */
export const acceptSuggestion: Command = (view) => {
  const text = currentSuggestion(view.state);
  if (!text || view.state.readOnly) return false;
  const { pos } = valueOf(view.state)!;
  view.dispatch({
    changes: { from: pos, insert: text },
    selection: { anchor: pos + text.length },
    scrollIntoView: true,
    userEvent: "input.complete",
  });
  return true;
};

/** SPEC-017 3.1: Esc turns the suggestion down for the word being typed. */
export const rejectSuggestion: Command = (view) => {
  if (!currentSuggestion(view.state)) return false;
  view.dispatch({ effects: rejectEffect.of(null) });
  return true;
};

/** Removes the suggestion without turning the word down (something else takes the screen). */
export const clearSuggestion: Command = (view) => {
  if (!currentSuggestion(view.state)) return false;
  view.dispatch({ effects: clearEffect.of(null) });
  return true;
};

/** SPEC-017 3.3: shows the next candidate, the first one after the last. */
export const nextSuggestion: Command = (view) => {
  if (suggestionCount(view.state).of < 2) return false;
  view.dispatch({ effects: nextEffect.of(null) });
  return true;
};

const isCtrl = (event: KeyboardEvent) => event.key === "Control" || event.code.startsWith("Control");

/**
 * A tap on Ctrl alone (down and up with nothing in between) shows the next candidate.
 * Ctrl held for a shortcut or a click is not a tap. The keys are listened to on the element
 * itself: the editor passes no key events on while 한글 is being composed.
 */
const ctrlTap = ViewPlugin.define((view) => {
  let armed = false;
  const down = (event: KeyboardEvent) => {
    if (!isCtrl(event)) armed = false;
    else if (!event.repeat) {
      armed = !event.shiftKey && !event.altKey && !event.metaKey && suggestionCount(view.state).of > 1;
    }
  };
  const up = (event: KeyboardEvent) => {
    if (isCtrl(event) && armed) nextSuggestion(view);
    armed = false;
  };
  const disarm = () => {
    armed = false;
  };
  const target = view.contentDOM;
  target.addEventListener("keydown", down);
  target.addEventListener("keyup", up);
  target.addEventListener("mousedown", disarm);
  target.addEventListener("blur", disarm);
  return {
    destroy() {
      target.removeEventListener("keydown", down);
      target.removeEventListener("keyup", up);
      target.removeEventListener("mousedown", disarm);
      target.removeEventListener("blur", disarm);
    },
  };
});

/** A tab that is shown again (its state was put back into the view) starts without one. */
const clearOnReturn = ViewPlugin.define((view) => {
  if (currentSuggestion(view.state)) {
    queueMicrotask(() => {
      if (currentSuggestion(view.state)) view.dispatch({ effects: clearEffect.of(null) });
    });
  }
  return {};
});

export const wordSuggestion: Extension = [suggestionField, clearOnReturn, ctrlTap];
