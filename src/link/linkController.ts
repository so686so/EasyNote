// SPEC-038: linking a tab to a file. Decides what happens for Ctrl+O, the link button, the X
// of a tab, Ctrl+S on a linked tab and closing the window; the file dialogs and the disk are
// behind `LinkBackend` (Rust commands in the app, a fake in tests).
import type { Text } from "@codemirror/state";
import type { Tabs } from "../tabs/tabs";
import { type FileStamp, type FileText, fileName, readErrorNotice, samePath, sameStamp, type SavedLink } from "./linkFile";
import { PICKER_ROWS, recentCandidates } from "./recentLinks";

export interface LinkBackend {
  /** The file dialog; null when it was closed without a file. */
  pickOpen(): Promise<string | null>;
  pickSave(current: string): Promise<string | null>;
  read(path: string): Promise<FileText>;
  write(link: SavedLink, text: string): Promise<FileStamp>;
  /** The file as it is now; null when it is gone. */
  stat(path: string): Promise<FileStamp | null>;
}

export interface Choice {
  /** Inner markup of a 16x16 SVG. */
  icon: string;
  label: string;
  description: string;
  /** The part of the description that cannot be taken back; shown highlighted. */
  warn?: string;
  /** Shown faint; it cannot be picked. */
  disabled?: boolean;
}

/** SPEC-049: the files linked lately, kept in the session. */
export interface RecentLinks {
  /** Newest first. */
  list(): string[];
  /** The file was just linked to a tab. */
  remember(path: string): void;
  forget(paths: string[]): void;
}

export interface LinkOptions {
  tabs: Tabs;
  backend: LinkBackend;
  /** Shows the choices and resolves to the index picked, or null when it was closed. */
  ask(about: string, choices: Choice[]): Promise<number | null>;
  notify(text: string, warn?: boolean): void;
  /** True when the tab is locked (SPEC-031); the caller has told the user. */
  blocked(id: number): boolean;
  /** Puts text in at the cursor of the tab shown, as one step of the undo history. */
  insert(text: string): void;
  /** SPEC-030: cleans the line ends of the tab shown before a save; how many lines changed. */
  trim(): number;
  /** Empties the tab shown, as one step of the undo history. */
  clear(): void;
  /** The whole text of a tab was replaced, or its link changed. */
  changed(id: number): void;
  /** The text in the file of a linked tab changed: its copy in the session follows. */
  stored(id: number): void;
  /** A save to a file failed (message) or works again (null). */
  setError(message: string | null): void;
  recent: RecentLinks;
  /**
   * SPEC-049: the picker of recent files, before the file dialog. Resolves to the path
   * picked, "other" for the file dialog, or null when it was closed.
   */
  chooseRecent(paths: string[]): Promise<string | "other" | null>;
}

export interface LinkController {
  /** Ctrl+O: pick a file, then link it or only take its text. */
  open(): Promise<void>;
  /** SPEC-039: the same question for a file that was dropped on the window. */
  openPath(path: string): Promise<void>;
  /** True while a flow the user started is going on (a dialog or a question is open). */
  busy(): boolean;
  /** The link button: the choices of a memo tab, or those of a linked tab. */
  pressButton(): Promise<void>;
  /** SPEC-040: "save to another file" of the linked tab shown, without the question before it. */
  saveAs(): Promise<void>;
  /** The X of a tab. Resolves to true when the tab is unlinked. */
  unlink(id: number): Promise<boolean>;
  /** Ctrl+Z with nothing to undo, on a tab that was linked over a memo: offers the memo back. */
  backToMemo(): Promise<boolean>;
  /** True when Ctrl+Z on the tab shown would link it again to the file it was unlinked from. */
  canRelink(): boolean;
  /** Ctrl+Z with nothing to undo, on a tab emptied by an unlink: links that file again (3.9). */
  relink(): Promise<boolean>;
  /** Ctrl+S on the linked tab shown. Resolves to true when the file holds the text. */
  save(): Promise<boolean>;
  /** Ids of linked tabs with changes that are not in their file. */
  unsaved(): number[];
  /** Before the window closes. Resolves to false when it must stay open. */
  confirmClose(): Promise<boolean>;
  /** The window came to the front: linked tabs without changes follow their file. */
  checkOutside(): Promise<void>;
}

const stroke = (path: string) =>
  `<path d="${path}" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>`;
const ICON = {
  link: stroke("M6.3 9.7l3.4-3.4M7.2 4.6l1-1a2.6 2.6 0 0 1 3.7 3.7l-1 1M8.8 11.4l-1 1a2.6 2.6 0 0 1-3.7-3.7l1-1"),
  unlink: stroke("M7.2 4.6l1-1a2.6 2.6 0 0 1 3.7 3.7l-1 1M8.8 11.4l-1 1a2.6 2.6 0 0 1-3.7-3.7l1-1M2.5 2.5l11 11"),
  take: stroke("M4 2.5h5l3 3v8H4zM9 2.5v3h3M8 7.5v4M6.2 9.8L8 11.5l1.8-1.7"),
  save: stroke("M3 2.5h8l2 2v9H3zM5.5 2.5v3.5h4.5V2.5M5.5 13.5v-4h5v4"),
  saveAs: stroke("M3 2.5h8l2 2v4M3 2.5v11h5M5.5 2.5v3.5h4.5V2.5M12 10v4M10 12h4"),
  discard: stroke("M3.5 4.5h9M6.5 4.5v-2h3v2M4.5 4.5l.7 9h5.6l.7-9M6.8 7v4M9.2 7v4"),
  cancel: stroke("M4 4l8 8M12 4l-8 8"),
  reload: stroke("M12.5 8a4.5 4.5 0 1 1-1.5-3.4M12.5 2.5v3h-3"),
  back: stroke("M6 3.5L2.5 7 6 10.5M2.5 7h7a4 4 0 0 1 0 8H7"),
  export: stroke("M4 2.5h5l3 3v8H4zM9 2.5v3h3M8 11.5v-4M6.2 9.2L8 7.5l1.8 1.7"),
};

/** SPEC-049 3.5: a flow that opens a file was given up by the user. */
export const CANCEL_NOTICE = "링크를 취소했습니다";

export function createLinkController(options: LinkOptions): LinkController {
  const { tabs, backend, ask, notify } = options;
  const cancelled = () => notify(CANCEL_NOTICE);
  /** One flow at a time: a second Ctrl+O while a dialog is open does nothing. */
  let running: Promise<unknown> | null = null;
  /** The flow going on was not started by the user (the look at the files from outside). */
  let background = false;
  const alone = async <T>(fallback: T, run: () => Promise<T>, quiet = false): Promise<T> => {
    if (running) return fallback;
    background = quiet;
    const flow = run();
    running = flow;
    try {
      return await flow;
    } finally {
      running = null;
    }
  };

  /** The file each tab was last unlinked from, for Ctrl+Z (3.9). In memory only. */
  const unlinked = new Map<number, string>();
  const linkedIds = () => tabs.order().filter((id) => tabs.link(id) !== null);
  const unsaved = () => linkedIds().filter((id) => tabs.isUnsaved(id));

  const readAt = async (path: string): Promise<{ path: string; file: FileText } | null> => {
    try {
      return { path, file: await backend.read(path) };
    } catch (error) {
      notify(readErrorNotice(error), true);
      return null;
    }
  };
  /** SPEC-049 3.2: the picker of recent files takes the place of the file dialog. */
  const pickPath = async (): Promise<string | null> => {
    const linked = linkedIds().map((id) => tabs.link(id)!.path);
    const shown: string[] = [];
    const gone: string[] = [];
    for (const path of recentCandidates(options.recent.list(), linked)) {
      if (shown.length === PICKER_ROWS) break;
      let now: FileStamp | null | undefined;
      try {
        now = await backend.stat(path);
      } catch {
        // Not known to be gone; the read after a pick tells what is wrong.
      }
      if (now === null) gone.push(path);
      else shown.push(path);
    }
    // 3.5: a file that is gone is forgotten.
    if (gone.length) options.recent.forget(gone);
    if (!shown.length) return backend.pickOpen();
    const picked = await options.chooseRecent(shown);
    return picked === "other" ? backend.pickOpen() : picked;
  };
  const pickAndRead = async (): Promise<{ path: string; file: FileText } | null> => {
    const path = await pickPath();
    // The picker or the file dialog was closed without a file.
    if (path === null) {
      cancelled();
      return null;
    }
    return readAt(path);
  };

  /** Writes the tab to its file (or to `path`). The text is taken before the write starts. */
  const write = async (id: number, path?: string): Promise<boolean> => {
    const link = tabs.link(id);
    if (!link) return false;
    const doc: Text = tabs.doc(id);
    const target: SavedLink = { path: path ?? link.path, eol: link.eol, bom: link.bom, encoding: link.encoding };
    try {
      let stamp: FileStamp;
      let utf8 = false;
      try {
        stamp = await backend.write(target, doc.toString());
      } catch (error) {
        // SPEC-038 3.7: a CP949 file cannot hold every character.
        if ((error instanceof Error ? error.message : String(error)) !== "not-cp949") throw error;
        tabs.select(id);
        const choice = await ask(`${fileName(target.path)}: CP949 파일에 담을 수 없는 글자가 있습니다`, [
          {
            icon: ICON.save,
            label: "UTF-8로 저장",
            description: `${fileName(target.path)} 파일을 UTF-8로 저장합니다. 이 파일은 앞으로 UTF-8 파일입니다 (CP949만 읽는 프로그램에서는 한글이 깨져 보입니다)`,
          },
          { icon: ICON.cancel, label: "저장 안 함", description: `${fileName(target.path)} 파일을 CP949인 채로 두고 저장하지 않습니다. 이 탭의 내용은 그대로 표시합니다` },
        ]);
        if (choice !== 0) return false;
        utf8 = true;
        stamp = await backend.write({ ...target, encoding: "utf8", bom: false }, doc.toString());
      }
      tabs.markSaved(id, doc, stamp, path, utf8);
      options.stored(id);
      if (utf8) options.changed(id);
      options.setError(null);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      options.setError(`${fileName(path ?? link.path)}: ${message}`);
      return false;
    }
  };

  /**
   * What happened to the file of a tab since it was read or written here. A file that is
   * gone is not written again: its tab becomes a memo tab with the text it shows (3.7).
   */
  const look = async (id: number): Promise<"same" | "changed" | "gone"> => {
    const link = tabs.link(id);
    if (!link) return "same";
    let now: FileStamp | null;
    try {
      now = await backend.stat(link.path);
    } catch {
      return "same";
    }
    if (now === null) {
      tabs.setLink(id, null);
      options.changed(id);
      notify(`파일이 없어져 메모로 바꿨습니다: ${fileName(link.path)}`, true);
      return "gone";
    }
    return link.stamp !== null && !sameStamp(now, link.stamp) ? "changed" : "same";
  };

  const reload = async (id: number): Promise<boolean> => {
    const link = tabs.link(id);
    if (!link) return false;
    try {
      const file = await backend.read(link.path);
      const { text, ...rest } = file;
      tabs.setContent(id, text, { link: { path: link.path, ...rest }, cursor: tabs.snapshot()[id].cursor });
      options.changed(id);
      return true;
    } catch (error) {
      notify(readErrorNotice(error), true);
      return false;
    }
  };

  /** Ctrl+S of the tab shown: asks first when the file was changed outside. */
  const saveShown = async (): Promise<boolean> => {
    const id = tabs.activeId();
    const link = tabs.link(id);
    if (!link) return false;
    const state = await look(id);
    if (state === "gone") return false;
    if (state === "changed") {
      const choice = await ask(`${fileName(link.path)} 파일이 밖에서 바뀌었습니다`, [
        { icon: ICON.save, label: "파일 덮어쓰기", description: "지금 탭의 내용으로 파일을 덮어씁니다.", warn: "밖에서 바뀐 내용은 사라집니다" },
        { icon: ICON.reload, label: "파일 다시 읽기", description: "파일의 내용을 다시 읽습니다.", warn: "이 탭에서 고친 내용은 사라집니다" },
      ]);
      if (choice === null) return false;
      if (choice === 1) {
        if (await reload(id)) notify("파일 내용을 불러왔습니다");
        return true;
      }
    }
    const cleaned = options.blocked(id) ? 0 : options.trim();
    if (!(await write(id))) return false;
    notify(cleaned ? `파일에 저장됨 · 줄 끝 공백 ${cleaned}줄 정리` : "파일에 저장됨");
    return true;
  };

  /** SPEC-038 3.4. `clear` is false when another file is about to take the tab. */
  const release = async (id: number, clear: boolean): Promise<boolean> => {
    const link = tabs.link(id);
    if (!link) return true;
    // Emptying the tab of a file that is gone would lose the text: it stays, as a memo.
    if (clear && (await look(id)) === "gone") return true;
    if (tabs.isUnsaved(id)) {
      tabs.select(id);
      const choice = await ask(`${fileName(link.path)}: 저장하지 않은 내용이 있습니다`, [
        { icon: ICON.save, label: "저장하고 해제", description: "고친 내용을 파일에 저장한 뒤 링크를 풀고 이 탭을 비웁니다" },
        { icon: ICON.discard, label: "버리고 해제", description: `링크를 풀고 이 탭을 비웁니다. ${fileName(link.path)} 파일은 마지막으로 저장한 내용 그대로 둡니다.`, warn: "고친 내용은 사라집니다" },
      ]);
      if (choice === null) return false;
      if (choice === 0) {
        if ((await look(id)) === "gone") return false;
        if (!(await (tabs.activeId() === id ? saveShown() : write(id)))) return false;
      }
    }
    if (clear) {
      tabs.setContent(id, "", { link: null, clearName: true });
      unlinked.set(id, link.path);
      // SPEC-049 3.4: a link restored from a session of before the list is offered too.
      if (!options.recent.list().some((path) => samePath(path, link.path))) options.recent.remember(link.path);
      options.changed(id);
      notify("링크 해제");
    }
    return true;
  };

  /** Links the tab shown to a file that was just read. */
  const linkShown = async (path: string, file: FileText, again = false): Promise<void> => {
    const id = tabs.activeId();
    const other = linkedIds().find((tab) => tab !== id && samePath(tabs.link(tab)!.path, path));
    if (other !== undefined) {
      tabs.select(other);
      notify(`이미 ${tabs.order().indexOf(other) + 1}번 탭에 링크된 파일입니다`);
      return;
    }
    // A memo that the file takes the place of is kept for Ctrl+Z (3.8).
    const keepMemo = !tabs.link(id) && tabs.doc(id).length > 0;
    if (tabs.link(id)) {
      if (!(await release(id, false))) return;
    } else if (keepMemo) {
      const choice = await ask(`이 탭의 메모는 사라집니다 (${tabs.doc(id).lines}줄)`, [
        { icon: ICON.link, label: "메모 지우고 링크", description: `${fileName(path)} 파일을 이 탭에 엽니다.`, warn: "지금 메모는 지워지고 되살릴 수 없습니다" },
        { icon: ICON.cancel, label: "링크 안 함", description: "링크 연결을 취소합니다. 기존 메모 파일을 그대로 표시합니다" },
      ]);
      if (choice !== 0) return;
    }
    const { text, ...rest } = file;
    tabs.setContent(id, text, { link: { path, ...rest }, keepMemo });
    unlinked.delete(id);
    options.recent.remember(path);
    options.changed(id);
    notify(`${again ? "다시 링크됨" : "링크됨"}: ${fileName(path)}${file.encoding === "cp949" ? " (CP949)" : ""}`);
  };

  /** SPEC-038 3.1: what to do with a file that was picked or dropped, and read. */
  const offer = async (picked: { path: string; file: FileText }): Promise<void> => {
    const name = fileName(picked.path);
    const choice = await ask(name, [
      { icon: ICON.link, label: "링크해서 열기", description: `이 탭을 ${name} 파일과 링크합니다. Ctrl+S로 그 파일에 저장합니다` },
      { icon: ICON.take, label: "내용만 가져오기", description: `${name} 파일의 글을 커서 자리에 넣습니다. 이 탭은 메모 탭으로 남고 ${name} 파일은 바뀌지 않습니다` },
    ]);
    if (choice === 0) await linkShown(picked.path, picked.file);
    else if (choice === 1) options.insert(picked.file.text);
    else cancelled();
  };

  /** SPEC-038 3.3: the text goes to a file picked now and the link moves there. */
  const saveShownAs = async (): Promise<void> => {
    const id = tabs.activeId();
    const link = tabs.link(id);
    if (!link) return;
    const path = await backend.pickSave(link.path);
    if (path === null) return;
    if (linkedIds().some((tab) => tab !== id && samePath(tabs.link(tab)!.path, path))) {
      notify("다른 탭에 링크된 파일입니다", true);
      return;
    }
    if (await write(id, path)) {
      options.recent.remember(path);
      options.changed(id);
      notify(`다른 파일로 링크됨: ${fileName(path)}`);
    }
  };

  return {
    unsaved,
    busy: () => running !== null && !background,
    open: () =>
      alone(undefined, async () => {
        if (options.blocked(tabs.activeId())) return;
        const picked = await pickAndRead();
        if (picked) await offer(picked);
      }),
    openPath: async (path) => {
      // The window comes to the front with the drop; the look at the linked files that
      // starts then must not swallow the file.
      if (running && background) await running.catch(() => undefined);
      await alone(undefined, async () => {
        if (options.blocked(tabs.activeId())) return;
        const picked = await readAt(path);
        if (picked) await offer(picked);
      });
    },
    pressButton: () =>
      alone(undefined, async () => {
        const id = tabs.activeId();
        const link = tabs.link(id);
        if (!link) {
          if (options.blocked(id)) return;
          const empty = tabs.doc(id).length === 0;
          const why = empty ? " (지금은 메모가 비어 있습니다)" : "";
          const picked = await ask("파일과 메모", [
            { icon: ICON.take, label: "내용만 가져오기", description: "파일을 골라 그 글을 커서 자리에 넣습니다. 이 탭은 메모 탭으로 남고 고른 파일은 바뀌지 않습니다" },
            { icon: ICON.link, label: "링크해서 열기", description: "파일을 골라 이 탭과 링크합니다. Ctrl+S로 그 파일에 저장합니다" },
            { icon: ICON.export, label: "내보내고 비우기", description: `메모를 새 파일에 저장하고 이 탭을 비웁니다. 메모 탭으로 남고, 비운 것은 Ctrl+Z로 되돌립니다${why}`, disabled: empty },
            { icon: ICON.saveAs, label: "저장하고 링크", description: `메모를 새 파일에 저장하고 이 탭을 그 파일과 링크합니다${why}`, disabled: empty },
          ]);
          if (picked === null) {
            cancelled();
            return;
          }
          if (picked === 0 || picked === 1) {
            const file = await pickAndRead();
            if (!file) return;
            if (picked === 1) await linkShown(file.path, file.file);
            else options.insert(file.file.text);
            return;
          }
          if (picked !== 2 && picked !== 3) return;
          const path = await backend.pickSave("메모.md");
          if (path === null || tabs.activeId() !== id) return;
          if (linkedIds().some((tab) => samePath(tabs.link(tab)!.path, path))) {
            notify("다른 탭에 링크된 파일입니다", true);
            return;
          }
          options.trim();
          const doc: Text = tabs.doc(id);
          const format: SavedLink = { path, eol: "lf", bom: false, encoding: "utf8" };
          let stamp: FileStamp;
          try {
            stamp = await backend.write(format, doc.toString());
            options.setError(null);
          } catch (error) {
            options.setError(`${fileName(path)}: ${error instanceof Error ? error.message : String(error)}`);
            return;
          }
          if (picked === 3) {
            tabs.setLink(id, { ...format, stamp }, doc);
            unlinked.delete(id);
            options.recent.remember(path);
            options.changed(id);
            notify(`저장하고 링크됨: ${fileName(path)}`);
          } else {
            options.clear();
            notify(`내보냄: ${fileName(path)} · 탭을 비웠습니다`);
          }
          return;
        }
        const name = fileName(link.path);
        const choice = await ask(name, [
          { icon: ICON.saveAs, label: "다른 파일로 저장", description: `지금 내용을 새 파일에 저장하고 이 탭을 그 파일과 링크합니다. ${name} 파일은 마지막으로 저장한 내용 그대로 둡니다` },
          { icon: ICON.unlink, label: "링크 해제", description: `${name} 파일과의 링크를 풀고 이 탭을 비웁니다. ${name} 파일은 지우지 않고 그대로 둡니다` },
        ]);
        if (choice === 1) {
          if (!options.blocked(id)) await release(id, true);
          return;
        }
        if (choice === 0) await saveShownAs();
      }),
    saveAs: () => alone(undefined, saveShownAs),
    unlink: (id) =>
      alone(false, async () => {
        if (options.blocked(id)) return false;
        return release(id, true);
      }),
    backToMemo: () =>
      alone(false, async () => {
        const id = tabs.activeId();
        const link = tabs.link(id);
        if (!link || !tabs.hasMemo(id) || options.blocked(id)) return false;
        const choice = await ask("링크하기 전의 메모가 남아 있습니다", [
          {
            icon: ICON.back,
            label: "메모로 돌아가기",
            description: `${fileName(link.path)} 파일과의 링크를 풀고 링크하기 전의 메모를 되살립니다. ${fileName(link.path)} 파일은 지우거나 바꾸지 않습니다.`,
            warn: tabs.isUnsaved(id) ? "파일에 저장하지 않은 내용은 사라집니다" : undefined,
          },
          { icon: ICON.cancel, label: "링크 유지", description: `${fileName(link.path)} 파일과의 링크를 유지합니다. 지금 탭의 내용을 그대로 표시합니다` },
        ]);
        if (choice !== 0 || !tabs.hasMemo(id)) return false;
        tabs.restoreMemo(id);
        options.changed(id);
        notify("링크를 풀고 메모로 돌아왔습니다");
        return true;
      }),
    canRelink: () => {
      const id = tabs.activeId();
      return unlinked.has(id) && !tabs.link(id) && tabs.doc(id).length === 0;
    },
    relink: () =>
      alone(false, async () => {
        const id = tabs.activeId();
        const path = unlinked.get(id);
        // Only into the tab as the unlink left it: empty and not linked.
        if (path === undefined || tabs.link(id) || tabs.doc(id).length > 0 || options.blocked(id)) return false;
        unlinked.delete(id);
        let file: FileText;
        try {
          file = await backend.read(path);
        } catch (error) {
          notify(readErrorNotice(error), true);
          return false;
        }
        if (tabs.activeId() !== id || tabs.link(id) || tabs.doc(id).length > 0) return false;
        await linkShown(path, file, true);
        return tabs.link(id) !== null;
      }),
    save: () => alone(false, saveShown),
    confirmClose: async () => {
      // 3.6: a press on the close button of a window without focus (always on top) also brings
      // it to the front, which starts the look at the linked files; the close waits for that
      // look instead of being dropped. A flow the user opened (a question) still keeps it open.
      while (running && background) await running.catch(() => undefined);
      return alone(false, async () => {
        const ids = unsaved();
        if (!ids.length) return true;
        tabs.select(ids[0]);
        const choice = await ask(`저장하지 않은 링크 탭이 ${ids.length}개 있습니다`, [
          { icon: ICON.save, label: "저장하고 닫기", description: "고친 내용을 모두 파일에 저장한 뒤 닫습니다" },
          { icon: ICON.discard, label: "버리고 닫기", description: "저장하지 않고 닫습니다. 링크된 파일은 마지막으로 저장한 내용 그대로 둡니다.", warn: "고친 내용은 사라집니다" },
        ]);
        if (choice === null) return false;
        if (choice === 1) return true;
        for (const id of ids) {
          // A file changed outside is not overwritten without a look at it.
          const state = await look(id);
          if (state === "gone") {
            tabs.select(id);
            return false;
          }
          if (state === "changed") {
            tabs.select(id);
            notify("파일이 밖에서 바뀌었습니다. Ctrl+S로 확인해 주세요", true);
            return false;
          }
          if (!(await write(id))) {
            tabs.select(id);
            return false;
          }
        }
        return true;
      });
    },
    checkOutside: () =>
      alone(
        undefined,
        async () => {
          for (const id of linkedIds()) {
            if ((await look(id)) !== "changed" || tabs.isUnsaved(id)) continue;
            if (await reload(id)) notify(`파일이 바뀌어 다시 읽었습니다: ${fileName(tabs.link(id)!.path)}`);
          }
        },
        true,
      ),
  };
}
