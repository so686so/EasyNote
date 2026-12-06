import { describe, expect, it } from "vitest";
import { dropNotice } from "./fileDrop";

describe("what a drop is answered with (SPEC-039 3.3)", () => {
  it("opens one file without a notice", () => {
    expect(dropNotice({ kind: "file", path: "C:\\notes\\a.md" })).toBeNull();
  });

  it("refuses several files and says how many there were", () => {
    expect(dropNotice({ kind: "many", count: 3 })).toBe("파일은 하나씩 놓아 주세요 (3개를 놓았습니다)");
  });

  it("refuses a folder and a thing that is not on the disk", () => {
    expect(dropNotice({ kind: "folder" })).toBe("폴더는 열 수 없습니다");
    expect(dropNotice({ kind: "no-path" })).toBe("디스크에 있는 파일만 열 수 있습니다");
  });
});
