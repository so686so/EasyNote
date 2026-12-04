import { describe, expect, it } from "vitest";
import { fileName, parseSavedLink, readErrorNotice, samePath, sameStamp } from "./linkFile";

describe("parseSavedLink (SPEC-038)", () => {
  it("reads a saved link and fills what is missing", () => {
    expect(parseSavedLink({ path: "C:\\a.md", eol: "crlf", bom: true, encoding: "utf16le" })).toEqual({
      path: "C:\\a.md",
      eol: "crlf",
      bom: true,
      encoding: "utf16le",
    });
    expect(parseSavedLink({ path: "C:\\a.md", encoding: "latin1" })).toEqual({
      path: "C:\\a.md",
      eol: "lf",
      bom: false,
      encoding: "utf8",
    });
  });

  it("gives null for anything that is not a link", () => {
    for (const raw of [null, undefined, "C:\\a.md", {}, { path: "" }, { path: 3 }]) {
      expect(parseSavedLink(raw)).toBeNull();
    }
  });
});

describe("paths and stamps", () => {
  it("takes the file name from a path", () => {
    expect(fileName("C:\\notes\\todo.md")).toBe("todo.md");
    expect(fileName("C:/notes/한글 메모.txt")).toBe("한글 메모.txt");
    expect(fileName("todo.md")).toBe("todo.md");
  });

  it("compares Windows paths without minding case and slashes", () => {
    expect(samePath("C:\\Notes\\a.md", "c:/notes/A.md")).toBe(true);
    expect(samePath("C:\\Notes\\a.md", "C:\\Notes\\b.md")).toBe(false);
  });

  it("compares stamps; an unknown stamp never matches", () => {
    expect(sameStamp({ modified: 1, size: 2 }, { modified: 1, size: 2 })).toBe(true);
    expect(sameStamp({ modified: 1, size: 2 }, { modified: 1, size: 3 })).toBe(false);
    expect(sameStamp(null, { modified: 1, size: 2 })).toBe(false);
  });

  it("words the reasons a file was not opened", () => {
    expect(readErrorNotice("too-large")).toBe("5 MB가 넘는 파일은 열지 않습니다");
    expect(readErrorNotice(new Error("not-text"))).toBe("글로 읽을 수 없는 파일입니다 (UTF-8, UTF-16, CP949가 아닙니다)");
    expect(parseSavedLink({ path: "C:\\k.txt", encoding: "cp949" })?.encoding).toBe("cp949");
    expect(readErrorNotice("access denied")).toBe("파일을 열지 못했습니다: access denied");
  });
});