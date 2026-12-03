import { describe, expect, it } from "vitest";
import { buildPoints, lineOfY, yOfLine } from "./scrollMap";

// A heading (line 0), a blank line, a paragraph of two lines (2-3), a blank line, a tall
// code block (5-9).
const BLOCKS = [
  { from: 0, to: 1, top: 0, bottom: 40 },
  { from: 2, to: 4, top: 60, bottom: 100 },
  { from: 5, to: 10, top: 120, bottom: 420 },
];
const points = buildPoints(BLOCKS, 10, 440);

describe("scroll map (SPEC-001 3.4)", () => {
  it("starts at the top and ends at the full height", () => {
    expect(points[0]).toEqual({ line: 0, y: 0 });
    expect(points[points.length - 1]).toEqual({ line: 10, y: 440 });
  });
  it("gives the top of a block for its first line", () => {
    expect(yOfLine(points, 0)).toBe(0);
    expect(yOfLine(points, 2)).toBe(60);
    expect(yOfLine(points, 5)).toBe(120);
  });
  it("goes through a block in proportion", () => {
    expect(yOfLine(points, 3)).toBe(80);
    // The last block runs to the end of the page (its bottom margin included).
    expect(yOfLine(points, 7.5)).toBe(280);
  });
  it("crosses the gap of a blank line evenly", () => {
    expect(yOfLine(points, 1.5)).toBe(50);
    expect(yOfLine(points, 4.5)).toBe(110);
  });
  it("maps back from a height to the line", () => {
    for (const line of [0, 0.5, 1.5, 2, 3.25, 4.5, 5, 7.5, 9.9]) {
      expect(lineOfY(points, yOfLine(points, line))).toBeCloseTo(line, 6);
    }
    expect(lineOfY(points, 0)).toBe(0);
    expect(lineOfY(points, 9999)).toBe(10);
    expect(yOfLine(points, 9999)).toBe(440);
    expect(yOfLine(points, -3)).toBe(0);
  });
  it("copes with nested blocks: heights never go back up", () => {
    // A list item (lines 0-3) that holds a paragraph (0-1) and a nested item (1-3).
    const nested = buildPoints(
      [
        { from: 0, to: 3, top: 10, bottom: 100 },
        { from: 0, to: 1, top: 10, bottom: 34 },
        { from: 1, to: 3, top: 40, bottom: 100 },
      ],
      3,
      110,
    );
    for (let i = 1; i < nested.length; i++) {
      expect(nested[i].line).toBeGreaterThan(nested[i - 1].line);
      expect(nested[i].y).toBeGreaterThanOrEqual(nested[i - 1].y);
    }
    expect(nested[0]).toEqual({ line: 0, y: 0 });
    expect(yOfLine(nested, 1)).toBe(40);
    expect(yOfLine(nested, 2)).toBe(75);
  });
  it("works for an empty text", () => {
    const empty = buildPoints([], 1, 0);
    expect(yOfLine(empty, 0)).toBe(0);
    expect(lineOfY(empty, 0)).toBe(0);
  });
  it("gives the first line where several lines share a height", () => {
    const flat = buildPoints([{ from: 0, to: 1, top: 0, bottom: 20 }], 5, 20);
    expect(lineOfY(flat, 20)).toBe(1);
  });
});
