import { describe, expect, it } from "vitest";
import { webAddress } from "./links";

describe("webAddress (SPEC-001 3.3)", () => {
  it("accepts http and https addresses", () => {
    expect(webAddress("https://example.com/a?b=1#c")).toBe("https://example.com/a?b=1#c");
    expect(webAddress("http://example.org")).toBe("http://example.org/");
  });

  it("rejects everything else", () => {
    for (const href of [null, "", "#top", "notes/a.md", "C:/photos/cat.png", "file:///C:/a.txt", "mailto:a@b.c", "javascript:alert(1)", "ms-settings:", "https://"]) {
      expect(webAddress(href)).toBeNull();
    }
  });
});
