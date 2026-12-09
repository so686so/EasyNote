// SPEC-051: the line number column keeps one width, room for four digits. A document of
// 10,000 lines or more makes the numbers smaller instead of the column wider.
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

/** The digits the column has room for at the full number size. */
export const GUTTER_DIGITS = 4;

/** How much the line numbers are scaled for a document of `lines` lines (1 = full size). */
export function gutterNumberScale(lines: number): number {
  const digits = String(Math.max(1, Math.floor(lines))).length;
  return digits <= GUTTER_DIGITS ? 1 : GUTTER_DIGITS / digits;
}

/** Sets `--gutter-number-scale` on the editor, only when the number of digits changes. */
export const gutterNumberSize = ViewPlugin.fromClass(
  class {
    private scale = 0;
    constructor(private readonly view: EditorView) {
      this.sync();
    }
    update(update: ViewUpdate) {
      if (update.docChanged) this.sync();
    }
    sync() {
      const scale = gutterNumberScale(this.view.state.doc.lines);
      if (scale === this.scale) return;
      this.scale = scale;
      if (scale === 1) this.view.dom.style.removeProperty("--gutter-number-scale");
      else this.view.dom.style.setProperty("--gutter-number-scale", String(scale));
    }
  },
);

/** The size of a line number: the editor size, scaled down for long documents. */
export const GUTTER_NUMBER_FONT = "calc(var(--font-size-editor) * var(--gutter-number-scale, 1))";
/** One text line high whatever the number size, so the number stays where the line is. */
export const GUTTER_NUMBER_LINE = "calc(var(--font-size-editor) * 1.5)";
/** The column: four digits of the editor font plus the padding of a number (8px + 4px). */
export const GUTTER_WIDTH = `calc(${GUTTER_DIGITS}ch + 12px)`;
