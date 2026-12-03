import { describe, expect, it } from "vitest";
import { clampFontSize, fontSizeLabel, parseFontSize } from "./fontSize";

describe("font size", () => {
  it("stays between 8 and 32", () => {
    expect(clampFontSize(15)).toBe(15);
    expect(clampFontSize(7)).toBe(8);
    expect(clampFontSize(33)).toBe(32);
  });
  it("falls back to 14 for a damaged stored value", () => {
    expect(parseFontSize(18)).toBe(18);
    expect(parseFontSize("18")).toBe(14);
    expect(parseFontSize(100)).toBe(14);
    expect(parseFontSize(3)).toBe(14);
    expect(parseFontSize(12.5)).toBe(14);
    expect(parseFontSize(undefined)).toBe(14);
  });
  it("labels the default size", () => {
    expect(fontSizeLabel(16)).toBe("글자 크기 16px");
    expect(fontSizeLabel(14)).toBe("글자 크기 14px (기본)");
  });
});
