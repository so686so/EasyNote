import { describe, expect, it } from "vitest";
import {
  applyCustomColors,
  DEFAULT_RULE,
  GROUP_SYMBOLS,
  itemColor,
  itemLine,
  itemOn,
  ITEMS,
  minRuleOf,
  parseCustomSyntax,
  rulesOf,
  sameCustomSyntax,
  samePlaces,
  withDefaults,
  withItem,
  withMinRule,
} from "./rules";

describe("the rule table (SPEC-037 3.2, 3.5)", () => {
  it("has unique ids and a valid default colour for every item but the hex rule", () => {
    const ids = ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of ITEMS) {
      if (item.id === "hex") expect(item.color).toBe("");
      else expect(item.color, item.id).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("has every two-letter prefix of the four groups (3.3)", () => {
    for (const [group, symbols] of Object.entries(GROUP_SYMBOLS)) {
      expect(ITEMS.filter((item) => item.group === group).map((item) => item.name)).toEqual(symbols);
    }
  });

  it("starts with every rule on and the whole line only for [x] and [-]", () => {
    expect(ITEMS.every((item) => itemOn({}, item.id))).toBe(true);
    expect(ITEMS.filter((item) => itemLine({}, item.id)).map((item) => item.id)).toEqual(["cb-x", "cb-dash"]);
    expect(minRuleOf({})).toBe(DEFAULT_RULE);
  });
});

describe("the settings (3.4, AC-4, AC-11)", () => {
  it("keeps only values that differ from the defaults", () => {
    let s = withItem({}, "p1-at", { color: "#ff0000" });
    expect(s).toEqual({ items: { "p1-at": { color: "#ff0000" } } });
    s = withItem(s, "p1-at", { color: "#4fc1ff" });
    expect(s).toEqual({});
    expect(withItem({}, "num", { on: true })).toEqual({});
    expect(withItem({}, "cb-x", { line: true })).toEqual({});
    expect(withItem({}, "cb-x", { line: false })).toEqual({ items: { "cb-x": { line: false } } });
    expect(withMinRule({}, DEFAULT_RULE)).toEqual({});
    expect(withMinRule({}, 99)).toEqual({ minRule: 40 });
  });

  it("sets a whole group and then one symbol of it (AC-4)", () => {
    let s = {};
    for (const item of ITEMS.filter((i) => i.group === "arrow")) s = withItem(s, item.id, { color: "#00ff00" });
    expect(ITEMS.filter((i) => i.group === "arrow").every((i) => itemColor(s, i.id) === "#00ff00")).toBe(true);
    s = withItem(s, "p2-arrow-2", { color: "#0000ff" });
    expect(itemColor(s, "p2-arrow-2")).toBe("#0000ff");
    expect(itemColor(s, "p2-arrow-1")).toBe("#00ff00");
    s = withDefaults(s, ITEMS.filter((i) => i.group === "arrow").map((i) => i.id));
    expect(s).toEqual({});
  });

  it("tells colour changes from changes of the painted places", () => {
    expect(samePlaces({}, withItem({}, "num", { color: "#ffffff" }))).toBe(true);
    expect(samePlaces({}, withItem({}, "num", { on: false }))).toBe(false);
    expect(samePlaces({}, withMinRule({}, 3))).toBe(false);
    expect(sameCustomSyntax({}, withItem({}, "num", { color: "#ffffff" }))).toBe(false);
    expect(sameCustomSyntax(withItem(withItem({}, "a", {}), "num", { on: false }), { items: { num: { on: false } } })).toBe(true);
  });

  it("gives the painting the switches and the length", () => {
    const rules = rulesOf(withMinRule(withItem(withItem({}, "num", { on: false }), "p1-at", { line: true }), 3));
    expect(rules.on("num")).toBe(false);
    expect(rules.on("hex")).toBe(true);
    expect(rules.line("p1-at")).toBe(true);
    expect(rules.line("cb-x")).toBe(true);
    expect(rules.minRule).toBe(3);
  });
});

describe("reading the session (3.6, AC-14)", () => {
  it("drops only the wrong values", () => {
    expect(parseCustomSyntax({
      minRule: 2,
      items: {
        nope: { on: false },
        "p1-at": { color: "red", on: false },
        "w-round": { inner: "#ABCDEF", line: true },
        hex: { color: "#ffffff", on: false },
        "sep-eq": "x",
      },
    })).toEqual({ items: { "p1-at": { on: false }, "w-round": { inner: "#abcdef" }, hex: { on: false } } });
    expect(parseCustomSyntax({ minRule: 7 })).toEqual({ minRule: 7 });
    expect(parseCustomSyntax({ minRule: 7.5 })).toEqual({});
    expect(parseCustomSyntax(null)).toEqual({});
    expect(parseCustomSyntax([1])).toEqual({});
  });
});

describe("the colours on the page", () => {
  it("sets the changed colours and removes the defaults", () => {
    const set = new Map<string, string>([["--cs-num", "#000000"]]);
    const style = {
      setProperty: (name: string, value: string) => void set.set(name, value),
      removeProperty: (name: string) => (set.delete(name), ""),
    } as unknown as CSSStyleDeclaration;
    applyCustomColors(withItem(withItem({}, "p1-at", { color: "#ff0000" }), "w-dq", { inner: "#00ff00" }), style);
    expect(Object.fromEntries(set)).toEqual({ "--cs-p1-at": "#ff0000", "--cs-w-dq-in": "#00ff00" });
  });
});
