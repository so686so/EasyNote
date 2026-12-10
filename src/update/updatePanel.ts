// SPEC-061 3.2, 3.4: the update box in the middle of the window: the new version and its
// notes, then the progress of the download, or what went wrong. Loaded when it is first
// opened. It looks like the 정보 window and uses its styles (SPEC-063 3.3: a darker box for
// the version, one for the notes, two wide buttons).
import "../about/about.css";
import "./update.css";
import { parseChangelog } from "../about/changelog";
import { lineNode } from "../about/releaseView";
import type { FoundUpdate } from "./updateState";

export interface UpdateBoxHandlers {
  /** "지금 업데이트": the box is closed first; the caller opens the progress when it starts. */
  update(): void;
  /** "이 버전 알람 건너뛰기". */
  skip(): void;
}

export interface UpdatePanel {
  /** The offer: versions, notes and the two buttons. */
  showOffer(found: FoundUpdate, current: string, handlers: UpdateBoxHandlers): void;
  /** The download: a bar and 취소. `cancel` runs on 취소, Esc and the close button. */
  showProgress(version: string, cancel: () => void): void;
  setProgress(received: number, total: number | null): void;
  /** The last step, which cannot be cancelled: the installer is about to start. */
  showInstalling(version: string): void;
  showFailure(reason: string, retry: () => void): void;
  close(): void;
  isOpen(): boolean;
}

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

export function createUpdatePanel(host: HTMLElement, focusBack: () => void): UpdatePanel {
  let backdrop: HTMLElement | undefined;
  /** What Esc, the close button and a press outside do; null while nothing may close the box. */
  let dismiss: (() => void) | null = null;
  let bar: HTMLElement | undefined;
  let amount: HTMLElement | undefined;

  const close = (refocus = true) => {
    if (!backdrop) return;
    backdrop.remove();
    backdrop = undefined;
    bar = amount = undefined;
    document.removeEventListener("mousedown", onOutside, true);
    if (refocus) focusBack();
  };

  function onOutside(event: MouseEvent) {
    const target = event.target as Node;
    if (!backdrop || backdrop.firstElementChild?.contains(target)) return;
    if (backdrop.contains(target)) event.preventDefault();
    // 3.4 4: while it downloads, only 취소 and Esc give it up; a slip of the mouse does not.
    if (!bar) dismiss?.();
    else event.stopPropagation();
  }

  /** The darker box at the top: what the box is about, a line under it, a tag at the right. */
  const lead = (title: string, under = "", tag = "") => {
    const box = el("div", "about-box update-lead");
    const text = el("div", "update-lead-text");
    text.append(el("div", "update-lead-title", title));
    if (under) text.append(el("div", "update-lead-under", under));
    box.append(text);
    if (tag) box.append(el("span", "update-tag", tag));
    return box;
  };

  /** Builds the box anew; `fill` adds the body and returns what takes the focus. */
  const open = (onDismiss: (() => void) | null, fill: (panel: HTMLElement) => HTMLElement) => {
    const title = "업데이트";
    close(false);
    dismiss = onDismiss;
    const root = el("div", "about-backdrop");
    const panel = el("div", "about-panel about-update");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", "업데이트");
    const head = el("div", "about-head");
    head.append(el("div", "about-title", title));
    if (onDismiss) {
      const closeButton = button("about-close", "×", () => dismiss?.());
      closeButton.setAttribute("aria-label", "닫기 (Esc)");
      head.append(closeButton);
    }
    panel.append(head);
    const first = fill(panel);
    root.append(panel);
    root.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        dismiss?.();
      } else if (event.key === "Tab") {
        const stops = [...panel.querySelectorAll<HTMLElement>("button, [tabindex]")];
        const at = stops.indexOf(document.activeElement as HTMLElement);
        event.preventDefault();
        stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
      }
    });
    host.append(root);
    backdrop = root;
    document.addEventListener("mousedown", onOutside, true);
    requestAnimationFrame(() => root.classList.add("about-open"));
    first.focus();
  };

  return {
    showOffer(found, current, handlers) {
      open(() => close(), (panel) => {
        const list = el("div", "about-box about-log update-notes");
        list.tabIndex = 0;
        // The notes are the section of CHANGELOG.md of that version (SPEC-060 3.3).
        for (const release of parseChangelog(found.notes)) list.append(...release.lines.map(lineNode));
        if (!list.childElementCount) list.append(el("div", "about-line about-line-text", "바뀐 내용이 적혀 있지 않습니다"));
        const now = button("about-big about-main", "지금 업데이트", () => {
          close(false);
          handlers.update();
        });
        const skip = button("about-big", "이 버전 알람 건너뛰기", () => {
          close();
          handlers.skip();
        });
        const foot = el("div", "about-pair");
        foot.append(skip, now);
        panel.append(lead(`새 버전 ${found.version}`, `지금 ${current} → ${found.version}`, "지금 설치 가능"), list, foot);
        return now;
      });
    },

    showProgress(version, cancel) {
      open(cancel, (panel) => {
        const track = el("div", "update-track");
        bar = el("div", "update-bar");
        track.append(bar);
        amount = el("div", "update-amount", "받는 중");
        const box = el("div", "about-box update-progress");
        box.append(track, amount);
        const stop = button("about-big", "취소", cancel);
        const foot = el("div", "about-pair about-single");
        foot.append(stop);
        panel.append(lead(`${version} 받는 중`), box, foot);
        return stop;
      });
    },

    setProgress(received, total) {
      if (!bar || !amount) return;
      const percent = total ? Math.min(100, Math.floor((received / total) * 100)) : null;
      bar.style.width = percent === null ? "100%" : `${percent}%`;
      bar.classList.toggle("update-unknown", percent === null);
      amount.textContent = percent === null ? `받는 중 ${(received / 1048576).toFixed(1)} MB` : `받는 중 ${percent}%`;
    },

    showInstalling(version) {
      open(null, (panel) => {
        const note = lead(`${version} 설치`, "설치한 뒤 다시 시작합니다");
        note.tabIndex = -1;
        panel.append(note);
        return note;
      });
    },

    showFailure(reason, retry) {
      open(() => close(), (panel) => {
        const again = button("about-big about-main", "다시 시도", () => {
          close(false);
          retry();
        });
        const foot = el("div", "about-pair");
        foot.append(button("about-big", "닫기", () => close()), again);
        const box = el("div", "about-box update-reason", reason);
        panel.append(lead("업데이트하지 못했습니다"), box, foot);
        return again;
      });
    },

    close: () => close(),
    isOpen: () => !!backdrop,
  };
}
