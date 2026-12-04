import { describe, expect, it } from "vitest";
import { lowerPin, stuckCount } from "./pinBand";

describe("stuckCount (SPEC-022 3.2)", () => {
  it("counts the pinned lines that went behind the top, each under the one before", () => {
    expect(stuckCount([100, 300], 0, 20, 200)).toBe(0);
    expect(stuckCount([100, 300], 101, 20, 200)).toBe(1);
    expect(stuckCount([100, 300], 280, 20, 200)).toBe(1);
    expect(stuckCount([100, 300], 281, 20, 200)).toBe(2);
  });

  it("never takes more than the height it is given", () => {
    expect(stuckCount([10, 20, 30, 40], 1000, 20, 50)).toBe(2);
  });
});

describe("lowerPin (SPEC-022 3.2)", () => {
  it("picks the nearest pinned line under the visible text", () => {
    // 400 high, scrolled to 100: the text shows 100..500, the last row is 480..500.
    expect(lowerPin([50, 300, 600, 900], 100, 400, 20)).toBe(2);
    expect(lowerPin([50, 300], 100, 400, 20)).toBe(-1);
    expect(lowerPin([], 100, 400, 20)).toBe(-1);
  });

  it("counts a line in the last row, which the row itself would cover", () => {
    expect(lowerPin([479], 100, 400, 20)).toBe(-1);
    expect(lowerPin([480], 100, 400, 20)).toBe(0);
  });
});