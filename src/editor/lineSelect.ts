// SPEC-009 3.2: selecting whole lines by clicking and dragging on the line numbers.
import type { Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";

/**
 * Selection covering whole lines from `anchorLine` to `headLine` (1-based, either order),
 * including the line break after the last one when there is one.
 */
export function lineSelection(
  doc: Text,
  anchorLine: number,
  headLine: number,
): { anchor: number; head: number } {
  const clamp = (n: number) => Math.min(Math.max(n, 1), doc.lines);
  const a = doc.line(clamp(anchorLine));
  const h = doc.line(clamp(headLine));
  const after = (to: number) => Math.min(to + 1, doc.length);
  return h.number >= a.number
    ? { anchor: a.from, head: after(h.to) }
    : { anchor: after(a.to), head: h.from };
}

const AUTO_SCROLL_MS = 40;

/** `mousedown` handler for the line number gutter. */
export function startLineSelect(view: EditorView, lineFrom: number, event: MouseEvent): boolean {
  if (event.button !== 0) return false;
  event.preventDefault();

  const lineAt = (pos: number) => view.state.doc.lineAt(pos).number;
  // Shift+click extends from where the current selection started.
  const anchorLine = event.shiftKey ? lineAt(view.state.selection.main.anchor) : lineAt(lineFrom);
  let lastY = event.clientY;

  const select = (headLine: number) => {
    const range = lineSelection(view.state.doc, anchorLine, headLine);
    const current = view.state.selection.main;
    if (current.anchor === range.anchor && current.head === range.head) return;
    view.dispatch({ selection: range, userEvent: "select.pointer" });
  };
  const lineAtY = (y: number) => {
    const rect = view.scrollDOM.getBoundingClientRect();
    const inside = Math.min(Math.max(y, rect.top + 1), rect.bottom - 1);
    return lineAt(view.lineBlockAtHeight(inside - view.documentTop).from);
  };

  // While the pointer is above or below the editor, keep scrolling that way.
  const timer = setInterval(() => {
    const rect = view.scrollDOM.getBoundingClientRect();
    const over = lastY < rect.top ? lastY - rect.top : lastY > rect.bottom ? lastY - rect.bottom : 0;
    if (over === 0) return;
    view.scrollDOM.scrollTop += Math.max(-40, Math.min(40, over));
    select(lineAtY(lastY));
  }, AUTO_SCROLL_MS);

  const onMove = (e: MouseEvent) => {
    // The button was released outside the window.
    if ((e.buttons & 1) === 0) return stop();
    lastY = e.clientY;
    select(lineAtY(lastY));
  };
  const stop = () => {
    clearInterval(timer);
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", stop);
    view.focus();
  };
  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", stop);

  select(lineAt(lineFrom));
  view.focus();
  return true;
}
