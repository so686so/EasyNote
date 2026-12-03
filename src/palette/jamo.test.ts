import { describe, expect, it } from "vitest";
import { hasHangul, toKeys } from "./jamo";

describe("toKeys (SPEC-007)", () => {
  it("turns 한글 back into the keys that typed it", () => {
    expect(toKeys("ㅅ뮤ㅣㄷ")).toBe("table");
    expect(toKeys("ㅜㅐㅈ")).toBe("now");
    expect(toKeys("ㅣㅑㅜㅏ")).toBe("link");
    expect(toKeys("ㅑㅡㅁㅎㄷ")).toBe("image");
    expect(toKeys("ㅇㅁㅅㄷ")).toBe("date");
    expect(toKeys("샤ㅡㄷ")).toBe("time");
  });
  it("takes double letters, compound vowels and last sounds apart", () => {
    expect(toKeys("꽊")).toBe("RhkR");
    expect(toKeys("값")).toBe("rkqt");
    expect(toKeys("ㅆㄳㅢ")).toBe("Trtml");
    expect(toKeys("힣")).toBe("glg");
  });
  it("leaves other characters alone", () => {
    expect(toKeys("ㅅ뮤ㅣㄷ 3x5")).toBe("table 3x5");
    expect(toKeys("abc 123")).toBe("abc 123");
    expect(hasHangul("ㅅ")).toBe(true);
    expect(hasHangul("표")).toBe(true);
    expect(hasHangul("table")).toBe(false);
  });
});
