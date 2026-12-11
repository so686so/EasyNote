// SPEC-025: the settings window. Categories on the left, their items on the right (mock B).
// A change shows in the text at once; 확인 saves it, 취소 (and every other way out) puts the
// values back as they were when the window opened (3.1). Loaded on the first Esc or `> setting`.
import "./settings.css";
import { clampFontSize, DEFAULT_FONT_SIZE } from "../editor/fontSize";
import type { SuggestLanguages } from "../editor/suggestLanguages";
import {
  type CustomItem,
  type CustomSyntaxSettings,
  DEFAULT_RULE,
  GROUP_SYMBOLS,
  GROUPS,
  type GroupId,
  itemColor,
  itemInner,
  itemLine,
  itemOn,
  type ItemSetting,
  ITEMS,
  minRuleOf,
  RULES,
  rulesOf,
  withDefaults,
  withItem,
  withMinRule,
} from "../editor/customSyntax/rules";
import { type ColorEntry, type ColorGroup, colorOf, COLORS, normalizeColor, withColor } from "./colors";
import { type SamplePage, sampleLines } from "./colorSamples";
import {
  classifyFont,
  checkedText,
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
  /** SPEC-063 3.5: what is known about updates right now; null where there are none (no app). */
  update?(): UpdateStatus | null;
}

export interface UpdateStatus {
  current: string;
  /** The newest version known: null before the first look, `current` when the build is the newest. */
  latest: string | null;
  /** When latest.json was read last (ms), null for never. */
  checkedAt: number | null;
  /** Looks now; false when it could not be read. */
  check(): Promise<boolean>;
  /** Starts the update; the window is already closed when it is called. */
  run(): void;
}


export interface SettingsPanel {
  open(): void;
  /** Closing from outside (another window's key) is a cancel. */
  close(refocus?: boolean): void;
  isOpen(): boolean;
}

type Category = "view" | "input" | "tab" | "update" | "colors" | "code" | "markdown" | "custom";
/**
 * SPEC-037 3.4 1: the list has one 색상. Its page shows a box for each of the three colour
 * categories (`sub`), and a box opens that category. `about` is the line in the box.
 */
const CATEGORIES: { id: Category; name: string; sub?: boolean; about?: string }[] = [
  { id: "view", name: "보기" },
  { id: "input", name: "입력" },
  { id: "tab", name: "탭" },
  { id: "colors", name: "색상" },
  { id: "code", name: "공용 코드 문법", sub: true, about: "코드 블록 내부 색상" },
  { id: "markdown", name: "Markdown Syntax", sub: true, about: "제목, 굵게, 링크, 인용, 목록" },
  { id: "custom", name: "Custom Syntax", sub: true, about: "직접 정하는 규칙과 색" },
];
const isSub = (id: Category) => CATEGORIES.some((c) => c.id === id && c.sub);
/** The line of the list that is lit for a category: 색상 for its three pages. */
const navOf = (id: Category): Category => (isSub(id) ? "colors" : id);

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
    // A group line or 기본값 elsewhere changed the value (SPEC-037).
    node.addEventListener("st-repaint", paint);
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

  // SPEC-063 3.5: the versions in a box (the refresh button inside the newest one, the time
  // of the last look as a caption at its bottom right), and the update itself.
  // SPEC-061 3.5: the one place where the app uses the network by itself can be switched off.
  const updatePane = (pane: HTMLElement, run: (status: UpdateStatus) => void) => {
    const first = settings.update?.() ?? null;
    if (first) {
      const box = el("div", "st-update-box");
      const now = el("div", "st-update-cell");
      const nowText = el("div", "st-update-text");
      nowText.append(el("div", "st-update-key", "현재 버전"), el("div", "st-update-value", first.current));
      now.append(nowText);
      const latest = el("div", "st-update-cell");
      const value = el("div", "st-update-value");
      const refresh = button("st-update-refresh", "", () => void look());
      refresh.title = "지금 다시 확인";
      refresh.setAttribute("aria-label", "지금 다시 확인");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 16 16");
      svg.setAttribute("aria-hidden", "true");
      for (const d of ["M13.5 8a5.5 5.5 0 1 1-1.6-3.9", "M13.5 2.5v3h-3"]) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", d);
        svg.append(path);
      }
      refresh.append(svg);
      const text = el("div", "st-update-text");
      text.append(el("div", "st-update-key", "최신 버전"), value);
      latest.append(text, refresh);
      const caption = el("div", "st-update-caption");
      const cells = el("div", "st-update-cells");
      cells.append(now, latest);
      box.append(cells, caption);
      const go = button("st-update-go", "지금 업데이트하기", () => {
        const status = settings.update?.();
        if (status && status.latest && status.latest !== status.current) run(status);
      });
      let failed = false;
      let looking = false;
      const paint = () => {
        const status = settings.update?.() ?? first;
        const differs = !!status.latest && status.latest !== status.current;
        value.textContent = status.latest === null ? "확인 전" : differs ? status.latest : "최신 버전입니다";
        value.classList.toggle("st-update-new", differs);
        value.classList.toggle("st-update-same", !differs);
        caption.textContent = looking
          ? "확인하는 중…"
          : failed
            ? "확인하지 못했습니다"
            : status.checkedAt
              ? `마지막 확인 ${checkedText(status.checkedAt)}`
              : "확인한 적 없음";
        caption.classList.toggle("st-update-failed", failed && !looking);
        refresh.classList.toggle("st-update-spin", looking);
        go.disabled = !differs;
      };
      const look = async () => {
        if (looking) return;
        looking = true;
        failed = false;
        paint();
        failed = !(await first.check());
        looking = false;
        // The window may be closed, or on another category, by now.
        if (box.isConnected) paint();
      };
      paint();
      pane.append(box, go);
    }
    pane.append(
      row(
        "시작할 때 새 버전 확인",
        "하루에 한 번까지. 끄면 직접 확인할 때만",
        toggle("시작할 때 새 버전 확인", () => draft!.updateCheck, (on) => change({ updateCheck: on }, false)),
      ),
    );
  };

  // SPEC-050: a colour button and a #rrggbb field for one colour. A typed colour counts once all
  // six digits are right; a wrong one gets an orange edge and goes back to the last good one
  // when the field is left (3.3).
  const colorInputs = (name: string, get: () => string, set: (value: string) => void) => {
    const swatch = el("input", "st-swatch");
    swatch.type = "color";
    swatch.setAttribute("aria-label", `${name} 색 고르기`);
    const field = el("input", "st-hex");
    field.type = "text";
    field.maxLength = 7;
    field.spellcheck = false;
    field.setAttribute("aria-label", `${name} 색 (#RRGGBB)`);
    const paint = () => {
      const value = get();
      swatch.value = value;
      field.value = value;
      field.classList.remove("st-bad");
    };
    swatch.addEventListener("input", () => set(swatch.value.toLowerCase()));
    field.addEventListener("input", () => {
      const value = normalizeColor(field.value);
      if (value) set(value);
      else field.classList.add("st-bad");
    });
    field.addEventListener("blur", paint);
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.ctrlKey) paint();
    });
    return { nodes: [swatch, field], paint };
  };

  // SPEC-050: one line per colour: name, colour button, #rrggbb field, sample, 기본값.
  const colorRow = (entry: ColorEntry) => {
    const line = el("div", "st-row st-color");
    const sampleText = el("span", "st-color-sample", entry.sample);
    const reset = button("st-reset", "기본값", () => set(entry.fallback));
    const set = (value: string) => {
      change({ colors: withColor(draft!.colors, entry.key, value) });
      paint();
    };
    const inputs = colorInputs(entry.name, () => colorOf(draft!.colors, entry.key), set);
    // Shows the colour in use, as the swatch, the field, the sample and a dim 기본값 at the default.
    const paint = () => {
      const value = colorOf(draft!.colors, entry.key);
      inputs.paint();
      sampleText.style.color = value;
      reset.classList.toggle("st-dim", value === entry.fallback);
    };
    paint();
    line.append(el("div", "st-name st-color-name", entry.name), ...inputs.nodes, sampleText, reset);
    return { line, paint };
  };

  /** SPEC-037 3.4 2: 공용 코드 문법 and Markdown Syntax are short lists, shown without areas. */
  const colorsPane = (pane: HTMLElement, group: ColorGroup) => {
    const entries = COLORS.filter((color) => color.group === group);
    const rows = entries.map(colorRow);
    const resetAll = button("st-reset", "모두 기본값", () => {
      let colors = draft!.colors;
      for (const { key, fallback } of entries) colors = withColor(colors, key, fallback);
      change({ colors });
      for (const row of rows) row.paint();
    });
    const head = el("div", "st-flat-head");
    head.append(resetAll);
    const list = el("div", "st-flat");
    list.append(...rows.map((row) => row.line));
    pane.append(head, list);
  };

  /**
   * An area that opens and closes: a head button, anything beside it, and its lines. Not
   * <details>: a button inside <summary> does not get Enter (Enter toggles the area).
   */
  const area = (name: string, beside: HTMLElement[], lines: HTMLElement[]) => {
    const box = el("div", "st-group");
    const head = el("div", "st-group-head");
    const body = el("div", "st-group-body");
    const inner = el("div", "st-group-inner");
    const opener = button("st-group-toggle", name, () => {
      const opened = !box.classList.contains("st-open");
      box.classList.toggle("st-open", opened);
      opener.setAttribute("aria-expanded", String(opened));
    });
    opener.setAttribute("aria-expanded", "false");
    head.append(opener, ...beside);
    inner.append(...lines);
    body.append(inner);
    box.append(head, body);
    return box;
  };

  // SPEC-037 3.4: the Custom Syntax rules. Each line: on, sample, colour(s), whole line, 기본값.
  const custom = () => draft!.customSyntax;
  const setCustom = (next: CustomSyntaxSettings) => change({ customSyntax: next });

  /** The example of an item in its colours: symbol, then the rest in the line colour if that is on. */
  const paintSample = (sampleNode: HTMLElement, item: CustomItem) => {
    const s = custom();
    const color = item.color ? itemColor(s, item.id) : item.sample;
    sampleNode.replaceChildren();
    const part = (text: string, value: string | null) => {
      const node = el("span", "", text);
      if (value) node.style.color = value;
      sampleNode.append(node);
    };
    if (item.inner) {
      const [open, close] = item.name.split(" ");
      part(open, color);
      part(item.sample.slice(open.length, item.sample.length - close.length), itemInner(s, item.id));
      part(close, color);
    } else if (item.line !== undefined) {
      const symbol = item.name;
      part(symbol, color);
      part(item.sample.slice(symbol.length), itemLine(s, item.id) ? color : null);
    } else {
      part(item.sample, color);
    }
    sampleNode.classList.toggle("st-off", !itemOn(s, item.id));
  };

  const customRow = (item: CustomItem) => {
    const line = el("div", "st-row st-color st-custom");
    const on = toggle(`${item.name} 켜기`, () => itemOn(custom(), item.id), (value) => {
      setCustom(withItem(custom(), item.id, { on: value }));
      paint();
    });
    const sampleNode = el("span", "st-color-sample");
    const inputs: { nodes: HTMLElement[]; paint: () => void }[] = [];
    if (item.color) {
      inputs.push(colorInputs(item.inner ? `${item.name} 기호` : item.name, () => itemColor(custom(), item.id), (value) => {
        setCustom(withItem(custom(), item.id, { color: value }));
        paint();
      }));
    }
    if (item.inner) {
      inputs.push(colorInputs(`${item.name} 안쪽`, () => itemInner(custom(), item.id), (value) => {
        setCustom(withItem(custom(), item.id, { inner: value }));
        paint();
      }));
    }
    const lineSwitch = item.line === undefined ? [] : [
      el("span", "st-line-label", "줄 전체"),
      toggle(`${item.name} 줄 전체`, () => itemLine(custom(), item.id), (value) => {
        setCustom(withItem(custom(), item.id, { line: value }));
        paint();
      }),
    ];
    const reset = button("st-reset", "기본값", () => {
      setCustom(withDefaults(custom(), [item.id]));
      repaintAll();
    });
    const paint = () => {
      for (const input of inputs) input.paint();
      paintSample(sampleNode, item);
      reset.classList.toggle("st-dim", !custom().items?.[item.id]);
    };
    line.append(on, el("div", "st-name st-color-name", item.name), ...inputs.flatMap((input) => input.nodes), sampleNode, ...lineSwitch, reset);
    rowPainters.push(() => {
      on.dispatchEvent(new Event("st-repaint"));
      paint();
    });
    paint();
    return line;
  };

  /** 3.3: a group line sets every symbol of the group; it shows the first symbol's values. */
  const groupRow = (group: GroupId, name: string) => {
    const items = ITEMS.filter((item) => item.group === group);
    const first = items[0];
    const all = (patch: ItemSetting) => {
      let next = custom();
      for (const item of items) next = withItem(next, item.id, patch);
      setCustom(next);
      repaintAll();
    };
    const line = el("div", "st-row st-color st-custom st-bulk");
    const on = toggle(`${name} 모두 켜기`, () => itemOn(custom(), first.id), (value) => all({ on: value }));
    const inputs = colorInputs(`${name} 모두`, () => itemColor(custom(), first.id), (value) => all({ color: value }));
    const lineSwitch = toggle(`${name} 모두 줄 전체`, () => itemLine(custom(), first.id), (value) => all({ line: value }));
    const reset = button("st-reset", "기본값", () => {
      setCustom(withDefaults(custom(), items.map((item) => item.id)));
      repaintAll();
    });
    const sampleNode = el("span", "st-color-sample", GROUP_SYMBOLS[group].join(" "));
    rowPainters.push(() => {
      on.dispatchEvent(new Event("st-repaint"));
      lineSwitch.dispatchEvent(new Event("st-repaint"));
      inputs.paint();
      sampleNode.style.color = itemColor(custom(), first.id);
      reset.classList.toggle("st-dim", items.every((item) => !custom().items?.[item.id]));
    });
    line.append(on, el("div", "st-name st-color-name", name), ...inputs.nodes, sampleNode, el("span", "st-line-label", "줄 전체"), lineSwitch, reset);
    return line;
  };

  let rowPainters: (() => void)[] = [];
  const repaintAll = () => {
    for (const repaint of rowPainters) repaint();
  };

  const customPane = (pane: HTMLElement) => {
    rowPainters = [];
    for (const rule of RULES) {
      const beside: HTMLElement[] = [];
      const lines: HTMLElement[] = [];
      const ruleItems = ITEMS.filter((item) => item.rule === rule.id);
      if (rule.id === "sep") {
        // 3.2: the shortest run of one symbol that counts as a separator.
        const size = el("span", "st-size");
        const paintSize = () => (size.textContent = `${minRuleOf(custom())}자`);
        const step = (by: number) => () => {
          setCustom(withMinRule(custom(), minRuleOf(custom()) + by));
          paintSize();
        };
        const stepper = el("span", "st-step");
        const shorter = button("", "−", step(-1));
        shorter.setAttribute("aria-label", "가름선 최소 길이 줄이기");
        const longer = button("", "+", step(1));
        longer.setAttribute("aria-label", "가름선 최소 길이 늘리기");
        stepper.append(shorter, size, longer);
        rowPainters.push(paintSize);
        paintSize();
        beside.push(el("span", "st-line-label", "최소 길이"), stepper);
      }
      if (rule.id === "p2") {
        for (const group of GROUPS) {
          lines.push(groupRow(group.id, group.name));
          lines.push(...ruleItems.filter((item) => item.group === group.id).map(customRow));
        }
      } else {
        lines.push(...ruleItems.map(customRow));
      }
      beside.push(button("st-reset", "모두 기본값", () => {
        let next = withDefaults(custom(), ruleItems.map((item) => item.id));
        if (rule.id === "sep") next = withMinRule(next, DEFAULT_RULE);
        setCustom(next);
        repaintAll();
      }));
      pane.append(area(rule.name, beside, lines));
    }
    repaintAll();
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
    const navButtons = CATEGORIES.filter((c) => !c.sub).map(({ id, name }) => {
      const node = button("st-cat", name, () => choose(id));
      node.dataset.category = id;
      return node;
    });
    const helpButton = button("st-cat st-help", "도움말 열기", () => {
      close(false);
      settings.openHelp();
    });
    // SPEC-063 3.5: 업데이트 comes last, under 도움말 열기.
    const updateNav = button("st-cat", "업데이트", () => choose("update"));
    updateNav.dataset.category = "update";
    nav.append(...navButtons, helpButton, updateNav);
    const navStops = [...navButtons, helpButton, updateNav];
    navButtons.push(updateNav);

    function choose(id: Category, focus = false) {
      const from = category;
      category = id;
      const lit = navOf(id);
      for (const node of navButtons) {
        const on = node.dataset.category === lit;
        node.classList.toggle("st-on", on);
        node.setAttribute("aria-current", String(on));
      }
      const title = el("div", "st-pane-title", id === "update" ? "업데이트" : isSub(id) ? "" : CATEGORIES.find((c) => c.id === id)!.name);
      if (isSub(id)) {
        // SPEC-037 3.4 1: 색상 › the page. 색상 goes back to the boxes.
        const back = button("st-crumb", "색상", () => choose("colors", true));
        back.title = "색상으로 돌아가기 (Backspace)";
        title.append(back, el("span", "st-crumb-sep", "›"), el("span", "", CATEGORIES.find((c) => c.id === id)!.name));
      }
      pane.replaceChildren(title);
      // The page of 색상 is filled by its boxes.
      pane.classList.toggle("st-pane-fill", id === "colors");
      fontSelect = fontWarn = sample = fontNote = undefined;
      if (id === "colors") {
        const boxes = el("div", "st-boxes");
        for (const sub of CATEGORIES.filter((c) => c.sub)) {
          const box = button("st-box", "", () => choose(sub.id, true));
          box.dataset.page = sub.id;
          // SPEC-066 3.2: above, a piece of that syntax in the colours now chosen; below, the name.
          const sample = el("span", "st-box-sample");
          sample.setAttribute("aria-hidden", "true");
          const text = el("span", "st-box-text");
          sample.append(text);
          for (const line of sampleLines(sub.id as SamplePage, rulesOf(draft!.customSyntax))) {
            const row = el("span", "st-box-line");
            for (const part of line) {
              const piece = el("span", "", part.text);
              if (part.color) piece.style.color = part.color;
              if (part.bold) piece.style.fontWeight = "bold";
              if (part.italic) piece.style.fontStyle = "italic";
              if (part.strike) piece.style.textDecoration = "line-through";
              row.append(piece);
            }
            text.append(row);
          }
          const label = el("span", "st-box-label");
          label.append(el("span", "st-box-name", sub.name), el("span", "st-box-about", sub.about));
          box.append(sample, label);
          boxes.append(box);
        }
        pane.append(boxes);
      } else if (id === "view") viewPane(pane);
      else if (id === "input") inputPane(pane);
      else if (id === "tab") tabPane(pane);
      else if (id === "update") {
        // 지금 업데이트하기: what was changed here is put back, as with 도움말 열기 (미결 질문 4).
        updatePane(pane, (status) => {
          close(false);
          status.run();
        });
      }
      else if (id === "custom") customPane(pane);
      else colorsPane(pane, id);
      // Only the chosen category is a Tab stop in the list; ↑/↓ move within it (3.3).
      for (const node of navStops) node.tabIndex = node.dataset.category === lit ? 0 : -1;
      if (!focus) return;
      // Into a page of 색상: the way back gets the keyboard. Back on the boxes: the box left.
      if (isSub(id)) pane.querySelector<HTMLElement>(".st-crumb")?.focus();
      else if (id === "colors" && from && isSub(from)) pane.querySelector<HTMLElement>(`.st-box[data-page="${from}"]`)?.focus();
      else navButtons.find((node) => node.dataset.category === lit)?.focus();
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
      } else if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && (document.activeElement as HTMLElement | null)?.classList.contains("st-box")) {
        // SPEC-037 3.4 1: left and right between the boxes of 색상.
        event.preventDefault();
        const boxes = [...pane.querySelectorAll<HTMLElement>(".st-box")];
        const at = boxes.indexOf(document.activeElement as HTMLElement);
        boxes[(at + (event.key === "ArrowLeft" ? -1 : 1) + boxes.length) % boxes.length].focus();
      } else if (event.key === "Backspace" && isSub(category) && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement)) {
        // Back to the boxes, except where Backspace deletes what is typed.
        event.preventDefault();
        choose("colors", true);
      } else if (event.key === "Tab") {
        // The focus stays inside: the category, then the items, then back (3.3).
        const stops = [
          nav.contains(document.activeElement) ? (document.activeElement as HTMLElement) : navButtons.find((n) => n.tabIndex === 0)!,
          // Items inside a closed area are not shown and are skipped (SPEC-050).
          ...[...pane.querySelectorAll<HTMLElement>("button:not(:disabled), select, input")].filter((node) => !node.closest(".st-group:not(.st-open) .st-group-body")),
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
