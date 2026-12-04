// SPEC-045: the mouse resting on a button for a second brings up what the button does, in
// the same look as the radial bar's explanation. It stays until the mouse leaves the button.
import type { HelpCard, HelpText } from "./helpCard";

/** How long the mouse lies still on a button before the help comes up. */
export const HELP_REST_MS = 1000;

export interface HelpTarget {
  element: HTMLElement;
  /** Read when the help comes up: the text follows the state of the button. */
  help(): HelpText;
}

/**
 * When the help of one button is shown. Kept apart from the page so that it can be tested:
 * `show` and `hide` do the drawing, `later` is the timer.
 */
export function createRestState(io: {
  show(): void;
  hide(): void;
  later(run: () => void, ms: number): () => void;
}) {
  let cancel: (() => void) | null = null;
  let shown = false;
  // The button was pressed: nothing more until the mouse has left it.
  let pressed = false;

  const stop = () => {
    cancel?.();
    cancel = null;
    if (shown) io.hide();
    shown = false;
  };

  return {
    /** The mouse came onto the button or moved on it. */
    move() {
      if (shown || pressed) return;
      cancel?.();
      cancel = io.later(() => {
        cancel = null;
        shown = true;
        io.show();
      }, HELP_REST_MS);
    },
    leave() {
      stop();
      pressed = false;
    },
    press() {
      stop();
      pressed = true;
    },
    /** A key went down, the window lost the focus: gone, and counted anew from the next move. */
    interrupt: stop,
  };
}

export function attachInstantHelp(options: {
  card: HelpCard;
  targets: HelpTarget[];
  /** True while a popup, the palette or the find box is open, or a tab name is edited. */
  blocked(): boolean;
}): void {
  const states = options.targets.map(({ element, help }) => {
    const state = createRestState({
      show: () => {
        if (!options.blocked()) options.card.show(help());
      },
      hide: () => options.card.hide(),
      later: (run, ms) => {
        const timer = window.setTimeout(run, ms);
        return () => window.clearTimeout(timer);
      },
    });
    element.addEventListener("mouseenter", state.move);
    element.addEventListener("mousemove", state.move);
    element.addEventListener("mouseleave", state.leave);
    element.addEventListener("mousedown", state.press);
    return state;
  });
  const interrupt = () => states.forEach((state) => state.interrupt());
  window.addEventListener("keydown", interrupt, { capture: true });
  window.addEventListener("blur", interrupt);
}
