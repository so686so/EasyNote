import { describe, expect, it } from "vitest";
import {
  highlightModeNotice,
  nextHighlightMode,
  parseHighlightMode,
} from "./highlightMode";

describe("highlight modes (SPEC-004 3.2)", () => {
  it("cycles off → markdown → custom → off", () => {
    expect(nextHighlightMode("off")).toBe("markdown");
    expect(nextHighlightMode("markdown")).toBe("custom");
    expect(nextHighlightMode("custom")).toBe("off");
  });

  it("reads a saved mode", () => {
    expect(parseHighlightMode("custom")).toBe("custom");
    expect(parseHighlightMode("off")).toBe("off");
  });

  it("falls back to markdown for missing or unknown values", () => {
    expect(parseHighlightMode(undefined)).toBe("markdown");
    expect(parseHighlightMode("rainbow")).toBe("markdown");
    // A mode removed on 2026-12-03.
    expect(parseHighlightMode("inline")).toBe("markdown");
    expect(parseHighlightMode(3)).toBe("markdown");
  });

  it("reads the earlier on/off switch when there is no mode", () => {
    expect(parseHighlightMode(undefined, false)).toBe("off");
    expect(parseHighlightMode(undefined, true)).toBe("markdown");
    expect(parseHighlightMode("custom", false)).toBe("custom");
  });

  it("says that the custom mode has no rules yet", () => {
    expect(highlightModeNotice("markdown")).toBe("Markdown Syntax");
    expect(highlightModeNotice("custom")).toBe("Custom Syntax (아직 규칙이 없습니다)");
  });
});
