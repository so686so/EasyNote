import { describe, expect, it } from "vitest";
import { rulesOf, withItem } from "../editor/customSyntax/rules";
import { CUSTOM_TEXT, sampleLines } from "./colorSamples";

const text = (page: "code" | "markdown" | "custom") =>
  sampleLines(page, rulesOf({})).map((line) => line.map((p) => p.text).join(""));

describe("colour box samples (SPEC-066 3.2)", () => {
  it("shows the three pieces of text as they were given", () => {
    expect(text("code")).toEqual(["```c++", "int main()", "{", "    return 0;", "}", "```"]);
    expect(text("markdown")).toEqual([
      "# Markdown",
      "- **MD** *Syntax* `Mode`",
      "| Table | ~~MD~~ |",
      "| ----- | ------ |",
      "|       | Sample |",
    ]);
    expect(text("custom")).toEqual(CUSTOM_TEXT);
  });

  it("paints code and markdown with the variables of the editor", () => {
    const colorOf = (page: "code" | "markdown", word: string) =>
      sampleLines(page, rulesOf({})).flat().find((p) => p.text === word)?.color;
    expect(colorOf("code", "return")).toBe("var(--code-control)");
    expect(colorOf("code", "main")).toBe("var(--code-function)");
    expect(colorOf("code", "0")).toBe("var(--code-number)");
    expect(colorOf("markdown", " Markdown")).toBe("var(--md-heading)");
    expect(colorOf("markdown", "Mode")).toBe("var(--md-code)");
  });

  it("paints the custom piece by the rules: separators, line heads, brackets and what is inside", () => {
    const lines = sampleLines("custom", rulesOf({}));
    expect(lines[0]).toEqual([{ text: CUSTOM_TEXT[0], color: "var(--cs-sep-eq, #569cd6)" }]);
    expect(lines[4]).toEqual([{ text: CUSTOM_TEXT[4], color: "var(--cs-sep-star, #c586c0)" }]);
    expect(lines[1][0]).toEqual({ text: "@", color: "var(--cs-p1-at, #4fc1ff)" });
    const colors = lines[1].map((p) => p.color);
    expect(colors).toContain("var(--cs-w-square, #ffd700)");
    expect(colors).toContain("var(--cs-w-square-in, #9cdcfe)");
    expect(lines[2].map((p) => p.color)).toContain("var(--cs-w-angle-in, #4ec9b0)");
    expect(lines[3].map((p) => p.color)).toContain("var(--cs-w-curly, #179fff)");
  });

  it("leaves a rule that is off without its colour", () => {
    const off = rulesOf(withItem({}, "p1-at", { on: false }));
    expect(sampleLines("custom", off)[1][0].color).toBeUndefined();
  });
});
