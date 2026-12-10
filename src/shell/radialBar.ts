// SPEC-044: a ring of actions around the mouse while Ctrl is held. Letting go of Ctrl over
// a slice runs it. The ring never takes the mouse: the slice is found from the distance and
// angle to where the mouse was when the ring came up.
import type { HintGroup } from "../editor/keymap";
import type { HelpCard } from "./helpCard";
import { claimPointer, pointerOnHint, spendModifiers, watchModifiers } from "./keyHints";
import { pickShape, sliceAt, sliceCenter, slicePath, type RadialLayout, type RadialShape, type SliceId } from "./radialGeometry";
import { CHAIN_ICON_PATH } from "./linkButton";
import { PREVIEW_ICON_PATH } from "./previewButton";

export interface RadialAction {
  /** The name of what the slice does now. */
  title(): string;
  /** What happens when it runs: one sentence to a line. */
  detail(): string[];
  run(): void;
  /** SPEC-025 3.5: drawn dim, but it can still be picked (it then says why it does nothing). */
  dim?(): boolean;
}

export interface RadialRing {
  layout: RadialLayout;
  /** The name of the key to let go, as shown. */
  key: string;
  /** What each slice does. A slice without an action is dim and cannot be picked. */
  actions: Partial<Record<SliceId, RadialAction>>;
}

export interface RadialBarOptions {
  /** The bar only comes up while the mouse is over this (the text area). */
  host: HTMLElement;
  /** The ring of each modifier (SPEC-044 Ctrl, SPEC-046 Alt). */
  rings: Partial<Record<HintGroup, RadialRing>>;
  /** True while a popup, the palette or the find box is open, or a tab name is edited. */
  blocked(): boolean;
  /** Where the picked slice is explained. */
  card: HelpCard;
}

/** SPEC-044 3.6: Ctrl held this long brings the ring up when the mouse was in use. */
export const RADIAL_QUICK_MS = 250;
/** ...and this long when it was not (typing): then only the outline, until the mouse moves. */
export const RADIAL_SLOW_MS = 1000;
/** The mouse counts as in use for this long after it last moved. */
export const MOUSE_RECENT_MS = 3000;

// 16 x 16 line icons.
const ICONS: Record<SliceId, string> = {
  top: "M3 2.5h10M8 13.5v-8M4.5 9 8 5.5 11.5 9",
  bottom: "M3 13.5h10M8 2.5v8M4.5 7 8 10.5 11.5 7",
  split: "M2.5 3h11v10h-11zM8 3v10",
  preview: PREVIEW_ICON_PATH,
  link: CHAIN_ICON_PATH,
  lock: "M4.5 7.5h7v6h-7zM6 7.5v-2a2 2 0 0 1 4 0v2",
};
const GAP = 3;

export function createRadialBar(options: RadialBarOptions): void {
  let element: HTMLElement | undefined;
  let shape: RadialShape | null = null;
  // The ring that is up, or about to come up.
  let ring: RadialRing | undefined;
  const actionOf = (id: SliceId | null) => (id ? ring?.actions[id] : undefined);
  let center = { x: 0, y: 0 };
  let picked: SliceId | null = null;
  // Where the mouse is (null outside the window), and when it last moved.
  let mouse: { x: number; y: number } | null = null;
  let movedAt = -Infinity;
  // Ctrl has been held long enough, but the ring is not up (yet).
  let waiting = false;
  let outlineTimer = 0;
  // Another key or the wheel was used: nothing more until the modifier is let go.
  let dismissed = false;
  // SPEC-052: the slice the left button went down on; it runs if the button comes up on it.
  let pressed: SliceId | null = null;

  /** The tint over the text area and the box that says what the picked slice does (3.7). */
  const explain = () => {
    const action = actionOf(picked);
    if (!action || !shape || !ring) {
      options.card.hide();
      return;
    }
    options.card.show({
      title: action.title(),
      lines: action.detail(),
      how: [`\`${ring.key}\`을 떼거나 조각을 누르면 실행합니다.`, "가운데나 바깥에서 떼면 취소됩니다."],
    });
  };
  const pick = () => {
    if (!shape || !element || !mouse) return;
    // SPEC-054 3.3: over a chip of the hints the chip comes first; no slice is picked.
    const at = pointerOnHint(mouse.x, mouse.y) ? null : sliceAt(shape, mouse.x - center.x, mouse.y - center.y);
    const next = at && actionOf(at) ? at : null;
    if (next === picked) return;
    picked = next;
    for (const slice of element.querySelectorAll<SVGElement>("[data-slice]")) {
      slice.classList.toggle("radial-picked", slice.dataset.slice === picked);
    }
    explain();
  };

  const close = () => {
    window.clearTimeout(outlineTimer);
    waiting = false;
    shape = null;
    picked = null;
    pressed = null;
    element?.classList.remove("radial-bar-on");
    explain();
  };

  /** Brings the ring up around the mouse; `outline`: only its lines. */
  const open = (outline: boolean) => {
    if (!mouse || !ring || options.blocked() || pointerOnHint(mouse.x, mouse.y)) return;
    const under = document.elementFromPoint(mouse.x, mouse.y);
    if (!under || !options.host.contains(under)) return;
    window.clearTimeout(outlineTimer);
    waiting = false;
    center = { ...mouse };
    shape = pickShape(
      {
        left: center.x,
        right: window.innerWidth - center.x,
        top: center.y,
        bottom: window.innerHeight - center.y,
      },
      ring.layout,
    );
    if (!element) {
      element = document.createElement("div");
      element.className = "radial-bar";
      element.setAttribute("aria-hidden", "true");
      document.body.append(element);
    }
    const size = shape.outer + 4;
    const drawn = shape;
    element.innerHTML =
      `<svg width="${size * 2}" height="${size * 2}" viewBox="${-size} ${-size} ${size * 2} ${size * 2}">` +
      drawn.order
        .map((id, index) => {
          const at = sliceCenter(drawn, index);
          return (
            `<g${actionOf(id) && !actionOf(id)?.dim?.() ? "" : ' class="radial-dim"'}>` +
            `<path class="radial-slice" data-slice="${id}" d="${slicePath(drawn, index, GAP)}"/>` +
            `<path class="radial-icon" transform="translate(${(at.x - 8).toFixed(1)} ${(at.y - 8).toFixed(1)})" d="${ICONS[id]}"/>` +
            `</g>`
          );
        })
        .join("") +
      `</svg>`;
    element.style.left = `${Math.round(center.x - size)}px`;
    element.style.top = `${Math.round(center.y - size)}px`;
    element.classList.toggle("radial-outline", outline);
    // Styled once small before the class goes on, so that it grows from the middle.
    element.classList.remove("radial-bar-on");
    void element.offsetWidth;
    element.classList.add("radial-bar-on");
  };

  window.addEventListener(
    "mousemove",
    (e) => {
      // Some systems report a move without one (a window appearing under the mouse).
      if (mouse && mouse.x === e.clientX && mouse.y === e.clientY) return;
      mouse = { x: e.clientX, y: e.clientY };
      movedAt = performance.now();
      if (shape) {
        element?.classList.remove("radial-outline");
        pick();
      } else if (waiting) {
        open(false);
      }
    },
    { capture: true, passive: true },
  );
  // SPEC-052: the left button on a picked slice belongs to the ring: press and release on the
  // same slice runs it. Neither reaches the text.
  const onPicked = (e: MouseEvent) => e.button === 0 && !!shape && !!picked && !!actionOf(picked);
  claimPointer(onPicked);
  const swallow = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener(
    "mousedown",
    (e) => {
      if (!onPicked(e)) return;
      swallow(e);
      pressed = picked;
    },
    { capture: true },
  );
  window.addEventListener(
    "mouseup",
    (e) => {
      if (e.button !== 0 || !pressed) return;
      swallow(e);
      // The click that follows would reach the text too.
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
      const action = picked === pressed ? actionOf(picked) : undefined;
      close();
      dismissed = true;
      spendModifiers();
      action?.run();
    },
    { capture: true },
  );
  document.documentElement.addEventListener("mouseleave", () => {
    mouse = null;
  });
  // A wheel turned with Ctrl held (it changes nothing: the webview zoom is blocked): the bar
  // steps aside and runs nothing afterwards.
  window.addEventListener(
    "wheel",
    () => {
      if (!shape && !waiting) return;
      close();
      dismissed = true;
    },
    { capture: true, passive: true },
  );

  watchModifiers(
    {
      show(group: HintGroup) {
        const wanted = options.rings[group];
        if (!wanted || (ring && ring !== wanted && (shape || waiting))) {
          // Another modifier went down too: gone until every one is let go.
          close();
          dismissed = true;
        } else if (!dismissed && !shape && !waiting) {
          ring = wanted;
          waiting = true;
          if (performance.now() - movedAt <= MOUSE_RECENT_MS) open(false);
          else outlineTimer = window.setTimeout(() => open(true), RADIAL_SLOW_MS - RADIAL_QUICK_MS);
        }
      },
      hide(released) {
        const action = released ? actionOf(picked) : undefined;
        close();
        dismissed = false;
        action?.run();
      },
    },
    RADIAL_QUICK_MS,
  );
}
