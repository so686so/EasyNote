// SPEC-031: what the browser itself would do to a locked (read-only) tab is stopped here,
// and the user is told why nothing happened. Editor commands already refuse to run on a
// read-only state; this covers typing, the clipboard, drops and the IME.
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

export type BlockedKind = "edit" | "cut";

export function protectGuard(onBlocked: (kind: BlockedKind) => void): Extension {
  const block = (kind: BlockedKind) => (event: Event, view: EditorView) => {
    if (!view.state.readOnly) return false;
    event.preventDefault();
    onBlocked(kind);
    return true;
  };
  return EditorView.domEventHandlers({
    // Typing, Enter, Backspace/Delete, browser undo and formatting keys.
    beforeinput: block("edit"),
    paste: block("edit"),
    drop: block("edit"),
    // SPEC-031 3.3: cutting from a locked tab does not copy either.
    cut: block("cut"),
    // A composition (한글) cannot be cancelled through its events: drop the focus so the
    // IME lets go, then take it back. The editor ignores what the IME wrote meanwhile.
    compositionstart(_event, view) {
      if (!view.state.readOnly) return false;
      view.contentDOM.blur();
      setTimeout(() => view.focus(), 0);
      onBlocked("edit");
      return true;
    },
  });
}
