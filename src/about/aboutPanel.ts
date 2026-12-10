// SPEC-041: the "정보" and "변경 기록" windows, in the middle of the app window. Loaded on
// the first `> about` or `> show patch log`; the text of CHANGELOG.md comes with this chunk.
// SPEC-062: the same chunk shows what is new, once, at the first start after an update.
import "./about.css";
import changelog from "../../CHANGELOG.md?raw";
import iconUrl from "../../src-tauri/icons/icon.png";
import type { Toaster } from "../toast/toast";
import { toVersion } from "../update/updateState";
import { parseChangelog, type Release, releasesSince } from "./changelog";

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

/**
 * `info` is asked once, on the first window. `focusBack` gives the focus back to the text
 * when a window closes.
 */
export function createAboutPanel(
  host: HTMLElement,
  toaster: Toaster,
  info: () => Promise<AppInfo>,
  focusBack: () => void,
  /** SPEC-061 3.1: the "업데이트 확인" button of the 정보 window. */
  checkUpdate?: () => void,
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

  const close = (refocus = true) => {
    asked++;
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
    close();
  }

  const copy = (text: string, done: string) => {
    navigator.clipboard.writeText(text).then(
      () => toaster.show(done, { key: "about" }),
      () => toaster.show("복사하지 못했습니다", { warn: true, key: "about" }),
    );
  };

  const head = (title: string, icon = false) => {
    const row = el("div", "about-head");
    if (icon) {
      const image = el("img", "about-icon");
      image.src = iconUrl;
      image.alt = "";
      row.append(image);
    }
    const closeButton = button("about-close", "×", () => close());
    closeButton.setAttribute("aria-label", "닫기 (Esc)");
    row.append(el("div", "about-title", title), closeButton);
    return row;
  };

  const aboutBody = (app: AppInfo, panel: HTMLElement) => {
    const field = (label: string, value: string, copied: string, done: string) => {
      const row = el("div", "about-field");
      const text = el("span", "about-value", value);
      text.title = value;
      row.append(el("span", "about-label", label), text, button("about-button", "복사", () => copy(copied, done)));
      return row;
    };
    const toLog = button("about-button about-main", "변경 기록 보기", () => show("log"));
    const foot = el("div", "about-foot");
    if (checkUpdate) {
      foot.append(
        button("about-button", "업데이트 확인", () => {
          close();
          checkUpdate();
        }),
      );
    }
    foot.append(toLog);
    panel.append(
      head("EasyNote", true),
      el("div", "about-version", `버전 ${app.version}`),
      el("div", "about-intro", INTRO),
      field("저장소", REPOSITORY, `https://${REPOSITORY}`, "주소를 복사했습니다"),
      field("노트 폴더", app.notesDir, app.notesDir, "경로를 복사했습니다"),
      foot,
    );
    return toLog;
  };

  const releaseList = (releases: Release[], current: string, titles: boolean) => {
    const list = el("div", "about-log");
    // Takes the focus, so that the arrow and page keys scroll it.
    list.tabIndex = 0;
    for (const release of releases) {
      if (release.version && titles) {
        const title = el("div", "about-release", [release.version, release.date].filter(Boolean).join(" · "));
        if (release.version === current) title.append(el("span", "about-current", "지금 버전"));
        list.append(title);
      }
      for (const line of release.lines) list.append(el("div", `about-line about-line-${line.kind}`, line.text));
    }
    return list;
  };

  const logBody = (app: AppInfo, panel: HTMLElement) => {
    const list = releaseList(parseChangelog(changelog), app.version, true);
    panel.append(head("변경 기록"), list);
    return list;
  };

  // SPEC-062 3.2: one version shows its lines alone, several show their titles as well.
  const newsBody = (app: AppInfo, panel: HTMLElement, releases: Release[]) => {
    const ok = button("about-button about-main", "확인", () => close());
    const foot = el("div", "about-foot");
    foot.append(button("about-button", "전체 변경 기록", () => show("log")), ok);
    panel.append(head(`${toVersion(app.version)} 업데이트했습니다`), releaseList(releases, "", releases.length > 1), foot);
    return ok;
  };

  const open = (kind: WindowKind, app: AppInfo) => {
    close(false);
    let releases: Release[] = [];
    if (kind === "news") {
      releases = releasesSince(parseChangelog(changelog), news?.after ?? null, app.version);
      // SPEC-062 3.3: nothing written about these versions: nothing to show.
      if (!releases.length) return newsSeen();
    }
    const root = el("div", "about-backdrop");
    const panel = el("div", `about-panel about-${kind}`);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", kind === "about" ? "정보" : kind === "log" ? "변경 기록" : "새로워진 점");
    const first =
      kind === "about" ? aboutBody(app, panel) : kind === "log" ? logBody(app, panel) : newsBody(app, panel, releases);
    root.append(panel);

    root.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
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
