// SPEC-015: the find / replace / go-to-line box at the top right of the editor.
// SPEC-036: its emphasis button narrows the search to **strong** and *emphasis* text.
import { ensureSyntaxTree, syntaxTree, syntaxTreeAvailable } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { ScrollMarkSource } from "../editor/scrollMarks";
import { showProtectedNotice } from "../shell/protectedNotice";
import type { Toaster } from "../toast/toast";
import { emphasisSpans } from "./emphasisSpans";
import { findHighlight, refreshFind } from "./findHighlight";
import {
  countLabel,
  findMatches,
  MATCH_LIMIT,
  nextMatch,
  parseLineNumber,
  prevMatch,
  type FindQuery,
  type Span,
} from "./findModel";

export interface FindPanel {
  /** Must be part of every tab's editor state. */
  extension: Extension;
  /** Find matches in the whole document, for the scroll bar ticks. */
  marks: ScrollMarkSource;
  /** True while a text is being searched for (the find ticks then replace the others). */
  isSearching(): boolean;
  attach(view: EditorView): void;
  openFind(): void;
  /** Opens the box with the replace row shown (Ctrl+H). */
  openReplace(): void;
  openGoto(): void;
  close(): void;
  next(): void;
  prev(): void;
  isOpen(): boolean;
  /** True while the keyboard focus is inside the box. */
  hasFocus(): boolean;
  /** Call after the editor switched to another tab. */
  refresh(): void;
}

type Mode = "closed" | "find" | "goto";

// Two arrows going round: replace. The same with an A in the middle: replace all.
const ARROWS =
  '<path d="M2.5 8a5.5 5.5 0 0 1 9.7-3.5"/><path d="M12.5 1.8v3h-3"/>' +
  '<path d="M13.5 8a5.5 5.5 0 0 1-9.7 3.5"/><path d="M3.5 14.2v-3h3"/>';
const icon = (inner: string) =>
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" ' +
  `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const REPLACE_ICON = icon(ARROWS);
const REPLACE_ALL_ICON = icon(
  ARROWS +
    '<text x="8" y="10.5" text-anchor="middle" font-size="7" font-weight="700" ' +
    'font-family="sans-serif" fill="currentColor" stroke="none">A</text>',
);

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  props: Partial<HTMLElementTagNameMap[K]> = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return Object.assign(node, props);
}

export function createFindPanel(host: HTMLElement, toaster: Toaster): FindPanel {
  let view: EditorView | undefined;
  let mode: Mode = "closed";
  let caseSensitive = false;
  let emphasisOnly = false;
  let parseTimer = 0;
  let expanded = false;
  let dom: ReturnType<typeof build> | undefined;
  let countScheduled = false;

  const emphasisIn = (from: number, to: number) =>
    view ? emphasisSpans(syntaxTree(view.state), from, to) : [];

  const query = (): FindQuery | null => {
    if (mode !== "find" || !dom) return null;
    const text = dom.find.value;
    // SPEC-036: with the emphasis button on, an empty text looks for every emphasis.
    if (!text && !emphasisOnly) return null;
    return { text, caseSensitive, emphasis: emphasisOnly ? emphasisIn : undefined };
  };

  const scheduleCount = () => {
    if (countScheduled || mode !== "find") return;
    countScheduled = true;
    requestAnimationFrame(() => {
      countScheduled = false;
      if (!view || !dom || mode !== "find") return;
      const q = query();
      if (!q) {
        dom.count.textContent = "";
        dom.find.classList.remove("find-nomatch");
        return;
      }
      const matches = findMatches(view.state.doc, q, 0, view.state.doc.length, MATCH_LIMIT);
      const { from, to } = view.state.selection.main;
      dom.count.textContent = countLabel(matches, { from, to }, matches.length === MATCH_LIMIT);
      dom.find.classList.toggle("find-nomatch", matches.length === 0);
    });
  };

  /**
   * SPEC-036 3.5: the editor parses only a little past the visible part on its own. While
   * emphasis is searched the rest is parsed in short slices so that typing is not held up.
   */
  const parseAhead = () => {
    if (parseTimer || !view || !emphasisOnly || mode !== "find") return;
    if (syntaxTreeAvailable(view.state, view.state.doc.length)) return;
    parseTimer = window.setTimeout(() => {
      parseTimer = 0;
      if (!view || !emphasisOnly || mode !== "find") return;
      // The finished tree reaches the editor state with the next transaction.
      if (ensureSyntaxTree(view.state, view.state.doc.length, 20)) refresh();
      else parseAhead();
    }, 0);
  };

  const extension = findHighlight({
    query,
    onChange: () => {
      scheduleCount();
      parseAhead();
    },
  });

  function refresh() {
    view?.dispatch({ effects: refreshFind.of(null) });
    scheduleCount();
    parseAhead();
  }

  const select = (span: Span) => {
    view!.dispatch({
      selection: { anchor: span.from, head: span.to },
      effects: EditorView.scrollIntoView(span.from, { y: "nearest", yMargin: 60 }),
      userEvent: "select.search",
    });
  };

  const step = (forward: boolean) => {
    if (!view) return;
    if (mode !== "find") {
      openFind();
      return;
    }
    const q = query();
    if (!q) return;
    const { from, to } = view.state.selection.main;
    const match = forward ? nextMatch(view.state.doc, q, to) : prevMatch(view.state.doc, q, from);
    if (match) select(match);
  };

  /** SPEC-031: a locked tab is searched but never changed. */
  const refuseIfProtected = () => {
    if (!view?.state.readOnly) return false;
    showProtectedNotice(toaster);
    return true;
  };

  const replaceOne = () => {
    const q = query();
    // SPEC-036: without a text there is nothing to replace, only emphasis to walk through.
    if (!view || !dom || !q?.text || refuseIfProtected()) return;
    const { from, to } = view.state.selection.main;
    const [hit] = findMatches(view.state.doc, q, from, to, 1);
    if (from !== to && hit?.from === from && hit.to === to) {
      const insert = dom.replace.value;
      view.dispatch({
        changes: { from, to, insert },
        selection: { anchor: from + insert.length },
        userEvent: "input.replace",
      });
    }
    step(true);
  };

  const replaceAll = () => {
    const q = query();
    if (!view || !dom || !q?.text || refuseIfProtected()) return;
    const matches = findMatches(view.state.doc, q);
    if (!matches.length) {
      toaster.show("바꿀 곳이 없습니다");
      return;
    }
    const insert = dom.replace.value;
    // One transaction: a single Ctrl+Z brings everything back.
    view.dispatch({
      changes: matches.map((m) => ({ from: m.from, to: m.to, insert })),
      userEvent: "input.replace.all",
    });
    toaster.show(`${matches.length}곳을 바꿨습니다`);
  };

  const goToLine = () => {
    if (!view || !dom) return;
    const number = parseLineNumber(dom.goto.value, view.state.doc.lines);
    if (number === null) return;
    const line = view.state.doc.line(number);
    view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: "center" }),
      userEvent: "select",
    });
    close();
  };

  const setExpanded = (value: boolean) => {
    expanded = value;
    if (!dom) return;
    dom.root.classList.toggle("find-expanded", expanded);
    dom.expand.textContent = expanded ? "⌄" : "›";
    dom.expand.title = expanded ? "바꾸기 접기 (Alt+↑)" : "바꾸기 펼치기 (Ctrl+H)";
    dom.replaceRow.inert = !expanded;
  };

  const onFindInput = () => {
    if (!view) return;
    refresh();
    const q = query();
    if (!q) return;
    // From the start of the current selection, so typing more keeps the same match.
    const match = nextMatch(view.state.doc, q, view.state.selection.main.from);
    if (match) select(match);
  };

  function build() {
    const root = el("div", "find-panel");
    root.inert = true;

    const expand = el("button", "find-button find-expand", { type: "button", textContent: "›" });
    const find = el("input", "find-input", { type: "text", placeholder: "찾기", spellcheck: false });
    const count = el("span", "find-count");
    const caseButton = el("button", "find-button", {
      type: "button",
      textContent: "Aa",
      title: "대소문자 구분",
    });
    const emphasisButton = el("button", "find-button find-emphasis-button", {
      type: "button",
      textContent: "B",
      title: "굵게·기울임만 찾기",
    });
    const prevButton = el("button", "find-button", {
      type: "button",
      textContent: "↑",
      title: "이전 (Shift+Enter)",
    });
    const nextButton = el("button", "find-button", {
      type: "button",
      textContent: "↓",
      title: "다음 (Enter)",
    });
    const closeButton = el("button", "find-button", {
      type: "button",
      textContent: "×",
      title: "닫기 (Esc)",
    });
    const findRow = el("div", "find-row find-find-row");
    // The count sits inside the right end of the input, so no room is kept free for it.
    const field = el("div", "find-field");
    field.append(find, count);
    findRow.append(expand, field, caseButton, emphasisButton, prevButton, nextButton, closeButton);

    const replace = el("input", "find-input", {
      type: "text",
      placeholder: "바꾸기",
      spellcheck: false,
    });
    const replaceButton = el("button", "find-button find-icon-button", {
      type: "button",
      innerHTML: REPLACE_ICON,
      title: "바꾸기 (Enter)",
      ariaLabel: "바꾸기",
    });
    const replaceAllButton = el("button", "find-button find-icon-button", {
      type: "button",
      innerHTML: REPLACE_ALL_ICON,
      title: "모두 바꾸기 (Ctrl+Alt+Enter)",
      ariaLabel: "모두 바꾸기",
    });
    const replaceRow = el("div", "find-row find-replace-row");
    replaceRow.append(replace, replaceButton, replaceAllButton);
    replaceRow.inert = true;

    const goto = el("input", "find-input", { type: "text", inputMode: "numeric", spellcheck: false });
    const gotoRow = el("div", "find-row find-goto-row");
    gotoRow.append(goto);

    root.append(findRow, replaceRow, gotoRow);
    host.append(root);

    // Buttons never take the focus away from the input being typed in.
    root.addEventListener("mousedown", (e) => {
      if ((e.target as HTMLElement).closest("button")) e.preventDefault();
    });

    expand.addEventListener("click", () => setExpanded(!expanded));
    caseButton.addEventListener("click", () => {
      caseSensitive = !caseSensitive;
      caseButton.classList.toggle("find-button-on", caseSensitive);
      onFindInput();
    });
    emphasisButton.addEventListener("click", () => {
      emphasisOnly = !emphasisOnly;
      emphasisButton.classList.toggle("find-button-on", emphasisOnly);
      onFindInput();
    });
    prevButton.addEventListener("click", () => step(false));
    nextButton.addEventListener("click", () => step(true));
    closeButton.addEventListener("click", () => close());
    replaceButton.addEventListener("click", replaceOne);
    replaceAllButton.addEventListener("click", replaceAll);
    find.addEventListener("input", onFindInput);

    root.addEventListener("keydown", (e) => {
      // Enter that only confirms a 한글 composition must not move to the next match.
      const composing = e.isComposing || e.keyCode === 229;
      const handled = () => {
        e.preventDefault();
        e.stopPropagation();
      };
      if (e.key === "Escape") {
        handled();
        close();
      } else if (mode === "find" && e.altKey && !e.ctrlKey && e.key === "ArrowDown") {
        handled();
        setExpanded(true);
        replace.focus();
        replace.select();
      } else if (mode === "find" && e.altKey && !e.ctrlKey && e.key === "ArrowUp") {
        handled();
        setExpanded(false);
        find.focus();
      } else if (e.key === "Enter" && !composing) {
        handled();
        if (mode === "goto") goToLine();
        else if (e.ctrlKey && e.altKey) replaceAll();
        else if (e.target === replace) replaceOne();
        else step(!e.shiftKey);
      }
    });

    return { root, find, count, expand, replace, replaceRow, goto };
  }

  const show = (next: Mode) => {
    dom ??= build();
    mode = next;
    dom.root.classList.toggle("find-mode-goto", next === "goto");
    dom.root.classList.add("find-open");
    dom.root.inert = false;
    setExpanded(expanded);
  };

  function openFind() {
    if (!view) return;
    show("find");
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to);
    // A selection inside one line becomes the text to look for.
    if (selected && !selected.includes("\n")) dom!.find.value = selected;
    dom!.find.focus();
    dom!.find.select();
    onFindInput();
  }

  /** SPEC-015 3.2: Ctrl+H. Opens the box with the replace row shown. */
  function openReplace() {
    if (!view) return;
    if (mode === "find") {
      // Already searching: go on to the text to replace with.
      setExpanded(true);
      dom!.replace.focus();
      dom!.replace.select();
      return;
    }
    expanded = true;
    openFind();
  }

  function openGoto() {
    if (!view) return;
    show("goto");
    dom!.goto.value = "";
    dom!.goto.placeholder = `줄 번호 (1~${view.state.doc.lines})`;
    dom!.goto.focus();
    refresh();
  }

  function close() {
    if (mode === "closed" || !dom) return;
    mode = "closed";
    dom.root.classList.remove("find-open");
    dom.root.inert = true;
    refresh();
    view?.focus();
  }

  const marks: ScrollMarkSource = {
    className: "cm-scrollMark-find",
    spans(v) {
      const q = query();
      return q ? findMatches(v.state.doc, q, 0, v.state.doc.length, MATCH_LIMIT) : [];
    },
  };

  return {
    extension,
    marks,
    isSearching: () => query() !== null,
    attach: (v) => {
      view = v;
    },
    openFind,
    openReplace,
    openGoto,
    close,
    next: () => step(true),
    prev: () => step(false),
    isOpen: () => mode !== "closed",
    hasFocus: () => !!dom && dom.root.contains(document.activeElement),
    refresh,
  };
}
