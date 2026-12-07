// SPEC-021: Ctrl+click on a path or address opens the choice popup (웹으로 열기 / 폴더 열기 /
// 취소). What can be done depends on what the text is; what cannot is shown faint, with why.
// While Ctrl is held, the path or address under the mouse is drawn in the mode colour, or in
// orange when it cannot be opened (3.4, 3.7).
import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin } from "@codemirror/view";
import { type FoundTarget, findTarget, mediaKind } from "../editor/pathLink";
import type { OptionPopup, PopupOption } from "./optionPopup";

/** The answer of the system about a local path (Rust `inspect_path`). */
export interface Inspected {
  index: number | null;
  path: string;
  /** "parent": a file name that is not there, in a folder that is (3.7). */
  kind: "folder" | "file" | "parent" | "missing";
  /** For "parent": the folder that is opened. */
  folder?: string | null;
}

export interface PathClickDeps {
  inspect(candidates: string[], base: string | null): Promise<Inspected>;
  reveal(path: string): Promise<void>;
  openAddress(url: string): Promise<void>;
  copy(text: string): Promise<void>;
  /** The file the active tab is linked to, for relative paths (SPEC-038). */
  linkedPath(): string | null;
  popup(): Promise<OptionPopup>;
  notify(text: string, warn?: boolean): void;
}

/** 3.7: other `name://` addresses are not opened. */
export const UNSUPPORTED = "처리하지 않는 형식입니다 (http, https, file, rtsp만 엽니다)";
/** 3.7: a relative path on a tab that is not linked has no folder to start from. */
export const NO_BASE = "링크되지 않은 메모에서는 상대 경로의 위치를 알 수 없습니다. 전체 경로로 써 주세요";
export const COPIED = "주소를 복사했습니다";

const ICON = (path: string) =>
  `<path d="${path}" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>`;
const ICONS = {
  web: ICON("M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM2 8h12M8 2c-2 2-2 10 0 12M8 2c2 2 2 10 0 12"),
  copy: ICON("M5.5 5.5h7v7h-7zM3.5 10.5v-7h7"),
  folder: ICON("M2 4.5h4l1.5 1.5H14v6.5H2z"),
  cancel: ICON("M4 4l8 8M12 4l-8 8"),
};

/** What the popup says and allows, for a target and (for a local path) what the system found. */
export interface TargetView {
  kind: string;
  text: string;
  /** The first choice: open on the web, or (RTSP) copy the address. */
  first: { action: "web" | "copy"; value: string | null; description: string };
  folder: { path: string | null; description: string };
}

export function describeTarget(found: FoundTarget, inspected: Inspected | null): TargetView {
  if (found.kind !== "local") {
    const noFolder = { path: null, description: "주소는 폴더로 열 수 없습니다" };
    if (found.kind === "rtsp") {
      return {
        kind: "RTSP 영상",
        text: found.target,
        first: {
          action: "copy",
          value: found.target,
          description: "RTSP 영상입니다. 주소를 복사해 VLC 같은 영상 프로그램에 붙여 넣어 틀어 주세요",
        },
        folder: noFolder,
      };
    }
    if (found.kind === "web") {
      const media = mediaKind(found.target);
      return {
        kind: media === "image" ? "이미지 주소" : media === "video" ? "영상 주소" : "웹 주소",
        text: found.target,
        first: { action: "web", value: found.target, description: "기본 브라우저로 엽니다" },
        folder: noFolder,
      };
    }
    const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(found.target)?.[1] ?? "";
    return {
      kind: `${scheme.toUpperCase()} 주소`,
      text: found.target,
      first: { action: "web", value: null, description: UNSUPPORTED },
      folder: noFolder,
    };
  }
  const first = { action: "web" as const, value: null, description: "로컬 경로는 웹으로 열 수 없습니다" };
  const text = inspected?.path || found.target;
  if (inspected?.kind === "parent" && inspected.folder) {
    return { kind: "없는 파일", text, first, folder: { path: inspected.folder, description: "파일은 없고, 들어 있던 폴더를 엽니다" } };
  }
  if (!inspected || inspected.kind === "missing" || inspected.kind === "parent") {
    return { kind: "찾을 수 없는 경로", text, first, folder: { path: null, description: "찾을 수 없는 경로입니다" } };
  }
  if (inspected.kind === "folder") {
    return { kind: "폴더", text, first, folder: { path: inspected.path, description: "탐색기에서 이 폴더를 엽니다" } };
  }
  const media = mediaKind(inspected.path);
  return {
    kind: media === "image" ? "이미지 파일" : media === "video" ? "영상 파일" : "파일",
    text,
    first,
    folder: { path: inspected.path, description: "탐색기에서 이 파일을 선택해 보여 줍니다 (실행하지 않습니다)" },
  };
}

/** 3.7: the colour while Ctrl is held. "ok" is the mode colour, "bad" orange. */
export type Tone = "ok" | "bad";

/** The colour the text alone tells; "look" when the disk has to be asked (a local path). */
export function quickTone(found: FoundTarget, linked: boolean): Tone | "look" {
  if (found.kind === "web" || found.kind === "rtsp") return "ok";
  if (found.kind === "address") return "bad";
  if (found.relative && !linked) return "bad";
  return "look";
}

export const toneOf = (inspected: Inspected): Tone =>
  inspected.kind === "missing" || (inspected.kind === "parent" && !inspected.folder) ? "bad" : "ok";

/** The path or address under a point of the screen, with its range in the document. */
function targetAt(view: EditorView, x: number, y: number): { found: FoundTarget; from: number } | null {
  const pos = view.posAtCoords({ x, y });
  if (pos === null) return null;
  const line = view.state.doc.lineAt(pos);
  const end = view.coordsAtPos(line.to, -1);
  // A point in the empty room after the end of a line is not on its text.
  if (pos === line.to && end !== null && x > end.right + 2) return null;
  const found = findTarget(line.text, pos - line.from);
  return found ? { found, from: line.from } : null;
}

// 3.4, 3.7: the range drawn while Ctrl is held over it. No tone yet: the disk has not answered.
interface Shown {
  from: number;
  to: number;
  tone: Tone | null;
}
const setHover = StateEffect.define<Shown | null>();
const hoverMarks: Record<Tone, Decoration> = {
  ok: Decoration.mark({ class: "cm-path-hover" }),
  bad: Decoration.mark({ class: "cm-path-hover cm-path-bad" }),
};
const hoverField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setHover)) {
        const shown = effect.value;
        return shown?.tone ? Decoration.set([hoverMarks[shown.tone].range(shown.from, shown.to)]) : Decoration.none;
      }
    }
    return tr.docChanged ? Decoration.none : marks;
  },
  provide: (field) => EditorView.decorations.from(field),
});

// 3.7: the ring of actions does not come up over a recognized range (coloured or still waiting).
const hovering = new Set<object>();
export const pathHovered = () => hovering.size > 0;

const sameRange = (a: Shown | null, b: { from: number; to: number }) => !!a && a.from === b.from && a.to === b.to;

/** The editor extension: takes Ctrl+click (3.3) and leaves every other press to the editor. */
export function pathClick(deps: PathClickDeps) {
  const linked = () => deps.linkedPath() !== null;

  // 3.7: a path is looked at once while Ctrl stays down; the click uses the same answer.
  const answers = new Map<string, Promise<Inspected>>();
  const look = (found: FoundTarget) => {
    const base = found.relative ? deps.linkedPath() : null;
    const key = `${base ?? ""}\n${found.target}`;
    let answer = answers.get(key);
    if (!answer) {
      answer = deps
        .inspect([found.target], base)
        .catch((): Inspected => ({ index: null, path: found.target, kind: "missing", folder: null }));
      answers.set(key, answer);
    }
    return answer;
  };

  const show = async (view: EditorView, target: TargetView) => {
    const popup = await deps.popup();
    const failed = () => deps.notify(`열지 못했습니다: ${target.text}`, true);
    const { first } = target;
    const options: PopupOption[] = [
      first.action === "copy"
        ? {
            icon: ICONS.copy,
            label: "주소 복사",
            description: first.description,
            disabled: first.value === null,
            run: () =>
              void deps.copy(first.value!).then(
                () => deps.notify(COPIED),
                () => deps.notify(`복사하지 못했습니다: ${target.text}`, true),
              ),
          }
        : {
            icon: ICONS.web,
            label: "웹으로 열기",
            description: first.description,
            disabled: first.value === null,
            run: () => void deps.openAddress(first.value!).catch(failed),
          },
      {
        icon: ICONS.folder,
        label: "폴더 열기",
        description: target.folder.description,
        disabled: target.folder.path === null,
        run: () => void deps.reveal(target.folder.path!).catch(failed),
      },
      { icon: ICONS.cancel, label: "취소", description: "아무것도 하지 않고 닫습니다", run: () => {} },
    ];
    popup.open({
      about: `${target.kind}: ${target.text}`,
      target: { kind: target.kind, text: target.text },
      options,
      onClose: () => view.focus(),
    });
  };

  const open = async (view: EditorView, found: FoundTarget) => {
    if (found.kind !== "local") return show(view, describeTarget(found, null));
    return show(view, describeTarget(found, await look(found)));
  };

  // 3.4: what is under the mouse, kept in step with Ctrl and the mouse. The mouse is followed
  // on the window, before the ring of actions hears of the move (it is set up later).
  class Hover {
    x = -1;
    y = -1;
    shown: Shown | null = null;
    constructor(readonly view: EditorView) {
      window.addEventListener("mousemove", this.move, { capture: true, passive: true });
      window.addEventListener("keydown", this.keys);
      window.addEventListener("keyup", this.keys);
      window.addEventListener("blur", this.blur);
    }
    set(shown: Shown | null) {
      if (shown) hovering.add(this);
      else hovering.delete(this);
      if (shown?.from === this.shown?.from && shown?.to === this.shown?.to && shown?.tone === this.shown?.tone) return;
      this.shown = shown;
      this.view.dispatch({ effects: setHover.of(shown) });
    }
    // Not named `update`: the editor calls a plugin's update on every change.
    refresh(ctrl: boolean) {
      const hit = ctrl && this.x >= 0 ? targetAt(this.view, this.x, this.y) : null;
      if (!hit) return this.set(null);
      const range = { from: hit.from + hit.found.from, to: hit.from + hit.found.to };
      const quick = quickTone(hit.found, linked());
      if (quick !== "look") return this.set({ ...range, tone: quick });
      if (!sameRange(this.shown, range)) this.set({ ...range, tone: null });
      void look(hit.found).then((inspected) => {
        if (sameRange(this.shown, range)) this.set({ ...range, tone: toneOf(inspected) });
      });
    }
    move = (event: MouseEvent) => {
      if (!this.view.dom.contains(event.target as Node)) {
        if (this.x >= 0) this.clear();
        return;
      }
      this.x = event.clientX;
      this.y = event.clientY;
      this.refresh(event.ctrlKey && !event.altKey && !event.shiftKey);
    };
    keys = (event: KeyboardEvent) => {
      if (!event.ctrlKey) answers.clear();
      if (event.key === "Control" || !event.ctrlKey) this.refresh(event.ctrlKey && !event.altKey && !event.shiftKey);
    };
    clear = () => {
      this.x = -1;
      this.set(null);
    };
    blur = () => {
      answers.clear();
      this.clear();
    };
    destroy() {
      hovering.delete(this);
      window.removeEventListener("mousemove", this.move, { capture: true });
      window.removeEventListener("keydown", this.keys);
      window.removeEventListener("keyup", this.keys);
      window.removeEventListener("blur", this.blur);
    }
  }
  const hover = ViewPlugin.fromClass(Hover);

  return [
    hoverField,
    hover,
    EditorView.domEventHandlers({
      mousedown(event, view) {
        if (event.button !== 0 || !event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return false;
        const hit = targetAt(view, event.clientX, event.clientY);
        // 3.7: elsewhere the cursor goes there as usual, without a note.
        if (!hit) return false;
        event.preventDefault();
        view.plugin(hover)?.clear();
        const { found } = hit;
        if (found.kind === "address") deps.notify(UNSUPPORTED, true);
        else if (found.relative && !linked()) deps.notify(NO_BASE, true);
        else void open(view, found);
        return true;
      },
    }),
  ];
}
