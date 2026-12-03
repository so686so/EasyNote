// SPEC-008 3.7: a translucent note above the cursor that tells what Tab, Enter and `|` do in
// the table cell the cursor is in. A suggested word (SPEC-017) and a link being filled in
// (SPEC-005 3.5) have their own notes and go first.
import { EditorState, type Extension } from "@codemirror/state";
import { showTooltip, type Tooltip } from "@codemirror/view";
import { hintNote } from "./hintNote";
import { linkFieldsActive } from "./linkFields";
import { tablePlaceAt } from "./tableKeys";
import { currentSuggestion, suggestionField } from "./wordSuggest";

const SEPARATOR = " · ";

/** The note for the cursor of `state`, or null when it is not in a table. */
export function tableHintAt(state: EditorState): string | null {
  if (state.readOnly) return null;
  const place = tablePlaceAt(state);
  if (!place) return null;
  if (place === "start") return "Enter 표 만들기";

  const lastRow = place.row === place.rows - 1;
  const lastColumn = place.column === place.columns - 1;
  const enter = place.emptyLastRow ? "Enter 표 끝내기" : "Enter 아래에 줄 추가";
  // The delimiter row holds no text: Tab leaves it for the first cell below.
  if (place.row === 1) return ["Tab 다음 줄", enter].join(SEPARATOR);
  if (!lastColumn) return ["Tab 오른쪽 칸", enter].join(SEPARATOR);
  return [lastRow ? "Tab 새 줄" : "Tab 다음 줄", "| 열 추가", enter].join(SEPARATOR);
}

export const tableHint: Extension = showTooltip.compute(
  ["doc", "selection", EditorState.readOnly, suggestionField],
  (state): Tooltip | null => {
    if (currentSuggestion(state) || linkFieldsActive(state)) return null;
    const text = tableHintAt(state);
    return text ? hintNote(text, state.selection.main.head) : null;
  },
);
