// SPEC-017 3.6: word suggestions are switched on and off per language, in the settings window
// (SPEC-025).

export interface SuggestLanguages {
  /** Words without 한글 (English and everything else). */
  english: boolean;
  /** Words with at least one 한글 character. */
  hangul: boolean;
}

export type SuggestLanguage = keyof SuggestLanguages;

export const DEFAULT_SUGGEST_LANGUAGES: SuggestLanguages = { english: true, hangul: false };

const HANGUL = /\p{Script=Hangul}/u;

/** The switch that decides about the word being typed. */
export const suggestLanguageOf = (word: string): SuggestLanguage =>
  HANGUL.test(word) ? "hangul" : "english";

/** Reads the saved setting; anything missing or invalid falls back to the default. */
export function parseSuggestLanguages(raw: unknown): SuggestLanguages {
  const languages = { ...DEFAULT_SUGGEST_LANGUAGES };
  if (typeof raw !== "object" || raw === null) return languages;
  const saved = raw as Record<string, unknown>;
  if (typeof saved.english === "boolean") languages.english = saved.english;
  if (typeof saved.hangul === "boolean") languages.hangul = saved.hangul;
  return languages;
}
