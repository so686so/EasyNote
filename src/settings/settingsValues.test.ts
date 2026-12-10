import { describe, expect, it } from "vitest";
import {
  checkedText,
  classifyFont,
  DEFAULT_FONT_STACK,
  fontStack,
  glassAlpha,
  parseFontFamily,
  sameSettings,
  type SettingsDraft,
} from "./settingsValues";

describe("the saved font (SPEC-025 3.4)", () => {
  it("takes a plain name and trims it", () => {
    expect(parseFontFamily("D2Coding")).toBe("D2Coding");
    expect(parseFontFamily("  맑은 고딕 ")).toBe("맑은 고딕");
  });

  it("takes nothing that is not a usable name", () => {
    for (const value of [undefined, null, 3, "", "   ", "a".repeat(101), 'a"b', "a;b", "a\\b", "a{b}", "a\nb", "<x>"]) {
      expect(parseFontFamily(value), String(value)).toBeNull();
    }
  });

  it("puts the chosen font in front of the default stack", () => {
    expect(fontStack(null)).toBe(DEFAULT_FONT_STACK);
    expect(fontStack("Consolas")).toBe(`"Consolas", ${DEFAULT_FONT_STACK}`);
  });
});

describe("the tag of a font in the list (SPEC-025 3.4)", () => {
  it("sees fixed width, and 한글 as wide as two letters", () => {
    expect(classifyFont({ i: 55, w: 55, hangul: 110, aa: 110 })).toBe("wide");
    expect(classifyFont({ i: 55, w: 55, hangul: 100, aa: 110 })).toBe("mono");
    expect(classifyFont({ i: 22, w: 94, hangul: 90, aa: 110 })).toBe("proportional");
  });

  it("allows half a pixel of rounding", () => {
    expect(classifyFont({ i: 55.2, w: 55, hangul: 110.4, aa: 110 })).toBe("wide");
    expect(classifyFont({ i: 55.8, w: 55, hangul: 110, aa: 110 })).toBe("proportional");
  });
});

describe("the see-through background (SPEC-025, REQ-42)", () => {
  it("is 90% when on and solid when off", () => {
    expect(glassAlpha(true)).toBe("90%");
    expect(glassAlpha(false)).toBe("100%");
  });
});

describe("whether 확인 changes anything (SPEC-025 3.1)", () => {
  const base: SettingsDraft = {
    fontFamily: null,
    fontSize: 14,
    glass: true,
    suggest: { english: true, hangul: false },
    tabLock: true,
    updateCheck: true,
    colors: { "md-link": "#ff0000" },
    customSyntax: { items: { num: { on: false } } },
  };

  it("is the same for equal values, also in a new object", () => {
    expect(sameSettings(base, { ...base, suggest: { ...base.suggest }, colors: { ...base.colors }, customSyntax: { items: { num: { on: false } } } })).toBe(true);
  });

  it("differs when any one value differs", () => {
    const changes: Partial<SettingsDraft>[] = [
      { fontFamily: "Consolas" },
      { fontSize: 15 },
      { glass: false },
      { suggest: { english: false, hangul: false } },
      { suggest: { english: true, hangul: true } },
      { tabLock: false },
      { updateCheck: false },
      { colors: {} },
      { colors: { "md-link": "#00ff00" } },
      { colors: { "md-link": "#ff0000", "md-quote": "#ffffff" } },
      { customSyntax: {} },
      { customSyntax: { minRule: 3, items: { num: { on: false } } } },
    ];
    for (const change of changes) expect(sameSettings(base, { ...base, ...change }), JSON.stringify(change)).toBe(false);
  });
});

describe("the time of the last look for a new version (SPEC-063 3.5)", () => {
  it("is written as a date and a time of this PC", () => {
    expect(checkedText(new Date(2026, 11, 10, 14, 32, 59).getTime())).toBe("2026-12-10 14:32");
    expect(checkedText(new Date(2027, 0, 5, 9, 4).getTime())).toBe("2027-01-05 09:04");
  });
});
