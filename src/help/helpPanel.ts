// SPEC-013: the help window. A tree on the left (by function or by keys), the cards of the
// features on the right; a card opens in place (only that card changes, so nothing jumps).
// Loaded on the first F1 or `> help`; a picture is read when its card is opened.
import "./help.css";
import type { Toaster } from "../toast/toast";
import {
  type Axis,
  type Branch,
  CATEGORIES,
  copyText,
  countOf,
  type Feature,
  FEATURES,
  isMouse,
  isPalette,
  keyGroupOf,
  keyGroupsOf,
  treeOf,
} from "./features";
import sizes from "./gifs/sizes.json";

const pictures = import.meta.glob<string>("./gifs/*.gif", { query: "?url", import: "default" });
const SIZES = sizes as unknown as Record<string, [number, number]>;
/** SPEC-013 3.4: pictures are shown at most this wide. */
const PICTURE_WIDTH = 360;

export interface HelpPanel {
  toggle(): void;
  close(): void;
  isOpen(): boolean;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function count(n: number): HTMLElement {
  return el("span", "hw-count", String(n));
}

/** One way of doing it: key boxes (`Ctrl` `D`), or plain words for a mouse action. */
function keyNode(key: string): HTMLElement {
  const box = el("span", "hw-key");
  if (isPalette(key)) {
    box.append(el("kbd", "", key.replace(/^명령창\s*/, "")), el("span", "hw-how", "명령창"));
    return box;
  }
  if (isMouse(key) || / 누르고 있기$/.test(key)) {
    // "Alt+클릭": the modifier as a key, the rest in words.
    const [combo, ...rest] = key.split(" ");
    const parts = combo.split("+");
    const action = parts.length > 1 && /[가-힣]/.test(parts[parts.length - 1]) ? parts.pop()! : null;
    if (/[가-힣]/.test(combo) && !action) {
      box.append(el("span", "hw-how", key));
      return box;
    }
    for (const part of parts) box.append(el("kbd", "hw-mod", part));
    const words = [action, ...rest].filter(Boolean).join(" ");
    if (words) box.append(el("span", "hw-how", words));
    return box;
  }
  const [combo, ...rest] = key.split(" ");
  const parts = combo.split(/\+(?!$)/);
  parts.forEach((part, i) => box.append(el("kbd", i < parts.length - 1 ? "hw-mod" : "", part)));
  if (rest.length) box.append(el("span", "hw-how", rest.join(" ")));
  return box;
}

function keysNode(feature: Feature, only: string | null): HTMLElement {
  const row = el("span", "hw-keys");
  const keys = feature.keys.filter((key) => !only || keyGroupOf(key) === only);
  if (!keys.length) row.append(el("span", "hw-how", "저절로"));
  for (const key of keys) row.append(keyNode(key));
  return row;
}

export function createHelpPanel(host: HTMLElement, toaster: Toaster, focusBack: () => void): HelpPanel {
  // SPEC-013 3.2 (7): kept while the app runs, so that the help opens where it was left.
  const state = { axis: "func" as Axis, l1: 0, l2: -1, expanded: true, open: new Set<string>(), treeTop: 0, mainTop: 0 };
  let backdrop: HTMLElement | undefined;
  let tree: HTMLElement;
  let main: HTMLElement;
  let axisButtons: HTMLButtonElement[] = [];
  let foldButton: HTMLButtonElement | undefined;
  const updateFold = () => {
    if (foldButton) foldButton.disabled = state.open.size === 0;
  };

  const branches = (): Branch[] => treeOf(state.axis);

  const close = (refocus = true) => {
    if (!backdrop) return;
    state.treeTop = tree.scrollTop;
    state.mainTop = main.scrollTop;
    backdrop.remove();
    backdrop = undefined;
    document.removeEventListener("mousedown", onOutside, true);
    if (refocus) focusBack();
  };

  // A press anywhere outside the window closes it (as the about window does).
  function onOutside(event: MouseEvent) {
    const target = event.target as Node;
    if (!backdrop || backdrop.firstElementChild?.contains(target)) return;
    if (backdrop.contains(target)) event.preventDefault();
    close();
  }

  // --- The left: the tree ---

  const renderTree = () => {
    const top = tree.scrollTop;
    tree.replaceChildren();
    branches().forEach((branch, i) => {
      const chosen = i === state.l1;
      const l1 = el("button", `hw-l1${chosen && state.l2 < 0 ? " hw-on" : ""}`);
      l1.type = "button";
      l1.dataset.l1 = String(i);
      l1.setAttribute("aria-expanded", String(chosen && state.expanded));
      l1.append(el("span", "hw-twisty", chosen && state.expanded ? "▾" : "▸"), el("span", "hw-name", branch.name), count(countOf(branch)));
      tree.append(l1);
      if (!chosen || !state.expanded) return;
      branch.kids.forEach((kid, j) => {
        const l2 = el("button", `hw-l2${j === state.l2 ? " hw-on" : ""}`);
        l2.type = "button";
        l2.dataset.l1 = String(i);
        l2.dataset.l2 = String(j);
        l2.append(el("span", "hw-name", kid.name), count(kid.items.length));
        tree.append(l2);
      });
    });
    tree.scrollTop = top;
  };

  // --- The right: the cards ---

  const detailNode = (feature: Feature): HTMLElement => {
    const box = el("div", "hw-detail");
    if (feature.detail) box.append(el("p", "hw-text", feature.detail));
    // SPEC-013 3.2 (6): the room of the picture is taken before it arrives.
    const frame = el("div", "hw-picture");
    const size = SIZES[feature.id];
    const load = pictures[`./gifs/${feature.id}.gif`];
    if (size && load) {
      const width = Math.min(PICTURE_WIDTH, size[0]);
      const image = document.createElement("img");
      image.alt = "";
      image.width = width;
      image.height = Math.round((size[1] * width) / size[0]);
      frame.append(image);
      void load().then((url) => (image.src = url));
    } else {
      frame.append(el("div", "hw-picture-wait", "그림 준비 중"));
    }
    const c = CATEGORIES[feature.cat];
    const cross =
      state.axis === "func"
        ? `단축키 묶음: ${keyGroupsOf(feature).join(", ")}`
        : `기능 묶음: ${c.name} › ${c.groups[feature.group]}`;
    box.append(frame, el("div", "hw-cross", cross));
    return box;
  };

  const toggleCard = (card: HTMLElement) => {
    const feature = FEATURES.find((f) => f.id === card.dataset.id);
    if (!feature) return;
    const open = !state.open.has(feature.id);
    if (open) state.open.add(feature.id);
    else state.open.delete(feature.id);
    card.classList.toggle("hw-open", open);
    card.setAttribute("aria-expanded", String(open));
    card.querySelector(".hw-detail")?.remove();
    if (open) card.append(detailNode(feature));
    updateFold();
  };

  // Feedback 2026-12-07: close every opened card (in every branch) at once.
  const foldAll = () => {
    state.open.clear();
    for (const card of cards()) {
      card.classList.remove("hw-open");
      card.setAttribute("aria-expanded", "false");
      card.querySelector(".hw-detail")?.remove();
    }
    updateFold();
  };

  const cardNode = (feature: Feature, only: string | null): HTMLElement => {
    const open = state.open.has(feature.id);
    const card = el("div", `hw-card${open ? " hw-open" : ""}`);
    card.tabIndex = 0;
    card.dataset.id = feature.id;
    card.setAttribute("role", "button");
    card.setAttribute("aria-expanded", String(open));
    const head = el("div", "hw-card-head");
    head.append(el("span", "hw-card-name", feature.name), keysNode(feature, only));
    card.append(head, el("div", "hw-summary", feature.summary));
    if (open) card.append(detailNode(feature));
    return card;
  };

  const renderMain = (top = 0) => {
    main.replaceChildren();
    const all = branches();
    const branch = all[state.l1] ?? all[0];
    if (!branch) return;
    const kids = state.l2 >= 0 ? [branch.kids[state.l2]] : branch.kids;
    const only = state.axis === "key" ? branch.name : null;
    const crumb = el("div", "hw-crumb");
    crumb.append(el("b", "", branch.name));
    if (state.l2 >= 0) crumb.append(" › ", el("b", "", branch.kids[state.l2].name));
    crumb.append(` · 기능 ${state.l2 >= 0 ? branch.kids[state.l2].items.length : countOf(branch)}개`);
    main.append(crumb);
    for (const kid of kids) {
      if (state.l2 < 0) {
        const title = el("div", "hw-sub", kid.name);
        title.append(count(kid.items.length));
        main.append(title);
      }
      for (const feature of kid.items) main.append(cardNode(feature, only));
    }
    main.scrollTop = top;
  };

  const choose = (l1: number, l2: number) => {
    state.l1 = l1;
    state.l2 = l2;
    state.expanded = true;
    renderTree();
    renderMain();
  };

  const setAxis = (axis: Axis) => {
    if (axis === state.axis) return;
    state.axis = axis;
    state.l1 = 0;
    state.l2 = -1;
    state.expanded = true;
    for (const button of axisButtons) button.classList.toggle("hw-on", button.dataset.axis === axis);
    renderTree();
    tree.scrollTop = 0;
    renderMain();
  };

  // --- Keys (SPEC-013 3.3) ---

  const treeButtons = () => [...tree.querySelectorAll<HTMLButtonElement>("button")];
  const cards = () => [...main.querySelectorAll<HTMLElement>(".hw-card")];
  const chosenButton = () =>
    treeButtons().find((b) => b.classList.contains("hw-on")) ??
    treeButtons().find((b) => b.dataset.l1 === String(state.l1) && !b.dataset.l2);
  let lastCard: string | null = null;

  const onKey = (event: KeyboardEvent) => {
    const at = document.activeElement as HTMLElement | null;
    const inTree = !!at && tree.contains(at);
    const card = at?.closest<HTMLElement>(".hw-card") ?? null;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      event.preventDefault();
      if (inTree) {
        const list = cards();
        (list.find((c) => c.dataset.id === lastCard) ?? list[0])?.focus();
      } else {
        chosenButton()?.focus();
      }
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const list: HTMLElement[] = inTree ? treeButtons() : card ? cards() : [];
      const i = list.indexOf(inTree ? at! : card!);
      if (i < 0) return;
      event.preventDefault();
      const next = list[Math.max(0, Math.min(list.length - 1, i + (event.key === "ArrowDown" ? 1 : -1)))];
      next.focus();
      next.scrollIntoView({ block: "nearest" });
    } else if (inTree && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      const l1 = Number(at!.dataset.l1);
      if (at!.dataset.l2) {
        if (event.key === "ArrowLeft") treeButtons().find((b) => b.dataset.l1 === String(l1) && !b.dataset.l2)?.focus();
        return;
      }
      if (l1 !== state.l1) return;
      state.expanded = event.key === "ArrowRight";
      renderTree();
      treeButtons().find((b) => b.dataset.l1 === String(l1) && !b.dataset.l2)?.focus();
    } else if (card && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      toggleCard(card);
    }
  };

  const open = () => {
    close(false);
    const root = el("div", "hw-backdrop");
    const panel = el("div", "hw-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", "도움말");

    const head = el("div", "hw-head");
    const axes = el("div", "hw-axis");
    axisButtons = (
      [
        ["func", "기능별"],
        ["key", "단축키별"],
      ] as const
    ).map(([axis, label]) => {
      const button = el("button", axis === state.axis ? "hw-on" : "", label);
      button.type = "button";
      button.dataset.axis = axis;
      button.addEventListener("click", () => setAxis(axis));
      return button;
    });
    axes.append(...axisButtons);
    foldButton = el("button", "hw-fold", "모두 접기");
    foldButton.type = "button";
    foldButton.title = "펼친 기능을 모두 접기";
    foldButton.addEventListener("click", foldAll);
    updateFold();
    const closeButton = el("button", "hw-close", "×");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "닫기 (Esc)");
    closeButton.addEventListener("click", () => close());
    head.append(el("span", "hw-title", "도움말"), el("span", "hw-total", `기능 ${FEATURES.length}개`), foldButton, axes, closeButton);

    const body = el("div", "hw-body");
    tree = el("div", "hw-tree");
    main = el("div", "hw-main");
    body.append(tree, main);
    panel.append(head, body);
    root.append(panel);

    tree.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button");
      if (!button) return;
      const l1 = Number(button.dataset.l1);
      const l2 = button.dataset.l2 ? Number(button.dataset.l2) : -1;
      if (l2 < 0 && l1 === state.l1 && state.l2 < 0) {
        state.expanded = !state.expanded;
        renderTree();
      } else {
        choose(l1, l2);
      }
      treeButtons().find((b) => b.dataset.l1 === String(l1) && (b.dataset.l2 ?? "-1") === String(l2))?.focus();
    });
    main.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      const card = target.closest<HTMLElement>(".hw-card");
      // Text in an opened card can be selected without closing it.
      if (!card || target.closest(".hw-detail")) return;
      toggleCard(card);
    });
    main.addEventListener("focusin", (event) => {
      lastCard = (event.target as HTMLElement).closest<HTMLElement>(".hw-card")?.dataset.id ?? lastCard;
    });
    // SPEC-013 3.6 (temporary): a right click copies the text of the feature.
    main.addEventListener("contextmenu", (event) => {
      const card = (event.target as HTMLElement).closest<HTMLElement>(".hw-card");
      const feature = card && FEATURES.find((f) => f.id === card.dataset.id);
      if (!feature) return;
      event.preventDefault();
      navigator.clipboard.writeText(copyText(feature)).then(
        () => toaster.show("기능 설명을 복사했습니다", { key: "help" }),
        () => toaster.show("복사하지 못했습니다", { warn: true, key: "help" }),
      );
    });
    root.addEventListener("keydown", onKey);

    host.append(root);
    backdrop = root;
    renderTree();
    renderMain(state.mainTop);
    tree.scrollTop = state.treeTop;
    document.addEventListener("mousedown", onOutside, true);
    requestAnimationFrame(() => root.classList.add("hw-shown"));
    chosenButton()?.focus({ preventScroll: true });
  };

  return {
    toggle: () => (backdrop ? close() : open()),
    close: () => close(),
    isOpen: () => !!backdrop,
  };
}
