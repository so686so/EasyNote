// SPEC-034 3.3: CSV has no official grammar. Each column takes the next colour in turn,
// commas are syntax marks, and a comma inside double quotes does not split the column.
import type { StreamParser } from "@codemirror/language";
import { csvSeparator } from "./tags";

/** Column colours in turn: sky, orange, green, yellow, teal, pink (codeHighlight in markdownLanguage.ts). */
const COLUMNS = ["propertyName", "string", "number", "variableName.function", "typeName", "controlKeyword"];

export const csv: StreamParser<{ column: number }> = {
  name: "csv",
  startState: () => ({ column: 0 }),
  token(stream, state) {
    if (stream.sol()) state.column = 0;
    if (stream.eat(",")) {
      state.column++;
      return "csvSeparator";
    }
    if (stream.peek() === '"') {
      stream.next();
      while (!stream.eol()) {
        if (stream.next() !== '"') continue;
        if (stream.peek() === '"') stream.next(); // "" is a quote inside the column
        else break;
      }
      stream.eatWhile(/[^,]/);
    } else {
      stream.eatWhile(/[^,]/);
    }
    return COLUMNS[state.column % COLUMNS.length];
  },
  tokenTable: { csvSeparator },
};
