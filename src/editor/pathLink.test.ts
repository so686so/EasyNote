import { describe, expect, it } from "vitest";
import { findTarget, mediaKind } from "./pathLink";

/** Finds the target with the press on the first place of `mark` in `text`. */
const at = (text: string, mark: string) => findTarget(text, text.indexOf(mark));
const target = (text: string, mark: string) => at(text, mark)?.target ?? null;

describe("addresses: only the standard name:// start (SPEC-021 3.1)", () => {
  it("reads web, RTSP and other name:// addresses without a pair", () => {
    expect(at("open https://www.google.com now", "google")).toMatchObject({ kind: "web", target: "https://www.google.com" });
    expect(at("cam rtsp://192.168.0.10:554/stream ok", "192")).toMatchObject({ kind: "rtsp" });
    expect(at("sftp://server/file.txt", "server")).toMatchObject({ kind: "address", target: "sftp://server/file.txt" });
  });

  it("does not take www. without a scheme", () => {
    expect(at("see www.naver.com", "naver")).toBeNull();
  });

  it("leaves sentence signs out and keeps a bracket opened inside (AC-9)", () => {
    expect(target("(https://example.com/a), b", "example")).toBe("https://example.com/a");
    expect(target("https://en.wikipedia.org/wiki/Rust_(language).", "wiki")).toBe("https://en.wikipedia.org/wiki/Rust_(language)");
    expect(target("[구글](https://www.google.com)", "google")).toBe("https://www.google.com");
  });

  it("takes file:// as a local path, also without a pair", () => {
    expect(at("file:///C:/work/a.txt", "work")).toMatchObject({ kind: "local", target: "file:///C:/work/a.txt" });
    expect(target('"file:///C:/My Files/a.txt"', "Files")).toBe("file:///C:/My Files/a.txt");
  });
});

describe("file and folder paths: inside a pair or a table cell (SPEC-021 3.1)", () => {
  it("takes the whole inside of every kind of pair, spaces included (AC-4)", () => {
    const path = String.raw`C:\My Files\a.md`;
    for (const [open, close] of ["()", "''", '""', "``", "[]", "{}", "<>"]) {
      expect(target(`see ${open}${path}${close} here`, "Files")).toBe(path);
    }
  });

  it("reads drive, network and environment paths, and 한글", () => {
    expect(at("(D:/work/report)", "work")).toMatchObject({ kind: "local", target: "D:/work/report" });
    expect(target(String.raw`"\\server\share\폴더"`, "share")).toBe(String.raw`\\server\share\폴더`);
    expect(target(String.raw`[%APPDATA%\com.easynote.app]`, "com")).toBe(String.raw`%APPDATA%\com.easynote.app`);
  });

  it("does not take a path that is not in a pair or a table cell (3.5)", () => {
    expect(at(String.raw`C:\My Files\a.md 참고`, "Files")).toBeNull();
    expect(at(String.raw`it is in C:\work.`, "work")).toBeNull();
  });

  it("takes the whole cell of a table row (AC-4)", () => {
    const row = String.raw`| C:\My Files\a.md | 설명 |`;
    expect(at(row, "Files")).toMatchObject({ kind: "local", target: String.raw`C:\My Files\a.md` });
    expect(at(row, "설명")).toBeNull();
    // Not a table row: the line does not start with |.
    expect(at(String.raw`a | C:\x | b`, "x")).toBeNull();
  });

  it("takes the innermost pair that holds a path", () => {
    expect(target(String.raw`("C:\a b\c")`, "b")).toBe(String.raw`C:\a b\c`);
    expect(target(String.raw`(C:\old (2024)\b)`, "old")).toBe(String.raw`C:\old (2024)\b`);
    expect(target(String.raw`[doc](<C:/My Files/a.md>)`, "Files")).toBe("C:/My Files/a.md");
  });

  it("does not take an apostrophe inside a word as a quote", () => {
    expect(target(String.raw`don't open 'C:\x y' now`, "x y")).toBe(String.raw`C:\x y`);
  });

  it("takes relative paths and marks them, linked tab or not (AC-8, 3.7)", () => {
    expect(at("![a](./images/a.png)", "images")).toMatchObject({ target: "./images/a.png", relative: true });
    expect(at(String.raw`(..\up\b.md)`, "up")).toMatchObject({ relative: true });
    expect(at(String.raw`"C:\a"`, "a")).toMatchObject({ relative: false });
  });

  it("finds nothing where there is no path or address (3.5)", () => {
    expect(at("plain words here", "words")).toBeNull();
    expect(at("(just words)", "words")).toBeNull();
  });
});

describe("telling images and videos by extension (SPEC-021 3.2)", () => {
  it("knows images, videos and the rest", () => {
    expect(mediaKind("C:/a/사진.PNG")).toBe("image");
    expect(mediaKind("https://x.com/v.mp4?t=3")).toBe("video");
    expect(mediaKind("D:/a/b.txt")).toBeNull();
    expect(mediaKind("D:/folder")).toBeNull();
  });
});
