// The small translucent note above the cursor that tells what a key does here (table cells,
// SPEC-008 3.7; the two parts of a link, SPEC-005 3.5). Styled in theme.css (.cm-hint-note).
import type { Tooltip } from "@codemirror/view";

// One `create` function per text: the editor keeps the note in place while only its position
// changes, and builds a new one when the text does.
const creators = new Map<string, Tooltip["create"]>();

export function hintNote(text: string, pos: number): Tooltip {
  let create = creators.get(text);
  if (!create) {
    create = () => {
      const dom = document.createElement("div");
      dom.className = "cm-hint-note";
      dom.textContent = text;
      return { dom };
    };
    creators.set(text, create);
  }
  return { pos, above: true, create };
}
