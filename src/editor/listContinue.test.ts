import { describe, expect, it } from "vitest";
import { EditorSelection, EditorState } from "@codemirror/state";
import { continueList } from "./listContinue";

/** `|` marks a cursor. Returns the text after Enter with the cursors marked, or null. */
function enter(marked: string): string | null {
  const cursors: number[] = [];
  let doc = "";
  for (const ch of marked) {
    if (ch === "|") cursors.push(doc.length);
    else doc += ch;
  }
  let state = EditorState.create({
    doc,
    selection: EditorSelection.create(cursors.map((c) => EditorSelection.cursor(c))),
    extensions: [EditorState.allowMultipleSelections.of(true)],
  });
  const spec = continueList(state);
  if (!spec) return null;
  state = state.update(spec).state;
  let out = state.doc.toString();
  for (const r of [...state.selection.ranges].reverse()) {
    out = `${out.slice(0, r.head)}|${out.slice(r.head)}`;
  }
  return out;
}

describe("continueList", () => {
  it("continues bullet markers", () => {
    expect(enter("- 우유|")).toBe("- 우유\n- |");
    expect(enter("* 우유|")).toBe("* 우유\n* |");
    expect(enter("+ 우유|")).toBe("+ 우유\n+ |");
  });
  it("counts numbers up", () => {
    expect(enter("3. 우유|")).toBe("3. 우유\n4. |");
    expect(enter("9) 우유|")).toBe("9) 우유\n10) |");
  });
  it("continues checkboxes unchecked", () => {
    expect(enter("- [ ] 우유|")).toBe("- [ ] 우유\n- [ ] |");
    expect(enter("- [x] 우유|")).toBe("- [x] 우유\n- [ ] |");
    expect(enter("1. [X] 우유|")).toBe("1. [X] 우유\n2. [ ] |");
  });
  it("keeps the indentation", () => {
    expect(enter("    - 우유|")).toBe("    - 우유\n    - |");
    expect(enter("\t- 우유|")).toBe("\t- 우유\n\t- |");
  });
  it("moves the text after the cursor to the new item", () => {
    expect(enter("- 우유| 사기")).toBe("- 우유\n- | 사기");
  });
  it("replaces a selection", () => {
    const state = EditorState.create({ doc: "- 우유 사기", selection: { anchor: 4, head: 7 } });
    expect(state.update(continueList(state)!).state.doc.toString()).toBe("- 우유\n- ");
  });
  it("an empty item ends the list", () => {
    expect(enter("- 우유\n- |")).toBe("- 우유\n|");
    expect(enter("1. |")).toBe("|");
    expect(enter("- [ ] |")).toBe("|");
  });
  it("an indented empty item goes one level out", () => {
    expect(enter("    - |")).toBe("- |");
    expect(enter("        - |")).toBe("    - |");
    expect(enter("\t- |")).toBe("- |");
    expect(enter("  - |")).toBe("- |");
  });
  it("leaves other lines to the ordinary line break", () => {
    expect(enter("우유|")).toBeNull();
    expect(enter("---|")).toBeNull();
    expect(enter("**굵게** 글|")).toBeNull();
    expect(enter("-우유|")).toBeNull();
    expect(enter("|")).toBeNull();
  });
  it("is an ordinary line break before or inside the marker", () => {
    expect(enter("|- 우유")).toBeNull();
    expect(enter("-| 우유")).toBeNull();
  });
  it("handles each cursor by its own line", () => {
    expect(enter("- a|\n2. b|\nplain|")).toBe("- a\n- |\n2. b\n3. |\nplain\n|");
  });
});
