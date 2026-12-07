import { codeFolding, foldEffect } from "@codemirror/language";
import { EditorSelection, EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { addCursorGoal, addCursorSpec } from "./addCursor";

const make = (lines: string[], anchor: number, head = anchor) =>
  EditorState.create({
    doc: lines.join("\n"),
    selection: EditorSelection.single(anchor, head),
    extensions: [EditorState.allowMultipleSelections.of(true), addCursorGoal, codeFolding()],
  });

/** Presses the key `times` times and returns the state after. */
function press(state: EditorState, direction: 1 | -1, times = 1): EditorState {
  for (let i = 0; i < times; i++) {
    const spec = addCursorSpec(state, direction);
    if (spec) state = state.update(spec).state;
  }
  return state;
}

/** Every cursor as "line:column" (columns counted from 0, in characters). */
const cursors = (state: EditorState) =>
  state.selection.ranges.map((r) => {
    const line = state.doc.lineAt(r.head);
    return `${line.number}:${r.head - line.from}`;
  });

describe("adding cursors above and below (SPEC-047)", () => {
  it("adds one cursor per press below, and above (AC-1)", () => {
    const lines = ["aaaa", "bbbb", "cccc", "dddd", "eeee"];
    expect(cursors(press(make(lines, 2), 1, 3))).toEqual(["1:2", "2:2", "3:2", "4:2"]);
    expect(cursors(press(make(lines, 4 * 5 + 2), -1, 3))).toEqual(["2:2", "3:2", "4:2", "5:2"]);
  });

  it("puts the typed text in every cursor (AC-1)", () => {
    const state = press(make(["ab", "cd", "ef"], 1), 1, 2);
    const typed = state.update(state.replaceSelection("X")).state;
    expect(typed.doc.toString()).toBe("aXb\ncXd\neXf");
  });

  it("goes to the end of a short line and back to the first column after it (AC-2)", () => {
    const state = press(make(["abcdefgh", "ab", "abcdefgh"], 6), 1, 2);
    expect(cursors(state)).toEqual(["1:6", "2:2", "3:6"]);
  });

  it("keeps the new cursors at the ends of lines when the first one is at a line end (AC-3)", () => {
    const state = press(make(["abcdef", "ab", "abcdefgh", ""], 6), 1, 3);
    expect(cursors(state)).toEqual(["1:6", "2:2", "3:8", "4:0"]);
  });

  it("takes an empty line as column 0, not as a line end", () => {
    const state = press(make(["", "abc", "a"], 0), 1, 2);
    expect(cursors(state)).toEqual(["1:0", "2:0", "3:0"]);
  });

  it("counts 한글 as two cells and a tab up to the next tab stop, as VS Code does (AC-4)", () => {
    // After 메모: cell 4, so the cursor below goes after "abcd".
    expect(cursors(press(make(["메모장", "abcdef"], 2), 1))).toEqual(["1:2", "2:4"]);
    // Cell 4 from ASCII onto 한글: after two syllables.
    expect(cursors(press(make(["abcdef", "메모장"], 4), 1))).toEqual(["1:4", "2:2"]);
    // After "	a" with a tab size of 4: cell 5.
    expect(cursors(press(make(["	abc", "abcdefg"], 2), 1))).toEqual(["1:2", "2:5"]);
  });

  it("goes to the nearer edge inside a wide character, the one before on a tie (AC-4)", () => {
    // Cell 3 falls in the middle of 나: before it.
    expect(cursors(press(make(["abcdef", "가나다"], 3), 1))).toEqual(["1:3", "2:1"]);
    // Cell 3 inside a tab of size 4 (cells 0-4): the end is nearer.
    expect(cursors(press(make(["abcdef", "	x"], 3), 1))).toEqual(["1:3", "2:1"]);
    // Cell 1 inside the tab: the start is nearer.
    expect(cursors(press(make(["abcdef", "	x"], 1), 1))).toEqual(["1:1", "2:0"]);
  });

  it("keeps the remembered cell through a 한글 line and back", () => {
    // Cell 5: inside 모 on line 2 (cells 4-6, tie goes before), then cell 5 again on line 3.
    expect(cursors(press(make(["abcdefgh", "메모장", "abcdefgh"], 5), 1, 2))).toEqual(["1:5", "2:2", "3:5"]);
  });

  it("counts an emoji as two cells", () => {
    expect(cursors(press(make(["😀x", "abcdef"], 2), 1))).toEqual(["1:2", "2:2"]);
    expect(cursors(press(make(["😀xy", "abcdef"], 3), 1))).toEqual(["1:3", "2:3"]);
  });

  it("does nothing at the top or the bottom of the text (AC-5)", () => {
    expect(addCursorSpec(make(["ab", "cd"], 1), -1)).toBeNull();
    expect(addCursorSpec(make(["ab", "cd"], 4), 1)).toBeNull();
    // After reaching the last line, more presses change nothing.
    expect(cursors(press(make(["ab", "cd"], 1), 1, 4))).toEqual(["1:1", "2:1"]);
  });

  it("keeps the first cursor as the main one, for Esc (AC-5)", () => {
    const state = press(make(["ab", "cd", "ef"], 1), 1, 2);
    expect(state.selection.main.head).toBe(1);
  });

  it("forgets the remembered column once the cursors are moved or the text changes", () => {
    let state = press(make(["abcdef", "abcdef", "abcdef"], 1), 1);
    expect(state.field(addCursorGoal)).toBe(1);
    state = state.update(state.replaceSelection("X")).state;
    expect(state.field(addCursorGoal)).toBeNull();
    // The next press starts from the bottom cursor where it is now: column 2, not 1.
    expect(cursors(press(state, 1)).at(-1)).toBe("3:2");
  });

  it("keeps a selection and adds an empty cursor at the column of its cursor end (3.2)", () => {
    const state = press(make(["abcdef", "abcdef"], 1, 4), 1);
    const [first, added] = state.selection.ranges;
    expect([first.from, first.to]).toEqual([1, 4]);
    expect(added.empty).toBe(true);
    expect(cursors(state)).toEqual(["1:4", "2:4"]);
  });

  it("goes on from the bottommost cursor, wherever the main one is", () => {
    const start = make(["abc", "abc", "abc", "abc"], 1);
    const two = start.update({
      selection: EditorSelection.create([EditorSelection.cursor(1), EditorSelection.cursor(5)], 0),
    }).state;
    expect(cursors(press(two, 1))).toEqual(["1:1", "2:1", "3:1"]);
    expect(addCursorSpec(two, -1)).toBeNull();
  });

  it("skips the lines hidden in a fold (3.5)", () => {
    // Lines 2-3 folded under line 1.
    const lines = ["head", "in1", "in2", "after", "last"];
    let state = make(lines, 2);
    state = state.update({ effects: foldEffect.of({ from: state.doc.line(1).to, to: state.doc.line(3).to }) }).state;
    expect(cursors(press(state, 1))).toEqual(["1:2", "4:2"]);
    // Up from below the fold lands on the head line.
    let below = make(lines, state.doc.line(4).from + 1);
    below = below.update({ effects: foldEffect.of({ from: below.doc.line(1).to, to: below.doc.line(3).to }) }).state;
    expect(cursors(press(below, -1))).toEqual(["1:1", "4:1"]);
  });

  it("works on a locked tab: the cursors move, the text does not (3.5)", () => {
    const locked = EditorState.create({
      doc: "ab\ncd",
      selection: { anchor: 1 },
      extensions: [EditorState.allowMultipleSelections.of(true), addCursorGoal, EditorState.readOnly.of(true)],
    });
    expect(cursors(press(locked, 1))).toEqual(["1:1", "2:1"]);
  });
});
