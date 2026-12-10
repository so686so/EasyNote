import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { linkFields, linkFieldsActive, linkHintAt } from "../editor/linkFields";
import { markdownLanguage } from "../editor/markdownLanguage";
import { insertImage, insertLink, insertTable, insertText } from "./insert";

// "^" marks the cursor; "<" and ">" mark a selection.
function stateOf(marked: string, extra: never[] = []) {
  const extensions = [markdownLanguage, linkFields, ...extra];
  const from = marked.indexOf("<");
  if (from >= 0) {
    const doc = marked.replace("<", "").replace(">", "");
    return EditorState.create({ doc, selection: { anchor: from, head: marked.indexOf(">") - 1 }, extensions });
  }
  return EditorState.create({ doc: marked.replace("^", ""), selection: { anchor: marked.indexOf("^") }, extensions });
}
function show(state: EditorState) {
  const { main } = state.selection;
  const text = state.doc.toString();
  return main.empty
    ? text.slice(0, main.head) + "^" + text.slice(main.head)
    : text.slice(0, main.from) + "<" + text.slice(main.from, main.to) + ">" + text.slice(main.to);
}
const after = (marked: string, edit: (state: EditorState) => ReturnType<typeof insertLink>) => {
  const state = stateOf(marked);
  return state.update(edit(state)!).state;
};
const size = (columns: number, rows: number) => ({ columns, rows });

describe("palette edits (SPEC-005 3.2)", () => {
  it("puts a table on an empty line, the cursor in the first header cell", () => {
    expect(show(after("^", (s) => insertTable(s, size(3, 3))))).toBe(
      "| ^    |     |     |\n| --- | --- | --- |\n|     |     |     |\n|     |     |     |",
    );
  });
  it("puts a table below a line with text, an empty line apart on both sides", () => {
    expect(show(after("te^xt\nmore", (s) => insertTable(s, size(1, 2))))).toBe("text\n\n| ^    |\n| --- |\n|     |\n\nmore");
    expect(show(after("text\n^", (s) => insertTable(s, size(1, 2))))).toBe("text\n\n| ^    |\n| --- |\n|     |");
  });
  it("counts the header row in the rows (SPEC-057)", () => {
    expect(show(after("^", (s) => insertTable(s, size(2, 1))))).toBe("| ^    |     |\n| --- | --- |");
    expect(show(after("^", (s) => insertTable(s, size(1, 3))))).toBe("| ^    |\n| --- |\n|     |\n|     |");
  });
  it("makes a link or an image and starts its Tab stops", () => {
    const link = after("a ^", insertLink);
    expect(show(link)).toBe("a [^]()");
    expect(linkHintAt(link)).toBe("Tab 주소 칸으로");
    const image = after("^", insertImage);
    expect(show(image)).toBe("![^]()");
    expect(linkFieldsActive(image)).toBe(true);
  });
  it("takes the selection as the text and goes on in the address", () => {
    const link = after("a <bc> d", insertLink);
    expect(show(link)).toBe("a [bc](^) d");
    expect(linkHintAt(link)).toBe("Tab 링크 밖으로 · Shift+Tab 글 칸으로");
    expect(show(after("<bc>", insertImage))).toBe("![bc](^)");
  });
  it("puts text in over the selection", () => {
    expect(show(after("at <old>", (s) => insertText(s, "new")))).toBe("at new^");
  });
  it("changes nothing on a locked tab", () => {
    const state = stateOf("^", [EditorState.readOnly.of(true)] as never);
    expect(insertTable(state, size(3, 2))).toBeNull();
    expect(insertLink(state)).toBeNull();
    expect(insertText(state, "x")).toBeNull();
  });
  it("is one step for undo, marked as coming from the palette", () => {
    const state = stateOf("^");
    expect(state.update(insertLink(state)!).isUserEvent("input.palette")).toBe(true);
  });
});

describe("Tab stops of a link (SPEC-005 3.5)", () => {
  const typed = (state: EditorState, text: string) =>
    state.update({ ...state.replaceSelection(text), userEvent: "input.type" }).state;
  it("stay while the link is typed into and end when the cursor leaves it", () => {
    let state = typed(after("a ^ b", insertLink), "글");
    expect(show(state)).toBe("a [글^]() b");
    expect(linkFieldsActive(state)).toBe(true);
    state = state.update({ selection: { anchor: 0 } }).state;
    expect(linkFieldsActive(state)).toBe(false);
    // Coming back does not start them again.
    expect(linkFieldsActive(state.update({ selection: { anchor: 4 } }).state)).toBe(false);
  });
  it("end when the link is taken apart", () => {
    const state = after("^", insertLink);
    const broken = state.update({ changes: { from: 2, to: 3 } }).state;
    expect(broken.doc.toString()).toBe("[])");
    expect(linkFieldsActive(broken)).toBe(false);
  });
  it("follow the link when text is typed before it", () => {
    const state = after("ab ^", insertLink);
    const moved = state.update({ changes: { from: 0, insert: "xx" } }).state;
    expect(linkFieldsActive(moved)).toBe(true);
  });
});
