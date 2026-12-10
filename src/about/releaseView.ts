// SPEC-063 3.3, 3.4: how the lines of CHANGELOG.md look in the patch notes, in the popup
// after an update and in the update box: darker inner boxes, key features in the mode
// colour, and in the patch notes a head for each version that folds its lines.
import { itemCount, type LogLine, type Release, splitStrong } from "./changelog";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** One line; what CHANGELOG.md marks with ** is a key feature. */
export function lineNode(line: LogLine): HTMLElement {
  const node = el("div", `about-line about-line-${line.kind}`);
  for (const part of splitStrong(line.text)) {
    if (part.strong) node.append(el("span", "about-key", part.text));
    else node.append(document.createTextNode(part.text));
  }
  return node;
}

/** The lines of one release, without a head. */
export function linesOf(release: Release): HTMLElement[] {
  return release.lines.map(lineNode);
}

/** "0.3.1 · 2026-12-10", with "지금 버전" for the build at hand. */
function headParts(release: Release, current: string): HTMLElement[] {
  const parts = [el("span", "about-rel-version", release.version)];
  if (release.date) parts.push(el("span", "about-rel-date", release.date));
  if (release.version === current) parts.push(el("span", "about-current", "지금 버전"));
  return parts;
}

/** A release in its own box with a plain head (the popup after an update). */
export function releaseBox(release: Release, current: string): HTMLElement {
  const box = el("div", "about-box about-rel about-rel-open");
  const head = el("div", "about-rel-head");
  head.append(...headParts(release, current));
  const body = el("div", "about-rel-body");
  const inner = el("div", "about-rel-inner");
  inner.append(...linesOf(release));
  body.append(inner);
  box.append(head, body);
  return box;
}

/**
 * A release of the patch notes: the head is a button that folds and unfolds its lines
 * (Enter, Space, a press). Folded lines stay in the document, so they are found by height 0.
 */
export function foldingRelease(release: Release, current: string, open: boolean): HTMLElement {
  const box = el("div", "about-box about-rel");
  const head = el("button", "about-rel-head");
  head.type = "button";
  const count = itemCount(release);
  head.append(el("span", "about-rel-chevron", "▶"), ...headParts(release, current));
  if (count) head.append(el("span", "about-rel-count", `${count}개`));
  const body = el("div", "about-rel-body");
  const inner = el("div", "about-rel-inner");
  inner.append(...linesOf(release));
  body.append(inner);
  const set = (on: boolean) => {
    box.classList.toggle("about-rel-open", on);
    head.setAttribute("aria-expanded", String(on));
  };
  head.addEventListener("click", () => set(!box.classList.contains("about-rel-open")));
  set(open);
  box.append(head, body);
  return box;
}
