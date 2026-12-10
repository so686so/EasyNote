import { describe, expect, it } from "vitest";
import { resolve, SYSTEM_HINT } from "./commands";
import { searchSystem, SYSTEM_COMMANDS, type SystemActions, type SystemId } from "./system";

const NOW = new Date(2026, 11, 4, 9, 5, 7);

/** Actions that note what was run; `off` and `on` say what the app would. */
function actions(off: Partial<Record<SystemId, string>> = {}, on: Partial<Record<SystemId, boolean>> = {}) {
  const ran: string[] = [];
  const all = Object.fromEntries(
    SYSTEM_COMMANDS.map(({ id }) => [
      id,
      {
        off: () => off[id] ?? null,
        ...(id in on ? { on: () => on[id]! } : {}),
        run: () => void ran.push(id),
      },
    ]),
  ) as SystemActions;
  return { all, ran };
}
const ids = (query: string, a = actions().all) => resolve(query, NOW, a).entries.map((entry) => entry.id);

describe("the commands behind > (SPEC-040)", () => {
  it("lists every command for > alone, in the order of the table, and none of the insert commands", () => {
    expect(ids(">")).toEqual(SYSTEM_COMMANDS.map((command) => command.id));
    expect(ids(">")).toHaveLength(26); // SPEC-025 added "settings", SPEC-061 "checkUpdate"
    expect(ids("> ")).toEqual(ids(">"));
  });

  it("leaves them out without >, and tells about > in the empty palette", () => {
    expect(ids("lock")).toEqual([]);
    expect(ids("")).toEqual(["table", "link", "image", "now"]);
    expect(resolve("", NOW, actions().all).hint).toBe(SYSTEM_HINT);
    expect(resolve("ta", NOW, actions().all).hint).toBeUndefined();
    // Without the actions (tests of the insert commands) nothing of this shows.
    expect(resolve("", NOW).hint).toBeUndefined();
    expect(resolve(">", NOW).entries).toEqual([]);
  });

  it("finds by English and 한글 names, with or without the blanks, names that start with it first", () => {
    expect(ids(">lock")).toEqual(["lock", "unlock"]);
    expect(ids("> LOCK")).toEqual(["lock", "unlock"]);
    expect(ids("> 잠금")).toEqual(["unlock", "lock"]);
    expect(ids("> highlight li")).toEqual(["mark"]);
    // SPEC-053: the old key is gone (mark was taken for pin).
    expect(ids("> mark li")).toEqual([]);
    expect(ids("> 줄하이라이트")).toEqual(["mark"]);
    expect(ids("> clear")).toEqual(["clearMarks", "clearPins"]);
    expect(ids("> syntax")).toEqual(["syntaxOff", "syntaxMarkdown", "syntaxCustom"]);
    expect(ids("> 2 > 1")).toEqual([]);
    // SPEC-041
    expect(ids("> about")).toEqual(["about"]);
    expect(ids("> patch")).toEqual(["patchLog"]);
    expect(ids("> 변경")).toEqual(["patchLog"]);
    expect(resolve("> nothing", NOW, actions().all).empty).toBe("일치하는 명령이 없습니다");
  });

  it("reads 한글 typed for an English name as the keys that typed it (SPEC-007)", () => {
    // "lock" typed in 한글 input mode.
    expect(ids("> ㅣㅐ차")).toEqual(["lock", "unlock"]);
  });

  it("is not a sum and not an insert command when > is not the first character", () => {
    expect(ids("2 > 1")).toEqual([]);
  });

  it("shows the shortcut, the state of a switch, and why a command cannot be used", () => {
    const { all } = actions({ unlink: "링크된 탭이 아닙니다" }, { preview: true, wrap: false });
    const by = (id: string) => searchSystem("", all).find((entry) => entry.id === id)!;
    expect(by("mark").preview).toBe("Ctrl+H");
    expect(by("clearMarks").preview).toBe("");
    expect(by("preview").preview).toBe("켜짐 · Ctrl+'");
    expect(by("wrap").preview).toBe("꺼짐 · Alt+Z");
    expect(by("searchTabs").preview).toBe("Ctrl+Shift+F");
    expect([by("unlink").preview, by("unlink").disabled]).toEqual(["링크된 탭이 아닙니다", true]);
    expect(by("lock").disabled).toBe(false);
  });

  it("runs the function of the app and does not touch the text", () => {
    const { all, ran } = actions();
    const [entry] = resolve("> lock", NOW, all).entries;
    expect(entry.edit(undefined as never, NOW)).toBeNull();
    entry.run!();
    expect(ran).toEqual(["lock"]);
  });
});
