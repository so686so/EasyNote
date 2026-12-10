// SPEC-033: connects the location history to the editor and the tabs.
import { EditorView, type ViewUpdate } from "@codemirror/view";
import type { Toaster } from "../toast/toast";
import { createLocationHistory, type Location } from "./locationHistory";

/** A move of at least this many lines (or to another tab) starts a new history entry. */
export const FAR_LINES = 10;
const FLASH_MS = 200;

export interface LocationNavOptions {
  view: () => EditorView;
  toaster: Toaster;
  activeTab: () => number;
  selectTab: (id: number) => void;
}

export interface LocationNav {
  /** Call for every editor update of the tab on screen. */
  onUpdate(update: ViewUpdate): void;
  /** Call after another tab was put on screen. */
  onSwitch(): void;
  go(direction: 1 | -1): void;
  /**
   * Runs a move made of several steps (another tab, then a place there). Only where it ends
   * is recorded, so one step back returns to where it started (SPEC-032 3.4).
   */
  during(move: () => void): void;
}

export function createLocationNav(options: LocationNavOptions): LocationNav {
  const { view, toaster } = options;
  const history = createLocationHistory();
  let navigating = false;

  const lineOf = (pos: number) =>
    view().state.doc.lineAt(Math.min(Math.max(pos, 0), view().state.doc.length)).number;

  const record = () => {
    if (navigating) return;
    const here: Location = { tab: options.activeTab(), pos: view().state.selection.main.head };
    const last = history.current();
    const far =
      !last || last.tab !== here.tab || Math.abs(lineOf(last.pos) - lineOf(here.pos)) >= FAR_LINES;
    history.record(here, far);
  };

  /** Briefly lights up the line the cursor arrived on (not when the OS turns motion off). */
  const flash = (pos: number) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // After the editor has scrolled and drawn the line.
    requestAnimationFrame(() => {
      if (pos > view().state.doc.length) return;
      const { node } = view().domAtPos(pos);
      const element = node instanceof HTMLElement ? node : node.parentElement;
      const line = element?.closest<HTMLElement>(".cm-line");
      if (!line) return;
      const color = getComputedStyle(document.documentElement)
        .getPropertyValue("--bg-arrived-line")
        .trim();
      line.animate([{ backgroundColor: color }, { backgroundColor: "transparent" }], {
        duration: FLASH_MS,
        easing: "ease-out",
      });
    });
  };

  const jump = (direction: 1 | -1) => {
    const hereTab = options.activeTab();
    const hereLine = lineOf(view().state.selection.main.head);
    // An entry on the line the cursor is already on would look like nothing happened.
    const samePlace = (l: Location) => l.tab === hereTab && lineOf(l.pos) === hereLine;
    const target = direction < 0 ? history.back(samePlace) : history.forward(samePlace);
    if (!target) {
      toaster.show(direction < 0 ? "이전 위치가 없습니다" : "다음 위치가 없습니다", {
        key: "location",
      });
      return;
    }
    navigating = true;
    try {
      if (target.tab !== hereTab) options.selectTab(target.tab);
      const pos = Math.min(target.pos, view().state.doc.length);
      view().dispatch({
        selection: { anchor: pos },
        effects: EditorView.scrollIntoView(pos, {
          y: "nearest",
          yMargin: Math.floor(view().scrollDOM.clientHeight / 3),
        }),
        userEvent: "select",
      });
      flash(pos);
    } finally {
      navigating = false;
    }
    view().focus();
  };

  record();

  return {
    onUpdate(update) {
      if (update.docChanged) {
        const changes = update.changes;
        history.mapTab(options.activeTab(), (pos) => changes.mapPos(Math.min(pos, changes.length)));
      }
      if (update.docChanged || update.selectionSet) record();
    },
    onSwitch: record,
    during(move) {
      navigating = true;
      try {
        move();
      } finally {
        navigating = false;
      }
      record();
    },
    go(direction) {
      // An unfinished 한글 composition is committed first (dropping focus does that).
      if (view().composing) {
        view().contentDOM.blur();
        setTimeout(() => jump(direction), 0);
      } else {
        jump(direction);
      }
    },
  };
}
