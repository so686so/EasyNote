import { describe, expect, it } from "vitest";
import {
  addRecent,
  parseRecentLinks,
  previewLines,
  recentCandidates,
  removeRecent,
  RECENT_MAX,
  shortenPath,
  splitPath,
} from "./recentLinks";

describe("recent links (SPEC-049)", () => {
  it("reads only paths, once each, at most ten", () => {
    expect(parseRecentLinks(undefined)).toEqual([]);
    expect(parseRecentLinks("C:\\a.md")).toEqual([]);
    expect(parseRecentLinks(["C:\\a.md", 3, "", "  ", null, "c:\\A.MD", "D:\\b.txt"])).toEqual(["C:\\a.md", "D:\\b.txt"]);
    const many = Array.from({ length: 14 }, (_, i) => `C:\\n${i}.md`);
    expect(parseRecentLinks(many)).toEqual(many.slice(0, RECENT_MAX));
  });

  it("puts a linked path on top once and drops the oldest past ten", () => {
    let list: string[] = [];
    for (let i = 0; i < 12; i++) list = addRecent(list, `C:\\n${i}.md`);
    expect(list).toHaveLength(RECENT_MAX);
    expect(list[0]).toBe("C:\\n11.md");
    expect(list).not.toContain("C:\\n1.md");
    list = addRecent(list, "c:/N5.md");
    expect(list[0]).toBe("c:/N5.md");
    expect(list.filter((path) => path.toLowerCase().endsWith("n5.md"))).toHaveLength(1);
    expect(removeRecent(list, ["C:\\n5.md", "C:\\n11.md"])).not.toContain("C:\\n11.md");
    expect(removeRecent(list, ["C:\\n5.md"])).toHaveLength(RECENT_MAX - 1);
  });

  it("leaves out the files linked to a tab now", () => {
    expect(recentCandidates(["C:\\a.md", "C:\\b.md", "C:\\c.md"], ["c:\\B.md"])).toEqual(["C:\\a.md", "C:\\c.md"]);
  });

  it("splits a path into its name and folder", () => {
    expect(splitPath("C:\\메모\\notes.md")).toEqual({ name: "notes.md", folder: "C:\\메모" });
    expect(splitPath("C:\\notes.md")).toEqual({ name: "notes.md", folder: "C:\\" });
    expect(splitPath("notes.md")).toEqual({ name: "notes.md", folder: "" });
  });

  it("shortens a long folder in the middle", () => {
    expect(shortenPath("D:\\work", 12)).toBe("D:\\work");
    const short = shortenPath("C:\\Users\\Public\\Documents\\EasyNote 예시", 16);
    expect([...short]).toHaveLength(16);
    expect(short.startsWith("C:\\User")).toBe(true);
    expect(short.endsWith("EasyNote 예시".slice(-7))).toBe(true);
    expect(short).toContain("…");
  });

  it("cuts the preview to eight lines of forty characters", () => {
    expect(previewLines("# 제목\r\n본문\r\n")).toEqual(["# 제목", "본문"]);
    expect(previewLines("")).toEqual([""]);
    const long = "가".repeat(50);
    expect(previewLines(long)[0]).toBe("가".repeat(39) + "…");
    const lines = previewLines(Array.from({ length: 12 }, (_, i) => `줄 ${i + 1}`).join("\n"));
    expect(lines).toHaveLength(8);
    expect(lines[6]).toBe("줄 7");
    expect(lines[7]).toBe("…");
  });
});
