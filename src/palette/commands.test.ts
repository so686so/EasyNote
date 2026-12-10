import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { COMMANDS, nowText, resolve, searchCommands } from "./commands";

const NOW = new Date(2026, 11, 4, 9, 5, 7);
const ids = (query: string) => resolve(query, NOW).entries.map((entry) => entry.id);
const put = (query: string, doc = "") => {
  const state = EditorState.create({ doc, selection: { anchor: doc.length } });
  const spec = resolve(query, NOW).entries[0].edit(state, NOW);
  return state.update(spec!).state.doc.toString();
};

describe("palette commands (SPEC-005 3.2, 3.3)", () => {
  it("offers the table, link, image and now, in that order", () => {
    expect(COMMANDS.map((command) => command.id)).toEqual(["table", "link", "image", "now"]);
    expect(ids("")).toEqual(["table", "link", "image", "now"]);
  });
  it("finds by English and 한글 names, any case", () => {
    expect(ids(" TA ")).toEqual(["table"]);
    expect(ids("표")).toEqual(["table"]);
    expect(ids("링크")).toEqual(["link"]);
    expect(ids("이미지")).toEqual(["image"]);
    expect(ids("지금")).toEqual(["now"]);
  });
  it("finds the time by now, date and time and shows the name that was typed", () => {
    for (const word of ["now", "date", "time"]) {
      const [entry] = searchCommands(word, NOW);
      expect([entry.id, entry.key, entry.preview]).toEqual(["now", word, "2026-12-04 09:05:07"]);
    }
    expect(put("date", "at ")).toBe("at 2026-12-04 09:05:07");
    expect(nowText(new Date(2026, 0, 2, 3, 4, 5))).toBe("2026-01-02 03:04:05");
  });
  it("puts names that start with the text before names that hold it", () => {
    expect(ids("i")).toEqual(["image", "link", "now"]);
    expect(ids("zzz")).toEqual([]);
    expect(resolve("zzz", NOW).empty).toBe("일치하는 항목이 없습니다");
  });
  it("reads a table size as 4x3 or 4 3 and keeps it in range", () => {
    const preview = (query: string) => resolve(query, NOW).entries[0]?.preview;
    expect(preview("table")).toBe("3열 × 3줄");
    expect(preview("table 3 99")).toBe("3열 × 20줄");
    expect(preview("table 4x3")).toBe("4열 × 3줄");
    expect(preview("table 3 5")).toBe("3열 × 5줄");
    expect(preview("표 2 x 5")).toBe("2열 × 5줄");
    expect(preview("table 99x0")).toBe("10열 × 1줄");
    expect(ids("table 3")).toEqual([]);
    expect(ids("table abc")).toEqual([]);
    expect(ids("link 2 2")).toEqual([]);
    expect(put("table 2 1")).toBe("|     |     |\n| --- | --- |");
    expect(put("table 2 2")).toBe("|     |     |\n| --- | --- |\n|     |     |");
  });
});

describe("한글 typed for English names (SPEC-007)", () => {
  it("reads the keys when the 한글 itself finds nothing", () => {
    expect(ids("ㅅ뮤ㅣㄷ")).toEqual(["table"]);
    expect(ids("ㅅ뮤")).toEqual(["table"]);
    expect(ids("ㅜㅐㅈ")).toEqual(["now"]);
    expect(ids("ㅣㅑㅜㅏ")).toEqual(["link"]);
    expect(resolve("ㅅ뮤ㅣㄷ 3 5", NOW).entries[0].preview).toBe("3열 × 5줄");
  });
  it("keeps 한글 names first", () => {
    expect(ids("표")).toEqual(["table"]);
    expect(ids("ㅋㅋㅋ")).toEqual([]);
  });
});

describe("sums (SPEC-006)", () => {
  it("offers the result and the sum with its result", () => {
    const { entries } = resolve("3+4*2", NOW);
    expect(entries.map((entry) => [entry.name, entry.preview])).toEqual([
      ["계산 결과", "11"],
      ["식과 결과", "3+4*2 = 11"],
    ]);
    expect(put("3+4*2", "sum: ")).toBe("sum: 11");
    expect(put("(1+2)*3=")).toBe("9");
  });
  it("says why there is no result", () => {
    expect(resolve("3/0", NOW)).toEqual({ entries: [], empty: "0으로 나눌 수 없습니다" });
    expect(resolve("3+", NOW)).toEqual({ entries: [], empty: "계산할 수 없는 식입니다" });
    expect(resolve("2x2", NOW).entries[0].preview).toBe("4");
  });
});
