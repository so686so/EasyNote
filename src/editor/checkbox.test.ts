import { describe, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { toggleCheckboxes } from "./checkbox";

/** Applies Alt+C with the selection from..to (default: cursor at 0); returns text and cursor. */
function toggle(doc: string, from = 0, to = from) {
  let state = EditorState.create({ doc, selection: { anchor: from, head: to } });
  const spec = toggleCheckboxes(state);
  if (spec) state = state.update(spec).state;
  return { doc: state.doc.toString(), head: state.selection.main.head };
}

describe("toggleCheckboxes", () => {
  it("checks and unchecks", () => {
    expect(toggle("- [ ] 우유").doc).toBe("- [x] 우유");
    expect(toggle("- [x] 우유").doc).toBe("- [ ] 우유");
    expect(toggle("- [X] 우유").doc).toBe("- [ ] 우유");
  });
  it("makes a checkbox on list lines and plain lines", () => {
    expect(toggle("- 우유").doc).toBe("- [ ] 우유");
    expect(toggle("우유").doc).toBe("- [ ] 우유");
    expect(toggle("1. 우유").doc).toBe("1. [ ] 우유");
    expect(toggle("* 우유").doc).toBe("* [ ] 우유");
  });
  it("keeps the indentation", () => {
    expect(toggle("    - [ ] 우유").doc).toBe("    - [x] 우유");
    expect(toggle("\t우유").doc).toBe("\t- [ ] 우유");
  });
  it("keeps the cursor beside the same text", () => {
    expect(toggle("우유", 1)).toEqual({ doc: "- [ ] 우유", head: 7 });
    expect(toggle("- [ ] 우유", 8)).toEqual({ doc: "- [x] 우유", head: 8 });
  });
  it("on an empty line adds a checkbox with the cursor after it", () => {
    expect(toggle("")).toEqual({ doc: "- [ ] ", head: 6 });
  });
  it("does not take `[ ]` without a list marker, or `[link]`, for a checkbox", () => {
    expect(toggle("- [link](url)").doc).toBe("- [ ] [link](url)");
    expect(toggle("- [x]y").doc).toBe("- [ ] [x]y");
  });
  it("with several lines: adds missing boxes first, then checks all, then unchecks all", () => {
    const start = "- 하나\n\n- [x] 둘\n셋";
    const first = toggle(start, 0, start.length).doc;
    expect(first).toBe("- [ ] 하나\n\n- [x] 둘\n- [ ] 셋");
    const second = toggle(first, 0, first.length).doc;
    expect(second).toBe("- [x] 하나\n\n- [x] 둘\n- [x] 셋");
    expect(toggle(second, 0, second.length).doc).toBe("- [ ] 하나\n\n- [ ] 둘\n- [ ] 셋");
  });
  it("a selection ending at the start of a line leaves that line alone", () => {
    expect(toggle("- [ ] a\n- [ ] b", 0, 8).doc).toBe("- [x] a\n- [ ] b");
  });
});
