// REQ-61: *emphasis*, **strong**, `code` and rule lines (---) shown the way they render.
// Not wired to any mode at the moment: the "inline" highlight mode was removed on
// 2026-12-03 and this is to become part of the custom mode (SPEC-037).
// Only the display changes: the marks are hidden, never removed, and come back while the
// cursor touches the construct.
import { syntaxTree } from "@codemirror/language";
import type { EditorState, Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";

export type FormatKind = "em" | "strong" | "code" | "hide" | "rule";

export interface FormatRange {
  from: number;
  to: number;
  kind: FormatKind;
}

const STYLED: Record<string, FormatKind> = {
  Emphasis: "em",
  StrongEmphasis: "strong",
  InlineCode: "code",
};
const MARKS = new Set(["EmphasisMark", "CodeMark"]);

/**
 * What to restyle and what to hide between `from` and `to`. "rule" is a whole rule line
 * shown as a guide line (its text is hidden separately with "hide").
 */
export function inlineFormatRanges(state: EditorState, from: number, to: number): FormatRange[] {
  const touched = (a: number, b: number) =>
    state.selection.ranges.some((range) => range.from <= b && range.to >= a);
  const found: FormatRange[] = [];

  syntaxTree(state).iterate({
    from,
    to,
    enter: (node) => {
      const kind = STYLED[node.name];
      if (kind) {
        found.push({ from: node.from, to: node.to, kind });
        if (touched(node.from, node.to)) return;
        for (let child = node.node.firstChild; child; child = child.nextSibling) {
          if (MARKS.has(child.name)) found.push({ from: child.from, to: child.to, kind: "hide" });
        }
      } else if (node.name === "HorizontalRule") {
        const line = state.doc.lineAt(node.from);
        // Only a rule that has the line to itself (not one inside a list item or quote).
        if (line.text.trim().length !== node.to - node.from) return;
        if (touched(line.from, line.to)) return;
        found.push({ from: line.from, to: line.from, kind: "rule" });
        found.push({ from: line.from, to: line.to, kind: "hide" });
      }
    },
  });
  return found;
}

const hide = Decoration.replace({});
const ruleLine = Decoration.line({ class: "cm-mdRule" });
const styled: Record<"em" | "strong" | "code", Decoration> = {
  em: Decoration.mark({ class: "cm-mdEm" }),
  strong: Decoration.mark({ class: "cm-mdStrong" }),
  code: Decoration.mark({ class: "cm-mdCode" }),
};

function build(view: EditorView): DecorationSet {
  const ranges: Range<Decoration>[] = [];
  for (const visible of view.visibleRanges) {
    for (const item of inlineFormatRanges(view.state, visible.from, visible.to)) {
      if (item.kind === "rule") ranges.push(ruleLine.range(item.from));
      else if (item.kind === "hide") ranges.push(hide.range(item.from, item.to));
      else ranges.push(styled[item.kind].range(item.from, item.to));
    }
  }
  return Decoration.set(ranges, true);
}

export const inlineFormat = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = build(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        update.selectionSet ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      ) {
        this.decorations = build(update.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);
