// SPEC-010: Ctrl+D adds the next place where the selected text occurs. Every occurrence
// counts, also inside longer words, so it selects exactly what the match highlight shows.
import { SearchCursor } from "@codemirror/search";
import { EditorSelection, type Text } from "@codemirror/state";
import { EditorView, type Command } from "@codemirror/view";

export interface Span {
  from: number;
  to: number;
}

/**
 * The first occurrence of `query` at or after `start` that does not overlap a span in
 * `taken`, continuing from the top of the document when the end is reached.
 */
export function nextOccurrence(
  doc: Text,
  query: string,
  start: number,
  taken: readonly Span[],
): Span | null {
  if (!query) return null;
  const free = (from: number, to: number) => !taken.some((s) => s.from < to && s.to > from);
  for (const [from, to] of [
    [start, doc.length],
    [0, start],
  ]) {
    const cursor = new SearchCursor(doc, query, from, to);
    for (cursor.next(); !cursor.done; cursor.next()) {
      const { from: matchFrom, to: matchTo } = cursor.value;
      if (free(matchFrom, matchTo)) return { from: matchFrom, to: matchTo };
    }
  }
  return null;
}

export const selectNextMatch: Command = (view) => {
  const { state } = view;
  const { ranges, main } = state.selection;

  // No selection yet: select the word under each cursor.
  if (ranges.some((r) => r.empty)) {
    const selection = EditorSelection.create(
      ranges.map((r) => (r.empty ? (state.wordAt(r.head) ?? r) : r)),
      state.selection.mainIndex,
    );
    if (selection.eq(state.selection)) return false;
    view.dispatch({ selection });
    return true;
  }

  const query = state.sliceDoc(main.from, main.to);
  if (ranges.some((r) => state.sliceDoc(r.from, r.to) !== query)) return false;
  const found = nextOccurrence(state.doc, query, main.to, ranges);
  if (!found) return false;
  view.dispatch({
    selection: state.selection.addRange(EditorSelection.range(found.from, found.to), true),
    effects: EditorView.scrollIntoView(found.to),
  });
  return true;
};
