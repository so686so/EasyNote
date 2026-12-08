// SPEC-034: tags of our own for the hand-made grammars, kept apart so the first bundle can
// colour them without loading the grammars.
import { Tag } from "@lezer/highlight";

/** The comma between CSV columns: drawn like the markdown syntax marks. */
export const csvSeparator = Tag.define();
