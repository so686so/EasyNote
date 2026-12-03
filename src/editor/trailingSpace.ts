// SPEC-030: blanks at line ends. The ones Ctrl+S would remove are marked red, and
// `trimTrailingSpace` removes exactly those — both use `removableTail`, so what is red
// and what gets removed are always the same.
import { isolateHistory } from "@codemirror/commands";
import { type ChangeSpec, type EditorState, type Extension, RangeSetBuilder } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";

export interface Tail {
  /** Offset in the line where the blanks at its end start. */
  runFrom: number;
  /** Offset from which they would be removed (up to the line end). */
  from: number;
}

/**
 * The blanks at the end of a line and how much of them is removable, or null when
 * nothing is. Two or more spaces after text are markdown's line break: two are kept.
 * A tab among them, or a line of blanks only, is removed entirely.
 */
export function removableTail(text: string): Tail | null {
  let runFrom = text.length;
  while (runFrom > 0 && (text[runFrom - 1] === " " || text[runFrom - 1] === "\t")) runFrom--;
  if (runFrom === text.length) return null;
  if (runFrom === 0) return { runFrom, from: 0 };
  const length = text.length - runFrom;
  const onlySpaces = !text.includes("\t", runFrom);
  if (onlySpaces && length >= 2) return length === 2 ? null : { runFrom, from: runFrom + 2 };
  return { runFrom, from: runFrom };
}

/** Document ranges to remove in the lines from..to. Blanks a cursor touches are left alone. */
function removable(state: EditorState, from: number, to: number): { from: number; to: number }[] {
  const heads = state.selection.ranges.map((r) => r.head);
  const result: { from: number; to: number }[] = [];
  for (let pos = from; pos <= to; ) {
    const line = state.doc.lineAt(pos);
    const tail = removableTail(line.text);
    if (tail) {
      const runFrom = line.from + tail.runFrom;
      if (!heads.some((head) => head >= runFrom && head <= line.to)) {
        result.push({ from: line.from + tail.from, to: line.to });
      }
    }
    pos = line.to + 1;
  }
  return result;
}

/** The change that removes the removable line-end blanks of the whole document, or null. */
export function trimChange(state: EditorState): { changes: ChangeSpec[]; lines: number } | null {
  const ranges = removable(state, 0, state.doc.length);
  return ranges.length ? { changes: ranges, lines: ranges.length } : null;
}

/** Removes the blanks in one undo step. Returns the number of lines cleaned. */
export function trimTrailingSpace(view: EditorView): number {
  // A change during an unfinished 한글 composition would break it; then only save.
  if (view.state.readOnly || view.composing) return 0;
  const trim = trimChange(view.state);
  if (!trim) return 0;
  view.dispatch({
    changes: trim.changes,
    annotations: isolateHistory.of("full"),
    userEvent: "delete.trim",
  });
  return trim.lines;
}

const mark = Decoration.mark({ class: "cm-trailingSpace" });

/** Marks the removable blanks in the visible part of the document. */
export const trailingSpaceMarks: Extension = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = this.build(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged || update.selectionSet) {
        this.decorations = this.build(update.view);
      }
    }
    build(view: EditorView): DecorationSet {
      const builder = new RangeSetBuilder<Decoration>();
      for (const visible of view.visibleRanges) {
        for (const range of removable(view.state, visible.from, visible.to)) {
          builder.add(range.from, range.to, mark);
        }
      }
      return builder.finish();
    }
  },
  { decorations: (plugin) => plugin.decorations },
);
