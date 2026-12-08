// SPEC-034: colours inside fenced code blocks, by the language named after the opening fence.
//
// Only the alias table and the loaders live in the first bundle. Each grammar is its own chunk,
// fetched the first time a block in that language shows up (SPEC-034 3.1). The grammars come
// straight from @lezer/* and the legacy modes, not from @codemirror/lang-*, which bring the
// autocomplete and lint packages along.
import { ParseContext, StreamLanguage, type StreamParser } from "@codemirror/language";
import type { Parser } from "@lezer/common";

const stream = (mode: StreamParser<unknown>) => StreamLanguage.define(mode).parser;

/** One loader per grammar setting. Loaders that share a package share its chunk. */
const LOADERS: Record<string, () => Promise<Parser>> = {
  json: () => import("@lezer/json").then((m) => m.parser),
  xml: () => import("@lezer/xml").then((m) => m.parser),
  yaml: () => import("@lezer/yaml").then((m) => m.parser),
  csv: () => import("./codeLanguages/csv").then((m) => stream(m.csv)),
  cpp: () => import("@lezer/cpp").then((m) => m.parser),
  java: () => import("@lezer/java").then((m) => m.parser),
  python: () => import("@lezer/python").then((m) => m.parser),
  shell: () => import("@codemirror/legacy-modes/mode/shell").then((m) => stream(m.shell)),
  csharp: () => import("@codemirror/legacy-modes/mode/clike").then((m) => stream(m.csharp)),
  javascript: () => import("@lezer/javascript").then((m) => m.parser),
  jsx: () => import("@lezer/javascript").then((m) => m.parser.configure({ dialect: "jsx" })),
  typescript: () => import("@lezer/javascript").then((m) => m.parser.configure({ dialect: "ts" })),
  tsx: () => import("@lezer/javascript").then((m) => m.parser.configure({ dialect: "jsx ts" })),
  cmake: () => import("@codemirror/legacy-modes/mode/cmake").then((m) => stream(m.cmake)),
  html: () => import("@lezer/html").then((m) => m.parser),
  makefile: () => import("./codeLanguages/makefile").then((m) => stream(m.makefile)),
  powershell: () => import("@codemirror/legacy-modes/mode/powershell").then((m) => stream(m.powerShell)),
  rust: () => import("@lezer/rust").then((m) => m.parser),
  sql: () => import("@codemirror/legacy-modes/mode/sql").then((m) => stream(m.standardSQL)),
};

/** SPEC-034 3.2: the names a block may use, lower case, and the grammar each one gets. */
const ALIASES: Record<string, string> = {
  json: "json", jsonc: "json",
  xml: "xml", svg: "xml",
  yaml: "yaml", yml: "yaml",
  csv: "csv",
  c: "cpp", h: "cpp", cpp: "cpp", "c++": "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp",
  java: "java",
  python: "python", py: "python",
  bash: "shell", sh: "shell", shell: "shell", zsh: "shell",
  csharp: "csharp", cs: "csharp", "c#": "csharp",
  javascript: "javascript", js: "javascript", mjs: "javascript", jsx: "jsx",
  typescript: "typescript", ts: "typescript", tsx: "tsx",
  cmake: "cmake",
  html: "html", htm: "html",
  makefile: "makefile", make: "makefile", mk: "makefile",
  powershell: "powershell", ps1: "powershell", pwsh: "powershell",
  rust: "rust", rs: "rust",
  sql: "sql",
};

/** The grammar a fence's info string asks for: its first word, case ignored. */
export function codeLanguage(info: string): string | null {
  const word = info.trim().split(/\s+/)[0].toLowerCase();
  return Object.hasOwn(ALIASES, word) ? ALIASES[word] : null;
}

const ready = new Map<string, Parser>();
const loading = new Map<string, Promise<void>>();
const failed = new Set<string>();

/** Fetches a grammar once. A grammar that fails to load stays missing: its blocks keep one colour. */
export function loadCodeLanguage(name: string): Promise<void> {
  let wait = loading.get(name);
  if (!wait) {
    wait = LOADERS[name]().then(
      (parser) => void ready.set(name, parser),
      () => void failed.add(name),
    );
    loading.set(name, wait);
  }
  return wait;
}

/**
 * The parser for a fenced block, given to @lezer/markdown's parseCode. While a grammar is still
 * loading the block is skipped, and the editor parses it again once the grammar arrives.
 */
export function codeParser(info: string): Parser | null {
  const name = codeLanguage(info);
  if (!name) return null;
  const parser = ready.get(name);
  if (parser) return parser;
  if (failed.has(name)) return null;
  return ParseContext.getSkippingParser(loadCodeLanguage(name));
}
