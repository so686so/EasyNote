import { describe, expect, it } from "vitest";
import { charCount, formatCursor } from "./cursorText";

describe("formatCursor", () => {
  it("shows line and column", () => {
    expect(formatCursor(12, 5, 0)).toBe("줄 12, 열 5");
  });

  it("adds the selected character count when there is a selection", () => {
    expect(formatCursor(12, 5, 34)).toBe("줄 12, 열 5 (34자 선택)");
  });
});

describe("formatCursor with several selections", () => {
  it("shows the number of places", () => {
    expect(formatCursor(3, 4, 9, 3)).toBe("줄 3, 열 4 (3곳 선택)");
    expect(formatCursor(3, 4, 9, 1)).toBe("줄 3, 열 4 (9자 선택)");
  });
});

describe("charCount", () => {
  it("counts 한글 as one character each", () => {
    expect(charCount("한글 ab")).toBe(5);
  });

  it("counts an emoji as one character", () => {
    expect(charCount("a😀b")).toBe(3);
  });

  it("returns 0 for an empty string", () => {
    expect(charCount("")).toBe(0);
  });
});
