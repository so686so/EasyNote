// SPEC-036: where the document is emphasised (**strong**, *emphasis* and the _ forms).
// Read from the markdown syntax tree, so list bullets, code, escapes and unclosed marks
// are already told apart.
import type { syntaxTree } from "@codemirror/language";
import type { EmphasisSpan } from "./findModel";

type Tree = ReturnType<typeof syntaxTree>;
type SyntaxNode = Tree["topNode"];

const isEmphasis = (name: string) => name === "Emphasis" || name === "StrongEmphasis";

/** The part between the opening and closing marks; looks through `***both***`. */
function content(node: SyntaxNode): { innerFrom: number; innerTo: number } {
  const first = node.firstChild;
  const last = node.lastChild;
  if (!first || !last || first.name !== "EmphasisMark" || last.name !== "EmphasisMark") {
    return { innerFrom: node.from, innerTo: node.to };
  }
  const only = first.nextSibling;
  if (only && isEmphasis(only.name) && only.from === first.to && only.to === last.from) {
    return content(only);
  }
  return { innerFrom: first.to, innerTo: last.from };
}

/**
 * Emphasised spans that touch `from`..`to`, in document order. Nested emphasis is
 * reported once, as the outermost span.
 */
export function emphasisSpans(tree: Tree, from: number, to: number): EmphasisSpan[] {
  const found: EmphasisSpan[] = [];
  tree.iterate({
    from,
    to,
    enter: (node) => {
      if (!isEmphasis(node.name)) return;
      found.push({ from: node.from, to: node.to, ...content(node.node) });
      return false;
    },
  });
  return found;
}
