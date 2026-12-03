import { EditorSelection, EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { DEFAULT_SUGGEST_LANGUAGES, parseSuggestLanguages, suggestLanguageOf } from "./suggestLanguages";
import { currentSuggestion, suggestionAt, nextCandidate, suggestionCount, suggestLanguages, suggestionsAt, wordSuggestion } from "./wordSuggest";

/** `^` marks the cursor. */
function suggest(marked: string): string | null {
  const cursor = marked.indexOf("^");
  return suggestionAt(marked.replace("^", ""), cursor);
}

describe("suggestionAt (SPEC-017 3.2)", () => {
  it("suggests the rest of a word after two characters", () => {
    expect(suggest("LucidNote\nLu^")).toBe("cidNote");
    expect(suggest("LucidNote\nL^")).toBeNull();
    expect(suggest("LucidNote\nLuc^")).toBe("idNote");
    expect(suggest("Lu^ 그리고 LucidNote")).toBe("cidNote");
  });
  it("suggests nothing without a longer word, and never the word being typed", () => {
    expect(suggest("Lux\nLux^")).toBeNull();
    expect(suggest("abc Lu^")).toBeNull();
    expect(suggest("Lu^")).toBeNull();
    expect(suggest("")).toBeNull();
  });
  it("finds words whatever their case and keeps the rest as it is written", () => {
    expect(suggest("LucidNote lu^")).toBe("cidNote");
    expect(suggest("lucidnote LU^")).toBe("cidnote");
    expect(suggest("LUCID 가나다 lucidNote lu^")).toBe("cidNote");
  });
  it("only matches whole words from their start", () => {
    expect(suggest("preLucid Lu^")).toBeNull();
    expect(suggest("user_name us^")).toBe("er_name");
    expect(suggest("user-name na^")).toBe("me");
  });
  it("suggests nothing in the middle of a word", () => {
    expect(suggest("LucidNote Lu^x")).toBeNull();
    expect(suggest("LucidNote Lu^ x")).toBe("cidNote");
    expect(suggest("LucidNote Lu^.")).toBe("cidNote");
  });
  it("takes the nearest word, the one before the cursor at the same distance", () => {
    expect(suggest("Lucid 가나다라마바사 Lu^ Lunar")).toBe("nar");
    expect(suggest("Lucid Lu^ 가나다라마바사 Lunar")).toBe("cid");
    expect(suggest("Lucid Lu^ Lunar")).toBe("cid");
    expect(suggest("Lunar\nLucid\nLu^")).toBe("cid");
  });
  it("works with 한글, particles included", () => {
    expect(suggest("프로젝트를 시작\n프로^")).toBe("젝트를");
    expect(suggest("프로젝트\n프롲^")).toBeNull();
    expect(suggest("프로젝트\n프로젝^")).toBe("트");
    expect(suggest("프로젝트\n프^")).toBeNull();
  });
  it("leaves out words of digits only, but not words with digits", () => {
    expect(suggest("2026 20^")).toBeNull();
    expect(suggest("2026년 20^")).toBe("26년");
    expect(suggest("v2beta v2^")).toBe("beta");
  });
  it("suggests nothing inside an address", () => {
    expect(suggest("example https://ex^")).toBeNull();
    expect(suggest("example 보기: ex^")).toBe("ample");
  });
});

describe("suggestionsAt (SPEC-017 3.3)", () => {
  const all = (marked: string) => suggestionsAt(marked.replace("^", ""), marked.indexOf("^"));
  it("lists every candidate, the nearest first", () => {
    expect(all("Lunar Lucid Lu^ Luminous")).toEqual(["cid", "minous", "nar"]);
    expect(all("프로젝트는 프로그램 프로젝트를\n프로^")).toEqual(["젝트를", "그램", "젝트는"]);
  });
  it("counts words that put the same characters in once", () => {
    expect(all("Lucid lucid LUCID Lu^ Lucid")).toEqual(["CID", "cid"]);
  });
  it("is empty when there is nothing to suggest", () => {
    expect(all("abc Lu^")).toEqual([]);
    expect(all("Lucid L^")).toEqual([]);
  });
});

describe("languages switched on and off (SPEC-017 3.6)", () => {
  const at = (marked: string, languages = DEFAULT_SUGGEST_LANGUAGES) =>
    suggestionsAt(marked.replace("^", ""), marked.indexOf("^"), languages);
  it("suggests English only by default", () => {
    expect(DEFAULT_SUGGEST_LANGUAGES).toEqual({ english: true, hangul: false });
    expect(at("LucidNote Lu^")).toEqual(["cidNote"]);
    expect(at("프로젝트 프로^")).toEqual([]);
  });
  it("follows each switch on its own", () => {
    expect(at("프로젝트 프로^", { english: false, hangul: true })).toEqual(["젝트"]);
    expect(at("LucidNote Lu^", { english: false, hangul: true })).toEqual([]);
    expect(at("LucidNote Lu^", { english: false, hangul: false })).toEqual([]);
  });
  it("takes a word with any 한글 in it as 한글, everything else as English", () => {
    expect(suggestLanguageOf("API문")).toBe("hangul");
    expect(suggestLanguageOf("ㅍㅡ")).toBe("hangul");
    expect(suggestLanguageOf("v2")).toBe("english");
    expect(suggestLanguageOf("été")).toBe("english");
  });
  it("reads the saved setting and falls back to the default", () => {
    expect(parseSuggestLanguages({ english: false, hangul: true })).toEqual({ english: false, hangul: true });
    expect(parseSuggestLanguages({ hangul: "yes" })).toEqual(DEFAULT_SUGGEST_LANGUAGES);
    expect(parseSuggestLanguages(undefined)).toEqual(DEFAULT_SUGGEST_LANGUAGES);
  });
  it("is read from the editor state", () => {
    const state = (languages?: { english: boolean; hangul: boolean }) => {
      const doc = "프로젝트\n프";
      const base = EditorState.create({
        doc,
        selection: { anchor: doc.length },
        extensions: [wordSuggestion, languages ? suggestLanguages.of(languages) : []],
      });
      return base.update({ ...base.replaceSelection("로"), userEvent: "input.type" }).state;
    };
    expect(currentSuggestion(state())).toBe("");
    expect(currentSuggestion(state({ english: true, hangul: true }))).toBe("젝트");
  });
});

describe("the suggestion in the editor state (SPEC-017 3.1)", () => {
  const start = (doc: string, extra = [suggestLanguages.of({ english: true, hangul: true })]) =>
    EditorState.create({ doc, selection: { anchor: doc.length }, extensions: [wordSuggestion, EditorState.allowMultipleSelections.of(true), ...extra] });
  const type = (state: EditorState, text: string, userEvent = "input.type") =>
    state.update({ ...state.replaceSelection(text), userEvent }).state;
  const backspace = (state: EditorState) => {
    const head = state.selection.main.head;
    return state.update({ changes: { from: head - 1, to: head }, userEvent: "delete.backward" }).state;
  };

  it("appears while typing and follows the typed characters", () => {
    let state = start("LucidNote Lunar\n");
    state = type(state, "L");
    expect(currentSuggestion(state)).toBe("");
    state = type(state, "u");
    expect(currentSuggestion(state)).toBe("nar");
    state = type(state, "c");
    expect(currentSuggestion(state)).toBe("idNote");
    state = type(state, "x");
    expect(currentSuggestion(state)).toBe("");
    state = backspace(state);
    expect(currentSuggestion(state)).toBe("idNote");
  });

  it("counts the candidates and goes round them", () => {
    let state = type(start("Lunar Lucid Luminous\nL"), "u");
    expect(currentSuggestion(state)).toBe("minous");
    expect(suggestionCount(state)).toEqual({ shown: 1, of: 3 });
    const next = (s: EditorState) => s.update({ effects: nextCandidate() }).state;
    state = next(state);
    expect([currentSuggestion(state), suggestionCount(state).shown]).toEqual(["cid", 2]);
    state = next(next(state));
    expect([currentSuggestion(state), suggestionCount(state).shown]).toEqual(["minous", 1]);
    // Typing on starts again from the nearest.
    state = type(next(state), "n");
    expect(suggestionCount(state)).toEqual({ shown: 1, of: 1 });
    expect(suggestionCount(type(start("abc\nL"), "u"))).toEqual({ shown: 0, of: 0 });
  });

  it("appears for text typed through an input method", () => {
    const state = type(start("프로젝트\n프"), "로", "input.type.compose");
    expect(currentSuggestion(state)).toBe("젝트");
  });

  it("goes away when the cursor moves and after other changes", () => {
    const shown = type(start("LucidNote\nL"), "u");
    expect(currentSuggestion(shown)).toBe("cidNote");
    expect(currentSuggestion(shown.update({ selection: { anchor: 0 } }).state)).toBe("");
    expect(currentSuggestion(type(shown, " "))).toBe("");
    expect(currentSuggestion(type(start("LucidNote\n"), "Lu", "input.paste"))).toBe("");
    expect(currentSuggestion(shown.update({ changes: { from: 0, insert: "x" } }).state)).toBe("");
  });

  it("is not made with several cursors, a selection or a locked tab", () => {
    const two = start("LucidNote\nL\nL").update({
      selection: EditorSelection.create([EditorSelection.cursor(11), EditorSelection.cursor(13)]),
    }).state;
    expect(currentSuggestion(type(two, "u"))).toBe("");
    const locked = start("LucidNote\nL", [EditorState.readOnly.of(true)] as never[]);
    expect(currentSuggestion(type(locked, "u"))).toBe("");
  });
});
