import { describe, expect, it } from "vitest";
import { findMojibake } from "./mojibake";

// Broken text is made here the way it happens: the bytes of a text read as Windows-1252.
// (Some of it holds invisible control characters that would be lost if typed into a file.)
const latin = new TextDecoder("windows-1252");
const asUtf8Misread = (text: string) => latin.decode(new TextEncoder().encode(text));

/** CP949 bytes of the few syllables used below, read as Windows-1252. */
const CP949: Record<string, number[]> = {
  안: [0xbe, 0xc8],
  녕: [0xb3, 0xe7],
  하: [0xc7, 0xcf],
  세: [0xbc, 0xbc],
  요: [0xbf, 0xe4],
  커: [0xc4, 0xbf],
  피: [0xc7, 0xc7],
  큰: [0xc5, 0xab],
};
const asCp949Misread = (text: string) =>
  [...text].map((c) => (CP949[c] ? latin.decode(Uint8Array.from(CP949[c])) : c)).join("");

const apply = (text: string) => {
  let result = "";
  let pos = 0;
  for (const r of findMojibake(text).repairs) {
    result += text.slice(pos, r.from) + r.fixed;
    pos = r.to;
  }
  return result + text.slice(pos);
};

describe("findMojibake: UTF-8 read as Windows-1252 (kind A)", () => {
  it("repairs the samples written in the spec", () => {
    expect(apply("인사: ì•ˆë…•í•˜ì„¸ìš” 끝")).toBe("인사: 안녕하세요 끝");
    expect(apply("cafÃ©")).toBe("café");
    expect(apply("â‚©1,000")).toBe("₩1,000");
  });

  it("repairs text with invisible control characters and quotes", () => {
    const original = "“인용” — 한글과 English, 100°";
    expect(apply(asUtf8Misread(original))).toBe(original);
  });

  it("reports the place and leaves the text around it alone", () => {
    const text = "앞 ì•ˆë…• 뒤";
    expect(findMojibake(text)).toEqual({ repairs: [{ from: 2, to: 8, fixed: "안녕" }], lost: false });
  });

  it("joins repairs that only blanks or punctuation separate into one place", () => {
    const text = asUtf8Misread("안녕, 하세요!") + " ok " + asUtf8Misread("끝");
    const { repairs } = findMojibake(text);
    expect(repairs.map((r) => r.fixed)).toEqual(["안녕, 하세요", "끝"]);
    expect(apply(text)).toBe("안녕, 하세요! ok 끝");
  });

  it("repairs each line on its own", () => {
    const text = `${asUtf8Misread("첫 줄")}\nplain\n${asUtf8Misread("셋째")}`;
    expect(findMojibake(text).repairs).toHaveLength(2);
    expect(apply(text)).toBe("첫 줄\nplain\n셋째");
  });
});

describe("findMojibake: CP949 read as Windows-1252 (kind B)", () => {
  it("repairs the sample written in the spec", () => {
    expect(apply("¾È³çÇÏ¼¼¿ä")).toBe("안녕하세요");
  });

  it("is not fooled by syllables whose bytes also are valid UTF-8", () => {
    expect(apply(asCp949Misread("커피"))).toBe("커피");
    // On its own "큰" reads both ways; the rest of the text decides.
    expect(apply(`${asCp949Misread("안녕하세요")}\n${asCp949Misread("큰")}`)).toBe("안녕하세요\n큰");
  });

  // Rare syllables outside the common set (똠, 뷁: a plain letter can be their second
  // byte) are known to the decoder of the webview but not to the one of Node, so they
  // are checked in the app (tools/verify/mojibake-repair.ps1) and not here.

  it("repairs both kinds in one text", () => {
    expect(apply(`${asUtf8Misread("안녕하세요")} / ${asCp949Misread("안녕하세요")}`)).toBe(
      "안녕하세요 / 안녕하세요",
    );
  });
});

describe("findMojibake: broken twice (kind C)", () => {
  it("repairs the sample written in the spec", () => {
    expect(apply("Ã¬â€¢Ë†Ã«â€¦â€¢")).toBe("안녕");
  });
  it("repairs text broken twice and three times", () => {
    expect(apply(asUtf8Misread(asUtf8Misread("한글 café")))).toBe("한글 café");
    expect(apply(asUtf8Misread(asUtf8Misread(asUtf8Misread("가"))))).toBe("가");
  });
});

describe("findMojibake: text that is fine", () => {
  it("leaves ordinary text alone", () => {
    for (const text of [
      "",
      "한글 English 123 !@#",
      "café ¾컵 naïve créée Äh ¿Qué? Über Ärger Åsa 100°C ±5 £3 «인용»",
      "“둥근 따옴표” — 줄표 … ₩1,000",
    ]) {
      expect(findMojibake(text)).toEqual({ repairs: [], lost: false });
    }
  });

  it("finds nothing after a repair was applied", () => {
    const repaired = apply(`${asUtf8Misread("안녕하세요 café")} ${asCp949Misread("안녕")}`);
    expect(findMojibake(repaired).repairs).toEqual([]);
  });
});

describe("findMojibake: what cannot be repaired", () => {
  const lostMark = String.fromCharCode(0xfffd);

  it("leaves a syllable with a lost byte as it is and repairs the rest", () => {
    // The middle byte of the second syllable became a question mark.
    expect(apply("ì•ˆë?•í•˜")).toBe("안ë?•하");
    expect(apply("ë?•")).toBe("ë?•");
  });

  it("reports lost characters", () => {
    expect(findMojibake(`${lostMark}${lostMark} 글`)).toEqual({ repairs: [], lost: true });
    expect(findMojibake(asUtf8Misread(lostMark))).toEqual({ repairs: [], lost: true });
    expect(apply(asUtf8Misread(`가${lostMark}나`))).toBe(`가${asUtf8Misread(lostMark)}나`);
    const mixed = findMojibake(`ì•ˆë…• ${lostMark}`);
    expect(mixed.lost).toBe(true);
    expect(mixed.repairs).toHaveLength(1);
  });
});
