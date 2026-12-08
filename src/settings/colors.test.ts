import { describe, expect, it } from "vitest";
import { parseSessionState } from "../session/sessionState";
// @ts-expect-error node's fs, only in the test run (the project has no @types/node). Vitest
// hands CSS files to `?raw` imports as an empty string, so theme.css is read from disk.
import { readFileSync } from "node:fs";
import { applyColors, colorOf, COLORS, normalizeColor, parseColors, sameColors, withColor } from "./colors";

describe("the colour table (SPEC-050 3.2)", () => {
  it("has 7 markdown and 10 code colours with distinct keys", () => {
    expect(COLORS.filter((c) => c.group === "markdown")).toHaveLength(7);
    expect(COLORS.filter((c) => c.group === "code")).toHaveLength(10);
    expect(new Set(COLORS.map((c) => c.key)).size).toBe(17);
  });

  it("keeps the same defaults as theme.css", () => {
    const css: string = readFileSync(new URL("../theme.css", import.meta.url), "utf8");
    for (const { key, fallback } of COLORS) {
      const found = css.match(new RegExp(`--${key}:\\s*(#[0-9a-f]{6});`, "i"));
      expect(found?.[1].toLowerCase(), key).toBe(fallback);
    }
  });
});

describe("typed colours (SPEC-050 3.3)", () => {
  it("takes #rrggbb in any case and stores it in lower case", () => {
    expect(normalizeColor("#AbCdEf")).toBe("#abcdef");
    expect(normalizeColor(" #123456 ")).toBe("#123456");
  });

  it("refuses anything else", () => {
    for (const text of ["#12345", "123456", "#ABC", "#GGGGGG", "#1234567", "", "red"]) {
      expect(normalizeColor(text), text).toBeNull();
    }
  });
});

describe("overrides", () => {
  it("drop a colour set back to its default", () => {
    const changed = withColor({}, "md-link", "#ff0000");
    expect(changed).toEqual({ "md-link": "#ff0000" });
    expect(withColor(changed, "md-link", "#4fc1ff")).toEqual({});
    expect(colorOf(changed, "md-link")).toBe("#ff0000");
    expect(colorOf({}, "md-link")).toBe("#4fc1ff");
  });

  it("compare by content", () => {
    expect(sameColors({ "md-link": "#ff0000" }, { "md-link": "#ff0000" })).toBe(true);
    expect(sameColors({ "md-link": "#ff0000" }, {})).toBe(false);
    expect(sameColors({}, { "md-quote": "#ffffff" })).toBe(false);
  });

  it("set changed variables and remove the others", () => {
    const set = new Map<string, string>();
    const style = {
      setProperty: (name: string, value: string) => void set.set(name, value),
      removeProperty: (name: string) => (set.delete(name), ""),
    } as unknown as CSSStyleDeclaration;
    applyColors({ "md-link": "#ff0000", "code-type": "#00ff00" }, style);
    expect(Object.fromEntries(set)).toEqual({ "--md-link": "#ff0000", "--code-type": "#00ff00" });
    applyColors({}, style);
    expect(set.size).toBe(0);
  });
});

describe("session value (SPEC-050 AC-7)", () => {
  it("keeps known keys with valid colours that are not the default", () => {
    expect(
      parseColors({
        "md-link": "#FF0000",
        "md-quote": "#6a9955",
        "md-heading": "blue",
        "no-such": "#123456",
        "code-type": 5,
      }),
    ).toEqual({ "md-link": "#ff0000" });
    expect(parseColors("x")).toEqual({});
    expect(parseColors(["#ff0000"])).toEqual({});
  });

  it("reads old sessions without colours and leaves the other settings alone", () => {
    expect(parseSessionState({ settings: { glass: false } }).settings.colors).toEqual({});
    const state = parseSessionState({ settings: { glass: false, fontSize: 18, colors: { "md-link": "#ff0000", bad: 1 } } });
    expect(state.settings.colors).toEqual({ "md-link": "#ff0000" });
    expect(state.settings.glass).toBe(false);
    expect(state.settings.fontSize).toBe(18);
    expect(parseSessionState({ settings: { colors: null } }).settings.colors).toEqual({});
  });
});
