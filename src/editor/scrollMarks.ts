// Small ticks over the vertical scroll bar that show where marked text is in the whole
// document (REQ-58): same-text marks (SPEC-010) and find matches (SPEC-015).
import type { EditorState, Extension } from "@codemirror/state";
import { type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { findMatches, type Span } from "../find/findModel";

export interface ScrollMarkSource {
  /** CSS class of the ticks, e.g. `cm-scrollMark-find`. */
  className: string;
  /** Document ranges to mark. Called after every change that could move them. */
  spans(view: EditorView): readonly Span[];
}

const MARK_LIMIT = 1000;
const MAX_SELECTION_LENGTH = 200;
/** Shorter selections match too many places to be worth marking on the scroll bar. */
const MIN_SELECTION_CHARS = 3;

/**
 * Where the selected text occurs in the document, split into the places that are
 * selected now (`picked`) and those Ctrl+D would still add (`rest`).
 * Empty unless every selection holds the same text: at least three characters, inside
 * one line, not only spaces.
 */
export function selectionOccurrences(state: EditorState): { picked: Span[]; rest: Span[] } {
  const none = { picked: [], rest: [] };
  const { ranges, main } = state.selection;
  if (main.empty || main.to - main.from > MAX_SELECTION_LENGTH) return none;
  const text = state.sliceDoc(main.from, main.to);
  if (text.includes("\n") || !text.trim() || [...text].length < MIN_SELECTION_CHARS) return none;
  if (ranges.some((r) => state.sliceDoc(r.from, r.to) !== text)) return none;

  const picked = ranges.map((r) => ({ from: r.from, to: r.to }));
  const taken = new Set(picked.map((p) => p.from));
  const rest = findMatches(
    state.doc,
    { text, caseSensitive: true },
    0,
    state.doc.length,
    MARK_LIMIT,
  ).filter((m) => !taken.has(m.from));
  return { picked, rest };
}

/**
 * Scroll bar ticks for the selected text: selected places in strong teal, the remaining
 * occurrences in faint teal. Nothing is shown while `suppressed` (a find is active: that
 * is the more deliberate search, so its ticks take over).
 */
export function selectionMarkSources(suppressed: () => boolean): ScrollMarkSource[] {
  const get = (view: EditorView) =>
    suppressed() ? { picked: [], rest: [] } : selectionOccurrences(view.state);
  return [
    { className: "cm-scrollMark-rest", spans: (view) => get(view).rest },
    { className: "cm-scrollMark-picked", spans: (view) => get(view).picked },
  ];
}

/** Pixel rows (deduplicated) for document positions, scaled to the scroll bar track. */
export function markRows(tops: readonly number[], contentHeight: number, trackHeight: number): number[] {
  if (contentHeight <= 0 || trackHeight <= 0) return [];
  const rows = new Set<number>();
  for (const top of tops) {
    rows.add(Math.min(trackHeight - 1, Math.max(0, Math.round((top / contentHeight) * trackHeight))));
  }
  return [...rows].sort((a, b) => a - b);
}

export function scrollMarks(sources: readonly ScrollMarkSource[]): Extension {
  return ViewPlugin.fromClass(
    class {
      private readonly layer: HTMLElement;
      constructor(private readonly view: EditorView) {
        this.layer = document.createElement("div");
        this.layer.className = "cm-scrollMarks";
        this.layer.setAttribute("aria-hidden", "true");
        view.dom.append(this.layer);
        this.schedule();
      }
      update(update: ViewUpdate) {
        const effects = update.transactions.some((tr) => tr.effects.length > 0);
        if (update.docChanged || update.selectionSet || update.geometryChanged || effects) {
          this.schedule();
        }
      }
      schedule() {
        const view = this.view;
        view.requestMeasure({
          key: this,
          read: () => {
            const track = view.scrollDOM.clientHeight;
            const content = view.scrollDOM.scrollHeight;
            return {
              track,
              groups: sources.map((source) => ({
                className: source.className,
                rows: markRows(
                  source.spans(view).map((span) => view.lineBlockAt(span.from).top),
                  content,
                  track,
                ),
              })),
            };
          },
          write: ({ track, groups }) => {
            this.layer.style.height = `${track}px`;
            const ticks: HTMLElement[] = [];
            for (const group of groups) {
              for (const row of group.rows) {
                const tick = document.createElement("div");
                tick.className = `cm-scrollMark ${group.className}`;
                tick.style.top = `${row}px`;
                ticks.push(tick);
              }
            }
            this.layer.replaceChildren(...ticks);
          },
        });
      }
      destroy() {
        this.layer.remove();
      }
    },
  );
}
