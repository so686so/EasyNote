// SPEC-032: the sidebar that searches all tabs (Ctrl+Shift+F). Loaded on its first use.
import type { Text } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { type LineHit, type SearchResult, searchTabs, summaryLabel } from "./searchTabs";

const TYPE_DELAY_MS = 150;
const EDIT_DELAY_MS = 300;

export interface SidebarOptions {
  /** The sidebar is put in front of this element, inside the same row. */
  editorHost: HTMLElement;
  view: () => EditorView;
  /** Tab ids from left to right. */
  order: () => number[];
  activeTab: () => number;
  name: (id: number) => string;
  doc: (id: number) => Text;
  /** Shows the tab and selects the range there. */
  go: (tab: number, from: number, to: number) => void;
}

export interface SearchSidebar {
  /** Ctrl+Shift+F. */
  toggle(): void;
  close(): void;
  isOpen(): boolean;
  /** The text, names or order of the tabs changed. */
  refresh(): void;
  /** Another tab is on screen. */
  activeChanged(): void;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createSearchSidebar(options: SidebarOptions): SearchSidebar {
  const { view } = options;
  let open = false;
  let caseSensitive = false;
  let timer: number | undefined;
  let result: SearchResult = { tabs: [], total: 0, more: false };
  /** Tabs whose rows are folded away. Kept while the app runs. */
  const folded = new Set<number>();

  const root = element("aside", "search-sidebar");
  root.setAttribute("aria-label", "전체 탭 검색");
  root.inert = true;
  const title = element("div", "search-title");
  const closeButton = element("button", "find-button search-close", "×");
  closeButton.type = "button";
  closeButton.title = "닫기 (Esc)";
  closeButton.setAttribute("aria-label", "전체 탭 검색 닫기");
  title.append(element("span", "search-title-text", "전체 탭 검색"), closeButton);

  const query = element("div", "search-query");
  const input = element("input", "find-input search-input");
  input.type = "text";
  input.spellcheck = false;
  input.placeholder = "5개 탭에서 찾기";
  const caseButton = element("button", "find-button", "Aa");
  caseButton.type = "button";
  caseButton.title = "대소문자 구분";
  caseButton.setAttribute("aria-pressed", "false");
  query.append(input, caseButton);

  const summary = element("div", "search-summary");
  summary.setAttribute("aria-live", "polite");
  const list = element("div", "search-list");
  root.append(title, query, summary, list);
  options.editorHost.before(root);

  const rows = () => [...list.querySelectorAll<HTMLElement>(".search-row")].filter((row) => row.offsetParent !== null);

  const drawRow = (tab: number, hit: LineHit): HTMLElement => {
    const row = element("div", "search-row");
    row.tabIndex = -1;
    row.setAttribute("role", "option");
    const text = element("span", "search-text");
    let at = 0;
    for (const [from, to] of hit.marks) {
      if (from > at) text.append(hit.text.slice(at, from));
      text.append(element("mark", "search-mark", hit.text.slice(from, to)));
      at = to;
    }
    text.append(hit.text.slice(at));
    row.append(element("span", "search-line", String(hit.line)), text);
    const go = () => options.go(tab, hit.from, hit.to);
    row.addEventListener("click", go);
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        go();
      }
    });
    return row;
  };

  const render = () => {
    const active = options.activeTab();
    // The row with the focus keeps it across a redraw.
    const focused = rows().indexOf(document.activeElement as HTMLElement);
    list.textContent = "";
    for (const tab of result.tabs) {
      const group = element("div", "search-group");
      group.classList.toggle("search-folded", folded.has(tab.id));
      const head = element("div", "search-head");
      head.classList.toggle("search-head-active", tab.id === active);
      head.append(
        element("span", "search-caret"),
        element("span", "search-tabname", options.name(tab.id)),
        element("span", "search-tabcount", tab.count.toLocaleString("en-US")),
      );
      head.addEventListener("click", () => {
        if (!folded.delete(tab.id)) folded.add(tab.id);
        group.classList.toggle("search-folded", folded.has(tab.id));
      });
      const body = element("div", "search-rows");
      for (const hit of tab.lines) body.append(drawRow(tab.id, hit));
      group.append(head, body);
      list.append(group);
    }
    if (result.more) {
      list.append(element("div", "search-more", "결과가 더 있습니다. 찾을 글자를 더 자세히 적어 주세요"));
    }
    summary.textContent = summaryLabel(result, input.value);
    input.classList.toggle("find-nomatch", !!input.value && result.total === 0);
    if (focused >= 0) (rows()[focused] ?? rows().at(-1) ?? input).focus();
  };

  const search = () => {
    window.clearTimeout(timer);
    timer = undefined;
    result = searchTabs(
      options.order().map((id) => ({ id, doc: options.doc(id) })),
      input.value,
      caseSensitive,
    );
    render();
  };
  const searchSoon = (ms: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(search, ms);
  };

  const close = () => {
    if (!open) return;
    open = false;
    window.clearTimeout(timer);
    timer = undefined;
    root.classList.remove("search-open");
    root.inert = true;
    document.documentElement.classList.remove("search-shown");
    view().focus();
    // The rows are dropped once the slide is over; opening searches again.
    window.setTimeout(() => {
      if (open) return;
      result = { tabs: [], total: 0, more: false };
      list.textContent = "";
    }, 300);
  };

  const show = () => {
    if (!open) {
      open = true;
      root.inert = false;
      void root.offsetWidth; // the closed place is applied before the slide starts
      root.classList.add("search-open");
      document.documentElement.classList.add("search-shown");
    }
    const { from, to } = view().state.selection.main;
    const selected = view().hasFocus ? view().state.sliceDoc(from, to) : "";
    // A selection inside one line becomes the text to look for (as in the find box).
    if (selected && !selected.includes("\n")) input.value = selected;
    input.focus();
    input.select();
    search();
  };

  // The search waits until typing pauses. `input` also comes for an unfinished 한글 syllable.
  input.addEventListener("input", () => searchSoon(TYPE_DELAY_MS));
  input.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      if (timer !== undefined) search();
      const first = rows()[0];
      if (e.key === "Enter") first?.click();
      else first?.focus();
    }
  });
  list.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = rows();
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowUp") (all[at - 1] ?? input).focus();
    else all[at + 1]?.focus();
  });
  caseButton.addEventListener("click", () => {
    caseSensitive = !caseSensitive;
    caseButton.classList.toggle("find-button-on", caseSensitive);
    caseButton.setAttribute("aria-pressed", String(caseSensitive));
    input.focus();
    search();
  });
  closeButton.addEventListener("click", close);
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  });

  return {
    toggle() {
      if (open && document.activeElement === input) close();
      else show();
    },
    close,
    isOpen: () => open,
    refresh() {
      if (open && input.value) searchSoon(EDIT_DELAY_MS);
    },
    activeChanged() {
      if (open) render();
    },
  };
}
