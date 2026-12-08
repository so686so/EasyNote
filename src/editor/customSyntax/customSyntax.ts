// SPEC-037: the Custom Syntax mode. Paints the lines on screen by the rules of classify.ts;
// the colours are CSS variables (`--cs-<item>`), so changing a colour needs no repaint.
import { syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { type Extension, Facet, RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { codeHighlighter, codeStyleModule } from "../markdownLanguage";
import { paintRange } from "./classify";
import { type CustomRules, ITEMS, rulesOf } from "./rules";

/** The rules in use; one value for all tabs, set by the editor (like the highlight mode). */
const customRules = Facet.define<CustomRules, CustomRules>({
  combine: (values) => values[0] ?? rulesOf({}),
});

const marks = new Map<string, Decoration>();
function markFor(cls: string): Decoration {
  let mark = marks.get(cls);
  if (!mark) {
    mark = cls.startsWith("hex:")
      ? Decoration.mark({ attributes: { style: `color: ${cls.slice(4)}` } })
      : Decoration.mark({ class: cls });
    marks.set(cls, mark);
  }
  return mark;
}

function build(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const rules = view.state.facet(customRules);
  let last = -1;
  for (const { from, to } of view.visibleRanges) {
    // Visible ranges can share a line (a fold in between); a line is painted once.
    const start = Math.max(from, last + 1);
    if (start > to) continue;
    for (const paint of paintRange(view.state, start, to, rules)) builder.add(paint.from, paint.to, markFor(paint.cls));
    last = view.state.doc.lineAt(to).to;
  }
  return builder.finish();
}

const painter = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = build(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state) ||
        update.startState.facet(customRules) !== update.state.facet(customRules)
      ) {
        this.decorations = build(update.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

// 3.5: the default colours, behind the variables the settings window sets.
const styles: Record<string, { color: string }> = {};
for (const item of ITEMS) {
  if (item.color) styles[`.cs-${item.id}`] = { color: `var(--cs-${item.id}, ${item.color})` };
  if (item.inner) styles[`.cs-${item.id}-in`] = { color: `var(--cs-${item.id}-in, ${item.inner})` };
}
const theme = EditorView.baseTheme(styles);

/** What the Custom Syntax mode adds: the rule colours, and code colours inside blocks (3.1 2). */
export function customSyntaxHighlighting(rules: CustomRules): Extension {
  return [
    customRules.of(rules),
    painter,
    theme,
    syntaxHighlighting(codeHighlighter),
    codeStyleModule,
  ];
}
