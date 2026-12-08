// SPEC-011 / SPEC-018: five fixed tabs. One EditorView is shared; each tab keeps its own
// EditorState (content, selection, undo history) and scroll position.
//
// Two numberings are used:
//   id       - fixed 0-based tab number. Never changes; the session file `tab-<id+1>.md`.
//   position - where the tab currently sits in the bar. Changes when tabs are reordered.
import type { EditorState, StateEffect, Text } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { Editor } from "../editor/editor";
import { savedLines, withSavedLines } from "../editor/lineMarks";
import { savedFolds, withSavedFolds } from "../editor/sectionFold";
import { type FileStamp, fileName, type SavedLink } from "../link/linkFile";
import { CHAIN_ICON } from "../shell/linkButton";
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

/** A tab linked to a file (SPEC-038). */
export interface TabLink extends SavedLink {
  /** The file as it was when it was last read or written; null if that is not known. */
  stamp: FileStamp | null;
  /** The text that is in the file: the tab has unsaved changes when its text differs. */
  saved: Text;
}

interface Tab {
  link: TabLink | null;
  /** The memo a file took the place of when the tab was linked (SPEC-038 3.8); kept in
   * memory only, until the link ends or moves to another file. */
  memo: { state: EditorState; customName: string | null } | null;
  /** Shown state of the chain icon, kept to notice when it flips. */
  unsaved: boolean;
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
  /** Marked and pinned lines, 1-based (SPEC-022). */
  marks?: number[];
  pins?: number[];
  /** Head lines of the folded sections (SPEC-024). */
  folds?: number[];
  /** The linked file; `content` is then the text read from it (SPEC-038). */
  link?: (SavedLink & { stamp: FileStamp | null }) | null;
}

/** Per-tab state worth remembering between runs. Content is read with `content()`. */
export interface TabSnapshot {
  customName: string | null;
  cursor: number;
  scrollLine: number;
  protected: boolean;
  marks: number[];
  pins: number[];
  folds: number[];
  link: SavedLink | null;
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
  /** The X of a linked tab was pressed (SPEC-038 3.4). */
  onUnlink?: (id: number) => void;
  /** A tab was linked or unlinked, or its saved / unsaved state flipped. */
  onLinkChange?: () => void;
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
  /** Unlocks every tab (SPEC-025 3.5: tab lock switched off); how many were locked. */
  unprotectAll(): number;
  /** True while a tab name is being edited. */
  isRenaming(): boolean;
  /** Moves to the neighbouring tab. Without `wrap` it stops at both ends. */
  step(delta: 1 | -1, wrap: boolean): void;
  /** Starts editing the name of the active tab. */
  startRename(): void;
  /** Recomputes the active tab's content preview. Call when its document changes. */
  refreshActivePreview(): void;
  content(id: number): string;
  /** The text of a tab, without copying it (SPEC-032). */
  doc(id: number): Text;
  /** Name shown on the tab with this id. */
  name(id: number): string;
  /** Indexed by id. */
  snapshot(): TabSnapshot[];
  /** Tab ids from left to right. */
  order(): number[];
  /** The file a tab is linked to (SPEC-038), or null. */
  link(id: number): TabLink | null;
  /** True when a linked tab differs from its file. */
  isUnsaved(id: number): boolean;
  /**
   * Replaces the whole text of a tab; its undo history, marks and pins start anew.
   * `link`: an object links the tab (or renews the link after a reload), null unlinks it.
   */
  setContent(
    id: number,
    text: string,
    change: {
      link: (SavedLink & { stamp: FileStamp | null }) | null;
      cursor?: number;
      clearName?: boolean;
      /** The text being replaced is a memo: keep it so that `restoreMemo` can bring it back. */
      keepMemo?: boolean;
    },
  ): void;
  /** The file now holds `doc` (after a save, also to another path). */
  /** `utf8`: the file was written as UTF-8 without a byte order mark from now on (it was CP949). */
  markSaved(id: number, doc: Text, stamp: FileStamp | null, path?: string, utf8?: boolean): void;
  /**
   * Links a tab to a file that holds `saved` (its text was just written there), or with null
   * drops the link. The text, the undo history and the marks of the tab stay as they are.
   */
  setLink(id: number, link: (SavedLink & { stamp: FileStamp | null }) | null, saved?: Text): void;
  /** True while the memo that was there before the tab was linked can be brought back. */
  hasMemo(id: number): boolean;
  /** Drops the link and puts that memo back, with its undo history, marks and name. */
  restoreMemo(id: number): void;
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
    const state = withSavedFolds(
      withSavedLines(editor.createState(init?.content ?? "", init?.cursor ?? 0, init?.protected ?? false), init),
      init?.folds,
    );
    const scrollLine = init?.scrollLine ?? 1;
    const link: TabLink | null = init?.link ? { ...init.link, saved: state.doc } : null;

    const button = document.createElement("div");
    button.className = "tab";
    button.setAttribute("role", "tab");
    const label = document.createElement("span");
    label.className = "tab-label";
    // SPEC-031 3.2: shown only on a locked tab.
    const lock = document.createElement("span");
    lock.className = "tab-lock";
    lock.innerHTML = LOCK_ICON;
    // SPEC-038 3.2: a chain in front of the name and an X behind it, on a linked tab only.
    const chain = document.createElement("span");
    chain.className = "tab-chain";
    chain.innerHTML = CHAIN_ICON;
    const unlink = document.createElement("span");
    unlink.className = "tab-unlink";
    unlink.setAttribute("role", "button");
    unlink.setAttribute("aria-label", "링크 해제");
    unlink.title = "링크 해제";
    unlink.innerHTML =
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>';
    // Its press is not a press on the tab: no select, no rename, no drag.
    for (const type of ["dblclick", "pointerdown"] as const) {
      unlink.addEventListener(type, (e) => e.stopPropagation());
    }
    unlink.addEventListener("click", (e) => {
      e.stopPropagation();
      options.onUnlink?.(id);
    });
    button.append(chain, lock, label, unlink);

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
      link,
      memo: null,
      unsaved: false,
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
  // SPEC-038 3.2: a linked tab is named after its file unless the user named it.
  const displayName = (tab: Tab) => tab.customName ?? (tab.link ? fileName(tab.link.path) : tab.preview);
  const stateOf = (id: number) => (id === active ? view.state : tabs[id].state);
  const isUnsaved = (id: number) => {
    const { link } = tabs[id];
    return link !== null && !stateOf(id).doc.eq(link.saved);
  };

  const render = (id: number) => {
    const tab = tabs[id];
    const position = positionOf(id);
    const name = displayName(tab);
    // SPEC-018 3.5: the placeholder number and the shortcut follow the visible position.
    const shown = name || defaultName(position);
    tab.label.textContent = shown;
    // SPEC-031 3.2: a locked tab shows a lock in front of its name.
    const isProtected = (id === active ? view.state : tab.state).readOnly;
    tab.unsaved = isUnsaved(id);
    const file = tab.link ? `\n${tab.link.path}${tab.unsaved ? " (저장 안 된 내용 있음)" : ""}` : "";
    tab.button.title = `${shown} (Ctrl+${position + 1})${isProtected ? " (잠김)" : ""}${file}`;
    tab.button.classList.toggle("tab-linked", tab.link !== null);
    tab.button.classList.toggle("tab-unsaved", tab.unsaved);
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
    unprotectAll() {
      let count = 0;
      tabs.forEach((tab, id) => {
        if (id === active) {
          if (view.state.readOnly) {
            editor.setProtected(false);
            count++;
          }
        } else if (tab.state.readOnly) {
          tab.state = editor.protectState(tab.state, false);
          count++;
        }
        // The memo kept behind a link comes back unlocked as well.
        if (tab.memo?.state.readOnly) tab.memo.state = editor.protectState(tab.memo.state, false);
        render(id);
      });
      return count;
    },
    isRenaming: () => !!renaming,
    step,
    startRename: () => startRename(),
    refreshActivePreview() {
      const tab = tabs[active];
      const preview = previewOf(view.state);
      const flipped = isUnsaved(active) !== tab.unsaved;
      if (preview !== tab.preview || flipped) {
        tab.preview = preview;
        // render() also takes the new saved / unsaved state.
        if (renaming?.id !== active || flipped) render(active);
      }
      if (flipped) options.onLinkChange?.();
    },
    content: (id) => (id === active ? view.state : tabs[id].state).doc.toString(),
    doc: (id) => (id === active ? view.state : tabs[id].state).doc,
    name: (id) => displayName(tabs[id]) || defaultName(positionOf(id)),
    snapshot: () =>
      tabs.map((tab, id) => ({
        customName: tab.customName,
        cursor: (id === active ? view.state : tab.state).selection.main.head,
        scrollLine: id === active ? topVisibleLine() : tab.scrollLine,
        protected: (id === active ? view.state : tab.state).readOnly,
        ...savedLines(id === active ? view.state : tab.state),
        folds: savedFolds(id === active ? view.state : tab.state),
        link: tab.link && {
          path: tab.link.path,
          eol: tab.link.eol,
          bom: tab.link.bom,
          encoding: tab.link.encoding,
        },
      })),
    order: () => [...order],
    link: (id) => tabs[id].link,
    isUnsaved,
    setContent(id, text, change) {
      const tab = tabs[id];
      if (renaming?.id === id) finishRename(false, false);
      const state = editor.createState(text, change.cursor ?? 0, stateOf(id).readOnly);
      // The memo stays through a reload of the same file; any other change of the link ends it.
      const sameFile = tab.link !== null && change.link !== null && tab.link.path === change.link.path;
      tab.memo = change.keepMemo ? { state: stateOf(id), customName: tab.customName } : sameFile ? tab.memo : null;
      tab.link = change.link ? { ...change.link, saved: state.doc } : null;
      if (change.clearName) tab.customName = null;
      tab.state = state;
      tab.scroll = null;
      tab.scrollLine = 1;
      if (id === active) {
        view.setState(state);
        editor.syncSettings();
      }
      tab.preview = previewOf(state);
      render(id);
      options.onLinkChange?.();
    },
    markSaved(id, doc, stamp, path, utf8) {
      const { link } = tabs[id];
      if (!link) return;
      if (utf8) {
        link.encoding = "utf8";
        link.bom = false;
      }
      link.saved = doc;
      link.stamp = stamp;
      if (path !== undefined) {
        link.path = path;
        tabs[id].memo = null;
      }
      render(id);
      options.onLinkChange?.();
    },
    hasMemo: (id) => tabs[id].memo !== null,
    restoreMemo(id) {
      const tab = tabs[id];
      if (!tab.memo) return;
      if (renaming?.id === id) finishRename(false, false);
      const { state, customName } = tab.memo;
      tab.memo = null;
      tab.link = null;
      tab.customName = customName;
      tab.state = state;
      tab.scroll = null;
      if (id === active) {
        view.setState(state);
        editor.syncSettings();
      }
      tab.preview = previewOf(state);
      render(id);
      options.onLinkChange?.();
    },
    setLink(id, link, saved) {
      tabs[id].memo = null;
      tabs[id].link = link ? { ...link, saved: saved ?? stateOf(id).doc } : null;
      render(id);
      options.onLinkChange?.();
    },
  };
}
