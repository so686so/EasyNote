// SPEC-025: the settings window. Categories on the left, their items on the right (mock B).
// A change shows in the text at once; 확인 saves it, 취소 (and every other way out) puts the
// values back as they were when the window opened (3.1). Loaded on the first Esc or `> setting`.
import "./settings.css";
import { clampFontSize, DEFAULT_FONT_SIZE } from "../editor/fontSize";
import type { SuggestLanguages } from "../editor/suggestLanguages";
import { type ColorEntry, colorOf, COLOR_GROUPS, COLORS, normalizeColor, withColor } from "./colors";
import {
  classifyFont,
  DEFAULT_FONT_STACK,
  FONT_KIND_LABEL,
  type FontKind,
  fontStack,
  type SettingsDraft,
} from "./settingsValues";

/** What the window reads and changes; main.ts shows, saves and puts back. */
export interface SettingsHost {
  /** The values in use now (saved ones). */
  current(): SettingsDraft;
  /** Shows these values in the text without saving them (tab lock is not shown). */
  preview(draft: SettingsDraft): void;
  /** Back to the values from before the window opened. */
  revert(): void;
  /** Saves these values and applies tab lock (3.5). */
  commit(draft: SettingsDraft): void;
  /** The window is already closed when it is called. */
  openHelp(): void;
  focusBack(): void;
}

export interface SettingsPanel {
  open(): void;
  /** Closing from outside (another window's key) is a cancel. */
  close(refocus?: boolean): void;
  isOpen(): boolean;
}

type Category = "view" | "input" | "tab" | "colors";
const CATEGORIES: { id: Category; name: string }[] = [
  { id: "view", name: "보기" },
  { id: "input", name: "입력" },
  { id: "tab", name: "탭" },
  { id: "colors", name: "색상" },
];

const NOT_MONO = "고정폭 글꼴이 아님: 표 정렬과 위아래 줄 커서가 어긋남";

interface FontEntry {
  family: string;
  kind?: FontKind;
}

/** The page's Local Font Access call (WebView2: allowed by the Rust side, fonts.rs). */
type QueryLocalFonts = () => Promise<{ family: string }[]>;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function button(className: string, text: string, run: () => void): HTMLButtonElement {
  const node = el("button", className, text);
  node.type = "button";
  node.addEventListener("click", run);
  return node;
}

/** 3.4: whether a font is fixed width and whether 한글 takes two columns, by measured widths. */
function measureKind(context: CanvasRenderingContext2D, stack: string): FontKind {
  context.font = `100px ${stack}`;
  const width = (text: string) => context.measureText(text).width;
  return classifyFont({ i: width("i"), w: width("W"), hangul: width("가"), aa: width("aa") });
}

/** The installed font families, A to Z; empty when the list cannot be read. */
async function readFonts(): Promise<string[]> {
  const query = (window as unknown as { queryLocalFonts?: QueryLocalFonts }).queryLocalFonts;
  if (!query) return [];
  try {
    const families = new Set((await query()).map((font) => font.family).filter(Boolean));
    return [...families].sort((a, b) => a.localeCompare(b, "ko"));
  } catch (error) {
    console.error("queryLocalFonts failed", error);
    return [];
  }
}

export function createSettingsPanel(host: HTMLElement, settings: SettingsHost): SettingsPanel {
  let backdrop: HTMLElement | undefined;
  // 3.1: the category seen last, while the app runs.
  let category: Category = "view";
  // 3.4: the list is read and measured once, on the first window.
  let fonts: FontEntry[] | undefined;
  let fontsFailed = false;
  let loading: Promise<void> | undefined;
  let defaultKind: FontKind | undefined;
  const canvas = document.createElement("canvas").getContext("2d");

  // The values being chosen; `current()` when the window opened.
  let draft: SettingsDraft | undefined;
  const change = (next: Partial<SettingsDraft>, show = true) => {
    draft = { ...draft!, ...next };
    if (show) settings.preview(draft);
  };

  // Parts of the open window that change with a value.
  let fontSelect: HTMLSelectElement | undefined;
  let fontWarn: HTMLElement | undefined;
  let sample: HTMLElement | undefined;
  let fontNote: HTMLElement | undefined;

  const kindOf = (family: string | null): FontKind | undefined => {
    if (!family) return (defaultKind ??= canvas ? measureKind(canvas, DEFAULT_FONT_STACK) : undefined);
    return fonts?.find((font) => font.family === family)?.kind;
  };

  const loadFonts = () =>
    (loading ??= readFonts().then((families) => {
      fontsFailed = families.length === 0;
      fonts = families.map((family) => ({
        family,
        kind: canvas ? measureKind(canvas, `"${family}"`) : undefined,
      }));
    }));

  const label = (font: FontEntry) => (font.kind ? `${font.family} · ${FONT_KIND_LABEL[font.kind]}` : font.family);

  /** Fills the list. A saved font that is not installed (any more) shows as 기본 (3.4). */
  const renderFonts = () => {
    if (!fontSelect) return;
    const chosen = draft?.fontFamily ?? null;
    const base = kindOf(null);
    const options = [new Option(base ? `기본 · ${FONT_KIND_LABEL[base]}` : "기본", "")];
    for (const font of fonts ?? []) options.push(new Option(label(font), font.family));
    fontSelect.replaceChildren(...options);
    fontSelect.value = chosen && fonts?.some((font) => font.family === chosen) ? chosen : "";
    if (fontNote) {
      fontNote.textContent = !fonts ? "글꼴 목록을 읽는 중" : fontsFailed ? "글꼴 목록을 읽지 못했습니다" : "";
      fontNote.hidden = fontNote.textContent === "";
    }
    renderSample();
  };

  const renderSample = () => {
    if (!fontSelect || !sample || !fontWarn) return;
    const family = fontSelect.value || null;
    sample.style.fontFamily = fontStack(family);
    sample.style.fontSize = `${draft?.fontSize ?? DEFAULT_FONT_SIZE}px`;
    fontWarn.hidden = kindOf(family) !== "proportional";
  };

  const row = (name: string, desc: string, control: HTMLElement | HTMLElement[], extra: HTMLElement[] = []) => {
    const line = el("div", "st-row");
    const text = el("div", "st-label");
    text.append(el("div", "st-name", name), el("div", "st-desc", desc), ...extra);
    line.append(text, ...(Array.isArray(control) ? control : [control]));
    return line;
  };

  const toggle = (name: string, get: () => boolean, set: (on: boolean) => void) => {
    const node = button("st-switch", "", () => {
      set(!get());
      paint();
    });
    node.setAttribute("role", "switch");
    node.setAttribute("aria-label", name);
    const paint = () => {
      const on = get();
      node.classList.toggle("st-on", on);
      node.setAttribute("aria-checked", String(on));
    };
    paint();
    return node;
  };

  const viewPane = (pane: HTMLElement) => {
    fontSelect = el("select", "st-pick");
    fontSelect.setAttribute("aria-label", "글꼴");
    fontSelect.addEventListener("change", () => {
      change({ fontFamily: fontSelect!.value || null });
      renderSample();
    });
    fontWarn = el("div", "st-warn", NOT_MONO);
    fontNote = el("div", "st-desc");
    sample = el("div", "st-sample");
    sample.append(
      document.createTextNode("가나다라 |\nabcdefgh |  "),
      el("span", "st-guide", "← 끝이 같으면 한글 2칸"),
      document.createTextNode("\n| ab | 빌드 |"),
    );

    const size = el("span", "st-size");
    const step = (by: number | null) => () => {
      change({ fontSize: clampFontSize(by === null ? DEFAULT_FONT_SIZE : draft!.fontSize + by) });
      size.textContent = `${draft!.fontSize}px`;
      renderSample();
    };
    size.textContent = `${draft!.fontSize}px`;
    const stepper = el("span", "st-step");
    const smaller = button("", "−", step(-1));
    smaller.setAttribute("aria-label", "글자 작게");
    const bigger = button("", "+", step(1));
    bigger.setAttribute("aria-label", "글자 크게");
    stepper.append(smaller, size, bigger);
    const reset = button("st-reset", "기본값", step(null));

    const fontRow = row("글꼴", "설치된 글꼴 전체", fontSelect, [fontNote, fontWarn, sample]);
    fontRow.classList.add("st-top");
    pane.append(
      fontRow,
      row("글자 크기", "Ctrl +/- 와 같은 값", [stepper, reset]),
      row("본문 배경 비침", "켜면 뒤 창이 살짝 비침 (90%)", toggle("본문 배경 비침", () => draft!.glass, (on) => change({ glass: on }))),
    );
    renderFonts();
    if (!fonts) void loadFonts().then(renderFonts);
  };

  const inputPane = (pane: HTMLElement) => {
    const language = (key: keyof SuggestLanguages) => [
      () => draft!.suggest[key],
      (on: boolean) => change({ suggest: { ...draft!.suggest, [key]: on } }),
    ] as const;
    pane.append(
      row("단어 제안: 영어", "두 글자부터 탭 안의 영어 낱말 제안", toggle("영어 단어 제안", ...language("english"))),
      row("단어 제안: 한글", "두 글자부터 탭 안의 한글 낱말 제안", toggle("한글 단어 제안", ...language("hangul"))),
    );
  };

  const tabPane = (pane: HTMLElement) => {
    pane.append(
      row("탭 잠금 기능", "끄면 잠긴 탭이 모두 풀리고 Alt+L이 듣지 않음", toggle("탭 잠금 기능", () => draft!.tabLock, (on) => change({ tabLock: on }, false))),
    );
  };

  // SPEC-050: one line per colour: name, colour button, #rrggbb field, sample, 기본값.
  const colorRow = (entry: ColorEntry) => {
    const line = el("div", "st-row st-color");
    const swatch = el("input", "st-swatch");
    swatch.type = "color";
    swatch.setAttribute("aria-label", `${entry.name} 색 고르기`);
    const field = el("input", "st-hex");
    field.type = "text";
    field.maxLength = 7;
    field.spellcheck = false;
    field.setAttribute("aria-label", `${entry.name} 색 (#RRGGBB)`);
    const sampleText = el("span", "st-color-sample", entry.sample);
    const reset = button("st-reset", "기본값", () => set(entry.fallback));
    // Shows the colour in use, as the swatch, the field, the sample and a dim 기본값 at the default.
    const paint = () => {
      const value = colorOf(draft!.colors, entry.key);
      swatch.value = value;
      field.value = value;
      field.classList.remove("st-bad");
      sampleText.style.color = value;
      reset.classList.toggle("st-dim", value === entry.fallback);
    };
    const set = (value: string) => {
      change({ colors: withColor(draft!.colors, entry.key, value) });
      paint();
    };
    swatch.addEventListener("input", () => set(swatch.value.toLowerCase()));
    // A typed colour counts once all six digits are right; a wrong one gets an orange edge and
    // goes back to the last good one when the field is left (3.3).
    field.addEventListener("input", () => {
      const value = normalizeColor(field.value);
      if (value) set(value);
      else field.classList.add("st-bad");
    });
    field.addEventListener("blur", paint);
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.ctrlKey) paint();
    });
    paint();
    line.append(el("div", "st-name st-color-name", entry.name), swatch, field, sampleText, reset);
    return { line, paint };
  };

  const colorsPane = (pane: HTMLElement) => {
    for (const group of COLOR_GROUPS) {
      // A head button that opens and closes the area, and 모두 기본값 beside it. Not
      // <details>: a button inside <summary> does not get Enter (Enter toggles the area).
      const area = el("div", "st-group");
      const head = el("div", "st-group-head");
      const body = el("div", "st-group-body");
      const inner = el("div", "st-group-inner");
      const opener = button("st-group-toggle", group.name, () => {
        const opened = !area.classList.contains("st-open");
        area.classList.toggle("st-open", opened);
        opener.setAttribute("aria-expanded", String(opened));
      });
      opener.setAttribute("aria-expanded", "false");
      const entries = COLORS.filter((color) => color.group === group.id);
      const rows = entries.map(colorRow);
      const resetAll = button("st-reset", "모두 기본값", () => {
        let colors = draft!.colors;
        for (const { key, fallback } of entries) colors = withColor(colors, key, fallback);
        change({ colors });
        for (const row of rows) row.paint();
      });
      head.append(opener, resetAll);
      inner.append(...rows.map((row) => row.line));
      body.append(inner);
      area.append(head, body);
      pane.append(area);
    }
  };

  const shut = (refocus: boolean) => {
    if (!backdrop) return;
    backdrop.remove();
    backdrop = undefined;
    draft = undefined;
    fontSelect = fontWarn = sample = fontNote = undefined;
    document.removeEventListener("mousedown", onOutside, true);
    if (refocus) settings.focusBack();
  };
  /** 취소, Esc, ×, a press outside, 도움말 열기, another window's key (3.1 5). */
  const close = (refocus = true) => {
    if (!backdrop) return;
    settings.revert();
    shut(refocus);
  };
  const confirm = () => {
    if (!backdrop || !draft) return;
    settings.commit(draft);
    shut(true);
  };

  // A press anywhere outside the window closes it (the same as the 정보 window).
  function onOutside(event: MouseEvent) {
    const target = event.target as Node;
    if (!backdrop || backdrop.firstElementChild?.contains(target)) return;
    if (backdrop.contains(target)) event.preventDefault();
    close();
  }

  const open = () => {
    if (backdrop) return;
    const root = el("div", "st-backdrop");
    const panel = el("div", "st-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", "설정");

    const head = el("div", "st-head");
    const closeButton = button("st-close", "×", () => close());
    closeButton.setAttribute("aria-label", "닫기 (Esc)");
    closeButton.tabIndex = -1;
    head.append(el("span", "st-title", "설정"), el("span", "st-sub", "확인을 눌러야 저장"), closeButton);

    const nav = el("nav", "st-nav");
    const pane = el("div", "st-pane");
    const navButtons = CATEGORIES.map(({ id, name }) => {
      const node = button("st-cat", name, () => choose(id));
      node.dataset.category = id;
      return node;
    });
    const helpButton = button("st-cat st-help", "도움말 열기", () => {
      close(false);
      settings.openHelp();
    });
    nav.append(...navButtons, helpButton);
    const navStops = [...navButtons, helpButton];

    function choose(id: Category, focus = false) {
      category = id;
      for (const node of navButtons) {
        const on = node.dataset.category === id;
        node.classList.toggle("st-on", on);
        node.setAttribute("aria-current", String(on));
      }
      pane.replaceChildren(el("div", "st-pane-title", CATEGORIES.find((c) => c.id === id)!.name));
      fontSelect = fontWarn = sample = fontNote = undefined;
      if (id === "view") viewPane(pane);
      else if (id === "input") inputPane(pane);
      else if (id === "tab") tabPane(pane);
      else colorsPane(pane);
      // Only the chosen category is a Tab stop in the list; ↑/↓ move within it (3.3).
      for (const node of navStops) node.tabIndex = node.dataset.category === id ? 0 : -1;
      if (focus) navButtons.find((node) => node.dataset.category === id)?.focus();
    }

    const split = el("div", "st-split");
    split.append(nav, pane);
    const foot = el("div", "st-foot");
    const keys = el("div", "st-keys");
    for (const [key, what] of [["Esc", "취소"], ["Ctrl+Enter", "확인"], ["↑↓", "범주"], ["Tab", "항목"]]) {
      const item = el("span", "st-foot-item");
      item.append(el("kbd", "", key), document.createTextNode(` ${what}`));
      keys.append(item);
    }
    const cancelButton = button("st-button", "취소", () => close());
    const okButton = button("st-button st-ok", "확인", confirm);
    foot.append(keys, cancelButton, okButton);
    panel.append(head, split, foot);
    root.append(panel);

    root.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && event.ctrlKey) {
        event.preventDefault();
        event.stopPropagation();
        confirm();
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if ((event.key === "ArrowUp" || event.key === "ArrowDown") && nav.contains(document.activeElement)) {
        event.preventDefault();
        const at = navStops.indexOf(document.activeElement as HTMLButtonElement);
        const next = navStops[(at + (event.key === "ArrowUp" ? -1 : 1) + navStops.length) % navStops.length];
        if (next.dataset.category) choose(next.dataset.category as Category, true);
        else next.focus();
      } else if (event.key === "Tab") {
        // The focus stays inside: the category, then the items, then back (3.3).
        const stops = [
          nav.contains(document.activeElement) ? (document.activeElement as HTMLElement) : navButtons.find((n) => n.tabIndex === 0)!,
          // Items inside a closed area are not shown and are skipped (SPEC-050).
          ...[...pane.querySelectorAll<HTMLElement>("button, select, input")].filter((node) => !node.closest(".st-group:not(.st-open) .st-group-body")),
          cancelButton,
          okButton,
        ];
        const at = Math.max(0, stops.indexOf(document.activeElement as HTMLElement));
        event.preventDefault();
        stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
      }
    });

    draft = settings.current();
    host.append(root);
    backdrop = root;
    document.addEventListener("mousedown", onOutside, true);
    choose(category, true);
    // Rises into place (CLAUDE.md UI/UX rule); the class is added after the first paint.
    requestAnimationFrame(() => root.classList.add("st-shown"));
  };

  return { open, close, isOpen: () => !!backdrop };
}
