// SPEC-001: the page of the preview window. It draws what the main window sends and
// keeps its scroll position in step with the editor.
import "./preview.css";
import { invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { blockWebviewDefaults } from "../shell/blockDefaults";
import {
  CHECK_EVENT,
  DOC_EVENT,
  FLIP_EVENT,
  type DocMessage,
  MAIN_WINDOW,
  QUIET_MS,
  READY_EVENT,
  SCROLL_EVENT,
  SCROLLED_EVENT,
  type ScrollMessage,
  SIDE_EVENT,
  type Side,
  TOGGLE_EVENT,
  WIDTH_EVENT,
} from "./messages";
import { webAddress } from "./links";
import { createRenderer } from "./render";
import { type Block, buildPoints, lineOfY, type Point, yOfLine } from "./scrollMap";

if (import.meta.env.PROD) blockWebviewDefaults();

const stripName = document.getElementById("strip-name")!;
const scroller = document.getElementById("scroll")!;
const content = document.getElementById("content")!;
const grip = document.getElementById("grip")!;

const render = createRenderer();
const toMain = (event: string, payload?: unknown) => void emitTo(MAIN_WINDOW, event, payload);

let shownTab = -1;
let shownText: string | null = null;
let lineCount = 1;
/** The source line the top of the page is tied to, and whether it is tied to the end. */
let anchorLine = 0;
let anchorEnd = false;
let points: Point[] | null = null;
let quietUntil = 0;
let side: Side = "left";
/** SPEC-001 3.7: a big text first shows only the part on screen, then the whole. */
const QUICK_FROM = 150_000;
const QUICK_LINES = 300;
let quick = false;
/**
 * SPEC-001 3.7: above this size the drawn text is kept out of the accessibility tree.
 * Once a screen reader or any other accessibility client has asked the app for its content,
 * the browser builds that tree for every page. For a 1 MB text (240,000 nodes) this took
 * 16 s per drawing and held up the keyboard and mouse of the whole app, the editor included.
 * Smaller texts stay readable for screen readers; the editor always is.
 */
const A11Y_LIMIT = 20_000;
const keepReadable = (text: string) => {
  if (text.length > A11Y_LIMIT) content.setAttribute("aria-hidden", "true");
  else content.removeAttribute("aria-hidden");
};
let wholeTimer: number | undefined;

const maxScroll = () => Math.max(0, scroller.scrollHeight - scroller.clientHeight);

function measure(): Point[] {
  if (points) return points;
  const origin = scroller.getBoundingClientRect().top - scroller.scrollTop;
  const blocks: Block[] = [];
  for (const element of content.querySelectorAll<HTMLElement>("[data-line]")) {
    // A fenced code block carries its lines on the <code> inside the <pre>.
    const box = (element.tagName === "CODE" ? element.parentElement ?? element : element).getBoundingClientRect();
    blocks.push({
      from: Number(element.dataset.line),
      to: Number(element.dataset.end),
      top: box.top - origin,
      bottom: box.bottom - origin,
    });
  }
  points = buildPoints(blocks, lineCount, scroller.scrollHeight);
  return points;
}

/** Scrolls without telling the editor about it. */
function moveTo(y: number): void {
  const target = Math.round(Math.min(Math.max(y, 0), maxScroll()));
  if (Math.abs(scroller.scrollTop - target) < 1) return;
  quietUntil = performance.now() + QUIET_MS;
  scroller.scrollTop = target;
}

const toAnchor = () => moveTo(anchorEnd ? maxScroll() : yOfLine(measure(), anchorLine));

function keepInSight(line: number): void {
  const top = yOfLine(measure(), line);
  const bottom = yOfLine(measure(), line + 1);
  const margin = 24;
  if (top < scroller.scrollTop + margin) moveTo(top - margin);
  else if (bottom > scroller.scrollTop + scroller.clientHeight - margin) {
    moveTo(bottom - scroller.clientHeight + margin);
  } else return;
  anchorLine = lineOfY(measure(), scroller.scrollTop);
  anchorEnd = false;
}

function applySide(next: Side): void {
  side = next;
  document.body.dataset.side = next;
}

let shown = false;
function show(): void {
  if (shown) return;
  shown = true;
  void invoke<Side>("show_preview")
    .then(applySide)
    .catch((error) => console.error("show_preview failed", error))
    .finally(() => document.body.classList.add("shown"));
}

function draw(message: DocMessage): void {
  window.clearTimeout(wholeTimer);
  const head = () => {
    stripName.textContent = `미리보기 — ${message.name}`;
    document.documentElement.style.setProperty("--text-size", `${message.fontSize}px`);
  };
  const fresh = message.tab !== shownTab || quick;
  if (fresh && message.text.length > QUICK_FROM) {
    // Laying out a text of this size takes over a second. The lines on screen come first
    // so the window is not empty meanwhile; scrolling waits for the whole text.
    const lines = message.text.split("\n");
    const from = message.atEnd ? Math.max(0, lines.length - QUICK_LINES) : Math.floor(message.topLine);
    head();
    keepReadable(message.text);
    content.innerHTML = render(lines.slice(from, from + QUICK_LINES).join("\n"));
    quick = true;
    shownText = null;
    points = null;
    shownTab = message.tab;
    anchorLine = message.topLine;
    anchorEnd = message.atEnd;
    quietUntil = Infinity;
    scroller.scrollTop = message.atEnd ? scroller.scrollHeight : 0;
    show();
    wholeTimer = window.setTimeout(() => drawWhole(message), 80);
    return;
  }
  drawWhole(message);
}

function drawWhole(message: DocMessage): void {
  quick = false;
  quietUntil = 0;
  const sameTab = message.tab === shownTab;
  stripName.textContent = `미리보기 — ${message.name}`;
  document.documentElement.style.setProperty("--text-size", `${message.fontSize}px`);
  if (message.text !== shownText) {
    keepReadable(message.text);
    content.innerHTML = render(message.text);
    shownText = message.text;
    lineCount = message.text.split("\n").length;
  }
  points = null;
  if (!sameTab) {
    shownTab = message.tab;
    anchorLine = message.topLine;
    anchorEnd = message.atEnd;
  }
  toAnchor();
  if (message.follow) keepInSight(message.cursorLine);
  show();
}

const listening = Promise.all([
  listen<DocMessage>(DOC_EVENT, (event) => draw(event.payload)),
  listen<ScrollMessage>(SCROLL_EVENT, (event) => {
    anchorLine = event.payload.line;
    anchorEnd = event.payload.atEnd;
    if (!quick) toAnchor();
  }),
  listen<Side>(SIDE_EVENT, (event) => applySide(event.payload)),
]);

// The user scrolled here: the editor follows.
let reportQueued = false;
scroller.addEventListener(
  "scroll",
  () => {
    if (performance.now() < quietUntil || reportQueued) return;
    reportQueued = true;
    requestAnimationFrame(() => {
      reportQueued = false;
      const top = scroller.scrollTop;
      anchorEnd = top >= maxScroll() - 1 && maxScroll() > 0;
      anchorLine = lineOfY(measure(), top);
      toMain(SCROLLED_EVENT, { line: anchorLine, atEnd: anchorEnd } satisfies ScrollMessage);
    });
  },
  { passive: true },
);

// Heights change when an image arrives, the width changes or the font size changes.
new ResizeObserver(() => {
  points = null;
  if (shownText !== null) toAnchor();
}).observe(content);

// SPEC-001 3.5: an image that could not be loaded is shown as its text.
content.addEventListener(
  "error",
  (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    const missing = document.createElement("span");
    missing.className = "image-missing";
    missing.textContent = `[이미지: ${image.alt}]`;
    image.replaceWith(missing);
  },
  { capture: true },
);

// SPEC-001 3.6: a web link is opened in the browser, but only after the user said yes.
const ask = document.getElementById("ask")!;
const askUrl = document.getElementById("ask-url")!;
const askOpen = document.getElementById("ask-open") as HTMLButtonElement;
const askCancel = document.getElementById("ask-cancel") as HTMLButtonElement;
let asked: string | null = null;
function askToOpen(address: string): void {
  asked = address;
  askUrl.textContent = address;
  ask.hidden = false;
  askOpen.focus();
}
function endAsk(open: boolean): void {
  const address = asked;
  asked = null;
  ask.hidden = true;
  if (open && address) {
    invoke("open_link", { url: address }).catch((error) => console.error("open_link failed", error));
  }
}
askOpen.addEventListener("click", () => endAsk(true));
askCancel.addEventListener("click", () => endAsk(false));
// A press beside the box is a "no".
ask.addEventListener("mousedown", (event) => {
  if (event.target === ask) endAsk(false);
});

document.getElementById("close")!.addEventListener("click", () => toMain(TOGGLE_EVENT));
// SPEC-001 3.6: to the other side of the main window. The main window keeps the choice.
document.getElementById("flip")!.addEventListener("click", () => toMain(FLIP_EVENT));

// SPEC-001 3.2: wide, over the main window too, until pressed again or closed.
const wideButton = document.getElementById("wide")!;
const wideIcon = document.getElementById("wide-icon")!;
wideButton.addEventListener("click", () => {
  invoke<boolean>("toggle_preview_wide")
    .then((wide) => {
      document.body.classList.toggle("wide", wide);
      wideButton.title = wide ? "원래 크기로" : "넓게 보기";
      wideButton.setAttribute("aria-pressed", String(wide));
      wideIcon.setAttribute("d", wide ? "M10 2l-8 8M7.5 10H2V4.5" : "M2 10l8-8M4.5 2H10v5.5");
    })
    .catch((error) => console.error("toggle_preview_wide failed", error));
});

// A link never takes the page somewhere else (SPEC-001 3.3); a checkbox changes the line in
// the editor (3.6).
const onPress = (event: MouseEvent) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  const box = target.closest<HTMLInputElement>("input.task-box");
  if (box) {
    event.preventDefault();
    if (event.type === "click") toMain(CHECK_EVENT, { line: Number(box.dataset.taskLine) });
    return;
  }
  const link = target.closest("a");
  if (!link) return;
  event.preventDefault();
  const address = webAddress(link.getAttribute("href"));
  if (address && event.type === "click" && content.contains(link)) askToOpen(address);
};
document.addEventListener("click", onPress);
document.addEventListener("auxclick", onPress);

// The only shortcut of this window: Ctrl+' closes it. Copy (Ctrl+C) is the webview's own.
window.addEventListener(
  "keydown",
  (event) => {
    // The physical key; input injected by other programs can arrive without a `code`.
    const quote = event.code === "Quote" || (!event.code && event.key === "'");
    if (event.ctrlKey && !event.altKey && !event.shiftKey && quote) {
      event.preventDefault();
      toMain(TOGGLE_EVENT);
      return;
    }
    if (asked === null) return;
    if (event.key === "Escape") {
      event.preventDefault();
      endAsk(false);
    } else if (event.key === "Tab") {
      // Two buttons: the focus stays inside the question.
      event.preventDefault();
      (document.activeElement === askOpen ? askCancel : askOpen).focus();
    }
  },
  { capture: true },
);

// SPEC-001 3.2: the outer edge is dragged to change the width.
let drag: { startX: number; startWidth: number } | null = null;
let wanted: number | null = null;
let usedWidth = 0;
let busy = false;
let sent: Promise<void> = Promise.resolve();
/** One request at a time; the newest width wins. Resolves when nothing is left to send. */
function sendWidth(): Promise<void> {
  if (busy) return sent;
  // `busy` and not the promise tells whether the loop runs: with nothing to send the loop
  // ends before its promise is stored, and a stored promise would block every later drag.
  busy = true;
  sent = (async () => {
    try {
      while (wanted !== null) {
        const width = wanted;
        wanted = null;
        try {
          usedWidth = await invoke<number>("set_preview_width", { width });
        } catch (error) {
          console.error("set_preview_width failed", error);
        }
      }
    } finally {
      busy = false;
    }
  })();
  return sent;
}
grip.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  grip.setPointerCapture(event.pointerId);
  drag = { startX: event.screenX, startWidth: window.innerWidth };
  usedWidth = window.innerWidth;
  document.body.classList.add("resizing");
});
grip.addEventListener("pointermove", (event) => {
  if (!drag) return;
  const moved = event.screenX - drag.startX;
  // The handle is on the left edge when the window is left of the main window, and when it
  // lies over it at the right edge of the screen.
  const handleLeft = side === "left" || side === "over-right";
  wanted = Math.max(0, Math.round(drag.startWidth + (handleLeft ? -moved : moved)));
  void sendWidth();
});
const endDrag = async () => {
  if (!drag) return;
  drag = null;
  await sendWidth();
  document.body.classList.remove("resizing");
  toMain(WIDTH_EVENT, { width: usedWidth });
};
grip.addEventListener("pointerup", () => void endDrag());
grip.addEventListener("pointercancel", () => void endDrag());

// The main window sends the text once this page can receive it.
void listening.then(() => toMain(READY_EVENT));
