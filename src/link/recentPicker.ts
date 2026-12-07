// SPEC-049: the picker of recently linked files, shown where the file dialog used to open.
// On the left five candidate boxes and "다른 파일 선택하기", all alike; on the right the top of
// the file picked in a dark box like the editor. Loaded on its first use; looks like the
// choice popup (SPEC-022 3.3).
import { PICKER_ROWS, previewLines, shortenPath, splitPath } from "./recentLinks";

export interface PickerRequest {
  /** Newest first, at most `PICKER_ROWS`. */
  paths: string[];
  /** The top of a file (SPEC-049 3.5); rejects with the reason it cannot be read. */
  peek(path: string): Promise<string>;
  /** The path picked, "other" for the file dialog, null when it was closed. Called once. */
  onDone(result: string | "other" | null): void;
}

export interface RecentPicker {
  open(request: PickerRequest): void;
  close(): void;
  isOpen(): boolean;
}

/** 3.1: how many characters of a folder a box shows. */
const FOLDER_CHARS = 24;
/** 3.1: what the preview says, in its middle, for "다른 파일 선택하기". */
const OTHER_NOTE = "파일 창에서 다른 파일을 고릅니다";

const peekError = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  if (message === "too-large") return "5 MB보다 커서 미리 볼 수 없습니다";
  if (message === "not-text") return "글이 아닌 파일이라 미리 볼 수 없습니다";
  return "파일을 읽을 수 없습니다";
};

export function createRecentPicker(host: HTMLElement): RecentPicker {
  const root = document.createElement("div");
  root.className = "option-popup recent-picker";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "최근 링크 파일");
  root.inert = true;
  const list = document.createElement("div");
  list.className = "recent-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "최근 링크 파일");
  list.tabIndex = 0;
  const preview = document.createElement("pre");
  preview.className = "recent-preview";
  preview.setAttribute("aria-live", "polite");
  root.append(list, preview);
  host.append(root);

  let current: PickerRequest | null = null;
  /** The boxes that can be picked: the candidates, then "다른 파일 선택하기" (index = count). */
  let boxes: HTMLElement[] = [];
  let selected = 0;
  /** The candidate last picked, for Tab back from "다른 파일 선택하기". */
  let lastFile = 0;
  /** What each candidate shows, read once per opening. */
  let shown = new Map<string, Promise<string[] | string>>();

  const finish = (result: string | "other" | null) => {
    if (!current) return;
    const { onDone } = current;
    current = null;
    root.classList.remove("option-open");
    root.inert = true;
    document.removeEventListener("mousedown", onOutside, true);
    onDone(result);
  };

  /** A reason the file cannot be shown, faint at the top of the preview. */
  const note = (text: string) => {
    preview.classList.remove("recent-preview-center");
    preview.classList.add("recent-preview-note");
    preview.textContent = text;
  };
  /** Lines in the middle of the preview, both ways (SPEC-049 3.1). */
  const centred = (...lines: Node[]) => {
    preview.classList.remove("recent-preview-note");
    preview.classList.add("recent-preview-center");
    preview.replaceChildren(...lines);
  };
  const line = (...parts: (string | Node)[]) => {
    const element = document.createElement("div");
    element.append(...parts);
    return element;
  };
  const escLine = () => {
    const key = document.createElement("span");
    key.className = "recent-esc";
    key.textContent = "ESC";
    return line("파일 불러오기를 취소하려면 ", key);
  };

  const showPreview = (path: string) => {
    if (!current) return;
    let text = shown.get(path);
    if (!text) {
      text = current.peek(path).then((value) => previewLines(value), peekError);
      shown.set(path, text);
    }
    const request = current;
    void text.then((value) => {
      // Only the candidate still picked, in the picker still open.
      if (current !== request || request.paths[selected] !== path) return;
      if (typeof value === "string") note(value);
      else {
        preview.classList.remove("recent-preview-note", "recent-preview-center");
        preview.textContent = value.join("\n");
      }
    });
  };

  const select = (index: number) => {
    if (!current || index < 0 || index >= boxes.length) return;
    selected = index;
    boxes.forEach((box, at) => box.setAttribute("aria-selected", String(at === index)));
    list.setAttribute("aria-activedescendant", boxes[index].id);
    const path = current.paths[index];
    if (path === undefined) centred(line(OTHER_NOTE), escLine());
    else {
      lastFile = index;
      showPreview(path);
    }
  };

  /** What the box at `index` does: a path, or "other". */
  const pick = (index: number) => finish(current?.paths[index] ?? "other");

  function onOutside(event: MouseEvent) {
    if (!root.contains(event.target as Node)) finish(null);
  }

  root.addEventListener("keydown", (event) => {
    if (!current) return;
    const count = boxes.length;
    const other = current.paths.length;
    if (event.key === "Escape") finish(null);
    // Empty boxes are not in `boxes`, so the arrows only go over what can be picked.
    else if (event.key === "ArrowDown") select((selected + 1) % count);
    else if (event.key === "ArrowUp") select((selected - 1 + count) % count);
    // Tab goes between the candidates and the file dialog; it stays inside the picker.
    else if (event.key === "Tab") select(selected === other ? lastFile : other);
    else if (event.key === "Enter" || event.key === " ") pick(selected);
    else return;
    event.preventDefault();
    event.stopPropagation();
  });

  const box = (index: number, className: string) => {
    const element = document.createElement("div");
    element.className = className;
    element.id = `recent-box-${index}`;
    element.setAttribute("role", "option");
    element.addEventListener("mouseenter", () => select(index));
    element.addEventListener("click", () => pick(index));
    return element;
  };

  return {
    open(request) {
      if (current) finish(null);
      const paths = request.paths.slice(0, PICKER_ROWS);
      current = { ...request, paths };
      shown = new Map();
      boxes = paths.map((path, index) => {
        const { name, folder } = splitPath(path);
        const element = box(index, "recent-box");
        element.title = path;
        const nameLine = document.createElement("span");
        nameLine.className = "recent-name";
        nameLine.textContent = name;
        const folderLine = document.createElement("span");
        folderLine.className = "recent-folder";
        folderLine.textContent = shortenPath(folder, FOLDER_CHARS);
        element.append(nameLine, folderLine);
        return element;
      });
      const empty = Array.from({ length: PICKER_ROWS - paths.length }, () => {
        const element = document.createElement("div");
        element.className = "recent-box recent-empty";
        element.textContent = "최근 링크 파일 없음";
        return element;
      });
      const other = box(paths.length, "recent-box recent-other");
      other.textContent = "다른 파일 선택하기";
      boxes.push(other);
      const divider = document.createElement("div");
      divider.className = "recent-divider";
      list.replaceChildren(...boxes.slice(0, paths.length), ...empty, divider, other);
      preview.textContent = "";
      lastFile = 0;
      select(0);
      root.inert = false;
      void root.offsetWidth; // the closed look is applied before the transition starts
      root.classList.add("option-open");
      list.focus();
      document.addEventListener("mousedown", onOutside, true);
    },
    close: () => finish(null),
    isOpen: () => current !== null,
  };
}
