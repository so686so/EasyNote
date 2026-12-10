// SPEC-043 3.3: while Ctrl, Alt or Ctrl+Alt is held, small translucent chips show the
// shortcut letters next to the things they work on. The letters come from editor/keymap.ts.
import { hintGroup, type HintGroup } from "../editor/keymap";
import type { HelpCard, HelpText } from "./helpCard";

export interface HintChip {
  /** The key to press with the modifier. */
  key: string;
  /** What it does; left out next to an icon that already says it. */
  label?: string;
  /** The function cannot be used now (a locked tab). */
  dim?: boolean;
  /** SPEC-054: what the box says when the mouse rests on the chip. */
  help?: HelpText;
  /** SPEC-054: a chip that is pressed to run its function (one without a button under it). */
  run?: () => void;
}

/** How the chips lie around their point. */
export type HintPlace =
  /** Centred on the point (over a button). */
  | "center"
  /** Starting at the point, on its height (inside the left end of a tab, right of the cursor). */
  | "right"
  /** Ending at the point, on its height (left of the cursor). */
  | "left"
  /** The point is the top right corner of the chips, which are stacked one to a line. */
  | "corner";
export interface Hint {
  chips: HintChip[];
  /** Window coordinates. */
  x: number;
  y: number;
  place: HintPlace;
}

export interface KeyHintsOptions {
  /** The hints of a group, measured at the moment they are shown. */
  hints(group: HintGroup): Hint[];
  /** True while a popup, the palette or the find box is open, or a tab name is edited. */
  blocked(): boolean;
  /** SPEC-054: the box that explains a chip the mouse rests on. */
  card: HelpCard;
}

/** SPEC-054 3.1: the mouse rests this long on a chip before it is explained. */
export const HINT_HELP_MS = 2000;

// SPEC-054 3.3: over a chip that is shown the chip comes first: the radial bar neither comes
// up there nor picks a slice.
let chipCheck: ((x: number, y: number) => boolean) | null = null;
/** True when the point (window coordinates) is on a chip that is shown (SPEC-054 3.3). */
export function pointerOnHint(x: number, y: number): boolean {
  return chipCheck?.(x, y) ?? false;
}

/** How long the modifier is held before the chips appear: ordinary Ctrl+C must not flash. */
export const HINT_DELAY_MS = 400;

type KeyLike = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "altKey" | "shiftKey" | "repeat">;

/**
 * Decides from the keys going down and up what is to be shown. Kept apart from the page so
 * that it can be tested: `show` and `hide` do the drawing, `later` is the timer.
 */
export function createHintState(io: {
  show(group: HintGroup): void;
  /** `released`: the modifiers were let go, rather than another key or the mouse used. */
  hide(released: boolean): void;
  later(run: () => void, ms: number): () => void;
}, delay = HINT_DELAY_MS) {
  let held: HintGroup | null = null;
  let shown: HintGroup | null = null;
  let cancel: (() => void) | null = null;
  // Another key or the mouse was used with the modifier: nothing until it is let go.
  let spent = false;

  const hide = (released = false) => {
    cancel?.();
    cancel = null;
    if (shown) io.hide(released);
    shown = null;
  };
  const show = (group: HintGroup) => {
    shown = group;
    io.show(group);
  };
  const isModifier = (e: KeyLike) =>
    (e.key === "Control" || e.key === "Alt" || e.key === "Shift") && e.code !== "AltRight";

  return {
    keyDown(e: KeyLike) {
      if (!isModifier(e)) {
        hide();
        if (e.ctrlKey || e.altKey) spent = true;
        return;
      }
      if (e.repeat || spent) return;
      held = hintGroup(e);
      if (!held) hide();
      else if (shown) {
        if (shown !== held) show(held);
      } else if (!cancel) {
        cancel = io.later(() => {
          cancel = null;
          if (held) show(held);
        }, delay);
      }
    },
    keyUp(e: KeyLike) {
      held = hintGroup(e);
      if (!e.ctrlKey && !e.altKey) {
        hide(true);
        spent = false;
      } else if (!spent && shown) {
        if (!held) hide();
        else if (held !== shown) show(held);
      }
    },
    /** A mouse button went down. */
    pointer(e: { ctrlKey: boolean; altKey: boolean }) {
      hide();
      spent = e.ctrlKey || e.altKey;
    },
    /** The window lost the focus: the keys may be let go without the page hearing of it. */
    reset() {
      hide();
      held = null;
      spent = false;
    },
  };
}

export function createKeyHints(options: KeyHintsOptions): void {
  let layer: HTMLElement | undefined;
  // The chips shown, with their element; the one under the mouse; the one explained.
  let shown: Array<{ node: HTMLElement; chip: HintChip }> = [];
  let under: (typeof shown)[number] | null = null;
  let lit: (typeof shown)[number] | null = null;
  let restTimer = 0;
  let mouse: { x: number; y: number } | null = null;

  const unlight = () => {
    window.clearTimeout(restTimer);
    if (lit) {
      lit.node.classList.remove("key-chip-lit");
      layer?.classList.remove("key-hints-lit");
      options.card.hide();
    }
    lit = null;
  };
  const chipAt = (x: number, y: number) =>
    shown.find(({ node }) => {
      const box = node.getBoundingClientRect();
      return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
    }) ?? null;
  /** Follows the mouse over the chips: two seconds on one explains it. */
  const track = () => {
    const next = mouse && shown.length ? chipAt(mouse.x, mouse.y) : null;
    if (next === under) return;
    under = next;
    unlight();
    const target = next;
    if (!target?.chip.help) return;
    restTimer = window.setTimeout(() => {
      if (under !== target) return;
      lit = target;
      target.node.classList.add("key-chip-lit");
      layer?.classList.add("key-hints-lit");
      options.card.show(target.chip.help!);
    }, HINT_HELP_MS);
  };
  const clear = () => {
    unlight();
    shown = [];
    under = null;
  };
  chipCheck = (x, y) => shown.length > 0 && chipAt(x, y) !== null;
  window.addEventListener(
    "mousemove",
    (e) => {
      mouse = { x: e.clientX, y: e.clientY };
      if (shown.length) track();
    },
    { capture: true, passive: true },
  );
  document.documentElement.addEventListener("mouseleave", () => {
    mouse = null;
    if (shown.length) track();
  });

  // SPEC-054 3.1: a lit chip with a function of its own is pressed to run it. The press, and
  // the release and click after it, do not reach what is under the chip.
  const pressable = (e: MouseEvent) =>
    e.button === 0 && !!lit?.chip.run && !lit.chip.dim && chipAt(e.clientX, e.clientY) === lit;
  claimPointer(pressable);
  const swallow = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener(
    "mousedown",
    (e) => {
      if (!pressable(e)) return;
      swallow(e);
      const run = lit!.chip.run!;
      window.addEventListener("mouseup", swallow, { capture: true, once: true });
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 400);
      spendModifiers();
      run();
    },
    { capture: true },
  );

  const draw = (group: HintGroup) => {
    if (options.blocked()) return;
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "key-hints";
      layer.setAttribute("aria-hidden", "true");
      document.body.append(layer);
      // Styled once before the class goes on, so that the first appearance fades in too.
      void layer.offsetWidth;
    }
    clear();
    layer.replaceChildren(
      ...options.hints(group).map((hint) => {
        const box = document.createElement("div");
        box.className = `key-hint key-hint-${hint.place}`;
        box.style.left = `${Math.round(hint.x)}px`;
        box.style.top = `${Math.round(hint.y)}px`;
        for (const chip of hint.chips) {
          const node = document.createElement("span");
          // A single letter with no name is a square.
          node.className = `key-chip${chip.dim ? " key-chip-dim" : ""}${!chip.label && chip.key.length === 1 ? " key-chip-one" : ""}`;
          const key = document.createElement("b");
          key.textContent = chip.key;
          node.append(key);
          if (chip.label) node.append(` ${chip.label}`);
          box.append(node);
          shown.push({ node, chip });
        }
        return box;
      }),
    );
    layer.classList.add("key-hints-on");
    track();
  };

  watchModifiers({
    show: draw,
    hide: () => {
      clear();
      layer?.classList.remove("key-hints-on");
    },
  });

  // SPEC-043 3.4: Alt pressed and let go alone would hand the keyboard to the window menu.
  // There is no menu, so the text keeps the focus. (Not the right Alt: 한/영, AltGr.)
  const keepFocus = (e: KeyboardEvent) => {
    if (e.key === "Alt" && e.code !== "AltRight") e.preventDefault();
  };
  window.addEventListener("keydown", keepFocus, { capture: true });
  window.addEventListener("keyup", keepFocus, { capture: true });
}

// SPEC-052, SPEC-054: a mouse button pressed on something shown while a modifier is held (a
// slice of the radial bar, a hint) is that thing's, and does not end what is shown. Each check
// only looks; the one that claims the press handles it itself.
const claims: Array<(e: MouseEvent) => boolean> = [];
const states: Array<ReturnType<typeof createHintState>> = [];

/** Adds a check that keeps a mouse press from ending the hints and the radial bar. */
export function claimPointer(check: (e: MouseEvent) => boolean): void {
  claims.push(check);
}

/** Ends the hints and the radial bar until the modifiers are let go (something was run). */
export function spendModifiers(): void {
  for (const state of states) state.pointer({ ctrlKey: true, altKey: false });
}

/**
 * Follows the keys and the mouse of the window and tells when a group of modifiers has been
 * held alone for `delay` ms, and when that ends. (The hints, and the radial bar of SPEC-044
 * with a delay of its own.)
 */
export function watchModifiers(
  io: { show(group: HintGroup): void; hide(released: boolean): void },
  delay = HINT_DELAY_MS,
): void {
  const state = createHintState(
    {
      ...io,
      later: (run, ms) => {
        const timer = window.setTimeout(run, ms);
        return () => window.clearTimeout(timer);
      },
    },
    delay,
  );
  window.addEventListener("keydown", (e) => state.keyDown(e), { capture: true });
  window.addEventListener("keyup", (e) => state.keyUp(e), { capture: true });
  states.push(state);
  window.addEventListener(
    "mousedown",
    (e) => {
      if (!claims.some((claimed) => claimed(e))) state.pointer(e);
    },
    { capture: true },
  );
  window.addEventListener("blur", () => state.reset());
}
