// SPEC-041: the "정보" and "패치 노트" windows, in the middle of the app window. Loaded on
// the first F4, `> about` or `> show patch log`; the text of CHANGELOG.md comes with this chunk.
// SPEC-062: the same chunk shows what is new, once, at the first start after an update.
// SPEC-063: icon buttons that copy and open, inner boxes, releases that fold.
import "./about.css";
import changelog from "../../CHANGELOG.md?raw";
import iconUrl from "../../src-tauri/icons/icon.png";
import type { Toaster } from "../toast/toast";
import { toVersion } from "../update/updateState";
import { parseChangelog, type Release, releasesSince, shownReleases } from "./changelog";
import { foldingRelease, linesOf, releaseBox } from "./releaseView";

export type AboutKind = "about" | "log";
type WindowKind = AboutKind | "news";

/** What the Rust side tells about the build and the place of the notes. */
export interface AppInfo {
  version: string;
  notesDir: string;
}

export interface AboutPanel {
  show(kind: AboutKind): void;
  /**
   * SPEC-062: what changed after the version `after` (null: in this version alone). `seen` is
   * called once, when the popup closes or there is nothing to show.
   */
  showNews(after: string | null, seen: () => void): void;
  close(): void;
  isOpen(): boolean;
}

/** What the buttons of the 정보 window start; main.ts gives them (no Tauri here). */
export interface AboutActions {
  /** SPEC-061 3.1: "최신 버전인지 확인". */
  checkUpdate?: () => void;
  /** SPEC-063 3.1: the repository in the browser, the folder of the notes in File Explorer. */
  openAddress?: (url: string) => Promise<unknown>;
  openFolder?: (path: string) => Promise<unknown>;
}

export const REPOSITORY = "github.com/so686so/EasyNote";
const INTRO = "가볍고 빠른 마크다운 메모장";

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

// SPEC-063 3.1: 16 px line icons (the paths of docs/mock/update-ui-mock.html).
const ICONS = {
  copy: ["M6.2 2.5h5.6a1.2 1.2 0 0 1 1.2 1.2v7.6a1.2 1.2 0 0 1-1.2 1.2H6.2A1.2 1.2 0 0 1 5 11.3V3.7a1.2 1.2 0 0 1 1.2-1.2z", "M3 5.5v7a1.2 1.2 0 0 0 1.2 1.2H10"],
  web: ["M9 3h4v4", "M13 3 7.5 8.5", "M11.5 9.5v2.3A1.2 1.2 0 0 1 10.3 13H4.2A1.2 1.2 0 0 1 3 11.8V5.7a1.2 1.2 0 0 1 1.2-1.2h2.3"],
  folder: ["M2 5v-.8A1.2 1.2 0 0 1 3.2 3h2.9l1.4 1.5h5.3A1.2 1.2 0 0 1 14 5.7V6", "M2.6 13h9.6a1 1 0 0 0 1-.8l.9-4.5a1 1 0 0 0-1-1.2H3.5a1 1 0 0 0-1 .8L1.6 11.8a1 1 0 0 0 1 1.2z"],
} as const;

function iconButton(icon: keyof typeof ICONS, label: string, run: () => void): HTMLButtonElement {
  const node = button("about-icon-button", "", run);
  node.title = label;
  node.setAttribute("aria-label", label);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  for (const d of ICONS[icon]) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  node.append(svg);
  return node;
}

/**
 * `info` is asked once, on the first window. `focusBack` gives the focus back to the text
 * when a window closes.
 */
export function createAboutPanel(
  host: HTMLElement,
  toaster: Toaster,
  info: () => Promise<AppInfo>,
  focusBack: () => void,
  actions: AboutActions = {},
): AboutPanel {
  let backdrop: HTMLElement | undefined;
  let known: AppInfo | undefined;
  /** Counts the windows asked for: an answer that comes late does not open an old one. */
  let asked = 0;
  /** SPEC-062: the popup that is up was not counted as seen yet. */
  let news: { after: string | null; seen: () => void } | undefined;
  const newsSeen = () => {
    const seen = news?.seen;
    news = undefined;
    seen?.();
  };

  /** SPEC-063 3.1: the patch notes were opened from the 정보 window and go back to it. */
  let fromAbout = false;

  const close = (refocus = true) => {
    asked++;
    fromAbout = false;
    if (!backdrop) return;
    if (backdrop.firstElementChild?.classList.contains("about-news")) newsSeen();
    backdrop.remove();
    backdrop = undefined;
    document.removeEventListener("mousedown", onOutside, true);
    if (refocus) focusBack();
  };

  // A press anywhere outside the window closes it, the tab bar and the status bar included.
  function onOutside(event: MouseEvent) {
    const target = event.target as Node;
    if (!backdrop || backdrop.firstElementChild?.contains(target)) return;
    // A press on the dimmed part would take the focus from the text right after it got it.
    if (backdrop.contains(target)) event.preventDefault();
    dismiss();
  }

  /** Esc, the close button, a press outside: the patch notes of the 정보 window go back to it. */
  function dismiss() {
    if (fromAbout && backdrop?.firstElementChild?.classList.contains("about-log")) show("about");
    else close();
  }

  const opened = (what: string, start: Promise<unknown> | undefined) => {
    start?.catch((error) => {
      console.error(`${what} failed`, error);
      toaster.show("열지 못했습니다", { warn: true, key: "about" });
    });
  };

  const copy = (text: string, done: string) => {
    navigator.clipboard.writeText(text).then(
      () => toaster.show(done, { key: "about" }),
      () => toaster.show("복사하지 못했습니다", { warn: true, key: "about" }),
    );
  };

  const head = (title: string, icon = false, beside = "") => {
    const row = el("div", "about-head");
    if (icon) {
      const image = el("img", "about-icon");
      image.src = iconUrl;
      image.alt = "";
      row.append(image);
    }
    const closeButton = button("about-close", "×", dismiss);
    closeButton.setAttribute("aria-label", "닫기 (Esc)");
    const name = el("div", "about-title", title);
    // SPEC-063: the version stands beside the name, as a number alone.
    if (beside) name.append(el("span", "about-title-version", beside));
    row.append(name, closeButton);
    return row;
  };

  const aboutBody = (app: AppInfo, panel: HTMLElement) => {
    const field = (label: string, value: string, buttons: HTMLElement[]) => {
      const row = el("div", "about-field");
      const text = el("span", "about-value", value);
      text.title = value;
      row.append(el("span", "about-label", label), text, ...buttons);
      return row;
    };
    const address = `https://${REPOSITORY}`;
    const fields = el("div", "about-box about-fields");
    fields.append(
      field("저장소", REPOSITORY, [
        iconButton("copy", "복사", () => copy(address, "주소를 복사했습니다")),
        ...(actions.openAddress ? [iconButton("web", "웹으로 열기", () => opened("open_address", actions.openAddress?.(address)))] : []),
      ]),
      field("노트 폴더", app.notesDir, [
        iconButton("copy", "복사", () => copy(app.notesDir, "경로를 복사했습니다")),
        ...(actions.openFolder ? [iconButton("folder", "폴더 열기", () => opened("reveal_path", actions.openFolder?.(app.notesDir)))] : []),
      ]),
    );
    const toLog = button("about-big about-main", "패치 노트 보기", () => {
      show("log");
      fromAbout = true;
    });
    const foot = el("div", "about-pair");
    const { checkUpdate } = actions;
    if (checkUpdate) {
      foot.append(
        button("about-big", "최신 버전인지 확인", () => {
          close();
          checkUpdate();
        }),
      );
    } else {
      foot.classList.add("about-single");
    }
    foot.append(toLog);
    panel.append(head("EasyNote", true, app.version), el("div", "about-intro", INTRO), fields, foot);
    return toLog;
  };

  /** The list that scrolls; it takes the focus, so that the arrow and page keys scroll it. */
  const scrollList = (...children: HTMLElement[]) => {
    const list = el("div", "about-log");
    list.tabIndex = 0;
    list.append(...children);
    return list;
  };

  // SPEC-063 3.4: a box for each version; the newest one is open, the others are folded.
  const logBody = (app: AppInfo, panel: HTMLElement) => {
    let first = true;
    const boxes = shownReleases(parseChangelog(changelog)).map((release) => {
      if (!release.version) {
        const box = el("div", "about-box");
        box.append(...linesOf(release));
        return box;
      }
      const box = foldingRelease(release, app.version, first);
      first = false;
      return box;
    });
    const list = scrollList(...boxes);
    panel.append(head("패치 노트"), list);
    return list;
  };

  // SPEC-062 3.2: one version shows its lines alone, several show their titles as well.
  const newsBody = (app: AppInfo, panel: HTMLElement, releases: Release[]) => {
    const ok = button("about-big about-main", "확인", () => close());
    const foot = el("div", "about-pair");
    foot.append(button("about-big", "전체 패치 노트", () => show("log")), ok);
    let boxes: HTMLElement[];
    if (releases.length > 1) {
      boxes = releases.map((release) => releaseBox(release, ""));
    } else {
      const box = el("div", "about-box");
      box.append(...linesOf(releases[0]));
      boxes = [box];
    }
    panel.append(head(`${toVersion(app.version)} 업데이트했습니다`), scrollList(...boxes), foot);
    return ok;
  };

  const open = (kind: WindowKind, app: AppInfo) => {
    close(false);
    let releases: Release[] = [];
    if (kind === "news") {
      releases = releasesSince(shownReleases(parseChangelog(changelog)), news?.after ?? null, app.version);
      // SPEC-062 3.3: nothing written about these versions: nothing to show.
      if (!releases.length) return newsSeen();
    }
    const root = el("div", "about-backdrop");
    const panel = el("div", `about-panel about-${kind}`);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", kind === "about" ? "정보" : kind === "log" ? "패치 노트" : "새로워진 점");
    const first =
      kind === "about" ? aboutBody(app, panel) : kind === "log" ? logBody(app, panel) : newsBody(app, panel, releases);
    root.append(panel);

    root.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      } else if (event.key === "Tab") {
        // The focus stays inside the window.
        const stops = [...panel.querySelectorAll<HTMLElement>("button, [tabindex]")];
        const at = stops.indexOf(document.activeElement as HTMLElement);
        event.preventDefault();
        stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
      }
    });

    host.append(root);
    backdrop = root;
    document.addEventListener("mousedown", onOutside, true);
    // Rises into place (CLAUDE.md UI/UX rule); the class is added after the first paint.
    requestAnimationFrame(() => root.classList.add("about-open"));
    first.focus();
  };

  function show(kind: WindowKind) {
    const mine = ++asked;
    if (known) {
      open(kind, known);
      asked = mine;
      return;
    }
    info().then(
      (app) => {
        known = app;
        if (asked !== mine) return;
        open(kind, app);
        asked = mine;
      },
      (error) => {
        console.error("app_info failed", error);
        // The popup after an update gives up quietly; it comes again at the next start.
        if (kind === "news") news = undefined;
        else toaster.show("정보를 읽지 못했습니다", { warn: true, key: "about" });
      },
    );
  }

  return {
    show,
    showNews: (after, seen) => {
      close(false);
      news = { after, seen };
      show("news");
    },
    close: () => close(),
    isOpen: () => !!backdrop,
  };
}
