import { describe, expect, it } from "vitest";
import { gutterNumberScale } from "./gutterWidth";

describe("gutterNumberScale (SPEC-051)", () => {
  it("keeps the full size up to four digits", () => {
    for (const lines of [0, 1, 9, 10, 999, 1000, 9999]) expect(gutterNumberScale(lines)).toBe(1);
  });

  it("scales all numbers so the widest still fits four digits", () => {
    expect(gutterNumberScale(10000)).toBe(4 / 5);
    expect(gutterNumberScale(12000)).toBe(4 / 5);
    expect(gutterNumberScale(99999)).toBe(4 / 5);
    expect(gutterNumberScale(100000)).toBe(4 / 6);
    expect(gutterNumberScale(1234567)).toBe(4 / 7);
  });
});
