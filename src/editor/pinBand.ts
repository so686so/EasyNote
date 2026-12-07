// SPEC-022 3.2: the band at the top of the text that keeps showing pinned lines which were
// scrolled past, and the one row at the bottom that shows the nearest pinned line further
// down. Both lie over the text; nothing is pushed away.
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { goToPinnedLine, pinnedStarts } from "./lineMarks";
import { isFolded } from "./sectionFold";

/** Longest text kept for one row; the band cuts what does not fit. */
const ROW_CHARS = 400;

/**
 * How many pinned lines are in the band. A line joins it once its top goes behind the band
 * (or the top edge); the band never takes more than `maxHeight`.
 */
export function stuckCount(tops: readonly number[], scrollTop: number, rowHeight: number, maxHeight: number): number {
  let count = 0;
  while (count < tops.length && tops[count] < scrollTop + count * rowHeight && (count + 1) * rowHeight <= maxHeight) {
    count++;
  }
  return count;
}

/**
 * Which pinned line the row at the bottom shows: the first one that starts in the last row
 * of the visible text (where the row itself would cover it) or further down. -1 if none.
 */
export function lowerPin(tops: readonly number[], scrollTop: number, viewHeight: number, rowHeight: number): number {
  return tops.findIndex((top) => top >= scrollTop + viewHeight - rowHeight);
}

interface Row {
  pos: number;
  number: number;
  text: string;
}

const plugin = ViewPlugin.fromClass(
  class {
    private readonly band = document.createElement("div");
    private readonly lower = document.createElement("div");
    private readonly onScroll: () => void;
    /** Heights of the two bands now, for the scroll margins. */
    height = 0;
    lowerHeight = 0;
    private shown = "";

    constructor(private readonly view: EditorView) {
      this.band.className = "cm-pinBand";
      this.lower.className = "cm-pinBand cm-pinBand-lower";
      for (const band of [this.band, this.lower]) {
        band.hidden = true;
        // Pressing a row must not take the focus out of the text.
        band.addEventListener("mousedown", (event) => {
          event.preventDefault();
          const row = (event.target as Element).closest<HTMLElement>(".cm-pinRow");
          if (!row || event.button !== 0) return;
          goToPinnedLine(view, Math.min(Number(row.dataset.pos), view.state.doc.length));
          view.focus();
        });
        view.dom.append(band);
      }
      this.onScroll = () => this.schedule();
      view.scrollDOM.addEventListener("scroll", this.onScroll, { passive: true });
      this.schedule();
    }

    update(update: ViewUpdate) {
      const effects = update.transactions.some((tr) => tr.effects.length > 0);
      if (update.docChanged || update.geometryChanged || effects) this.schedule();
    }

    schedule() {
      const view = this.view;
      view.requestMeasure({
        key: this,
        read: () => {
          // SPEC-024 3.5: a pinned line hidden in a folded section is not shown in the bands.
          const pins = pinnedStarts(view.state).filter((pos) => !isFolded(view.state, pos));
          if (!pins.length) return null;
          const rowHeight = view.defaultLineHeight;
          const scroller = view.scrollDOM;
          const tops = pins.map((pos) => view.lineBlockAt(pos).top);
          const count = stuckCount(tops, scroller.scrollTop, rowHeight, scroller.clientHeight / 2);
          const below = lowerPin(tops, scroller.scrollTop, scroller.clientHeight, rowHeight);
          const row = (pos: number): Row => {
            const line = view.state.doc.lineAt(pos);
            return { pos, number: line.number, text: line.text.slice(0, ROW_CHARS) };
          };
          return {
            rowHeight,
            gutter: view.contentDOM.offsetLeft,
            rows: pins.slice(0, count).map(row),
            below: below >= count ? [row(pins[below])] : [],
            // Above the sideways scroll bar, if there is one.
            inset: scroller.offsetHeight - scroller.clientHeight,
          };
        },
        write: (measured) => {
          const rows = measured?.rows ?? [];
          const below = measured?.below ?? [];
          this.height = measured ? rows.length * measured.rowHeight : 0;
          this.lowerHeight = measured ? below.length * measured.rowHeight : 0;
          const key = measured ? JSON.stringify(measured) : "";
          if (key === this.shown) return;
          this.shown = key;
          const element = (row: Row) => {
            const item = document.createElement("div");
            item.className = "cm-pinRow";
            item.dataset.pos = String(row.pos);
            item.style.height = `${measured!.rowHeight}px`;
            const number = document.createElement("span");
            number.className = "cm-pinRow-number";
            number.style.width = `${measured!.gutter}px`;
            number.textContent = String(row.number);
            const text = document.createElement("span");
            text.className = "cm-pinRow-text";
            text.textContent = row.text;
            item.append(number, text);
            return item;
          };
          this.band.hidden = rows.length === 0;
          this.band.replaceChildren(...rows.map(element));
          this.lower.hidden = below.length === 0;
          this.lower.style.bottom = `${measured?.inset ?? 0}px`;
          this.lower.replaceChildren(...below.map(element));
        },
      });
    }

    destroy() {
      this.view.scrollDOM.removeEventListener("scroll", this.onScroll);
      this.band.remove();
      this.lower.remove();
    }
  },
  {
    // The cursor is never scrolled to a place behind a band.
    provide: (self) =>
      EditorView.scrollMargins.of((view) => {
        const bands = view.plugin(self);
        return { top: bands?.height ?? 0, bottom: bands?.lowerHeight ?? 0 };
      }),
  },
);

export const pinBand = plugin;
