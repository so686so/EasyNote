// SPEC-005 3.5: after the palette put a link or an image in, Tab moves from the square
// brackets to the round ones and then out; Shift+Tab goes back. A note above the cursor says
// so. It ends when the cursor leaves the link.
import { EditorSelection, StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { showTooltip, type Command } from "@codemirror/view";
import { hintNote } from "./hintNote";
import { currentSuggestion, suggestionField } from "./wordSuggest";

const startEffect = StateEffect.define<number>();
const endEffect = StateEffect.define<null>();

/** Starts the Tab stops for the link whose `[` is at `bracket` (in the text after the change). */
export const startLinkFields = (bracket: number) => startEffect.of(bracket);

interface Parts {
  /** Inside the square brackets. */
  textFrom: number;
  textTo: number;
  /** Inside the round brackets. */
  urlFrom: number;
  urlTo: number;
  /** Behind the closing round bracket. */
  end: number;
}

const LINK = /^\[([^\]\n]*)\]\(([^)\n]*)\)/;

function partsAt(state: EditorState, bracket: number): Parts | null {
  if (bracket < 0 || bracket >= state.doc.length) return null;
  const line = state.doc.lineAt(bracket);
  const found = LINK.exec(line.text.slice(bracket - line.from));
  if (!found) return null;
  const textFrom = bracket + 1;
  const textTo = textFrom + found[1].length;
  const urlFrom = textTo + 2;
  const urlTo = urlFrom + found[2].length;
  return { textFrom, textTo, urlFrom, urlTo, end: urlTo + 1 };
}

/** The link the single selection is in, or null (then the Tab stops are over). */
function current(state: EditorState, bracket: number): Parts | null {
  if (state.readOnly || state.selection.ranges.length !== 1) return null;
  const parts = partsAt(state, bracket);
  const { from, to } = state.selection.main;
  return parts && from >= parts.textFrom && to <= parts.urlTo ? parts : null;
}

/** Position of the `[` of the link being filled in, or -1. */
const linkField = StateField.define<number>({
  create: () => -1,
  update(value, tr) {
    let bracket = value < 0 ? -1 : tr.changes.mapPos(value, 1);
    for (const effect of tr.effects) {
      if (effect.is(startEffect)) bracket = effect.value;
      if (effect.is(endEffect)) bracket = -1;
    }
    return bracket >= 0 && current(tr.state, bracket) ? bracket : -1;
  },
});

const partsOf = (state: EditorState): Parts | null => {
  const bracket = state.field(linkField, false) ?? -1;
  return bracket < 0 ? null : current(state, bracket);
};

export const linkFieldsActive = (state: EditorState) => partsOf(state) !== null;

const inText = (state: EditorState, parts: Parts) => state.selection.main.head <= parts.textTo;

/** The note for the cursor of `state`, or null. */
export function linkHintAt(state: EditorState): string | null {
  const parts = partsOf(state);
  if (!parts) return null;
  return inText(state, parts) ? "Tab 주소 칸으로" : "Tab 링크 밖으로 · Shift+Tab 글 칸으로";
}

/** Tab: from the text to the address, from the address out of the link. */
export const nextLinkField: Command = (view) => {
  const parts = partsOf(view.state);
  if (!parts) return false;
  view.dispatch(
    inText(view.state, parts)
      ? { selection: EditorSelection.range(parts.urlFrom, parts.urlTo), scrollIntoView: true }
      : { selection: EditorSelection.cursor(parts.end), scrollIntoView: true },
  );
  return true;
};

/** Shift+Tab: from the address back to the text. In the text it does nothing. */
export const previousLinkField: Command = (view) => {
  const parts = partsOf(view.state);
  if (!parts) return false;
  if (!inText(view.state, parts)) {
    view.dispatch({ selection: EditorSelection.range(parts.textFrom, parts.textTo), scrollIntoView: true });
  }
  return true;
};

/** Esc: the Tab stops and the note go away; the text stays. */
export const endLinkFields: Command = (view) => {
  if (!partsOf(view.state)) return false;
  view.dispatch({ effects: endEffect.of(null) });
  return true;
};

export const linkFields: Extension = [
  linkField,
  showTooltip.compute(["selection", linkField, suggestionField], (state) => {
    // A suggested word has its own note and goes first.
    if (currentSuggestion(state)) return null;
    const text = linkHintAt(state);
    return text ? hintNote(text, state.selection.main.head) : null;
  }),
];
