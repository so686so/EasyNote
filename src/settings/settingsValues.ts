// SPEC-025: the values behind the settings window that are read at start (the window itself
// is loaded on first use): the font of the text, the see-through background, tab lock on/off.
import { type CustomSyntaxSettings, sameCustomSyntax } from "../editor/customSyntax/rules";
import { type ColorOverrides, sameColors } from "./colors";

/** The stack the app uses when no font was chosen ("기본", 3.4). */
export const DEFAULT_FONT_STACK = `"D2Coding", "Cascadia Mono", Consolas, "Malgun Gothic", monospace`;

const MAX_FONT_NAME = 100;

/**
 * A saved font name, or null for "기본". A name that could break out of the CSS value
 * (quotes, backslashes, braces, semicolons, line breaks) is not taken.
 */
export function parseFontFamily(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  if (!name || name.length > MAX_FONT_NAME || /["'\\;{}<>\r\n]/.test(name)) return null;
  return name;
}

/** The CSS value of `--font-editor`: the chosen font first, then the default stack. */
export function fontStack(name: string | null): string {
  return name ? `"${name}", ${DEFAULT_FONT_STACK}` : DEFAULT_FONT_STACK;
}

/** 3.4: what the list says about a font. */
export type FontKind = "wide" | "mono" | "proportional";

export const FONT_KIND_LABEL: Record<FontKind, string> = {
  wide: "고정폭, 한글 2칸",
  mono: "고정폭",
  proportional: "고정폭 아님",
};

/**
 * Sorts a font by measured widths: `i` and `W` the same means fixed width; a 한글 syllable
 * as wide as two Latin letters means 한글 takes two columns. Half a pixel of slack at 100px.
 */
export function classifyFont(widths: { i: number; w: number; hangul: number; aa: number }): FontKind {
  const near = (a: number, b: number) => Math.abs(a - b) <= 0.5;
  if (!near(widths.i, widths.w)) return "proportional";
  return near(widths.hangul, widths.aa) ? "wide" : "mono";
}

/** The background of the text: 90% when it lets the window behind show through (REQ-42). */
export const glassAlpha = (on: boolean) => (on ? "90%" : "100%");

/** SPEC-025 3.1: the values the window chooses; saved only on 확인. */
export interface SettingsDraft {
  fontFamily: string | null;
  fontSize: number;
  glass: boolean;
  suggest: { english: boolean; hangul: boolean };
  tabLock: boolean;
  /** Look for a new version at the start (SPEC-061 3.5). */
  updateCheck: boolean;
  /** Syntax colours that differ from the defaults (SPEC-050). */
  colors: ColorOverrides;
  /** Custom Syntax rules that differ from the defaults (SPEC-037). */
  customSyntax: CustomSyntaxSettings;
}

/** Whether 확인 changes anything (no "saved" toast otherwise). */
export function sameSettings(a: SettingsDraft, b: SettingsDraft): boolean {
  return (
    a.fontFamily === b.fontFamily &&
    a.fontSize === b.fontSize &&
    a.glass === b.glass &&
    a.suggest.english === b.suggest.english &&
    a.suggest.hangul === b.suggest.hangul &&
    a.tabLock === b.tabLock &&
    a.updateCheck === b.updateCheck &&
    sameColors(a.colors, b.colors) &&
    sameCustomSyntax(a.customSyntax, b.customSyntax)
  );
}

/** SPEC-063 3.5: when the last look for a new version was: "2026-12-10 14:32", in the time of this PC. */
export function checkedText(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}
