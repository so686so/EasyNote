import { describe, expect, it } from "vitest";

// SPEC-053: one name for each function. The old words are built from parts so that this file
// does not match itself.
const OLD = ["행" + " 고정", "줄" + " 표시", "clear" + " marks", "mark" + " line"];
const sources = import.meta.glob(["../**/*.ts", "!../**/*.test.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

describe("wording (SPEC-053)", () => {
  it("reads the sources", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
  });

  it("has no old name of the line highlight or the line pin", () => {
    const found = Object.entries(sources).flatMap(([file, text]) =>
      OLD.filter((word) => text.includes(word)).map((word) => `${file}: ${word}`),
    );
    expect(found).toEqual([]);
  });
});
