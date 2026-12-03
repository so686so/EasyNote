import { describe, expect, it } from "vitest";
import {
  clampDragOffset,
  createWheelStepper,
  dropPosition,
  isValidOrder,
  moveItem,
  shiftFor,
} from "./tabOrder";

describe("moveItem", () => {
  it("moves the first tab to the third place", () => {
    expect(moveItem([1, 2, 3, 4, 5], 0, 2)).toEqual([2, 3, 1, 4, 5]);
  });
  it("moves backwards", () => {
    expect(moveItem([1, 2, 3, 4, 5], 4, 1)).toEqual([1, 5, 2, 3, 4]);
  });
  it("keeps the order when the place does not change", () => {
    expect(moveItem([1, 2, 3], 1, 1)).toEqual([1, 2, 3]);
  });
});

describe("isValidOrder", () => {
  it("accepts a permutation", () => {
    expect(isValidOrder([1, 2, 0, 3, 4], 5)).toBe(true);
  });
  it("rejects missing, repeated, out-of-range or non-array values", () => {
    expect(isValidOrder([0, 1, 2, 3], 5)).toBe(false);
    expect(isValidOrder([0, 1, 2, 3, 3], 5)).toBe(false);
    expect(isValidOrder([0, 1, 2, 3, 5], 5)).toBe(false);
    expect(isValidOrder([0, 1, 2, 3, 1.5], 5)).toBe(false);
    expect(isValidOrder("01234", 5)).toBe(false);
    expect(isValidOrder(undefined, 5)).toBe(false);
  });
});

describe("drag geometry", () => {
  const W = 100;
  it("keeps the dragged tab inside the bar", () => {
    expect(clampDragOffset(-500, 1, W, 5)).toBe(-100);
    expect(clampDragOffset(500, 1, W, 5)).toBe(300);
    expect(clampDragOffset(30, 1, W, 5)).toBe(30);
  });
  it("picks the slot nearest to the dragged tab", () => {
    expect(dropPosition(0, 0, W, 5)).toBe(0);
    expect(dropPosition(0, 49, W, 5)).toBe(0);
    expect(dropPosition(0, 51, W, 5)).toBe(1);
    expect(dropPosition(0, 210, W, 5)).toBe(2);
    expect(dropPosition(4, -390, W, 5)).toBe(0);
  });
  it("shifts the tabs between the old and new slot", () => {
    // Tab 0 hovering over slot 2: tabs 1 and 2 move left.
    expect([0, 1, 2, 3, 4].map((p) => shiftFor(p, 0, 2))).toEqual([0, -1, -1, 0, 0]);
    // Tab 4 hovering over slot 1: tabs 1..3 move right.
    expect([0, 1, 2, 3, 4].map((p) => shiftFor(p, 4, 1))).toEqual([0, 1, 1, 1, 0]);
    expect([0, 1, 2, 3, 4].map((p) => shiftFor(p, 2, 2))).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("createWheelStepper", () => {
  it("gives one step per mouse wheel notch", () => {
    const step = createWheelStepper();
    expect(step(100, 0, 1000)).toBe(1);
    expect(step(100, 0, 1400)).toBe(1);
    expect(step(-100, 0, 1800)).toBe(-1);
  });
  it("steps on every notch at a normal pace", () => {
    const step = createWheelStepper();
    let steps = 0;
    for (let i = 0; i < 4; i++) steps += step(100, 0, 1000 + i * 80);
    expect(steps).toBe(4);
  });
  it("limits a fast spin to one tab per 30ms", () => {
    const step = createWheelStepper();
    let steps = 0;
    for (let i = 0; i < 8; i++) steps += step(100, 0, 1000 + i * 20);
    expect(steps).toBe(4);
  });
  it("handles line-based wheel deltas", () => {
    const step = createWheelStepper();
    expect(step(3, 1, 1000)).toBe(1);
  });
  it("adds up small touchpad deltas before stepping", () => {
    const step = createWheelStepper();
    expect(step(30, 0, 1000)).toBe(0);
    expect(step(30, 0, 1016)).toBe(0);
    expect(step(30, 0, 1032)).toBe(1);
  });
  it("does not burst through several tabs in one swipe", () => {
    const step = createWheelStepper();
    let steps = 0;
    for (let i = 0; i < 8; i++) steps += Math.abs(step(60, 0, 1000 + i * 16));
    expect(steps).toBe(1);
  });
  it("forgets a partial scroll after a pause", () => {
    const step = createWheelStepper();
    expect(step(60, 0, 1000)).toBe(0);
    expect(step(60, 0, 2000)).toBe(0);
  });
});
