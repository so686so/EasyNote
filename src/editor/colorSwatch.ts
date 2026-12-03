// SPEC-004 3.3: a small square in the colour of each `#RRGGBB` value.
import type { Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";

export interface ColorCode {
  /** Offset of the `#` in the text. */
  from: number;
  /** The value as written, for example `#00ff00`. */
  color: string;
}

// Exactly six hex digits, not glued to a letter or digit on either side.
const COLOR_CODE = /(?<![0-9A-Za-z])#[0-9A-Fa-f]{6}(?![0-9A-Za-z])/g;

export function findColorCodes(text: string): ColorCode[] {
  const found: ColorCode[] = [];
  for (const match of text.matchAll(COLOR_CODE)) {
    found.push({ from: match.index, color: match[0] });
  }
  return found;
}

class SwatchWidget extends WidgetType {
  constructor(private readonly color: string) {
    super();
  }
  eq(other: SwatchWidget) {
    return other.color === this.color;
  }
  toDOM() {
    const el = document.createElement("span");
    el.className = "cm-colorSwatch";
    el.style.backgroundColor = this.color;
    el.setAttribute("aria-hidden", "true");
    return el;
  }
  ignoreEvent() {
    return false;
  }
}

function build(view: EditorView): DecorationSet {
  const marks: Range<Decoration>[] = [];
  for (const { from, to } of view.visibleRanges) {
    // Whole lines, so a value cut by the edge of the visible range is still found.
    const start = view.state.doc.lineAt(from).from;
    const end = view.state.doc.lineAt(to).to;
    for (const code of findColorCodes(view.state.sliceDoc(start, end))) {
      const widget = new SwatchWidget(code.color.toLowerCase());
      marks.push(Decoration.widget({ widget, side: 1 }).range(start + code.from));
    }
  }
  return Decoration.set(marks, true);
}

export const colorSwatches = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = build(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) this.decorations = build(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);
