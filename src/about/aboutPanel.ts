// SPEC-041: the "정보" and "변경 기록" windows, in the middle of the app window. Loaded on
// the first `> about` or `> show patch log`; the text of CHANGELOG.md comes with this chunk.
import "./about.css";
import changelog from "../../CHANGELOG.md?raw";
import iconUrl from "../../src-tauri/icons/icon.png";
import type { Toaster } from "../toast/toast";
import { parseChangelog } from "./changelog";

export type AboutKind = "about" | "log";

/** What the Rust side tells about the build and the place of the notes. */
export interface AppInfo {
  version: string;
  notesDir: string;
}

export interface AboutPanel {
  show(kind: AboutKind): void;
  close(): void;
  isOpen(): boolean;
}

export const REPOSITORY = "github.com/so686so/LucidNote";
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
): AboutPanel {
  let backdrop: HTMLElement | undefined;
  let known: AppInfo | undefined;
  /** Counts the windows asked for: an answer that comes late does not open an old one. */
  let asked = 0;

  const close = (refocus = true) => {
    asked++;
    if (!backdrop) return;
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
    foot.append(toLog);
    panel.append(
      head("LucidNote", true),
      el("div", "about-version", `버전 ${app.version}`),
      el("div", "about-intro", INTRO),
      field("저장소", REPOSITORY, `https://${REPOSITORY}`, "주소를 복사했습니다"),
      field("노트 폴더", app.notesDir, app.notesDir, "경로를 복사했습니다"),
      foot,
    );
    return toLog;
  };

  const logBody = (app: AppInfo, panel: HTMLElement) => {
    const list = el("div", "about-log");
    // Takes the focus, so that the arrow and page keys scroll it.
    list.tabIndex = 0;
    for (const release of parseChangelog(changelog)) {
      if (release.version) {
        const title = el("div", "about-release", [release.version, release.date].filter(Boolean).join(" · "));
        if (release.version === app.version) title.append(el("span", "about-current", "지금 버전"));
        list.append(title);
      }
      for (const line of release.lines) list.append(el("div", `about-line about-line-${line.kind}`, line.text));
    }
    panel.append(head("변경 기록"), list);
    return list;
  };

  const open = (kind: AboutKind, app: AppInfo) => {
    close(false);
    const root = el("div", "about-backdrop");
    const panel = el("div", `about-panel about-${kind}`);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", kind === "about" ? "정보" : "변경 기록");
    const first = kind === "about" ? aboutBody(app, panel) : logBody(app, panel);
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

  function show(kind: AboutKind) {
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
        toaster.show("정보를 읽지 못했습니다", { warn: true, key: "about" });
      },
    );
  }

  return { show, close: () => close(), isOpen: () => !!backdrop };
}
