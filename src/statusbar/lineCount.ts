// SPEC-055: the number of lines of the tab shown, and how heavy a memo tab has become.

/** Lines from which a memo tab is heavy: yellow, orange, red (3.2). */
export const HEAVY_LINES = [10_000, 15_000, 20_000] as const;

export type HeavyLevel = 0 | 1 | 2 | 3;

/** 0 under 10,000 lines, then one step at each of HEAVY_LINES ("이상", 3.2). */
export function heavyLevel(lines: number): HeavyLevel {
  let level = 0;
  for (const from of HEAVY_LINES) if (lines >= from) level++;
  return level as HeavyLevel;
}

/** `1,234줄` */
export function formatLineCount(lines: number): string {
  return `${String(lines).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}줄`;
}

/** What the status bar says after the count, by level. */
export const HEAVY_NOTES: Record<HeavyLevel, string> = {
  0: "",
  1: "메모 탭이 무거워지고 있습니다. 메모를 정리하거나 파일로 저장해 주세요",
  2: "메모 탭이 무겁습니다. 메모를 정리하거나 파일로 저장해 주세요",
  3: "메모 탭이 너무 무겁습니다. 메모를 정리하거나 파일로 저장해 주세요",
};
