import { describe, expect, it } from "vitest";
import { EditorSelection, EditorState } from "@codemirror/state";
import { markRows, selectionOccurrences } from "./scrollMarks";

// cats(0-4) cats(5-9) / cats(10-14) ab(15-17) ab(18-20)
const stateWith = (ranges: [number, number][]) =>
  EditorState.create({
    doc: "cats cats\ncats ab ab",
    selection: EditorSelection.create(ranges.map(([a, b]) => EditorSelection.range(a, b))),
    extensions: [EditorState.allowMultipleSelections.of(true)],
  });

describe("selectionOccurrences", () => {
  it("splits occurrences into the selected one and the rest", () => {
    expect(selectionOccurrences(stateWith([[0, 4]]))).toEqual({
      picked: [{ from: 0, to: 4 }],
      rest: [
        { from: 5, to: 9 },
        { from: 10, to: 14 },
      ],
    });
  });
  it("moves places to `picked` as Ctrl+D adds them", () => {
    const result = selectionOccurrences(
      stateWith([
        [0, 4],
        [5, 9],
      ]),
    );
    expect(result.picked.map((p) => p.from)).toEqual([0, 5]);
    expect(result.rest.map((p) => p.from)).toEqual([10]);
  });
  it("needs at least three characters", () => {
    expect(selectionOccurrences(stateWith([[15, 17]]))).toEqual({ picked: [], rest: [] });
    expect(selectionOccurrences(stateWith([[0, 3]])).rest.length).toBe(2);
  });
  it("shows nothing without a selection, across lines, or with different texts", () => {
    const none = { picked: [], rest: [] };
    expect(selectionOccurrences(stateWith([[2, 2]]))).toEqual(none);
    expect(selectionOccurrences(stateWith([[5, 14]]))).toEqual(none);
    expect(
      selectionOccurrences(
        stateWith([
          [0, 4],
          [15, 19],
        ]),
      ),
    ).toEqual(none);
  });
});

describe("markRows", () => {
  it("scales document positions to the scroll bar track", () => {
    expect(markRows([0, 500, 1000], 2000, 400)).toEqual([0, 100, 200]);
  });
  it("merges marks that land on the same pixel row", () => {
    expect(markRows([500, 501, 502], 2000, 400)).toEqual([100]);
  });
  it("keeps the last row inside the track", () => {
    expect(markRows([2000], 2000, 400)).toEqual([399]);
  });
  it("returns nothing before the editor has a size", () => {
    expect(markRows([10], 0, 400)).toEqual([]);
    expect(markRows([10], 2000, 0)).toEqual([]);
  });
});
