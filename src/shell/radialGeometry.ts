// SPEC-044 3.5: the shape of the radial bar and which slice the mouse is on. Angles are in
// degrees, clockwise from straight up (0 up, 90 right, 180 down, 270 left), measured from
// the mouse position at the moment the bar came up.

export type SliceId = "top" | "preview" | "split" | "bottom" | "link" | "lock";
export type ShapeKind = "full" | "half" | "quarter";

export interface RadialShape {
  kind: ShapeKind;
  outer: number;
  inner: number;
  /** Where the first slice begins. */
  start: number;
  /** The angle of one slice; negative when the slices run counter-clockwise. */
  step: number;
  order: readonly SliceId[];
}

/** Free room from the mouse to each inner edge of the window. */
export interface Room {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const FULL = { outer: 64, inner: 26 };
const HALF = { outer: 88, inner: 36 };
/** Two slices of 45 degrees, like those of the half circle. */
const QUARTER = HALF;
/** Which slices a ring has in each shape. */
export interface RadialLayout {
  /** A full circle: clockwise, the first one in the middle of the top. */
  around: readonly SliceId[];
  /** A half circle: from the top (or from the left when the slices lie in a row). */
  inOrder: readonly SliceId[];
  /** A quarter circle in a corner, which has room for two: from the top. */
  ends: readonly SliceId[];
}
/** SPEC-044: the ring of Ctrl. */
export const CTRL_RING: RadialLayout = {
  around: ["top", "split", "bottom", "preview"],
  inOrder: ["top", "preview", "split", "bottom"],
  ends: ["top", "bottom"],
};
/** SPEC-046: the ring of Alt, an upper and a lower half. */
export const ALT_RING: RadialLayout = {
  around: ["link", "lock"],
  inOrder: ["link", "lock"],
  ends: ["link", "lock"],
};

type Side = keyof Room;
const HALVES: { needs: Side[]; behind: Side; start: number; step: number }[] = [
  { needs: ["right", "top", "bottom"], behind: "left", start: 0, step: 45 },
  { needs: ["left", "top", "bottom"], behind: "right", start: 360, step: -45 },
  { needs: ["bottom", "left", "right"], behind: "top", start: 270, step: -45 },
  { needs: ["top", "left", "right"], behind: "bottom", start: 270, step: 45 },
];

/** The fullest of circle, half circle and quarter circle that lies inside the window. */
export function pickShape(room: Room, layout: RadialLayout = CTRL_RING): RadialShape {
  const sides: Side[] = ["left", "right", "top", "bottom"];
  if (sides.every((side) => room[side] >= FULL.outer)) {
    const step = 360 / layout.around.length;
    return { kind: "full", ...FULL, start: -step / 2, step, order: layout.around };
  }
  const half = HALVES.filter((h) => h.needs.every((side) => room[side] >= HALF.outer)).sort(
    (a, b) => room[a.behind] - room[b.behind],
  )[0];
  if (half) {
    const step = (Math.sign(half.step) * 180) / layout.inOrder.length;
    return { kind: "half", ...HALF, start: half.start, step, order: layout.inOrder };
  }
  // A corner: towards the roomier side each way. Too small a window cuts it off.
  const right = room.right >= room.left;
  const down = room.bottom >= room.top;
  const start = right ? (down ? 90 : 0) : down ? 270 : 360;
  const step = ((right ? 1 : -1) * 90) / layout.ends.length;
  return { kind: "quarter", ...QUARTER, start, step, order: layout.ends };
}

const mod360 = (angle: number) => ((angle % 360) + 360) % 360;

/** The two ends of a slice, the smaller angle first. */
function span(shape: RadialShape, index: number): [number, number] {
  const a = shape.start + index * shape.step;
  const b = a + shape.step;
  return a < b ? [a, b] : [b, a];
}

/** The slice under a point given relative to the centre; null in the hole and outside. */
export function sliceAt(shape: RadialShape, dx: number, dy: number): SliceId | null {
  const distance = Math.hypot(dx, dy);
  if (distance < shape.inner || distance > shape.outer) return null;
  const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
  for (let index = 0; index < shape.order.length; index++) {
    const [from, to] = span(shape, index);
    if (mod360(angle - from) < to - from) return shape.order[index];
  }
  return null;
}

const point = (radius: number, angle: number) => {
  const radians = (angle * Math.PI) / 180;
  return { x: radius * Math.sin(radians), y: -radius * Math.cos(radians) };
};
const text = (p: { x: number; y: number }) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;

/** The outline of a slice as an SVG path around (0, 0), with a gap of `gap` px to its neighbours. */
export function slicePath(shape: RadialShape, index: number, gap: number): string {
  const [from, to] = span(shape, index);
  // The same width of gap at both radii: a larger angle is taken off near the hole.
  const inset = (radius: number) => ((gap / 2 / radius) * 180) / Math.PI;
  const { outer, inner } = shape;
  return (
    `M${text(point(outer, from + inset(outer)))}` +
    `A${outer} ${outer} 0 0 1 ${text(point(outer, to - inset(outer)))}` +
    `L${text(point(inner, to - inset(inner)))}` +
    `A${inner} ${inner} 0 0 0 ${text(point(inner, from + inset(inner)))}Z`
  );
}

/** The middle of a slice, where its icon goes. */
export function sliceCenter(shape: RadialShape, index: number): { x: number; y: number } {
  const [from, to] = span(shape, index);
  return point((shape.outer + shape.inner) / 2, (from + to) / 2);
}
