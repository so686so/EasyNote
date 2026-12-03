// SPEC-011 / SPEC-018: five fixed tabs. One EditorView is shared; each tab keeps its own
// EditorState (content, selection, undo history) and scroll position.
//
// Two numberings are used:
//   id       - fixed 0-based tab number. Never changes; the session file `tab-<id+1>.md`.
//   position - where the tab currently sits in the bar. Changes when tabs are reordered.
import type { EditorState, StateEffect } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { Editor } from "../editor/editor";
import {
  defaultName,
  MAX_NAME_LENGTH,
  normalizeName,
  PREVIEW_SCAN_LINES,
  previewName,
  TAB_COUNT,
  wrapIndex,
} from "./tabNames";
import {
  clampDragOffset,
  createWheelStepper,
  dropPosition,
  isValidOrder,
  moveItem,
  shiftFor,
} from "./tabOrder";

interface Tab {
  state: EditorState;
  scroll: StateEffect<unknown> | null;
  /** First visible line when the tab was last left (for the session file). */
  scrollLine: number;
  /** Name set by the user. null means "show the content preview". */
  customName: string | null;
  preview: string;
  button: HTMLElement;
  label: HTMLElement;
}

/** What a tab starts with (restored from the session, SPEC-014). Indexed by id. */
export interface TabInit {
  content: string;
  customName: string | null;
  cursor: number;
  scrollLine: number;
  /** Tab lock (SPEC-031). */
  protected?: boolean;
}

/** Per-tab state worth remembering between runs. Content is read with `content()`. */
export interface TabSnapshot {
  customName: string | null;
  cursor: number;
  scrollLine: number;
  protected: boolean;
}

export interface TabsOptions {
  bar: HTMLElement;
  editor: Editor;
  /** Restored tabs by id; missing entries start empty. */
  initial?: readonly TabInit[];
  /** Id of the tab to show first. */
  initialActive?: number;
  /** Tab ids from left to right. Ignored unless it is a valid permutation. */
  initialOrder?: readonly number[];
  /** Called after the editor shows another tab, with the ids of both tabs. */
  onSwitch?: (fromId: number, toId: number) => void;
  /** Called when a tab name set by the user changes. */
  onRename?: () => void;
  /** Called when the tab order changes. */
  onReorder?: () => void;
}

export interface Tabs {
  /** Id of the tab shown in the editor. */
  activeId(): number;
  /** Name shown on the active tab. */
  activeName(): string;
  /** Shows the tab at a position in the bar (Ctrl+1..5). */
  selectAt(position: number): void;
  /** Shows the tab with this id (SPEC-033). */
  select(id: number): void;
  /** Tab lock (SPEC-031) of the tab shown in the editor. */
  isActiveProtected(): boolean;
  setActiveProtected(on: boolean): void;
  /** True while a tab name is being edited. */
  isRenaming(): boolean;
  /** Moves to the neighbouring tab. Without `wrap` it stops at both ends. */
  step(delta: 1 | -1, wrap: boolean): void;
  /** Starts editing the name of the active tab. */
  startRename(): void;
  /** Recomputes the active tab's content preview. Call when its document changes. */
  refreshActivePreview(): void;
  content(id: number): string;
  /** Indexed by id. */
  snapshot(): TabSnapshot[];
  /** Tab ids from left to right. */
  order(): number[];
}

const LOCK_ICON =
  '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
  '<path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2H12a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm1.5 0h4V5a2 2 0 0 0-4 0z"/></svg>';

const DRAG_START_PX = 5;
/** Releasing this far above or below the bar cancels the drag. */
const DRAG_CANCEL_PX = 60;
const SLIDE_MS = 160;

function previewOf(state: EditorState): string {
  const doc = state.doc;
  return previewName(doc.iterLines(1, Math.min(doc.lines, PREVIEW_SCAN_LINES) + 1));
}

function scrollToLine(state: EditorState, line: number): StateEffect<unknown> | null {
  if (line <= 1) return null;
  const target = state.doc.line(Math.min(line, state.doc.lines));
  return EditorView.scrollIntoView(target.from, { y: "start" });
}

export function createTabs(options: TabsOptions): Tabs {
  const { bar, editor } = options;
  const view = editor.view;

  let active = Math.min(Math.max(options.initialActive ?? 0, 0), TAB_COUNT - 1);
  let order: number[] = isValidOrder(options.initialOrder, TAB_COUNT)
    ? [...options.initialOrder]
    : Array.from({ length: TAB_COUNT }, (_, id) => id);
  /** Target of a switch that is waiting for an IME composition to finish. */
  let pending: number | null = null;
  let renaming: { id: number; input: HTMLInputElement; initial: string } | null = null;
  let drag: {
    id: number;
    position: number;
    pointerId: number;
    startX: number;
    tabWidth: number;
    barMiddleY: number;
    started: boolean;
    target: number;
  } | null = null;
  /** Swallows the click that follows a finished drag. */
  let suppressClick = false;

  const tabs: Tab[] = Array.from({ length: TAB_COUNT }, (_, id) => {
    const init = options.initial?.[id];
    const state = editor.createState(init?.content ?? "", init?.cursor ?? 0, init?.protected ?? false);
    const scrollLine = init?.scrollLine ?? 1;

    const button = document.createElement("div");
    button.className = "tab";
    button.setAttribute("role", "tab");
    const label = document.createElement("span");
    label.className = "tab-label";
    // SPEC-031 3.2: shown only on a locked tab.
    const lock = document.createElement("span");
    lock.className = "tab-lock";
    lock.innerHTML = LOCK_ICON;
    button.append(lock, label);

    button.addEventListener("click", () => {
      if (suppressClick) return;
      select(id);
    });
    button.addEventListener("dblclick", () => startRename(id));
    // Keep keyboard focus in the editor when a tab is pressed.
    button.addEventListener("mousedown", (e) => {
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
    });
    button.addEventListener("pointerdown", (e) => beginDrag(id, e));
    button.addEventListener("pointermove", moveDrag);
    button.addEventListener("pointerup", (e) => endDrag(e, false));
    button.addEventListener("pointercancel", (e) => endDrag(e, true));

    return {
      state,
      scroll: scrollToLine(state, scrollLine),
      scrollLine,
      customName: init?.customName ?? null,
      preview: previewOf(state),
      button,
      label,
    };
  });

  const positionOf = (id: number) => order.indexOf(id);
  const displayName = (tab: Tab) => tab.customName ?? tab.preview;

  const render = (id: number) => {
    const tab = tabs[id];
    const position = positionOf(id);
    const name = displayName(tab);
    // SPEC-018 3.5: the placeholder number and the shortcut follow the visible position.
    const shown = name || defaultName(position);
    tab.label.textContent = shown;
    // SPEC-031 3.2: a locked tab shows a lock in front of its name.
    const isProtected = (id === active ? view.state : tab.state).readOnly;
    tab.button.title = `${shown} (Ctrl+${position + 1})${isProtected ? " (잠김)" : ""}`;
    tab.button.classList.toggle("tab-protected", isProtected);
    tab.button.classList.toggle("tab-active", id === active);
    tab.button.classList.toggle("tab-empty", !name);
    tab.button.setAttribute("aria-selected", String(id === active));
  };
  const renderAll = () => tabs.forEach((_, id) => render(id));
  const placeButtons = () => bar.append(...order.map((id) => tabs[id].button));

  const topVisibleLine = () =>
    view.state.doc.lineAt(view.lineBlockAtHeight(view.scrollDOM.scrollTop).from).number;

  /** Puts a tab's state into the view. */
  const mount = (id: number) => {
    const tab = tabs[id];
    view.setState(tab.state);
    editor.syncSettings();
    if (tab.scroll) view.dispatch({ effects: tab.scroll });
  };

  const show = (id: number) => {
    pending = null;
    if (id === active) return;
    const from = active;
    tabs[from].state = view.state;
    tabs[from].scroll = view.scrollSnapshot();
    tabs[from].scrollLine = topVisibleLine();

    active = id;
    mount(id);
    renderAll();
    view.focus();
    options.onSwitch?.(from, id);
  };

  function select(id: number) {
    if (drag?.started) return;
    if (renaming) finishRename(true);
    if (id === (pending ?? active)) {
      if (pending === null) view.focus();
      return;
    }
    // An unfinished 한글 composition must stay in the tab it was typed in:
    // drop focus so the IME commits it, then switch on the next tick.
    if (view.composing || pending !== null) {
      const wasWaiting = pending !== null;
      pending = id;
      if (!wasWaiting) {
        view.contentDOM.blur();
        setTimeout(() => {
          if (pending !== null) show(pending);
        }, 0);
      }
      return;
    }
    show(id);
  }

  // --- Rename (SPEC-011 3.5) ---

  function startRename(id: number = active) {
    if (drag?.started) return;
    if (renaming) {
      if (renaming.id === id) return;
      finishRename(true);
    }
    const tab = tabs[id];
    const input = document.createElement("input");
    input.className = "tab-input";
    input.type = "text";
    input.maxLength = MAX_NAME_LENGTH;
    input.spellcheck = false;
    input.value = displayName(tab);
    renaming = { id, input, initial: input.value };

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        finishRename(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        finishRename(false);
      }
    });
    input.addEventListener("blur", () => finishRename(true, false));
    // Presses inside the input must not select the tab, restart renaming or start a drag.
    for (const type of ["click", "dblclick", "pointerdown"] as const) {
      input.addEventListener(type, (e) => e.stopPropagation());
    }

    tab.label.hidden = true;
    tab.button.append(input);
    input.focus();
    input.select();
  }

  function finishRename(commit: boolean, refocusEditor = true) {
    if (!renaming) return;
    const { id, input, initial } = renaming;
    renaming = null; // cleared first: removing the input fires `blur`
    // Opening the input and confirming without edits keeps the preview mode.
    if (commit && input.value !== initial) {
      const name = normalizeName(input.value) || null;
      if (name !== tabs[id].customName) {
        tabs[id].customName = name;
        options.onRename?.();
      }
    }
    input.remove();
    tabs[id].label.hidden = false;
    render(id);
    if (refocusEditor) view.focus();
  }

  // --- Drag to reorder (SPEC-018 3.3) ---

  function beginDrag(id: number, e: PointerEvent) {
    // A press that never became a drag may be left over if the button was released
    // outside the tabs; only a drag in progress blocks a new one.
    if (e.button !== 0 || drag?.started || renaming?.id === id) return;
    const rect = bar.getBoundingClientRect();
    drag = {
      id,
      position: positionOf(id),
      pointerId: e.pointerId,
      startX: e.clientX,
      tabWidth: rect.width / TAB_COUNT,
      barMiddleY: rect.top + rect.height / 2,
      started: false,
      target: positionOf(id),
    };
  }

  function moveDrag(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    // The button was released where no tab could see it (a press that never became a
    // drag has no pointer capture): the press is over, do not start dragging now.
    if ((e.buttons & 1) === 0) {
      if (drag.started) endDrag(e, true);
      else drag = null;
      return;
    }
    const delta = e.clientX - drag.startX;
    if (!drag.started) {
      if (Math.abs(delta) < DRAG_START_PX) return;
      if (renaming) finishRename(true, false);
      drag.started = true;
      // Capture so the drag continues, and ends, even outside the window.
      tabs[drag.id].button.setPointerCapture(drag.pointerId);
      tabs[drag.id].button.classList.add("tab-dragging");
      bar.classList.add("tabbar-dragging");
    }
    const offset = clampDragOffset(delta, drag.position, drag.tabWidth, TAB_COUNT);
    drag.target = dropPosition(drag.position, offset, drag.tabWidth, TAB_COUNT);
    tabs[drag.id].button.style.transform = `translateX(${offset}px)`;
    // The other tabs slide aside to show where the tab will land.
    order.forEach((id, position) => {
      if (id === drag!.id) return;
      const shift = shiftFor(position, drag!.position, drag!.target);
      tabs[id].button.style.transform = shift ? `translateX(${shift * drag!.tabWidth}px)` : "";
    });
  }

  function endDrag(e: PointerEvent | null, cancel: boolean) {
    if (!drag || (e && e.pointerId !== drag.pointerId)) return;
    const finished = drag;
    drag = null;
    if (!finished.started) return; // a plain click

    suppressClick = true;
    setTimeout(() => (suppressClick = false), 0);

    const tooFar = e !== null && Math.abs(e.clientY - finished.barMiddleY) > DRAG_CANCEL_PX;
    const target = cancel || tooFar ? finished.position : finished.target;
    const button = tabs[finished.id].button;
    if (button.hasPointerCapture(finished.pointerId)) {
      button.releasePointerCapture(finished.pointerId);
    }

    // Slide the dragged tab into its slot (and the others back, when cancelled) ...
    button.classList.add("tab-settling");
    button.style.transform = `translateX(${(target - finished.position) * finished.tabWidth}px)`;
    if (target === finished.position) {
      for (const id of order) if (id !== finished.id) tabs[id].button.style.transform = "";
    }

    // ... then make the new order real and drop the temporary offsets in one step.
    setTimeout(() => {
      bar.classList.add("tabbar-no-anim");
      for (const tab of tabs) tab.button.style.transform = "";
      button.classList.remove("tab-dragging", "tab-settling");
      bar.classList.remove("tabbar-dragging");
      if (target !== finished.position) {
        order = moveItem(order, finished.position, target);
        placeButtons();
        renderAll();
        options.onReorder?.();
      }
      void bar.offsetWidth; // apply the reset before transitions are switched back on
      bar.classList.remove("tabbar-no-anim");
      view.focus();
    }, SLIDE_MS);
  }

  // A press released anywhere outside the tabs ends here.
  window.addEventListener("pointerup", (e) => {
    if (drag && !drag.started && e.pointerId === drag.pointerId) drag = null;
  });

  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && drag?.started) {
        e.preventDefault();
        e.stopPropagation();
        endDrag(null, true);
      }
    },
    { capture: true },
  );

  // --- Wheel over the tab bar (SPEC-018 3.2) ---

  const wheelStep = createWheelStepper();
  bar.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (renaming || drag?.started || e.ctrlKey) return;
      const delta = wheelStep(e.deltaY, e.deltaMode, performance.now());
      if (delta !== 0) step(delta, false);
    },
    { passive: false },
  );

  function step(delta: 1 | -1, wrap: boolean) {
    const current = positionOf(pending ?? active);
    const next = wrap ? wrapIndex(current, delta) : current + delta;
    if (next < 0 || next >= TAB_COUNT) return;
    select(order[next]);
  }

  placeButtons();
  mount(active);
  renderAll();

  return {
    activeId: () => active,
    activeName: () => displayName(tabs[active]) || defaultName(positionOf(active)),
    selectAt: (position) => {
      if (position >= 0 && position < TAB_COUNT) select(order[position]);
    },
    select: (id) => {
      if (id >= 0 && id < TAB_COUNT) select(id);
    },
    isActiveProtected: () => view.state.readOnly,
    setActiveProtected(on) {
      editor.setProtected(on);
      render(active);
    },
    isRenaming: () => !!renaming,
    step,
    startRename: () => startRename(),
    refreshActivePreview() {
      const tab = tabs[active];
      const preview = previewOf(view.state);
      if (preview !== tab.preview) {
        tab.preview = preview;
        if (renaming?.id !== active) render(active);
      }
    },
    content: (id) => (id === active ? view.state : tabs[id].state).doc.toString(),
    snapshot: () =>
      tabs.map((tab, id) => ({
        customName: tab.customName,
        cursor: (id === active ? view.state : tab.state).selection.main.head,
        scrollLine: id === active ? topVisibleLine() : tab.scrollLine,
        protected: (id === active ? view.state : tab.state).readOnly,
      })),
    order: () => [...order],
  };
}
