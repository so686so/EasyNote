import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { lineSelection } from "./lineSelect";

// "aa\nbbb\nc" -> line 1: 0..2, line 2: 3..6, line 3: 7..8
const doc = Text.of(["aa", "bbb", "c"]);

describe("lineSelection", () => {
  it("selects one line with its line break", () => {
    expect(lineSelection(doc, 1, 1)).toEqual({ anchor: 0, head: 3 });
    expect(lineSelection(doc, 2, 2)).toEqual({ anchor: 3, head: 7 });
  });
  it("selects downwards over several lines", () => {
    expect(lineSelection(doc, 1, 2)).toEqual({ anchor: 0, head: 7 });
  });
  it("selects upwards with the anchor after the starting line", () => {
    expect(lineSelection(doc, 2, 1)).toEqual({ anchor: 7, head: 0 });
  });
  it("stops at the end of a last line without a line break", () => {
    expect(lineSelection(doc, 3, 3)).toEqual({ anchor: 7, head: 8 });
    expect(lineSelection(doc, 3, 2)).toEqual({ anchor: 8, head: 3 });
  });
  it("keeps line numbers inside the document", () => {
    expect(lineSelection(doc, 0, 99)).toEqual({ anchor: 0, head: 8 });
  });
});
