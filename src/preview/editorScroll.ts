// SPEC-001 3.4: the editor's side of the scroll sync.
import type { EditorView } from "@codemirror/view";
import type { ScrollMessage } from "./messages";

/** The first line shown in the editor, with the part of it that is scrolled away. */
export function topLineOf(view: EditorView): ScrollMessage {
  const scroller = view.scrollDOM;
  const top = scroller.scrollTop;
  const block = view.lineBlockAtHeight(top);
  const line = view.state.doc.lineAt(block.from).number - 1;
  const part = block.height > 0 ? Math.min(Math.max((top - block.top) / block.height, 0), 1) : 0;
  const max = scroller.scrollHeight - scroller.clientHeight;
  return { line: line + part, atEnd: max > 0 && top >= max - 1 };
}

/** Scrolls so that this line is the first one shown. The cursor stays where it is. */
export function scrollToLine(view: EditorView, message: ScrollMessage): void {
  const scroller = view.scrollDOM;
  if (message.atEnd) {
    scroller.scrollTop = scroller.scrollHeight;
    return;
  }
  const whole = Math.min(Math.max(Math.floor(message.line), 0), view.state.doc.lines - 1);
  const block = view.lineBlockAt(view.state.doc.line(whole + 1).from);
  scroller.scrollTop = Math.round(block.top + (message.line - whole) * block.height);
}
