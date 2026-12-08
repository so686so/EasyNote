// SPEC-037: the rules of the Custom Syntax mode, their items and default colours (3.5), and the
// settings that switch them on and off. The kinds of rule and their symbols are fixed (3.2);
// what the user chooses is whether an item is on, its colour and, for some, the whole line.

export type RuleId = "sep" | "p1" | "p2" | "cb" | "wrap" | "block" | "table" | "other";

/** The areas of the settings window, in the order of the window (3.4). */
export const RULES: { id: RuleId; name: string }[] = [
  { id: "sep", name: "가름선" },
  { id: "p1", name: "1칸 접두 기호" },
  { id: "p2", name: "2칸 접두 기호" },
  { id: "cb", name: "체크박스" },
  { id: "wrap", name: "감싸기" },
  { id: "block", name: "블록" },
  { id: "table", name: "표" },
  { id: "other", name: "기타" },
];

export type GroupId = "arrow" | "angle" | "number" | "misc";

/** 3.3: the groups of two-letter prefixes, set all at once from one line. */
export const GROUPS: { id: GroupId; name: string }[] = [
  { id: "arrow", name: "화살표" },
  { id: "angle", name: "꺾쇠" },
  { id: "number", name: "번호" },
  { id: "misc", name: "기타" },
];

export interface CustomItem {
  /** Also the CSS class `cs-<id>` and variable `--cs-<id>`, and the key in the session. */
  id: string;
  rule: RuleId;
  group?: GroupId;
  /** The symbol or part, as the list shows it. */
  name: string;
  /** A short example, drawn in the colour (3.4 4). */
  sample: string;
  /** Default colour; empty for the hex rule, whose colour is the value itself. */
  color: string;
  /** Default colour of the text inside a pair (wrapping only). */
  inner?: string;
  /** Default of the whole-line switch; undefined when the item has none. */
  line?: boolean;
}

const sep = (id: string, symbol: string, color: string): CustomItem => ({
  id: `sep-${id}`, rule: "sep", name: `가름선 ${symbol}`, sample: symbol.repeat(5), color,
});
const p1 = (id: string, symbol: string, color: string): CustomItem => ({
  id: `p1-${id}`, rule: "p1", name: symbol, sample: `${symbol} 메모`, color, line: false,
});
const p2 = (group: GroupId, index: number, symbol: string, color: string): CustomItem => ({
  id: `p2-${group}-${index}`, rule: "p2", group, name: symbol, sample: `${symbol} 메모`, color, line: false,
});
const cb = (id: string, box: string, color: string, line: boolean): CustomItem => ({
  id: `cb-${id}`, rule: "cb", name: box, sample: `${box} 할 일`, color, line,
});
const wrap = (id: string, open: string, close: string, color: string, inner: string): CustomItem => ({
  id: `w-${id}`, rule: "wrap", name: `${open} ${close}`, sample: `${open}안쪽${close}`, color, inner,
});

const ARROW = "#c586c0";
const ANGLE = "#4ec9b0";
const NUMBER = "#6796e6";
const MISC = "#d7ba7d";

/** Symbols of the two-letter prefixes, by group (3.3). The number group is matched by pattern. */
export const GROUP_SYMBOLS: Record<GroupId, string[]> = {
  arrow: [">>", "->", "~>", "=>", "<<", "<-", "<~", "<="],
  angle: ["<>", "><", ">_"],
  number: ["1.", "A.", "a.", "1)", "A)", "a)"],
  misc: ["||", "::", "//", "??", "!!", "?!", "!?"],
};
const GROUP_COLOR: Record<GroupId, string> = { arrow: ARROW, angle: ANGLE, number: NUMBER, misc: MISC };

export const ITEMS: CustomItem[] = [
  sep("eq", "=", "#569cd6"),
  sep("dash", "-", "#4ec9b0"),
  sep("star", "*", "#c586c0"),
  sep("tilde", "~", "#ce9178"),
  sep("hash", "#", "#dcdcaa"),
  sep("dot", ".", "#808080"),
  sep("mid", "·", "#808080"),
  p1("hash", "#", "#569cd6"),
  p1("at", "@", "#4fc1ff"),
  p1("bang", "!", "#f44747"),
  p1("tilde", "~", "#ce9178"),
  p1("amp", "&", "#c586c0"),
  p1("dollar", "$", "#dcdcaa"),
  p1("plus", "+", "#b5cea8"),
  p1("eq", "=", "#4ec9b0"),
  p1("gt", ">", "#6a9955"),
  p1("q", "?", "#d7ba7d"),
  p1("colon", ":", "#9cdcfe"),
  p1("dash", "-", "#6796e6"),
  p1("star", "*", "#6796e6"),
  ...GROUPS.flatMap(({ id }) => GROUP_SYMBOLS[id].map((symbol, index) => p2(id, index + 1, symbol, GROUP_COLOR[id]))),
  cb("empty", "[ ]", "#808080", false),
  cb("o", "[o]", "#6a9955", false),
  cb("x", "[x]", "#6a9955", true),
  cb("dash", "[-]", "#f44747", true),
  cb("q", "[?]", "#d7ba7d", false),
  wrap("square", "[", "]", "#ffd700", "#9cdcfe"),
  wrap("angle", "<", ">", "#da70d6", "#4ec9b0"),
  wrap("curly", "{", "}", "#179fff", "#dcdcaa"),
  wrap("round", "(", ")", "#ffd700", "#d4d4d4"),
  wrap("dq", '"', '"', "#ce9178", "#ce9178"),
  wrap("sq", "'", "'", "#ce9178", "#ce9178"),
  wrap("bt", "`", "`", "#d7ba7d", "#d7ba7d"),
  { id: "blk-fence", rule: "block", name: "울타리", sample: "```", color: "#808080" },
  { id: "blk-title", rule: "block", name: "제목", sample: "블록 제목", color: "#dcdcaa" },
  { id: "blk-sep", rule: "block", name: "안쪽 가름자", sample: "---", color: "#808080" },
  { id: "blk-body", rule: "block", name: "본문", sample: "블록 본문", color: "#ce9178" },
  { id: "tbl-mark", rule: "table", name: "기호", sample: "| --- |", color: "#808080" },
  { id: "tbl-head", rule: "table", name: "제목 행", sample: "제목 행", color: "#569cd6" },
  { id: "hex", rule: "other", name: "색상 헥스값", sample: "#4ec9b0", color: "" },
  { id: "num", rule: "other", name: "숫자", sample: "42 3.14", color: "#b5cea8" },
];

const BY_ID = new Map(ITEMS.map((item) => [item.id, item]));
export const itemById = (id: string): CustomItem | undefined => BY_ID.get(id);

/** 3.2: a separator is at least this many of one symbol (3 to 40, default 5). */
export const MIN_RULE = 3;
export const MAX_RULE = 40;
export const DEFAULT_RULE = 5;

/** One item's values that differ from its defaults. */
export interface ItemSetting {
  on?: boolean;
  color?: string;
  line?: boolean;
  inner?: string;
}

/** The session value (`settings.customSyntax`): only what differs from the defaults. */
export interface CustomSyntaxSettings {
  minRule?: number;
  items?: Record<string, ItemSetting>;
}

/** What the painting needs (colours are CSS variables and need no repaint). */
export interface CustomRules {
  minRule: number;
  on: (id: string) => boolean;
  line: (id: string) => boolean;
}

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (value: unknown): string | null =>
  typeof value === "string" && HEX.test(value.trim()) ? value.trim().toLowerCase() : null;

export const itemOn = (s: CustomSyntaxSettings, id: string) => s.items?.[id]?.on ?? true;
export const itemColor = (s: CustomSyntaxSettings, id: string) => s.items?.[id]?.color ?? itemById(id)?.color ?? "";
export const itemInner = (s: CustomSyntaxSettings, id: string) => s.items?.[id]?.inner ?? itemById(id)?.inner ?? "";
export const itemLine = (s: CustomSyntaxSettings, id: string) => s.items?.[id]?.line ?? itemById(id)?.line ?? false;
export const minRuleOf = (s: CustomSyntaxSettings) => s.minRule ?? DEFAULT_RULE;

/** A value is kept only when it is valid for the item and not its default. */
function cleanItem(item: CustomItem, raw: Record<string, unknown>): ItemSetting {
  const out: ItemSetting = {};
  if (raw.on === false) out.on = false;
  const color = item.color ? hex(raw.color) : null;
  if (color && color !== item.color) out.color = color;
  if (item.line !== undefined && typeof raw.line === "boolean" && raw.line !== item.line) out.line = raw.line;
  const inner = item.inner ? hex(raw.inner) : null;
  if (inner && inner !== item.inner) out.inner = inner;
  return out;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function withItems(s: CustomSyntaxSettings, items: Record<string, ItemSetting>): CustomSyntaxSettings {
  const next: CustomSyntaxSettings = {};
  if (s.minRule !== undefined) next.minRule = s.minRule;
  if (Object.keys(items).length) next.items = items;
  return next;
}

/** A copy with one item changed; values back at their default drop out. */
export function withItem(s: CustomSyntaxSettings, id: string, patch: ItemSetting): CustomSyntaxSettings {
  const item = itemById(id);
  if (!item) return s;
  const items = { ...s.items };
  const value = cleanItem(item, { ...items[id], ...patch });
  if (Object.keys(value).length) items[id] = value;
  else delete items[id];
  return withItems(s, items);
}

/** A copy with these items back at their defaults. */
export function withDefaults(s: CustomSyntaxSettings, ids: string[]): CustomSyntaxSettings {
  const items = { ...s.items };
  for (const id of ids) delete items[id];
  return withItems(s, items);
}

export function withMinRule(s: CustomSyntaxSettings, value: number): CustomSyntaxSettings {
  const next = withItems(s, { ...s.items });
  const clamped = Math.min(MAX_RULE, Math.max(MIN_RULE, Math.round(value)));
  if (clamped === DEFAULT_RULE) delete next.minRule;
  else next.minRule = clamped;
  return next;
}

/** 3.6: an unknown item, a wrong colour or an out-of-range length drops only that value (AC-14). */
export function parseCustomSyntax(raw: unknown): CustomSyntaxSettings {
  let out: CustomSyntaxSettings = {};
  if (!isRecord(raw)) return out;
  const min = raw.minRule;
  if (typeof min === "number" && Number.isInteger(min) && min >= MIN_RULE && min <= MAX_RULE) {
    out = withMinRule(out, min);
  }
  if (isRecord(raw.items)) {
    for (const [id, value] of Object.entries(raw.items)) {
      if (itemById(id) && isRecord(value)) out = withItem(out, id, value as ItemSetting);
    }
  }
  return out;
}

export function sameCustomSyntax(a: CustomSyntaxSettings, b: CustomSyntaxSettings): boolean {
  return JSON.stringify(normalized(a)) === JSON.stringify(normalized(b));
}
function normalized(s: CustomSyntaxSettings) {
  const items = Object.keys(s.items ?? {}).sort().map((id) => {
    const v = s.items![id];
    return [id, v.on, v.color, v.line, v.inner];
  });
  return [minRuleOf(s), items];
}

/** The rules for painting. A new object only when on/off, line or length changed. */
export function rulesOf(s: CustomSyntaxSettings): CustomRules {
  const items = s.items ?? {};
  return {
    minRule: minRuleOf(s),
    on: (id) => items[id]?.on ?? true,
    line: (id) => items[id]?.line ?? itemById(id)?.line ?? false,
  };
}

/** Whether two settings paint the same places (colours aside). */
export function samePlaces(a: CustomSyntaxSettings, b: CustomSyntaxSettings): boolean {
  if (minRuleOf(a) !== minRuleOf(b)) return false;
  for (const { id } of ITEMS) if (itemOn(a, id) !== itemOn(b, id) || itemLine(a, id) !== itemLine(b, id)) return false;
  return true;
}

/** Puts the colours on the page; a default goes back to the stylesheet by removing the variable. */
export function applyCustomColors(s: CustomSyntaxSettings, style: CSSStyleDeclaration = document.documentElement.style) {
  for (const { id } of ITEMS) {
    const value = s.items?.[id];
    if (value?.color) style.setProperty(`--cs-${id}`, value.color);
    else style.removeProperty(`--cs-${id}`);
    if (value?.inner) style.setProperty(`--cs-${id}-in`, value.inner);
    else style.removeProperty(`--cs-${id}-in`);
  }
}
