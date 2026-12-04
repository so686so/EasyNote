import { describe, expect, it } from "vitest";
import { ALT_RING, pickShape, sliceAt, sliceCenter, slicePath, type SliceId } from "./radialGeometry";

const far = { left: 500, right: 500, top: 300, bottom: 300 };
/** The slices met going down (or right) through the middle of each slice. */
const names = (room: typeof far) => {
  const shape = pickShape(room);
  return shape.order.map((_, index) => {
    const at = sliceCenter(shape, index);
    return { id: sliceAt(shape, at.x, at.y), ...at };
  });
};
const ids = (list: { id: SliceId | null }[]) => list.map((entry) => entry.id);

describe("radial bar shape (SPEC-044 3.5)", () => {
  it("is a full circle away from the edges: one function on each side", () => {
    const shape = pickShape(far);
    expect(shape.kind).toBe("full");
    expect(sliceAt(shape, 0, -45)).toBe("top");
    expect(sliceAt(shape, 45, 0)).toBe("split");
    expect(sliceAt(shape, 0, 45)).toBe("bottom");
    expect(sliceAt(shape, -45, 0)).toBe("preview");
  });

  it("picks nothing in the hole and outside (AC-4)", () => {
    const shape = pickShape(far);
    expect(sliceAt(shape, 0, 0)).toBeNull();
    expect(sliceAt(shape, 10, -20)).toBeNull();
    expect(sliceAt(shape, 0, -70)).toBeNull();
  });

  it("is a half circle at the left and right edges, in order from the top", () => {
    for (const room of [{ ...far, left: 10 }, { ...far, right: 10 }]) {
      const shape = pickShape(room);
      expect(shape.kind).toBe("half");
      const list = names(room);
      expect(ids(list)).toEqual(["top", "preview", "split", "bottom"]);
      const ys = list.map((entry) => entry.y);
      expect([...ys].sort((a, b) => a - b)).toEqual(ys);
      // Drawn towards the inside of the window.
      expect(list.every((entry) => (room.left === 10 ? entry.x > 0 : entry.x < 0))).toBe(true);
    }
  });

  it("is a half circle at the top and bottom edges, in order from the left", () => {
    for (const room of [{ ...far, top: 10 }, { ...far, bottom: 10 }]) {
      const shape = pickShape(room);
      expect(shape.kind).toBe("half");
      const list = names(room);
      expect(ids(list)).toEqual(["top", "preview", "split", "bottom"]);
      const xs = list.map((entry) => entry.x);
      expect([...xs].sort((a, b) => a - b)).toEqual(xs);
      expect(list.every((entry) => (room.top === 10 ? entry.y > 0 : entry.y < 0))).toBe(true);
    }
  });

  it("is a quarter circle in the corners, with the top and the bottom only", () => {
    const corners = [
      { ...far, left: 10, top: 10 },
      { ...far, left: 10, bottom: 10 },
      { ...far, right: 10, top: 10 },
      { ...far, right: 10, bottom: 10 },
    ];
    for (const room of corners) {
      const shape = pickShape(room);
      expect(shape.kind).toBe("quarter");
      const list = names(room);
      expect(ids(list)).toEqual(["top", "bottom"]);
      const ys = list.map((entry) => entry.y);
      expect([...ys].sort((a, b) => a - b)).toEqual(ys);
      expect(list.every((entry) => (room.left === 10 ? entry.x > 0 : entry.x < 0))).toBe(true);
      expect(list.every((entry) => (room.top === 10 ? entry.y > 0 : entry.y < 0))).toBe(true);
    }
  });

  it("falls back to a quarter when the larger half circle does not fit either", () => {
    // Room for a full circle is missing on the left, and the half circle is too tall.
    expect(pickShape({ left: 10, right: 500, top: 70, bottom: 300 }).kind).toBe("quarter");
    expect(pickShape({ left: 64, right: 500, top: 64, bottom: 300 }).kind).toBe("full");
  });

  it("never picks without the mouse moving, whatever the shape (AC-10)", () => {
    for (const room of [far, { ...far, left: 0 }, { ...far, top: 0 }, { ...far, right: 0, bottom: 0 }]) {
      expect(sliceAt(pickShape(room), 0, 0)).toBeNull();
    }
  });

  it("the ring of Alt is an upper and a lower half (SPEC-046)", () => {
    const shape = pickShape(far, ALT_RING);
    expect(shape.kind).toBe("full");
    expect(sliceAt(shape, 0, -45)).toBe("link");
    expect(sliceAt(shape, 40, -20)).toBe("link");
    expect(sliceAt(shape, -40, -20)).toBe("link");
    expect(sliceAt(shape, 0, 45)).toBe("lock");
    expect(sliceAt(shape, -40, 20)).toBe("lock");
    expect(sliceAt(shape, 0, 0)).toBeNull();
  });

  it("at the edges the ring of Alt keeps link first: from the top, or from the left", () => {
    // Left and right edge, and the corners: link above lock.
    for (const room of [{ ...far, left: 10 }, { ...far, right: 10 }, { ...far, left: 10, top: 10 }, { ...far, right: 10, bottom: 10 }]) {
      const shape = pickShape(room, ALT_RING);
      const [link, lock] = shape.order.map((_, index) => sliceCenter(shape, index));
      expect(shape.order).toEqual(["link", "lock"]);
      expect(link.y).toBeLessThan(lock.y);
      expect(sliceAt(shape, link.x, link.y)).toBe("link");
      expect(sliceAt(shape, lock.x, lock.y)).toBe("lock");
    }
    // Top and bottom edge: link left of lock.
    for (const room of [{ ...far, top: 10 }, { ...far, bottom: 10 }]) {
      const shape = pickShape(room, ALT_RING);
      const [link, lock] = shape.order.map((_, index) => sliceCenter(shape, index));
      expect(link.x).toBeLessThan(lock.x);
    }
  });

  it("draws each slice as a closed ring segment", () => {
    const path = slicePath(pickShape(far), 0, 3);
    expect(path).toMatch(/^M[-\d. ]+A64 64 0 0 1 [-\d. ]+L[-\d. ]+A26 26 0 0 0 [-\d. ]+Z$/);
  });
});
