import { describe, expect, it } from "vitest";
import { findTarget } from "../editor/pathLink";
import { describeTarget, quickTone, toneOf, UNSUPPORTED } from "./pathClick";

const found = (text: string) => findTarget(text, 2)!;

describe("what the popup allows (SPEC-021 3.3, 3.7)", () => {
  it("opens web addresses in the browser and never as a folder (AC-1)", () => {
    const view = describeTarget(found("https://www.google.com"), null);
    expect(view.kind).toBe("웹 주소");
    expect(view.first).toMatchObject({ action: "web", value: "https://www.google.com" });
    expect(view.folder.path).toBeNull();
    expect(describeTarget(found("https://x.com/a.png"), null).kind).toBe("이미지 주소");
  });

  it("offers to copy an RTSP address for a video player (AC-14)", () => {
    const rtsp = describeTarget(found("rtsp://cam/stream"), null);
    expect(rtsp.kind).toBe("RTSP 영상");
    expect(rtsp.first).toMatchObject({ action: "copy", value: "rtsp://cam/stream" });
    expect(rtsp.first.description).toContain("VLC");
    expect(describeTarget(found("ftp://server/a"), null)).toMatchObject({ kind: "FTP 주소", first: { value: null, description: UNSUPPORTED } });
  });

  it("shows folders and files in Explorer and not on the web (AC-2, AC-3)", () => {
    const folder = describeTarget(found('"C:/Windows"'), { index: 0, path: "C:\\Windows", kind: "folder" });
    expect(folder).toMatchObject({ kind: "폴더", folder: { path: "C:\\Windows" }, first: { value: null } });
    const file = describeTarget(found('"D:/a/b.mp4"'), { index: 0, path: "D:\\a\\b.mp4", kind: "file" });
    expect(file.kind).toBe("영상 파일");
    expect(file.folder.description).toContain("실행하지 않습니다");
  });

  it("opens the folder of a file that is not there (AC-15)", () => {
    const view = describeTarget(found('"D:/a/gone.png"'), { index: null, path: "D:\\a\\gone.png", kind: "parent", folder: "D:\\a" });
    expect(view).toMatchObject({ kind: "없는 파일", text: "D:\\a\\gone.png", folder: { path: "D:\\a", description: "파일은 없고, 들어 있던 폴더를 엽니다" } });
  });

  it("allows nothing but Cancel for a missing path (AC-6)", () => {
    const view = describeTarget(found('"Z:/none"'), { index: null, path: "Z:/none", kind: "missing" });
    expect(view).toMatchObject({ kind: "찾을 수 없는 경로", first: { value: null }, folder: { path: null, description: "찾을 수 없는 경로입니다" } });
  });
});

describe("the colour while Ctrl is held (SPEC-021 3.7, AC-13)", () => {
  it("colours addresses by their form alone, never asking the network", () => {
    expect(quickTone(found("https://www.google.com"), false)).toBe("ok");
    expect(quickTone(found("rtsp://cam/stream"), false)).toBe("ok");
    expect(quickTone(found("sftp://host/a"), false)).toBe("bad");
  });

  it("draws a relative path orange on a tab that is not linked, and asks the disk otherwise", () => {
    expect(quickTone(found("(./a.md)"), false)).toBe("bad");
    expect(quickTone(found("(./a.md)"), true)).toBe("look");
    expect(quickTone(found('"C:/x"'), false)).toBe("look");
  });

  it("takes the answer of the disk", () => {
    expect(toneOf({ index: 0, path: "C:\\x", kind: "folder" })).toBe("ok");
    expect(toneOf({ index: null, path: "C:\\x\\a.png", kind: "parent", folder: "C:\\x" })).toBe("ok");
    expect(toneOf({ index: null, path: "Z:\\x", kind: "missing" })).toBe("bad");
  });
});
