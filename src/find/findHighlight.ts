// SPEC-015 3.1: marks every match of the current query in the visible part of the document.
// The query lives outside the editor state because it is shared by all five tabs.
import { RangeSetBuilder, StateEffect, type Extension } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { findMatches, type FindQuery } from "./findModel";

/** Dispatch after the query changed or the find panel opened or closed. */
export const refreshFind = StateEffect.define<null>();

const matchMark = Decoration.mark({ class: "cm-findMatch" });
const currentMark = Decoration.mark({ class: "cm-findMatch cm-findMatch-current" });

export interface FindHighlightOptions {
  /** The query to mark, or null while the find panel is closed. */
  query: () => FindQuery | null;
  /** Called when the document or selection changed (the count label depends on both). */
  onChange: () => void;
}

export function findHighlight(options: FindHighlightOptions): Extension {
  const build = (view: EditorView): DecorationSet => {
    const query = options.query();
    if (!query?.text) return Decoration.none;
    const { from: selFrom, to: selTo } = view.state.selection.main;
    const builder = new RangeSetBuilder<Decoration>();
    for (const range of view.visibleRanges) {
      // Start a little earlier so a match that begins just above the viewport is found.
      const from = Math.max(0, range.from - query.text.length);
      for (const m of findMatches(view.state.doc, query, from, range.to)) {
        builder.add(m.from, m.to, m.from === selFrom && m.to === selTo ? currentMark : matchMark);
      }
    }
    return builder.finish();
  };

  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view);
      }
      update(update: ViewUpdate) {
        const refreshed = update.transactions.some((tr) => tr.effects.some((e) => e.is(refreshFind)));
        if (refreshed || update.docChanged || update.viewportChanged || update.selectionSet) {
          this.decorations = build(update.view);
        }
        if (update.docChanged || update.selectionSet) options.onChange();
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}
