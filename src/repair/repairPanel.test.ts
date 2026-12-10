import { describe, expect, it } from "vitest";
import { mayHoldMojibake } from "./repairPanel";
import { findMojibake } from "./mojibake";

describe("the clue of broken text (SPEC-058)", () => {
  it("finds none in plain Korean and English", () => {
    expect(mayHoldMojibake("한글 메모 English 123 | 표 | - 목록")).toBe(false);
  });
  it("finds one in every kind of broken text", () => {
    for (const text of ["ì•ˆë…•í•˜ì„¸ìš”", "¾È³çÇÏ¼¼¿ä", "깨짐 � 남음"]) {
      expect(mayHoldMojibake(text)).toBe(true);
    }
  });
  it("is never false where the finder would find something", () => {
    for (const text of ["인사: ì•ˆë…•í•˜ì„¸ìš” 끝", "¾È³çÇÏ¼¼¿ä", "a�b", "ï¿½"]) {
      const found = findMojibake(text);
      if (found.repairs.length || found.lost) expect(mayHoldMojibake(text)).toBe(true);
    }
  });
});
