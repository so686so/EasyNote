import { describe, expect, it } from "vitest";
import { findColorCodes } from "./colorSwatch";

const colors = (text: string) => findColorCodes(text).map((c) => c.color);

describe("findColorCodes (SPEC-004 3.3)", () => {
  it("finds six-digit values in either case", () => {
    expect(findColorCodes("색 #00ff00 과 #1E1E1E")).toEqual([
      { from: 2, color: "#00ff00" },
      { from: 12, color: "#1E1E1E" },
    ]);
  });

  it("ignores three and eight digit values", () => {
    expect(colors("#0f0 #00ff0080")).toEqual([]);
  });

  it("ignores values glued to letters or digits", () => {
    expect(colors("#00ff001 #abcdefg a#00ff00 1#00ff00")).toEqual([]);
  });

  it("ignores a heading mark followed by a space", () => {
    expect(colors("# 00ff00")).toEqual([]);
  });

  it("accepts punctuation, 한글 and line edges around a value", () => {
    expect(colors("#00ff00, (#112233) `#445566` 색#778899\n#aabbcc")).toEqual([
      "#00ff00",
      "#112233",
      "#445566",
      "#778899",
      "#aabbcc",
    ]);
  });

  it("does not take non-hex letters", () => {
    expect(colors("#gggggg #12345z")).toEqual([]);
  });
});
