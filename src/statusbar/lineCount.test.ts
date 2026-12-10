import { describe, expect, it } from "vitest";
// @ts-expect-error node's fs, only in the test run (see settings/colors.test.ts: Vitest hands
// CSS files to `?raw` imports as an empty string).
import { readFileSync } from "node:fs";
import { formatLineCount, HEAVY_NOTES, heavyLevel } from "./lineCount";

describe("line count (SPEC-055)", () => {
  it("writes the count with a comma every three digits", () => {
    expect(formatLineCount(1)).toBe("1줄");
    expect(formatLineCount(999)).toBe("999줄");
    expect(formatLineCount(1234)).toBe("1,234줄");
    expect(formatLineCount(20000)).toBe("20,000줄");
    expect(formatLineCount(1234567)).toBe("1,234,567줄");
  });

  it("steps up at 10,000, 15,000 and 20,000 lines", () => {
    expect(heavyLevel(1)).toBe(0);
    expect(heavyLevel(9999)).toBe(0);
    expect(heavyLevel(10000)).toBe(1);
    expect(heavyLevel(14999)).toBe(1);
    expect(heavyLevel(15000)).toBe(2);
    expect(heavyLevel(19999)).toBe(2);
    expect(heavyLevel(20000)).toBe(3);
    expect(heavyLevel(500000)).toBe(3);
  });

  it("has a note for each heavy level only", () => {
    expect(HEAVY_NOTES[0]).toBe("");
    for (const level of [1, 2, 3] as const) expect(HEAVY_NOTES[level]).toContain("메모를 정리하거나 파일로 저장해 주세요");
  });
});

describe("heavy colours (SPEC-055 AC-7)", () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  it("keeps the white text of the status bar readable (4.5:1)", () => {
    const theme: string = readFileSync(new URL("../theme.css", import.meta.url), "utf8");
    for (const n of [1, 2, 3]) {
      const m = new RegExp(String.raw`body\.mode-heavy-${n} \{\s*--mode: (#[0-9a-f]{6});`).exec(theme);
      expect(m, `mode-heavy-${n}`).not.toBeNull();
      expect(1.05 / (luminance(m![1]) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
