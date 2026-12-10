import { history, moveLineDown, moveLineUp, redo, undo } from "@codemirror/commands";
import { EditorSelection, EditorState, type StateCommand, type Transaction, type TransactionSpec } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import {
  afterCut,
  clearLinesSpec,
  LINE_LIMITS,
  lineMarks,
  mapLineStarts,
  mapMovedLines,
  parseSavedLines,
  savedLines,
  toggleLines,
  withSavedLines,
} from "./lineMarks";

/** Applies a change to "a\nbb\nccc\ndd" and tells which lines (1-based) keep a mark. */
function after(marked: number[], change: { from: number; to?: number; insert?: string }, text = "a\nbb\nccc\ndd") {
  const state = EditorState.create({ doc: text });
  const tr = state.update({ changes: change });
  const starts = marked.map((n) => state.doc.line(n).from);
  return mapLineStarts(starts, tr.changes, state.doc, tr.newDoc).map((pos) => {
    const line = tr.newDoc.lineAt(pos);
    expect(line.from).toBe(pos);
    return `${line.number}:${line.text}`;
  });
}

describe("mapLineStarts (SPEC-022 3.1)", () => {
  it("follows the line when lines are added or removed above", () => {
    expect(after([3], { from: 0, insert: "new\n" })).toEqual(["4:ccc"]);
    expect(after([3], { from: 0, to: 2 })).toEqual(["2:ccc"]);
  });

  it("stays when the line itself is edited", () => {
    expect(after([3], { from: 5, insert: "X" })).toEqual(["3:Xccc"]);
    expect(after([3], { from: 5, to: 6, insert: "Z" })).toEqual(["3:Zcc"]);
    expect(after([3], { from: 8, insert: "!" })).toEqual(["3:ccc!"]);
    // Emptied, but still a line.
    expect(after([3], { from: 5, to: 8 })).toEqual(["3:"]);
  });

  it("drops the mark when the whole line is deleted", () => {
    // With the line break behind it, with the one in front of it, and the last line.
    expect(after([3], { from: 5, to: 9 })).toEqual([]);
    expect(after([3], { from: 4, to: 8 })).toEqual([]);
    expect(after([4], { from: 8, to: 11 })).toEqual([]);
    // The neighbours keep theirs.
    expect(after([2, 3, 4], { from: 5, to: 9 })).toEqual(["2:bb", "3:dd"]);
  });

  it("does not move to an empty line above when the last line is deleted", () => {
    expect(after([3], { from: 2, to: 9 }, "x\n\nmarked")).toEqual([]);
  });

  it("drops an empty marked line that is removed", () => {
    expect(after([2], { from: 1, to: 2 }, "a\n\nb")).toEqual([]);
    expect(after([2], { from: 2, to: 3 }, "a\n\nb")).toEqual([]);
  });

  it("keeps the mark on the joined line after Backspace at the start", () => {
    expect(after([3], { from: 4, to: 5 })).toEqual(["2:bbccc"]);
  });

  it("goes down with its text when a line is put in right at its start", () => {
    expect(after([3], { from: 5, insert: "x\n" })).toEqual(["4:ccc"]);
    expect(after([3], { from: 5, insert: "\n" })).toEqual(["4:ccc"]);
    expect(after([3], { from: 5, insert: "x\ny" })).toEqual(["4:yccc"]);
  });

  it("stays on the upper part when the line is split", () => {
    expect(after([3], { from: 6, insert: "\n" })).toEqual(["3:c"]);
  });

  it("follows a line moved up (Alt+Up deletes the line above and puts it below)", () => {
    const state = EditorState.create({ doc: "a\nbb\nccc\ndd" });
    const tr = state.update({ changes: [{ from: 2, to: 5 }, { from: 8, insert: "\nbb" }] });
    expect(tr.newDoc.toString()).toBe("a\nccc\nbb\ndd");
    const mapped = mapLineStarts([5], tr.changes, state.doc, tr.newDoc);
    expect(mapped.map((pos) => tr.newDoc.lineAt(pos).text)).toEqual(["ccc"]);
  });

  it("merges two marks that end up on one line", () => {
    expect(after([2, 3], { from: 4, to: 5 })).toEqual(["2:bbccc"]);
  });
});

describe("toggleLines (SPEC-022 3.1)", () => {
  it("adds all when any is missing, removes all when all are there", () => {
    expect(toggleLines([10], [10, 20])).toEqual([10, 20]);
    expect(toggleLines([10, 20, 30], [10, 20])).toEqual([30]);
    expect(toggleLines([], [5])).toEqual([5]);
  });

  it("refuses to pass the limit, but still removes at the limit", () => {
    expect(toggleLines([1, 2], [3], 2)).toBeNull();
    expect(toggleLines([1, 2], [2], 2)).toEqual([1]);
  });
});

describe("parseSavedLines", () => {
  it("keeps whole numbers from 1, sorted, without repeats", () => {
    expect(parseSavedLines([5, 2, 2, 0, -1, 1.5, "3", null], "marks")).toEqual([2, 5]);
    expect(parseSavedLines(undefined, "pins")).toEqual([]);
  });

  it("keeps 100 marks and 30 pins at most (SPEC-022 3.6)", () => {
    const many = Array.from({ length: 300 }, (_, i) => i + 1);
    expect(parseSavedLines(many, "marks")).toHaveLength(100);
    expect(parseSavedLines(many, "pins")).toHaveLength(30);
    expect(LINE_LIMITS).toEqual({ marks: 100, pins: 30 });
  });
});

/** Runs a command of the editor on a state and gives the transaction it made. */
function run(state: EditorState, command: StateCommand): Transaction {
  let made: Transaction | undefined;
  command({ state, dispatch: (tr) => (made = tr) });
  if (!made) throw new Error("the command did nothing");
  return made;
}

const textsOf = (tr: Transaction, starts: number[]) => starts.map((pos) => tr.newDoc.lineAt(pos).text);

describe("mapMovedLines (SPEC-022 3.1, Alt+Up / Down)", () => {
  const start = (text: string, cursorLine: number, toLine = cursorLine) => {
    const state = EditorState.create({ doc: text });
    return state.update({
      selection: EditorSelection.range(state.doc.line(cursorLine).from, state.doc.line(toLine).to),
    }).state;
  };
  const moved = (state: EditorState, command: StateCommand, lines: number[]) => {
    const tr = run(state, command);
    const starts = lines.map((n) => state.doc.line(n).from);
    return textsOf(tr, mapMovedLines(starts, tr.changes, state.doc, tr.newDoc)!);
  };

  it("keeps the mark of the line that moves and of the neighbour it passes", () => {
    expect(moved(start("a\nbb\nccc\ndd", 2), moveLineDown, [2, 3])).toEqual(["ccc", "bb"]);
    expect(moved(start("a\nbb\nccc\ndd", 3), moveLineUp, [2, 3])).toEqual(["ccc", "bb"]);
    // Lines outside stay where they are.
    expect(moved(start("a\nbb\nccc\ndd", 2), moveLineDown, [1, 4])).toEqual(["a", "dd"]);
  });

  it("works for a block of several lines", () => {
    expect(moved(start("a\nbb\nccc\ndd", 1, 2), moveLineDown, [1, 2, 3])).toEqual(["ccc", "a", "bb"]);
    expect(moved(start("a\nbb\nccc\ndd", 3, 4), moveLineUp, [2, 3, 4])).toEqual(["ccc", "dd", "bb"]);
  });

  it("works for an empty line, and past an empty line", () => {
    expect(moved(start("a\n\nccc\ndd", 2), moveLineDown, [2])).toEqual([""]);
    expect(moved(start("a\n\nccc\ndd", 2), moveLineDown, [3])).toEqual(["ccc"]);
    expect(moved(start("a\nbb\n\ndd", 3), moveLineUp, [3])).toEqual([""]);
    expect(moved(start("a\nbb\n\ndd", 3), moveLineUp, [2])).toEqual(["bb"]);
    expect(moved(start("a\nbb\n\ndd", 2), moveLineDown, [2, 3])).toEqual(["", "bb"]);
  });

  it("works at the end of the document", () => {
    expect(moved(start("a\nbb\nccc", 2), moveLineDown, [2, 3])).toEqual(["ccc", "bb"]);
    expect(moved(start("a\nbb", 2), moveLineUp, [1, 2])).toEqual(["bb", "a"]);
  });

  it("says no to a change that is not a swap of lines", () => {
    const state = EditorState.create({ doc: "a\nbb" });
    const tr = state.update({ changes: { from: 0, insert: "x\n" } });
    expect(mapMovedLines([0], tr.changes, state.doc, tr.newDoc)).toBeNull();
  });
});

describe("marks and pins through edits (SPEC-022 3.1)", () => {
  const make = (text: string, marks: number[], pins: number[] = []) =>
    withSavedLines(
      EditorState.create({ doc: text, extensions: [history(), lineMarks({ notify: () => {}, onMenu: () => {} })] }),
      { marks, pins },
    );
  const apply = (state: EditorState, command: StateCommand) => run(state, command).state;
  const cursor = (state: EditorState, line: number) =>
    state.update({ selection: { anchor: state.doc.line(line).from } }).state;

  it("takes every mark off at once, and Ctrl+Z puts them back (SPEC-040)", () => {
    let state = make("a\nbb\nccc\ndd", [2, 3], [3]);
    state = state.update(clearLinesSpec(state, "marks")!).state;
    expect(savedLines(state)).toEqual({ marks: [], pins: [3] });
    expect(clearLinesSpec(state, "marks")).toBeNull();
    state = apply(state, undo);
    expect(savedLines(state)).toEqual({ marks: [2, 3], pins: [3] });
    state = apply(state, redo);
    expect(savedLines(state)).toEqual({ marks: [], pins: [3] });
    state = state.update(clearLinesSpec(state, "pins")!).state;
    expect(savedLines(state)).toEqual({ marks: [], pins: [] });
    expect(savedLines(apply(state, undo))).toEqual({ marks: [], pins: [3] });
  });

  it("gives a deleted line its mark and pin back on undo, and takes them again on redo", () => {
    let state = make("a\nbb\nccc\ndd", [2, 3], [3]);
    state = state.update({ changes: { from: 5, to: 9 }, userEvent: "delete.cut" }).state;
    expect(savedLines(state)).toEqual({ marks: [2], pins: [] });
    state = apply(state, undo);
    expect(state.doc.toString()).toBe("a\nbb\nccc\ndd");
    expect(savedLines(state)).toEqual({ marks: [2, 3], pins: [3] });
    state = apply(state, redo);
    expect(savedLines(state)).toEqual({ marks: [2], pins: [] });
    state = apply(state, undo);
    expect(savedLines(state)).toEqual({ marks: [2, 3], pins: [3] });
  });

  it("gives both lines their mark back when a join is undone", () => {
    let state = make("a\nbb\nccc\ndd", [2, 3]);
    state = state.update({ changes: { from: 4, to: 5 } }).state;
    expect(savedLines(state)).toEqual({ marks: [2], pins: [] });
    expect(savedLines(apply(state, undo))).toEqual({ marks: [2, 3], pins: [] });
  });

  it("does not bring back a mark that was switched off by hand", () => {
    let state = make("a\nbb\nccc", [2]);
    state = state.update({ changes: { from: 0, insert: "x" } }).state;
    state = withSavedLines(state, { marks: [3] });
    expect(savedLines(apply(state, undo))).toEqual({ marks: [3], pins: [] });
  });

  it("keeps both states when lines pass each other, also through undo and redo", () => {
    let state = cursor(make("a\nbb\nccc\ndd", [2], [3]), 2);
    state = apply(state, moveLineDown);
    expect(state.doc.toString()).toBe("a\nccc\nbb\ndd");
    expect(savedLines(state)).toEqual({ marks: [3], pins: [2] });
    state = apply(state, undo);
    expect(savedLines(state)).toEqual({ marks: [2], pins: [3] });
    state = apply(state, redo);
    expect(savedLines(state)).toEqual({ marks: [3], pins: [2] });
    state = apply(state, moveLineUp);
    expect(savedLines(state)).toEqual({ marks: [2], pins: [3] });
  });

  it("keeps the mark of an empty line that is moved, also through undo", () => {
    let state = cursor(make("a\n\nccc\ndd", [2], [3]), 2);
    state = apply(state, moveLineDown);
    expect(state.doc.toString()).toBe("a\nccc\n\ndd");
    expect(savedLines(state)).toEqual({ marks: [3], pins: [2] });
    expect(savedLines(apply(state, undo))).toEqual({ marks: [2], pins: [3] });
    state = apply(state, moveLineUp);
    expect(savedLines(state)).toEqual({ marks: [2], pins: [3] });
    expect(savedLines(apply(state, undo))).toEqual({ marks: [3], pins: [2] });
  });
});

describe("a line cut and pasted (SPEC-022 3.1)", () => {
  /** A stand-in for the editor view: applies transactions and lets the cut watcher see them. */
  const make = (text: string, saved: { marks?: number[]; pins?: number[] }, notices: string[] = []) => {
    let state = withSavedLines(
      EditorState.create({
        doc: text,
        extensions: [history(), lineMarks({ notify: (note, key) => notices.push(`${key}: ${note}`), onMenu: () => {} })],
      }),
      saved,
    );
    const dispatch = (tr: Transaction) => {
      state = tr.state;
      afterCut(tr);
    };
    return {
      get state() {
        return state;
      },
      dispatch,
      update: (spec: TransactionSpec) => dispatch(state.update(spec)),
      /** What the editor does for Ctrl+X without a selection. */
      cutLine(number: number) {
        const line = state.doc.line(number);
        dispatch(
          state.update({ selection: { anchor: line.from + 1 } }).state.update({
            changes: { from: line.from, to: Math.min(state.doc.length, line.to + 1) },
            userEvent: "delete.cut",
          }),
        );
        return line.text;
      },
      /** What the editor does for Ctrl+V of a line that was cut that way. */
      pasteLine(line: string, number: number) {
        dispatch(state.update({ changes: { from: state.doc.line(number).from, insert: `${line}\n` }, userEvent: "input.paste" }));
      },
    };
  };

  it("puts the mark and the pin on the pasted line", () => {
    const editor = make("a\nbb\nccc\ndd", { marks: [2], pins: [2] });
    const text = editor.cutLine(2);
    expect(savedLines(editor.state)).toEqual({ marks: [], pins: [] });
    editor.pasteLine(text, 3);
    expect(editor.state.doc.toString()).toBe("a\nccc\nbb\ndd");
    expect(savedLines(editor.state)).toEqual({ marks: [3], pins: [3] });
    // Undo takes the pasted line away, redo brings it back with its state.
    undo(editor);
    expect(savedLines(editor.state)).toEqual({ marks: [], pins: [] });
    redo(editor);
    expect(savedLines(editor.state)).toEqual({ marks: [3], pins: [3] });
  });

  it("gives the state back when the cut itself is undone", () => {
    const editor = make("a\nbb\nccc\ndd", { marks: [2], pins: [2, 3] });
    editor.cutLine(2);
    undo(editor);
    expect(savedLines(editor.state)).toEqual({ marks: [2], pins: [2, 3] });
  });

  it("leaves other pasted text alone, and forgets after a cut of a selection", () => {
    const editor = make("a\nbb\nccc\ndd", { marks: [2] });
    const text = editor.cutLine(2);
    editor.pasteLine("other", 1);
    expect(savedLines(editor.state).marks).toEqual([]);
    editor.update({ selection: { anchor: 0, head: 1 } });
    editor.update({ changes: { from: 0, to: 1 }, userEvent: "delete.cut" });
    editor.pasteLine(text, 1);
    expect(savedLines(editor.state).marks).toEqual([]);
  });

  it("tells how many marks and pins a cut of a selection took", () => {
    const notices: string[] = [];
    const editor = make("a\nbb\nccc\ndd\nee", { marks: [2, 3, 5], pins: [3] }, notices);
    // From inside line 1 to inside line 4: lines 2 and 3 go as a whole.
    editor.update({ selection: { anchor: 1, head: 10 } });
    editor.update({ changes: { from: 1, to: 10 }, userEvent: "delete.cut" });
    expect(notices).toEqual([
      "lineMarks-cut-marks: 하이라이트 2줄이 해제되었습니다",
      "lineMarks-cut-pins: 고정 1줄이 해제되었습니다",
    ]);
    expect(savedLines(editor.state)).toEqual({ marks: [2], pins: [] });
    undo(editor);
    expect(savedLines(editor.state)).toEqual({ marks: [2, 3, 5], pins: [3] });
  });
});