import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import type { Tabs, TabLink } from "../tabs/tabs";
import { createLinkController, type LinkBackend } from "./linkController";
import type { FileStamp, FileText, SavedLink } from "./linkFile";

const text = (value: string) => Text.of(value.split("\n"));

/** Five tabs and a disk, as far as the controller uses them. */
function setup(answers: (number | null)[] = []) {
  const docs = Array.from({ length: 5 }, () => text(""));
  const linksOf: (TabLink | null)[] = [null, null, null, null, null];
  const locked = new Set<number>();
  const memos: (Text | null)[] = [null, null, null, null, null];
  let active = 0;
  const disk = new Map<string, { content: string; stamp: FileStamp }>();
  let clock = 1;
  const put = (path: string, content: string) => {
    disk.set(path, { content, stamp: { modified: clock++, size: content.length } });
  };
  const log: string[] = [];
  const asked: string[] = [];
  const picks: (string | null)[] = [];
  /** SPEC-049: the recent files, and what the picker answers (the file dialog when empty). */
  let recent: string[] = [];
  const shownInPicker: string[][] = [];
  const chosen: (string | "other" | null)[] = [];

  const tabs = {
    activeId: () => active,
    select: (id: number) => void (active = id),
    order: () => [0, 1, 2, 3, 4],
    doc: (id: number) => docs[id],
    link: (id: number) => linksOf[id],
    isUnsaved: (id: number) => linksOf[id] !== null && !docs[id].eq(linksOf[id]!.saved),
    snapshot: () => docs.map(() => ({ cursor: 0, protected: false })),
    setContent(id: number, value: string, change: { link: (SavedLink & { stamp: FileStamp | null }) | null; keepMemo?: boolean }) {
      const sameFile = linksOf[id] !== null && change.link !== null && linksOf[id]!.path === change.link.path;
      memos[id] = change.keepMemo ? docs[id] : sameFile ? memos[id] : null;
      docs[id] = text(value);
      linksOf[id] = change.link ? { ...change.link, saved: docs[id] } : null;
    },
    markSaved(id: number, doc: Text, stamp: FileStamp | null, path?: string, utf8?: boolean) {
      const link = linksOf[id]!;
      if (utf8) link.encoding = "utf8";
      link.saved = doc;
      link.stamp = stamp;
      if (path !== undefined) {
        link.path = path;
        memos[id] = null;
      }
    },
    hasMemo: (id: number) => memos[id] !== null,
    restoreMemo(id: number) {
      docs[id] = memos[id]!;
      memos[id] = null;
      linksOf[id] = null;
    },
    setLink(id: number, link: (SavedLink & { stamp: FileStamp | null }) | null, saved?: Text) {
      memos[id] = null;
      linksOf[id] = link ? { ...link, saved: saved ?? docs[id] } : null;
    },
  } as unknown as Tabs;

  const backend: LinkBackend = {
    pickOpen: async () => picks.shift() ?? null,
    pickSave: async () => picks.shift() ?? null,
    async read(path): Promise<FileText> {
      const file = disk.get(path);
      if (!file) throw new Error("not found");
      if (file.content === "<binary>") throw new Error("not-text");
      return { text: file.content, eol: "lf", bom: false, encoding: path.startsWith("K:") ? "cp949" : "utf8", stamp: file.stamp };
    },
    async write(link, value) {
      if (link.path.startsWith("R:")) throw new Error("read only");
      if (link.encoding === "cp949" && value.includes("😀")) throw new Error("not-cp949");
      put(link.path, value);
      return disk.get(link.path)!.stamp;
    },
    stat: async (path) => disk.get(path)?.stamp ?? null,
  };

  const controller = createLinkController({
    tabs,
    backend,
    ask: async (about) => {
      asked.push(about);
      return answers.length ? answers.shift()! : null;
    },
    notify: (note, warn) => log.push(warn ? `! ${note}` : note),
    blocked: (id) => {
      if (locked.has(id)) log.push("locked");
      return locked.has(id);
    },
    insert: (value) => {
      docs[active] = text(docs[active].toString() + value);
      log.push("inserted");
    },
    trim: () => 0,
    clear: () => {
      docs[active] = text("");
      log.push("cleared");
    },
    stored: () => {},
    changed: (id) => log.push(`changed ${id}`),
    setError: (message) => log.push(`error ${message}`),
    recent: {
      list: () => recent,
      remember: (path) => void (recent = [path, ...recent.filter((item) => item.toLowerCase() !== path.toLowerCase())].slice(0, 10)),
      forget: (paths) => void (recent = recent.filter((item) => !paths.includes(item))),
    },
    chooseRecent: async (paths) => {
      shownInPicker.push(paths);
      return chosen.length ? chosen.shift()! : "other";
    },
  });
  const type = (id: number, value: string) => void (docs[id] = text(value));
  return {
    controller, tabs, disk, put, picks, log, asked, answers, locked, type, shownInPicker, chosen,
    recent: () => recent,
    setRecent: (list: string[]) => void (recent = list),
    content: (id: number) => docs[id].toString(),
  };
}

/** A controller on the disk of `s` whose question stays open until `hold` lets it go. */
function createHeldQuestion(s: ReturnType<typeof setup>, hold: (resolve: (choice: number | null) => void) => void) {
  const asked: string[] = [];
  const controller = createLinkController({
    tabs: s.tabs,
    backend: {
      pickOpen: async () => null,
      pickSave: async () => null,
      read: async (path) => ({ text: s.disk.get(path)!.content, eol: "lf", bom: false, encoding: "utf8", stamp: s.disk.get(path)!.stamp }),
      write: async (link) => s.disk.get(link.path)!.stamp,
      stat: async (path) => s.disk.get(path)?.stamp ?? null,
    },
    ask: (about) => {
      asked.push(about);
      return new Promise<number | null>(hold);
    },
    notify: () => {},
    blocked: () => false,
    insert: () => {},
    trim: () => 0,
    clear: () => {},
    stored: () => {},
    changed: () => {},
    setError: () => {},
    recent: { list: () => [], remember: () => {}, forget: () => {} },
    chooseRecent: async () => "other",
  });
  return { controller, asked };
}

describe("opening a file (SPEC-038 3.1)", () => {
  it("links an empty tab to the file picked", async () => {
    const s = setup([0]);
    s.put("C:\\a.md", "hello\nworld");
    s.picks.push("C:\\a.md");
    await s.controller.open();
    expect(s.content(0)).toBe("hello\nworld");
    expect(s.tabs.link(0)?.path).toBe("C:\\a.md");
    expect(s.tabs.isUnsaved(0)).toBe(false);
    expect(s.log).toEqual(["changed 0", "링크됨: a.md"]);
  });

  it("takes only the text with the second choice", async () => {
    const s = setup([1]);
    s.put("C:\\a.md", "hello");
    s.type(0, "memo ");
    s.picks.push("C:\\a.md");
    await s.controller.open();
    expect(s.content(0)).toBe("memo hello");
    expect(s.tabs.link(0)).toBeNull();
  });

  it("asks before a memo is replaced, and keeps it when the answer is no", async () => {
    const s = setup([0, 1]);
    s.put("C:\\a.md", "file");
    s.type(0, "my memo");
    s.picks.push("C:\\a.md");
    await s.controller.open();
    expect(s.asked[1]).toContain("메모는 사라집니다");
    expect(s.content(0)).toBe("my memo");
    expect(s.tabs.link(0)).toBeNull();
    // The button: "link and open" of its four choices, then the question about the memo.
    s.answers.push(1, 0);
    s.picks.push("C:\\a.md");
    await s.controller.pressButton();
    expect(s.asked).toHaveLength(4);
    expect(s.content(0)).toBe("file");
  });

  it("links nothing when the dialog or the popup is closed, and says so (SPEC-049 3.5)", async () => {
    const s = setup();
    await s.controller.open();
    expect(s.log).toEqual(["링크를 취소했습니다"]);
    s.put("C:\\a.md", "file");
    s.picks.push("C:\\a.md");
    await s.controller.open();
    expect(s.tabs.link(0)).toBeNull();
    expect(s.log).toEqual(["링크를 취소했습니다", "링크를 취소했습니다"]);
  });

  it("tells why a file was not opened", async () => {
    const s = setup();
    s.put("C:\\p.png", "<binary>");
    s.picks.push("C:\\p.png");
    await s.controller.open();
    expect(s.log).toEqual(["! 글로 읽을 수 없는 파일입니다 (UTF-8, UTF-16, CP949가 아닙니다)"]);
    expect(s.asked).toEqual([]);
  });

  it("goes to the tab that already has the file instead of linking it twice", async () => {
    const s = setup([0, 0]);
    s.put("C:\\a.md", "file");
    s.picks.push("C:\\a.md", "C:\\a.md");
    await s.controller.open();
    s.tabs.select(2);
    await s.controller.open();
    expect(s.tabs.activeId()).toBe(0);
    expect(s.tabs.link(2)).toBeNull();
    expect(s.log.at(-1)).toBe("이미 1번 탭에 링크된 파일입니다");
  });

  it("does nothing on a locked tab", async () => {
    const s = setup([0]);
    s.locked.add(0);
    s.picks.push("C:\\a.md");
    await s.controller.open();
    await s.controller.pressButton();
    expect(s.log).toEqual(["locked", "locked"]);
    expect(s.picks).toHaveLength(1);
  });
});

async function linked(answers: (number | null)[] = []) {
  const s = setup([0]);
  s.put("C:\\a.md", "one");
  s.picks.push("C:\\a.md");
  await s.controller.open();
  s.log.length = 0;
  s.asked.length = 0;
  s.answers.push(...answers);
  return s;
}

describe("saving (SPEC-038 3.2)", () => {
  it("writes the file only when asked to", async () => {
    const s = await linked();
    s.type(0, "one two");
    expect(s.tabs.isUnsaved(0)).toBe(true);
    expect(s.disk.get("C:\\a.md")?.content).toBe("one");
    expect(await s.controller.save()).toBe(true);
    expect(s.disk.get("C:\\a.md")?.content).toBe("one two");
    expect(s.tabs.isUnsaved(0)).toBe(false);
    expect(s.log).toEqual(["error null", "파일에 저장됨"]);
  });

  it("asks when the file was changed outside: overwrite, reload or leave", async () => {
    const s = await linked([null, 0, 1]);
    s.type(0, "mine");
    s.put("C:\\a.md", "theirs");
    expect(await s.controller.save()).toBe(false);
    expect(s.disk.get("C:\\a.md")?.content).toBe("theirs");
    expect(await s.controller.save()).toBe(true);
    expect(s.disk.get("C:\\a.md")?.content).toBe("mine");
    s.type(0, "mine again");
    s.put("C:\\a.md", "theirs again");
    expect(await s.controller.save()).toBe(true);
    expect(s.content(0)).toBe("theirs again");
    expect(s.tabs.isUnsaved(0)).toBe(false);
  });

  it("turns the tab of a file that was deleted outside into a memo with its text", async () => {
    let s = await linked();
    s.disk.delete("C:\\a.md");
    s.type(0, "still here");
    expect(await s.controller.save()).toBe(false);
    expect(s.disk.has("C:\\a.md")).toBe(false);
    expect(s.tabs.link(0)).toBeNull();
    expect(s.content(0)).toBe("still here");
    expect(s.log).toEqual(["changed 0", "! 파일이 없어져 메모로 바꿨습니다: a.md"]);

    // When the window comes back, with or without changes of its own.
    s = await linked();
    s.disk.delete("C:\\a.md");
    await s.controller.checkOutside();
    expect(s.tabs.link(0)).toBeNull();
    expect(s.content(0)).toBe("one");

    // The X does not empty it, and closing the window waits.
    s = await linked();
    s.disk.delete("C:\\a.md");
    expect(await s.controller.unlink(0)).toBe(true);
    expect(s.content(0)).toBe("one");
    s = await linked([0]);
    s.type(0, "edited");
    s.disk.delete("C:\\a.md");
    expect(await s.controller.confirmClose()).toBe(false);
    expect(s.tabs.link(0)).toBeNull();
    expect(s.content(0)).toBe("edited");
  });

  it("reports a failed save and keeps the tab unsaved", async () => {
    const s = setup([0]);
    s.put("R:\\a.md", "one");
    s.picks.push("R:\\a.md");
    await s.controller.open();
    s.type(0, "two");
    expect(await s.controller.save()).toBe(false);
    expect(s.tabs.isUnsaved(0)).toBe(true);
    expect(s.log.at(-1)).toBe("error a.md: read only");
  });

  it("follows a file that changed outside while the tab has no changes of its own", async () => {
    const s = await linked();
    s.put("C:\\a.md", "changed outside");
    await s.controller.checkOutside();
    expect(s.content(0)).toBe("changed outside");
    expect(s.log.at(-1)).toBe("파일이 바뀌어 다시 읽었습니다: a.md");
    s.type(0, "mine");
    s.put("C:\\a.md", "changed again");
    await s.controller.checkOutside();
    expect(s.content(0)).toBe("mine");
  });
});

describe("a CP949 file (SPEC-038 3.7)", () => {
  const korean = async (answers: (number | null)[]) => {
    const s = setup([0, ...answers]);
    s.put("K:\\k.txt", "한글");
    s.picks.push("K:\\k.txt");
    await s.controller.open();
    return s;
  };

  it("says so when it is linked, and is saved as it is", async () => {
    const s = await korean([]);
    expect(s.log.at(-1)).toBe("링크됨: k.txt (CP949)");
    s.type(0, "한글 메모");
    expect(await s.controller.save()).toBe(true);
    expect(s.tabs.link(0)?.encoding).toBe("cp949");
    expect(s.asked).toHaveLength(1);
  });

  it("asks before a character it cannot hold turns the file into UTF-8", async () => {
    const s = await korean([null, 1, 0]);
    s.type(0, "한글 😀");
    expect(await s.controller.save()).toBe(false);
    expect(await s.controller.save()).toBe(false);
    expect(s.disk.get("K:\\k.txt")?.content).toBe("한글");
    expect(s.tabs.isUnsaved(0)).toBe(true);
    expect(await s.controller.save()).toBe(true);
    expect(s.disk.get("K:\\k.txt")?.content).toBe("한글 😀");
    expect(s.tabs.link(0)?.encoding).toBe("utf8");
    expect(s.tabs.isUnsaved(0)).toBe(false);
  });
});

describe("unlinking and linking to another file (SPEC-038 3.3, 3.4)", () => {
  it("unlinks a saved tab at once and empties it; the file stays", async () => {
    const s = await linked();
    expect(await s.controller.unlink(0)).toBe(true);
    expect(s.tabs.link(0)).toBeNull();
    expect(s.content(0)).toBe("");
    expect(s.disk.get("C:\\a.md")?.content).toBe("one");
    expect(s.asked).toEqual([]);
  });

  it("asks about unsaved changes: save, discard or stay", async () => {
    let s = await linked([null]);
    s.type(0, "edited");
    expect(await s.controller.unlink(0)).toBe(false);
    expect(s.tabs.link(0)).not.toBeNull();
    expect(s.content(0)).toBe("edited");

    s = await linked([0]);
    s.type(0, "edited");
    expect(await s.controller.unlink(0)).toBe(true);
    expect(s.disk.get("C:\\a.md")?.content).toBe("edited");

    s = await linked([1]);
    s.type(0, "edited");
    expect(await s.controller.unlink(0)).toBe(true);
    expect(s.disk.get("C:\\a.md")?.content).toBe("one");
    expect(s.content(0)).toBe("");
  });

  it("stays linked when 'save and unlink' cannot save", async () => {
    const s = setup([0, 0]);
    s.put("R:\\a.md", "one");
    s.picks.push("R:\\a.md");
    await s.controller.open();
    s.type(0, "two");
    expect(await s.controller.unlink(0)).toBe(false);
    expect(s.content(0)).toBe("two");
  });

  it("links to another file with the button: saved there, the old file untouched", async () => {
    const s = await linked([0]);
    s.type(0, "newer");
    s.picks.push("C:\\b.md");
    await s.controller.pressButton();
    expect(s.tabs.link(0)?.path).toBe("C:\\b.md");
    expect(s.disk.get("C:\\b.md")?.content).toBe("newer");
    expect(s.disk.get("C:\\a.md")?.content).toBe("one");
    expect(s.tabs.isUnsaved(0)).toBe(false);
  });

  it("saves to another file without the question, for the palette (SPEC-040)", async () => {
    const s = await linked();
    s.type(0, "newer");
    s.picks.push("C:/b.md");
    await s.controller.saveAs();
    expect(s.asked.length).toBe(0);
    expect(s.tabs.link(0)?.path).toBe("C:/b.md");
    expect(s.disk.get("C:/b.md")?.content).toBe("newer");
    s.tabs.select(1);
    await s.controller.saveAs();
    expect(s.tabs.link(1)).toBeNull();
  });

  it("unlinks with the second choice of the button", async () => {
    const s = await linked([1]);
    await s.controller.pressButton();
    expect(s.tabs.link(0)).toBeNull();
  });

  it("opening another file in a linked tab asks about its unsaved changes first", async () => {
    const s = await linked([0, null]);
    s.put("C:\\b.md", "bee");
    s.type(0, "edited");
    s.picks.push("C:\\b.md");
    await s.controller.open();
    expect(s.tabs.link(0)?.path).toBe("C:\\a.md");
    s.answers.push(0, 1);
    s.picks.push("C:\\b.md");
    await s.controller.open();
    expect(s.tabs.link(0)?.path).toBe("C:\\b.md");
    expect(s.content(0)).toBe("bee");
    expect(s.disk.get("C:\\a.md")?.content).toBe("one");
  });
});

describe("the link button of a memo tab (SPEC-038 3.3)", () => {
  it("offers four choices; the two that save need a memo", async () => {
    const s = setup();
    const offered: boolean[][] = [];
    const controller = createLinkController({
      tabs: s.tabs,
      backend: { pickOpen: async () => null, pickSave: async () => null } as unknown as LinkBackend,
      ask: async (_about, choices) => {
        offered.push(choices.map((choice) => !choice.disabled));
        return null;
      },
      notify: () => {},
      blocked: () => false,
      insert: () => {},
      trim: () => 0,
      clear: () => {},
      stored: () => {},
      changed: () => {},
      setError: () => {},
      recent: { list: () => [], remember: () => {}, forget: () => {} },
      chooseRecent: async () => "other",
    });
    await controller.pressButton();
    s.type(0, "memo");
    await controller.pressButton();
    expect(offered).toEqual([
      [true, true, false, false],
      [true, true, true, true],
    ]);
  });

  it("takes only the text of a file", async () => {
    const s = setup([0]);
    s.put("C:\\a.md", "hello");
    s.picks.push("C:\\a.md");
    await s.controller.pressButton();
    expect(s.content(0)).toBe("hello");
    expect(s.tabs.link(0)).toBeNull();
  });

  it("exports the memo and empties the tab, which stays a memo tab", async () => {
    const s = setup([2]);
    s.type(0, "my memo");
    s.picks.push("C:\\out.md");
    await s.controller.pressButton();
    expect(s.disk.get("C:\\out.md")?.content).toBe("my memo");
    expect(s.content(0)).toBe("");
    expect(s.tabs.link(0)).toBeNull();
    expect(s.log).toEqual(["error null", "cleared", "내보냄: out.md · 탭을 비웠습니다"]);
  });

  it("saves the memo to a file and links the tab to it, text unchanged", async () => {
    const s = setup([3]);
    s.type(0, "my memo");
    s.picks.push("C:\\out.md");
    await s.controller.pressButton();
    expect(s.disk.get("C:\\out.md")?.content).toBe("my memo");
    expect(s.content(0)).toBe("my memo");
    expect(s.tabs.link(0)?.path).toBe("C:\\out.md");
    expect(s.tabs.isUnsaved(0)).toBe(false);
  });

  it("keeps the memo when the file cannot be written or the dialog is closed", async () => {
    const s = setup([2, 3, 2]);
    s.type(0, "my memo");
    s.picks.push("R:\\out.md", "R:\\out.md");
    await s.controller.pressButton();
    await s.controller.pressButton();
    await s.controller.pressButton();
    expect(s.content(0)).toBe("my memo");
    expect(s.tabs.link(0)).toBeNull();
    expect(s.log).toEqual(["error out.md: read only", "error out.md: read only"]);
  });

  it("does not write over a file that another tab is linked to", async () => {
    const s = await linked([3]);
    s.tabs.select(1);
    s.type(1, "memo");
    s.picks.push("c:\\A.md");
    await s.controller.pressButton();
    expect(s.disk.get("C:\\a.md")?.content).toBe("one");
    expect(s.tabs.link(1)).toBeNull();
    expect(s.log).toEqual(["! 다른 탭에 링크된 파일입니다"]);
  });
});

describe("back to the memo a file took the place of (SPEC-038 3.8)", () => {
  const over = async (answers: (number | null)[]) => {
    const s = setup([0, 0, ...answers]);
    s.put("C:\\a.md", "file");
    s.type(0, "my memo");
    s.picks.push("C:\\a.md");
    await s.controller.open();
    s.log.length = 0;
    return s;
  };

  it("unlinks and brings the memo back; the file stays", async () => {
    const s = await over([0]);
    expect(await s.controller.backToMemo()).toBe(true);
    expect(s.content(0)).toBe("my memo");
    expect(s.tabs.link(0)).toBeNull();
    expect(s.disk.get("C:\\a.md")?.content).toBe("file");
    expect(s.log).toEqual(["changed 0", "링크를 풀고 메모로 돌아왔습니다"]);
    // Only once.
    expect(await s.controller.backToMemo()).toBe(false);
  });

  it("changes nothing with the other choice or Esc, and can be asked again", async () => {
    const s = await over([1, null, 0]);
    expect(await s.controller.backToMemo()).toBe(false);
    expect(await s.controller.backToMemo()).toBe(false);
    expect(s.content(0)).toBe("file");
    expect(await s.controller.backToMemo()).toBe(true);
  });

  it("survives a save and a reload of the file, not a move to another file", async () => {
    let s = await over([0]);
    s.type(0, "file edited");
    await s.controller.save();
    s.put("C:\\a.md", "changed outside");
    await s.controller.checkOutside();
    expect(await s.controller.backToMemo()).toBe(true);
    expect(s.content(0)).toBe("my memo");

    s = await over([0]);
    s.picks.push("C:\\b.md");
    await s.controller.pressButton();
    expect(s.tabs.link(0)?.path).toBe("C:\\b.md");
    expect(await s.controller.backToMemo()).toBe(false);
  });

  it("is not offered for a tab that was empty, was unlinked, or is locked", async () => {
    let s = await linked();
    expect(await s.controller.backToMemo()).toBe(false);
    s = await over([]);
    await s.controller.unlink(0);
    expect(await s.controller.backToMemo()).toBe(false);
    s = await over([0]);
    s.locked.add(0);
    expect(await s.controller.backToMemo()).toBe(false);
    expect(s.asked).toHaveLength(2);
  });
});

describe("closing the window (SPEC-038 3.6)", () => {
  it("closes without a question when nothing is unsaved", async () => {
    const s = await linked();
    expect(await s.controller.confirmClose()).toBe(true);
    expect(s.asked).toEqual([]);
  });

  it("saves all, discards, or stays open", async () => {
    let s = await linked([null]);
    s.type(0, "edited");
    expect(await s.controller.confirmClose()).toBe(false);

    s = await linked([1]);
    s.type(0, "edited");
    expect(await s.controller.confirmClose()).toBe(true);
    expect(s.disk.get("C:\\a.md")?.content).toBe("one");

    s = await linked([0]);
    s.type(0, "edited");
    expect(await s.controller.confirmClose()).toBe(true);
    expect(s.disk.get("C:\\a.md")?.content).toBe("edited");
  });

  it("stays open when a file changed outside would be overwritten", async () => {
    const s = await linked([0]);
    s.type(0, "edited");
    s.put("C:\\a.md", "theirs");
    expect(await s.controller.confirmClose()).toBe(false);
    expect(s.disk.get("C:\\a.md")?.content).toBe("theirs");
  });

  it("waits for the look at the linked files that the press on the close button starts", async () => {
    // Always on top, another program in front: the press brings the window to the front first.
    let s = await linked();
    const look = s.controller.checkOutside();
    expect(await s.controller.confirmClose()).toBe(true);
    await look;

    s = await linked([1]);
    s.type(0, "edited");
    const again = s.controller.checkOutside();
    expect(await s.controller.confirmClose()).toBe(true);
    expect(s.asked).toEqual(["저장하지 않은 링크 탭이 1개 있습니다"]);
    await again;
  });

  it("stays open while a question the user opened is still on screen", async () => {
    const s = setup();
    s.put("C:/a.md", "text");
    let answer!: (choice: number | null) => void;
    const held = createHeldQuestion(s, (resolve) => (answer = resolve));
    const first = held.controller.openPath("C:/a.md");
    await Promise.resolve();
    await Promise.resolve();
    expect(held.controller.busy()).toBe(true);
    expect(await held.controller.confirmClose()).toBe(false);
    answer(null);
    await first;
    expect(await held.controller.confirmClose()).toBe(true);
  });
});

describe("back to the file after an unlink (SPEC-038 3.9)", () => {
  it("links the emptied tab to the same file again, read anew", async () => {
    const s = await linked();
    await s.controller.unlink(0);
    expect(s.content(0)).toBe("");
    expect(s.controller.canRelink()).toBe(true);
    s.put("C:\\a.md", "newer on disk");
    s.log.length = 0;
    expect(await s.controller.relink()).toBe(true);
    expect(s.tabs.link(0)?.path).toBe("C:\\a.md");
    expect(s.content(0)).toBe("newer on disk");
    expect(s.log).toEqual(["changed 0", "다시 링크됨: a.md"]);
    // Only once.
    expect(s.controller.canRelink()).toBe(false);
    expect(await s.controller.relink()).toBe(false);
  });

  it("is not offered once something is in the tab, on another tab, or without an unlink", async () => {
    let s = await linked();
    expect(s.controller.canRelink()).toBe(false);
    await s.controller.unlink(0);
    s.type(0, "typed after");
    expect(s.controller.canRelink()).toBe(false);
    expect(await s.controller.relink()).toBe(false);
    expect(s.content(0)).toBe("typed after");
    s = await linked();
    await s.controller.unlink(0);
    s.tabs.select(1);
    expect(s.controller.canRelink()).toBe(false);
  });

  it("says so when the file is gone, and leaves the tab empty", async () => {
    const s = await linked();
    await s.controller.unlink(0);
    s.disk.delete("C:\\a.md");
    s.log.length = 0;
    expect(await s.controller.relink()).toBe(false);
    expect(s.tabs.link(0)).toBeNull();
    expect(s.content(0)).toBe("");
    expect(s.log).toHaveLength(1);
    expect(s.log[0].startsWith("! ")).toBe(true);
  });

  it("does nothing on a locked tab", async () => {
    const s = await linked();
    await s.controller.unlink(0);
    s.locked.add(0);
    expect(await s.controller.relink()).toBe(false);
    expect(s.tabs.link(0)).toBeNull();
  });
});

describe("a file dropped on the window (SPEC-039)", () => {
  it("asks the same question as Ctrl+O and links the tab", async () => {
    const s = setup([0]);
    s.put("C:/notes/a.md", "from the file");
    await s.controller.openPath("C:/notes/a.md");
    expect(s.asked).toEqual(["a.md"]);
    expect(s.tabs.link(0)?.path).toBe("C:/notes/a.md");
    expect(s.content(0)).toBe("from the file");
  });

  it("only takes the text when asked to", async () => {
    const s = setup([1]);
    s.put("C:/notes/a.md", " more");
    s.type(0, "memo");
    await s.controller.openPath("C:/notes/a.md");
    expect(s.tabs.link(0)).toBeNull();
    expect(s.content(0)).toBe("memo more");
  });

  it("does nothing on a locked tab and tells about a file that is not text", async () => {
    const s = setup([0]);
    s.put("C:/a.md", "text");
    s.put("C:/a.png", "<binary>");
    s.locked.add(0);
    await s.controller.openPath("C:/a.md");
    expect(s.asked).toEqual([]);
    expect(s.log).toEqual(["locked"]);
    s.locked.clear();
    await s.controller.openPath("C:/a.png");
    expect(s.asked).toEqual([]);
    expect(s.log.at(-1)).toMatch(/^! 글로 읽을 수 없는 파일/);
  });

  it("is ignored while another question is open, and says so", async () => {
    const s = setup();
    s.put("C:/a.md", "text");
    s.put("C:/b.md", "other");
    let answer!: (choice: number | null) => void;
    const held = createHeldQuestion(s, (resolve) => (answer = resolve));
    const first = held.controller.openPath("C:/a.md");
    await Promise.resolve();
    await Promise.resolve();
    expect(held.controller.busy()).toBe(true);
    await held.controller.openPath("C:/b.md");
    answer(null);
    await first;
    expect(held.asked).toEqual(["a.md"]);
    expect(held.controller.busy()).toBe(false);
  });

  it("waits for the look at the linked files that the window coming to the front starts", async () => {
    const s = setup([0, 1]);
    s.put("C:/linked.md", "one");
    s.put("C:/a.md", " dropped");
    await s.controller.openPath("C:/linked.md");
    s.tabs.select(1);
    const look = s.controller.checkOutside();
    expect(s.controller.busy()).toBe(false);
    await s.controller.openPath("C:/a.md");
    await look;
    expect(s.content(1)).toBe(" dropped");
  });
});

describe("the picker of recent files (SPEC-049)", () => {
  it("remembers every link, newest first, but not a file whose text was only taken", async () => {
    const s = setup([0, 0, 1]);
    s.put("C:\\a.md", "a");
    s.put("C:\\b.md", "b");
    s.put("C:\\c.md", "c");
    s.picks.push("C:\\a.md");
    await s.controller.open();
    s.tabs.select(1);
    s.picks.push("C:\\b.md");
    await s.controller.open();
    s.tabs.select(2);
    s.picks.push("C:\\c.md");
    await s.controller.open();
    expect(s.recent()).toEqual(["C:\\b.md", "C:\\a.md"]);
  });

  it("offers recent files that are not linked now, and skips the dialog for one picked", async () => {
    const s = setup([0, 0]);
    s.put("C:\\a.md", "a");
    s.put("C:\\b.md", "bee");
    s.put("C:\\c.md", "c");
    s.setRecent(["C:\\a.md", "C:\\b.md", "C:\\c.md"]);
    s.picks.push("C:\\a.md");
    await s.controller.open();
    expect(s.shownInPicker[0]).toEqual(["C:\\a.md", "C:\\b.md", "C:\\c.md"]);
    expect(s.tabs.link(0)?.path).toBe("C:\\a.md");
    s.tabs.select(1);
    s.chosen.push("C:\\b.md");
    await s.controller.open();
    expect(s.shownInPicker[1]).toEqual(["C:\\b.md", "C:\\c.md"]);
    expect(s.tabs.link(1)?.path).toBe("C:\\b.md");
    expect(s.content(1)).toBe("bee");
    expect(s.picks).toEqual([]);
    expect(s.recent()[0]).toBe("C:\\b.md");
  });

  it("shows at most five, forgets the files that are gone, and opens the dialog when none is left", async () => {
    const s = setup([0]);
    const paths = Array.from({ length: 8 }, (_, i) => `C:\\n${i}.md`);
    for (const path of paths.slice(2)) s.put(path, "x");
    s.setRecent(paths);
    s.chosen.push(null);
    await s.controller.open();
    expect(s.shownInPicker[0]).toEqual(paths.slice(2, 7));
    expect(s.recent()).toEqual(paths.slice(2));
    expect(s.asked).toEqual([]);
    s.setRecent(["C:\\gone.md"]);
    s.put("C:\\d.md", "d");
    s.picks.push("C:\\d.md");
    await s.controller.open();
    expect(s.shownInPicker).toHaveLength(1);
    expect(s.recent()).toEqual(["C:\\d.md"]);
  });

  it("the link button links or takes the text of the file picked in it", async () => {
    const s = setup([1, 0]);
    s.put("C:\\a.md", "hello");
    s.setRecent(["C:\\a.md"]);
    s.chosen.push("C:\\a.md");
    await s.controller.pressButton();
    expect(s.tabs.link(0)?.path).toBe("C:\\a.md");
    s.tabs.select(1);
    s.put("C:\\b.md", "bee");
    s.setRecent(["C:\\b.md", "C:\\a.md"]);
    s.chosen.push("C:\\b.md");
    await s.controller.pressButton();
    expect(s.tabs.link(1)).toBeNull();
    expect(s.content(1)).toBe("bee");
    expect(s.recent()[0]).toBe("C:\\b.md");
  });

  it("links nothing when the picker is closed and says so; nothing at all on a locked tab", async () => {
    const s = setup();
    s.put("C:\\a.md", "a");
    s.setRecent(["C:\\a.md"]);
    s.chosen.push(null);
    await s.controller.open();
    expect(s.asked).toEqual([]);
    expect(s.content(0)).toBe("");
    expect(s.log).toEqual(["링크를 취소했습니다"]);
    s.locked.add(0);
    await s.controller.open();
    expect(s.shownInPicker).toHaveLength(1);
    expect(s.log).toEqual(["링크를 취소했습니다", "locked"]);
  });

  it("says the link was cancelled when the four choices of the link button are closed, or the picker after them", async () => {
    const s = setup([null, 1]);
    await s.controller.pressButton();
    expect(s.log).toEqual(["링크를 취소했습니다"]);
    s.put("C:\\a.md", "a");
    s.setRecent(["C:\\a.md"]);
    s.chosen.push(null);
    await s.controller.pressButton();
    expect(s.log).toEqual(["링크를 취소했습니다", "링크를 취소했습니다"]);
    expect(s.tabs.link(0)).toBeNull();
  });

  it("stays quiet when a save dialog of the link button is closed", async () => {
    const s = setup([3]);
    s.type(0, "memo");
    await s.controller.pressButton();
    expect(s.log).toEqual([]);
  });

  it("says the link was cancelled when the choice for a dropped file is closed", async () => {
    const s = setup([null]);
    s.put("C:\\a.md", "a");
    await s.controller.openPath("C:\\a.md");
    expect(s.log).toEqual(["링크를 취소했습니다"]);
  });

  it("an unlinked file comes back as the top choice, also one linked before the list", async () => {
    const s = setup([0]);
    s.put("C:\\a.md", "a");
    s.put("C:\\b.md", "b");
    s.picks.push("C:\\a.md");
    await s.controller.open();
    s.setRecent(["C:\\b.md"]);
    await s.controller.unlink(0);
    expect(s.recent()).toEqual(["C:\\a.md", "C:\\b.md"]);
    s.setRecent(["C:\\b.md", "C:\\a.md"]);
    await s.controller.relink();
    expect(s.tabs.link(0)?.path).toBe("C:\\a.md");
    expect(s.recent()[0]).toBe("C:\\a.md");
  });
});
