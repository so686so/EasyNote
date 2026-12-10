// SPEC-040: the commands behind `>` in the palette. They run what the app already does for a
// shortcut or a button; nothing here changes the text itself.
//
// How to add one: a line in SYSTEM_COMMANDS (names and shortcut) and its action in main.ts
// (`systemActions`). The order here is the order of the list.
import { SHORTCUT_HINTS } from "../editor/keymap";

export const SYSTEM_PREFIX = ">";

export interface SystemCommand {
  id: string;
  /** 한글 name, as the buttons and toasts say it. */
  name: string;
  /** English name: lower case, two or three words. */
  key: string;
  /** The shortcut of the same function, shown on the right. */
  shortcut?: string;
}

const { ctrl, alt } = SHORTCUT_HINTS;

export const SYSTEM_COMMANDS = [
  { id: "mark", name: "줄 하이라이트", key: "highlight line", shortcut: `Ctrl+${ctrl.mark}` },
  { id: "pin", name: "줄 고정", key: "pin line", shortcut: `Ctrl+${ctrl.pin}` },
  { id: "clearMarks", name: "하이라이트 모두 지우기", key: "clear highlights" },
  { id: "clearPins", name: "고정 모두 풀기", key: "clear pins" },
  // SPEC-024
  { id: "foldSection", name: "구역 접기", key: "fold section", shortcut: "Ctrl+Shift+[" },
  { id: "unfoldSection", name: "구역 펼치기", key: "unfold section", shortcut: "Ctrl+Shift+]" },
  { id: "foldAll", name: "모두 접기", key: "fold all" },
  { id: "unfoldAll", name: "모두 펼치기", key: "unfold all" },
  { id: "openFile", name: "파일 열기", key: "open file", shortcut: `Ctrl+${ctrl.open}` },
  { id: "saveAs", name: "다른 파일로 저장", key: "save as" },
  { id: "unlink", name: "링크 해제", key: "unlink file" },
  { id: "preview", name: "미리보기", key: "preview", shortcut: `Ctrl+${ctrl.preview}` },
  { id: "syntaxOff", name: "강조: 꾸미지 않음", key: "syntax none", shortcut: `Alt+${alt.mode}` },
  { id: "syntaxMarkdown", name: "강조: 마크다운", key: "syntax markdown", shortcut: `Alt+${alt.mode}` },
  { id: "syntaxCustom", name: "강조: 내 규칙", key: "syntax custom", shortcut: `Alt+${alt.mode}` },
  { id: "lock", name: "탭 잠금", key: "lock tab", shortcut: `Alt+${alt.lock}` },
  { id: "unlock", name: "잠금 해제", key: "unlock tab", shortcut: `Alt+${alt.lock}` },
  { id: "wrap", name: "자동 줄바꿈", key: "word wrap", shortcut: `Alt+${alt.wrap}` },
  { id: "onTop", name: "항상 맨 위", key: "always on top", shortcut: `Ctrl+${ctrl.onTop}` },
  { id: "searchTabs", name: "전체 탭 검색", key: "search all tabs", shortcut: "Ctrl+Shift+F" },
  { id: "repair", name: "문자 복구", key: "repair text", shortcut: `Alt+${alt.repair}` },
  // SPEC-041
  { id: "about", name: "정보", key: "about", shortcut: "F4" },
  { id: "patchLog", name: "패치 노트", key: "show patch log" },
  // SPEC-061
  { id: "checkUpdate", name: "업데이트 확인", key: "check update" },
  // SPEC-013
  { id: "help", name: "도움말", key: "help", shortcut: "F1" },
  // SPEC-025
  { id: "settings", name: "설정", key: "setting", shortcut: "Esc" },
] as const satisfies readonly SystemCommand[];

export type SystemId = (typeof SYSTEM_COMMANDS)[number]["id"];

/** What the app says about a command right now, and how to run it. */
export interface SystemAction {
  /** Why it cannot be used now; null when it can. */
  off?: () => string | null;
  /** For a command that switches something on and off: whether it is on. */
  on?: () => boolean;
  run(): void;
}
export type SystemActions = Record<SystemId, SystemAction>;

/** One line of the list for a system command. */
export interface SystemEntry {
  id: SystemId;
  name: string;
  key: string;
  /** The state and the shortcut, or why the command cannot be used. */
  preview: string;
  disabled: boolean;
  run(): void;
}

const squeeze = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * SPEC-040 3.1: the commands whose 한글 or English name holds `text` (what was typed behind
 * `>`). Names that start with it come first; within each group the order of the list stays.
 */
export function searchSystem(text: string, actions: SystemActions): SystemEntry[] {
  const word = squeeze(text);
  const starts: SystemEntry[] = [];
  const holds: SystemEntry[] = [];
  for (const command of SYSTEM_COMMANDS as readonly SystemCommand[]) {
    const names = [command.name, command.key].map(squeeze);
    // Without the blanks too, so that "줄하이라이트" and "highlightlin" find their command.
    const bare = names.map((name) => name.replace(/ /g, ""));
    const tight = word.replace(/ /g, "");
    const begins = names.some((name) => name.startsWith(word)) || bare.some((name) => name.startsWith(tight));
    if (!begins && !names.some((name) => name.includes(word)) && !bare.some((name) => name.includes(tight))) continue;
    const action = actions[command.id as SystemId];
    const reason = action.off?.() ?? null;
    const state = action.on ? (action.on() ? "켜짐" : "꺼짐") : "";
    (begins ? starts : holds).push({
      id: command.id as SystemId,
      name: command.name,
      key: command.key,
      preview: reason ?? [state, command.shortcut ?? ""].filter(Boolean).join(" · "),
      disabled: reason !== null,
      run: action.run,
    });
  }
  return [...starts, ...holds];
}
