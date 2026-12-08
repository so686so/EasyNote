// SPEC-034 3.3: Makefile has no official grammar. Comments, rule targets, variables,
// the names before an assignment and the conditional and include directives.
import type { StreamParser } from "@codemirror/language";

const DIRECTIVE = /^(?:ifeq|ifneq|ifdef|ifndef|else|endif|-?include|define|endef)(?=\s|$)/;
const ASSIGNED = /^[^\s:=#][^:=#]*?(?=\s*(?:::?=|\?=|\+=|=))/;
const TARGET = /^[^\s:=#][^:=#]*?(?=\s*::?(?!=))/;

export const makefile: StreamParser<{ head: boolean }> = {
  name: "makefile",
  startState: () => ({ head: false }),
  token(stream, state) {
    // Only a line that starts in the first column can hold a target, an assignment or a
    // directive. Lines that start with a tab are recipe lines.
    if (stream.sol()) state.head = !/\s/.test(stream.peek() ?? " ");
    if (stream.eatSpace()) return null;
    if (stream.peek() === "#") {
      stream.skipToEnd();
      return "comment";
    }
    if (stream.eat("$")) {
      if (stream.eat("(")) stream.match(/^[^)]*\)?/);
      else if (stream.eat("{")) stream.match(/^[^}]*\}?/);
      else stream.next();
      return "variableName";
    }
    if (state.head) {
      state.head = false;
      if (stream.match(DIRECTIVE)) return "keyword";
      if (stream.match(ASSIGNED)) return "variableName";
      if (stream.match(TARGET)) return "variableName.function";
    }
    stream.next();
    stream.eatWhile(/[^\s$#]/);
    return null;
  },
};
