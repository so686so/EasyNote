import { describe, expect, it } from "vitest";
import { defaultName, normalizeName, previewName, wrapIndex } from "./tabNames";

describe("previewName", () => {
  it("uses the first line", () => {
    expect(previewName(["회의록", "둘째 줄"])).toBe("회의록");
  });

  it("removes markdown markers and leading spaces", () => {
    expect(previewName(["## 회의록"])).toBe("회의록");
    expect(previewName(["  - 할 일"])).toBe("할 일");
    expect(previewName(["> 인용문"])).toBe("인용문");
    expect(previewName(["1. 첫째"])).toBe("첫째");
    expect(previewName(["> - [ ] 확인"])).toBe("[ ] 확인");
  });

  it("keeps numbers that are not list markers", () => {
    expect(previewName(["1.5배 빠름"])).toBe("1.5배 빠름");
    expect(previewName(["2026년 계획"])).toBe("2026년 계획");
  });

  it("skips blank lines and lines made only of markers", () => {
    expect(previewName(["", "   ", "---", "본문"])).toBe("본문");
  });

  it("limits the preview to 20 characters", () => {
    expect(previewName(["가".repeat(30)])).toBe("가".repeat(20));
    expect([...previewName(["😀".repeat(30)])].length).toBe(20);
  });

  it("returns an empty string for an empty document", () => {
    expect(previewName([""])).toBe("");
    expect(previewName([])).toBe("");
  });

  it("only scans the first 50 lines", () => {
    const lines = [...Array(50).fill(""), "늦은 줄"];
    expect(previewName(lines)).toBe("");
  });
});

describe("normalizeName", () => {
  it("trims and limits to 20 characters", () => {
    expect(normalizeName("  업무  ")).toBe("업무");
    expect(normalizeName("a".repeat(25))).toBe("a".repeat(20));
  });

  it("returns an empty string for whitespace", () => {
    expect(normalizeName("   ")).toBe("");
  });
});

describe("defaultName", () => {
  it("is numbered from 1", () => {
    expect(defaultName(0)).toBe("메모 1");
    expect(defaultName(4)).toBe("메모 5");
  });
});

describe("wrapIndex", () => {
  it("wraps in both directions", () => {
    expect(wrapIndex(0, 1)).toBe(1);
    expect(wrapIndex(4, 1)).toBe(0);
    expect(wrapIndex(0, -1)).toBe(4);
    expect(wrapIndex(2, -1)).toBe(1);
  });
});
