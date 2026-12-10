// SPEC-044 3.4: go to the start or the end of the document, with the view scrolling there
// fast instead of jumping. The cursor is moved first; the scrolling may be interrupted.
import { EditorView } from "@codemirror/view";

/** However long the document is. */
export const GLIDE_MS = 200;

/** Fast at first, slow at the end. */
export const easeOut = (t: number) => 1 - (1 - t) ** 3;

let stop: (() => void) | null = null;

const MODIFIERS = new Set(["Control", "Alt", "Shift", "Meta"]);

export function glideToEdge(view: EditorView, edge: "top" | "bottom"): void {
  stop?.();
  const pos = edge === "top" ? 0 : view.state.doc.length;
  const scroller = view.scrollDOM;
  const target = () => (edge === "top" ? 0 : scroller.scrollHeight - scroller.clientHeight);
  const from = scroller.scrollTop;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (still || Math.abs(target() - from) < 1) {
    view.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: edge === "top" ? "start" : "end" }),
      userEvent: "select",
    });
    view.focus();
    return;
  }

  // The cursor is there at once; the location history (SPEC-033) notes the place left.
  view.dispatch({ selection: { anchor: pos }, userEvent: "select" });
  view.focus();

  const began = performance.now();
  let frame = 0;
  const events = ["keydown", "wheel", "mousedown"] as const;
  const end = (e?: Event) => {
    // A modifier alone is no input of its own: Ctrl still held after a slice of the ring was
    // clicked (SPEC-052) repeats its keydown, which must not stop the scrolling.
    if (e instanceof KeyboardEvent && MODIFIERS.has(e.key)) return;
    cancelAnimationFrame(frame);
    for (const name of events) window.removeEventListener(name, end, true);
    stop = null;
  };
  const step = (now: number) => {
    const t = Math.min((now - began) / GLIDE_MS, 1);
    // The end is read every frame: the height of lines not drawn yet is an estimate.
    scroller.scrollTop = from + (target() - from) * easeOut(t);
    if (t < 1) {
      frame = requestAnimationFrame(step);
      return;
    }
    end();
    // Exactly on the cursor, whatever the estimates were.
    view.dispatch({ effects: EditorView.scrollIntoView(pos, { y: edge === "top" ? "start" : "end" }) });
  };
  // A key, the wheel or a mouse button: the scrolling stops and that input has its way.
  for (const name of events) window.addEventListener(name, end, { capture: true, passive: true });
  stop = end;
  frame = requestAnimationFrame(step);
}
