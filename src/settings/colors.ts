// SPEC-050: the syntax colours the settings window can change. One table for the names, the
// CSS variables (theme.css holds the same defaults), the sample text and the session values.

export type ColorGroup = "markdown" | "code";

export interface ColorEntry {
  /** The CSS variable without its leading dashes; also the key in the session. */
  key: string;
  group: ColorGroup;
  name: string;
  /** VS Code Dark+, the value in theme.css. */
  fallback: string;
  /** A short piece of that syntax, drawn in the colour (3.2). */
  sample: string;
}

export const COLOR_GROUPS: { id: ColorGroup; name: string }[] = [
  { id: "markdown", name: "마크다운" },
  { id: "code", name: "코드 블록" },
];

export const COLORS: ColorEntry[] = [
  { key: "md-heading", group: "markdown", name: "제목", fallback: "#569cd6", sample: "# 제목" },
  { key: "md-strong", group: "markdown", name: "굵게", fallback: "#569cd6", sample: "**굵게**" },
  { key: "md-code", group: "markdown", name: "코드", fallback: "#ce9178", sample: "`코드`" },
  { key: "md-link", group: "markdown", name: "링크", fallback: "#4fc1ff", sample: "[링크](주소)" },
  { key: "md-quote", group: "markdown", name: "인용", fallback: "#6a9955", sample: "> 인용" },
  { key: "md-list", group: "markdown", name: "목록 기호", fallback: "#6796e6", sample: "- 1." },
  { key: "md-mark", group: "markdown", name: "기호와 주소", fallback: "#808080", sample: "** ``` ---" },
  { key: "code-keyword", group: "code", name: "키워드", fallback: "#569cd6", sample: "if def fn" },
  { key: "code-control", group: "code", name: "흐름 키워드", fallback: "#c586c0", sample: "return for" },
  { key: "code-string", group: "code", name: "문자열", fallback: "#ce9178", sample: '"글자"' },
  { key: "code-number", group: "code", name: "숫자", fallback: "#b5cea8", sample: "42 3.14" },
  { key: "code-comment", group: "code", name: "주석", fallback: "#6a9955", sample: "// 주석" },
  { key: "code-function", group: "code", name: "함수 이름", fallback: "#dcdcaa", sample: "print()" },
  { key: "code-type", group: "code", name: "형식 이름", fallback: "#4ec9b0", sample: "String" },
  { key: "code-variable", group: "code", name: "변수와 속성", fallback: "#9cdcfe", sample: "name key" },
  { key: "code-tag", group: "code", name: "태그", fallback: "#569cd6", sample: "<div>" },
  { key: "code-constant", group: "code", name: "상수", fallback: "#569cd6", sample: "true null" },
];

/** Colours that differ from their default, by key. Defaults are never kept in it. */
export type ColorOverrides = Record<string, string>;

const HEX = /^#[0-9a-f]{6}$/i;

/** A typed colour as stored: `#rrggbb` in lower case, or null when it is not one (3.3). */
export function normalizeColor(text: string): string | null {
  const value = text.trim();
  return HEX.test(value) ? value.toLowerCase() : null;
}

const fallbackOf = (key: string) => COLORS.find((color) => color.key === key)?.fallback;

/** Sets one colour in a copy of the overrides; a default drops out. */
export function withColor(colors: ColorOverrides, key: string, value: string): ColorOverrides {
  const next = { ...colors };
  if (value === fallbackOf(key)) delete next[key];
  else next[key] = value;
  return next;
}

/** The colour in use for a key. */
export const colorOf = (colors: ColorOverrides, key: string): string => colors[key] ?? fallbackOf(key) ?? "";

/** Session value: known keys with a valid colour that is not the default; anything else dropped (3.3). */
export function parseColors(raw: unknown): ColorOverrides {
  const colors: ColorOverrides = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return colors;
  for (const [key, value] of Object.entries(raw)) {
    const fallback = fallbackOf(key);
    const color = typeof value === "string" ? normalizeColor(value) : null;
    if (fallback && color && color !== fallback) colors[key] = color;
  }
  return colors;
}

export function sameColors(a: ColorOverrides, b: ColorOverrides): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) if (a[key] !== b[key]) return false;
  return true;
}

/** Puts the colours on the page; a default goes back to theme.css by removing the variable. */
export function applyColors(colors: ColorOverrides, style: CSSStyleDeclaration = document.documentElement.style) {
  for (const { key } of COLORS) {
    if (colors[key]) style.setProperty(`--${key}`, colors[key]);
    else style.removeProperty(`--${key}`);
  }
}
