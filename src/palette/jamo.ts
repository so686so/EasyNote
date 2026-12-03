// SPEC-007: 한글 typed with the 두벌식 layout, turned back into the keys that were pressed
// (ㅅ뮤ㅣㄷ -> table). The input method is left alone; only the typed text is read.

const SYLLABLE_FIRST = 0xac00;
const SYLLABLE_LAST = 0xd7a3;
const JAMO_FIRST = 0x3131;

// In the order of the Unicode syllable formula: 19 first sounds, 21 vowels, 28 last sounds.
const FIRST = "r R s e E f a q Q t T d w W c z x v g".split(" ");
const VOWEL = "k o i O j p u P h hk ho hl y n nj np nl b m ml l".split(" ");
const LAST = " r R rt s sw sg e f fr fa fq ft fx fv fg a q qt t T d w c z x v g".split(" ");
// The single letters ㄱ..ㅎ (30) and ㅏ..ㅣ (21) as they stand in Unicode from U+3131.
const LETTER = [..."r R rt s sw sg e E f fr fa fq ft fx fv fg a q Q qt t T d w W c z x v g".split(" "), ...VOWEL];

export const hasHangul = (text: string) => /[ㄱ-ㅣ가-힣]/.test(text);

/** The keys that typed `text`; characters that are no 한글 stay as they are. */
export function toKeys(text: string): string {
  let keys = "";
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (code >= SYLLABLE_FIRST && code <= SYLLABLE_LAST) {
      const index = code - SYLLABLE_FIRST;
      keys += FIRST[Math.floor(index / 588)] + VOWEL[Math.floor(index / 28) % 21] + LAST[index % 28];
    } else if (code >= JAMO_FIRST && code < JAMO_FIRST + LETTER.length) {
      keys += LETTER[code - JAMO_FIRST];
    } else {
      keys += char;
    }
  }
  return keys;
}
