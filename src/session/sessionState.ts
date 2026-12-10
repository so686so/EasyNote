// SPEC-014: shape of session.json and tolerant parsing. Unknown fields are ignored and
// missing or invalid fields fall back to defaults, so later specs can add settings.
import { DEFAULT_FONT_SIZE, parseFontSize } from "../editor/fontSize";
import { parseSavedLines } from "../editor/lineMarks";
import { parseSavedFolds } from "../editor/sectionFold";
import {
  DEFAULT_HIGHLIGHT_MODE,
  type HighlightMode,
  parseHighlightMode,
} from "../editor/highlightMode";
import {
  DEFAULT_SUGGEST_LANGUAGES,
  parseSuggestLanguages,
  type SuggestLanguages,
} from "../editor/suggestLanguages";
import { DEFAULT_PREVIEW_WIDTH, parsePreviewSettings, type PreviewSettings } from "../preview/previewSettings";
import { parseSavedLink, type SavedLink } from "../link/linkFile";
import { parseRecentLinks } from "../link/recentLinks";
import { type ColorOverrides, parseColors } from "../settings/colors";
import { type CustomSyntaxSettings, parseCustomSyntax } from "../editor/customSyntax/rules";
import { parseFontFamily } from "../settings/settingsValues";
import { MAX_NAME_LENGTH, TAB_COUNT } from "../tabs/tabNames";
import { isValidOrder } from "../tabs/tabOrder";
import { parseSavedSplit, type SavedSplit } from "../tabs/splitState";
import { defaultUpdateState, parseUpdateState, type UpdateState } from "../update/updateState";

export const SESSION_VERSION = 1;

export interface TabState {
  /** Fixed tab number 1..5; also the file name `tab-<id>.md`. */
  id: number;
  /** Name set by the user, or null to show the content preview. */
  name: string | null;
  /** Cursor offset in the document. */
  cursor: number;
  /** First visible line (1-based). */
  scrollLine: number;
  /** Tab lock (SPEC-031): the content cannot be changed. Not the "locked" file status. */
  protected: boolean;
  /** Marked and pinned lines, 1-based (SPEC-022). */
  marks: number[];
  pins: number[];
  /** Head lines (1-based) of the folded sections (SPEC-024). */
  folds: number[];
  /** The file this tab is linked to (SPEC-038), or null for a plain memo tab. */
  link: SavedLink | null;
}

export interface Settings {
  lineWrap: boolean;
  /** Editor font size in px (SPEC-019). */
  fontSize: number;
  /** Keep the window above other windows (SPEC-020). */
  alwaysOnTop: boolean;
  /** How the text is dressed up (SPEC-004 3.2). */
  highlightMode: HighlightMode;
  /** Languages that get word suggestions (SPEC-017 3.6). */
  wordSuggest: SuggestLanguages;
  /** The preview window: open or not, and its width (SPEC-001). */
  preview: PreviewSettings;
  /** The font of the text, or null for the default stack (SPEC-025 3.4). */
  fontFamily: string | null;
  /** The text background lets the window behind show through, 90% (SPEC-025, REQ-42). */
  glass: boolean;
  /** Tab lock can be used at all (SPEC-025 3.5, REQ-60). */
  tabLock: boolean;
  /** Syntax colours that differ from the defaults (SPEC-050). */
  colors: ColorOverrides;
  /** Custom Syntax rules that differ from the defaults (SPEC-037). */
  customSyntax: CustomSyntaxSettings;
  /** Look for a new version at the start (SPEC-061 3.5). */
  updateCheck: boolean;
}

export interface SessionState {
  version: number;
  /** Id of the selected tab. */
  activeTab: number;
  /** Tab ids from left to right (SPEC-018). */
  order: number[];
  /** The split window (SPEC-012 3.9), or null. `activeTab` need not be its left tab. */
  split: SavedSplit | null;
  tabs: TabState[];
  settings: Settings;
  /** Files linked lately, newest first, at most 10 (SPEC-049). */
  recentLinks: string[];
  /** What is known about updates (SPEC-061, SPEC-062). */
  update: UpdateState;
}

export function defaultSessionState(): SessionState {
  return {
    version: SESSION_VERSION,
    activeTab: 1,
    order: Array.from({ length: TAB_COUNT }, (_, i) => i + 1),
    split: null,
    tabs: Array.from({ length: TAB_COUNT }, (_, i) => ({
      id: i + 1,
      name: null,
      cursor: 0,
      scrollLine: 1,
      protected: false,
      marks: [],
      pins: [],
      folds: [],
      link: null,
    })),
    settings: { lineWrap: true, fontSize: DEFAULT_FONT_SIZE, alwaysOnTop: false,
      highlightMode: DEFAULT_HIGHLIGHT_MODE,
      wordSuggest: { ...DEFAULT_SUGGEST_LANGUAGES },
      preview: { open: false, width: DEFAULT_PREVIEW_WIDTH, side: "left", pinned: false },
      fontFamily: null,
      glass: true,
      tabLock: true,
      colors: {},
      customSyntax: {},
      updateCheck: true,
    },
    recentLinks: [],
    update: defaultUpdateState(),
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const nonNegativeInt = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;

export function parseSessionState(raw: unknown): SessionState {
  const state = defaultSessionState();
  if (!isRecord(raw)) return state;

  if (Array.isArray(raw.tabs)) {
    for (const item of raw.tabs) {
      if (!isRecord(item)) continue;
      const tab = state.tabs.find((t) => t.id === item.id);
      if (!tab) continue;
      if (typeof item.name === "string" && item.name.trim()) {
        tab.name = [...item.name.trim()].slice(0, MAX_NAME_LENGTH).join("");
      }
      tab.cursor = nonNegativeInt(item.cursor, 0);
      tab.scrollLine = Math.max(1, nonNegativeInt(item.scrollLine, 1));
      tab.protected = item.protected === true;
      tab.marks = parseSavedLines(item.marks, "marks");
      tab.pins = parseSavedLines(item.pins, "pins");
      tab.folds = parseSavedFolds(item.folds);
      tab.link = parseSavedLink(item.link);
    }
  }

  if (state.tabs.some((t) => t.id === raw.activeTab)) state.activeTab = raw.activeTab as number;

  // A damaged order (missing or repeated ids) falls back to 1..5; tab contents are unaffected.
  if (Array.isArray(raw.order)) {
    const zeroBased = raw.order.map((id) => (typeof id === "number" ? id - 1 : NaN));
    if (isValidOrder(zeroBased, TAB_COUNT)) state.order = raw.order as number[];
  }

  state.split = parseSavedSplit(raw.split);

  if (isRecord(raw.settings)) {
    if (typeof raw.settings.lineWrap === "boolean") state.settings.lineWrap = raw.settings.lineWrap;
    state.settings.fontSize = parseFontSize(raw.settings.fontSize);
    state.settings.alwaysOnTop = raw.settings.alwaysOnTop === true;
    state.settings.highlightMode = parseHighlightMode(
      raw.settings.highlightMode,
      raw.settings.highlight,
    );
    state.settings.wordSuggest = parseSuggestLanguages(raw.settings.wordSuggest);
    state.settings.preview = parsePreviewSettings(raw.settings.preview);
    state.settings.fontFamily = parseFontFamily(raw.settings.fontFamily);
    state.settings.glass = raw.settings.glass !== false;
    state.settings.tabLock = raw.settings.tabLock !== false;
    state.settings.colors = parseColors(raw.settings.colors);
    state.settings.customSyntax = parseCustomSyntax(raw.settings.customSyntax);
    state.settings.updateCheck = raw.settings.updateCheck !== false;
  }
  // SPEC-025 3.5: with tab lock switched off no tab is locked.
  if (!state.settings.tabLock) for (const tab of state.tabs) tab.protected = false;
  state.recentLinks = parseRecentLinks(raw.recentLinks);
  state.update = parseUpdateState(raw.update);
  return state;
}
