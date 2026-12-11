// SPEC-064: makes docs/VERIFICATION.md, the table of what checks each acceptance criterion (AC).
//   npm run verify:map
// It only reads files: the specs (section 4 and the verification table), the scenario scripts
// (check labels "NNN AC-M ..."), the unit tests (names ending in "(NNN AC-M)", Rust "// NNN AC-M"),
// what the scenarios said the last time (tools/verify/results/*.json) and the list of checks
// still owed (tools/verify/remaining.json). Nothing is run and the screen is not used.
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(path, "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n");

/** Files under a folder, by a test on the name. */
function walk(folder, keep, out = []) {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) { if (name !== "node_modules" && name !== "target") walk(path, keep, out); }
    else if (keep(name)) out.push(path);
  }
  return out;
}

/** "3,4" or "1~3" → ["3","4"], ["1","2","3"]. */
function numbers(text) {
  const out = [];
  for (const part of text.split(",")) {
    const range = /^\s*(\d+)\s*[~-]\s*(\d+)\s*$/.exec(part);
    if (range) { for (let n = +range[1]; n <= +range[2] && n - +range[1] < 60; n++) out.push(String(n)); }
    else if (/^\s*\d+[a-z]?\s*$/.test(part)) out.push(part.trim());
  }
  return out;
}

/** Every "NNN AC-M" in a label: [["038","3"], ...]. The label starts with the first of them. */
export function labelRefs(label) {
  const out = [];
  for (const m of label.matchAll(/(\d{3}) AC-(\d+[a-z]?(?:,\d+[a-z]?)*)/g)) for (const n of m[2].split(",")) out.push([m[1], n]);
  return out;
}

/** Is this a label the rule allows (SPEC-064 3.2)? */
export const labelOk = (label) => /^(\d{3} AC-\d+[a-z]?(,\d+[a-z]?)* |pre )\S/.test(label);

// --- specs ---

const STATES = ["Draft", "Approved", "In Progress", "Done", "Dropped"];

export function readSpec(path) {
  const text = read(path);
  const id = /SPEC-(\d{3})/.exec(path)[1];
  const title = (/^# SPEC-\d{3}:\s*(.*)$/m.exec(text) || [])[1] || "";
  const stateCell = (/^\|\s*상태\s*\|\s*([^|]*)\|/m.exec(text) || [])[1] || "";
  const state = STATES.find((s) => stateCell.includes(s)) || "?";
  const acs = [];
  const section = (re) => { const m = re.exec(text); if (!m) return ""; const rest = text.slice(m.index + m[0].length); const end = rest.search(/^## /m); return end < 0 ? rest : rest.slice(0, end); };
  for (const m of section(/^## \d+\. 수용 기준.*$/m).matchAll(/^\s*- \[(.)\] \*\*AC-(\d+[a-z]?)\*\*\s*(.*)$/gm)) {
    acs.push({ n: m[2], ticked: m[1] !== " ", text: m[3].trim(), records: [] });
  }
  for (const line of section(/^## \d+\. 검증 기록.*$/m).split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length < 2 || /^-+$/.test(cells[0]) || cells[0] === "AC") continue;
    const hit = new Set();
    for (const m of cells[0].matchAll(/AC-(\d+[a-z]?(?:\s*[~,]\s*(?:AC-)?\d+)*)/g)) for (const n of numbers(m[1].replace(/AC-/g, ""))) hit.add(n);
    for (const n of hit) { const ac = acs.find((a) => a.n === n); if (ac) ac.records.push({ how: cells[1] || "", result: cells[2] || "", date: cells[3] || "" }); }
  }
  return { id, title, state, acs, file: relative(ROOT, path).replace(/\\/g, "/") };
}

// --- scenarios ---

/**
 * Labels written in a scenario file: the literal first argument of Check / Expect and their kin,
 * and of any other helper when the text is a label by its shape (close-button's Closes-Once).
 */
export function scenarioLabels(text) {
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*#/.test(line) || /^\s*function\s/.test(line)) return;
    for (const m of line.matchAll(/(?<![\w$.-])([A-Z][\w-]*)\s+(?:"((?:[^"`]|`.|"")*)"|'([^']*)')/g)) {
      const label = m[2] ?? m[3];
      const checker = /^(Check|Expect(-\w+)?)$/.test(m[1]);
      // A helper that passes its caller's label on ("$label ..."): the caller's label is the one that counts.
      if (/^\$\{?label\b/.test(label)) continue;
      if (checker || labelOk(label)) out.push({ label, line: i + 1 });
    }
  });
  return out;
}

function readScenarios() {
  const folder = join(ROOT, "tools", "verify");
  const meta = JSON.parse(read(join(folder, "scenarios.json")));
  const out = [];
  for (const [id, info] of Object.entries(meta)) {
    if (id === "_") continue;
    const file = join(folder, `${id}.ps1`);
    const labels = existsSync(file) ? scenarioLabels(read(file)) : [];
    const resultFile = join(folder, "results", `${id}.json`);
    const result = existsSync(resultFile) ? JSON.parse(read(resultFile)) : null;
    out.push({ id, ...info, hasFile: existsSync(file), labels, result });
  }
  return out;
}

// --- unit tests ---

function readUnitTests() {
  const out = []; // { spec, ac, name, file }
  for (const path of walk(join(ROOT, "src"), (n) => /\.test\.ts$/.test(n)).concat(walk(join(ROOT, "tools"), (n) => /\.test\.mjs$/.test(n)))) {
    const file = relative(ROOT, path).replace(/\\/g, "/");
    for (const m of read(path).matchAll(/\b(?:it|test)(?:\.each\([^)]*\))?\(\s*(["'`])((?:\\.|(?!\1).)*)\1/g)) {
      const tag = /\(((?:\d{3} AC-\d+(?:,\d+)*(?:;\s*)?)+)\)\s*$/.exec(m[2]);
      if (tag) for (const [spec, ac] of labelRefs(tag[1])) out.push({ spec, ac, name: m[2].replace(/\s*\([^()]*\)\s*$/, ""), file });
    }
  }
  const rust = join(ROOT, "src-tauri", "src");
  if (existsSync(rust)) for (const path of walk(rust, (n) => /\.rs$/.test(n))) {
    const file = relative(ROOT, path).replace(/\\/g, "/");
    for (const m of read(path).matchAll(/^\s*\/\/ ((?:\d{3} AC-\d+(?:,\d+)*[; ]*)+)\n\s*#\[test\]\s*\n\s*fn (\w+)/gm)) {
      for (const [spec, ac] of labelRefs(m[1])) out.push({ spec, ac, name: m[2], file });
    }
  }
  return out;
}

// --- putting it together ---

export const NEEDS = ["사용자의 눈", "시나리오 실행", "다음 릴리스", "다른 장비", "그림 다시 찍기"];

export function build() {
  const specFolder = join(ROOT, "docs", "specs");
  const specs = readdirSync(specFolder).filter((n) => /^SPEC-\d{3}-.*\.md$/.test(n)).sort().map((n) => readSpec(join(specFolder, n))).filter((s) => s.state !== "Dropped");
  const scenarios = readScenarios();
  const units = readUnitTests();
  const remainingFile = join(ROOT, "tools", "verify", "remaining.json");
  const remaining = existsSync(remainingFile) ? JSON.parse(read(remainingFile)).items : [];

  const key = (spec, ac) => `${spec} AC-${ac}`;
  const checks = new Map(); // "038 AC-3" → [{ scenario, label }]
  let pre = 0, bad = [];
  for (const sc of scenarios) for (const { label, line } of sc.labels) {
    if (!labelOk(label)) { bad.push({ scenario: sc.id, line, label }); continue; }
    if (label.startsWith("pre ")) { pre++; continue; }
    for (const [spec, ac] of labelRefs(label)) { const k = key(spec, ac); if (!checks.has(k)) checks.set(k, []); checks.get(k).push({ scenario: sc.id, label }); }
  }
  const ran = new Map(); // "038 AC-3" → { pass, fail }
  for (const sc of scenarios) for (const c of sc.result?.checks ?? []) for (const [spec, ac] of labelRefs(c.label)) {
    const k = key(spec, ac); const r = ran.get(k) ?? { pass: 0, fail: 0 }; c.ok ? r.pass++ : r.fail++; ran.set(k, r);
  }
  for (const spec of specs) for (const ac of spec.acs) {
    const k = key(spec.id, ac.n);
    ac.units = units.filter((u) => u.spec === spec.id && u.ac === ac.n);
    ac.checks = checks.get(k) ?? [];
    ac.ran = ran.get(k) ?? null;
    ac.owed = remaining.filter((r) => r.spec === spec.id && String(r.ac) === ac.n);
    const said = ac.records.map((r) => `${r.how} ${r.result}`).join(" ");
    ac.cited = /\.test\.(ts|mjs)|단위 테스트|cargo test|vitest|\.ps1|`[\w-]+`\s*\d+건/.test(said);
    ac.state = spec.state !== "Done" ? "예정"
      : ac.owed.length ? "남은 확인"
      : ac.units.length || ac.checks.length ? "자동"
      : ac.cited ? "자동(기록)"
      : /사용자/.test(said) ? "사용자"
      : said.trim() ? "기록"
      : "없음";
  }
  for (const sc of scenarios) sc.found = [...new Set(sc.labels.flatMap((l) => labelRefs(l.label).map((r) => r[0])))].sort();
  return { specs, scenarios, units, remaining, pre, bad };
}

const STATE_ORDER = ["자동", "자동(기록)", "사용자", "기록", "남은 확인", "없음"];

/** Counts of owed checks by spec, as the spec list shows them ("남은 확인" column). */
export function owedBySpec(remaining) {
  const out = {};
  for (const r of remaining) if (r.spec && r.counted !== false) out[r.spec] = (out[r.spec] ?? 0) + 1;
  return out;
}

const cell = (text) => String(text).replace(/\|/g, "\\|").replace(/\n/g, " ");
const short = (text, max) => { const plain = text.replace(/\s+/g, " "); return plain.length > max ? plain.slice(0, max - 1) + "…" : plain; };

export function markdown(data) {
  const { specs, scenarios, remaining, pre } = data;
  const done = specs.filter((s) => s.state === "Done");
  const count = (list, state) => list.filter((a) => a.state === state).length;
  const all = done.flatMap((s) => s.acs);
  const withChecks = scenarios.filter((s) => s.labels.length);
  const checkTotal = withChecks.reduce((n, s) => n + s.labels.length, 0);
  const L = [];
  L.push("# 확인 대조표", "");
  L.push("스펙의 수용 기준(AC)마다 무엇이 확인하는지를 모은 표다 (SPEC-064). **손으로 고치지 않는다**: `npm run verify:map`이 스펙, 시나리오, 단위 테스트, 지난 실행 결과(`tools/verify/results/`), 남은 확인 목록(`tools/verify/remaining.json`)을 읽어 만든다.", "");
  L.push("## 상태의 뜻", "");
  L.push("| 상태 | 뜻 |", "| --- | --- |");
  L.push("| 자동 | 시나리오 확인이나 단위 테스트에 이 AC의 번호가 적혀 있다 |");
  L.push("| 자동(기록) | 번호는 적혀 있지 않지만, 스펙의 검증 표가 단위 테스트나 시나리오를 든다 |");
  L.push("| 사용자 | 사용자가 앱에서 보고 확인했다 |");
  L.push("| 기록 | 검증 표에 그 밖의 기록이 있다 (수동 확인, 측정, 캡처) |");
  L.push("| 남은 확인 | 아직 돌리지 못했거나 눈으로 봐야 하는 것이 남았다 (아래 \"남은 확인\") |");
  L.push("| 없음 | 검증 표에 기록이 없다 |", "");
  L.push("## 요약", "");
  L.push(`- 스펙 ${done.length}개 (Done), AC ${all.length}개`);
  L.push(`- ${STATE_ORDER.map((s) => `${s} ${count(all, s)}`).join(" · ")}`);
  L.push(`- 화면 시나리오 ${withChecks.length}개, 확인 ${checkTotal}건 (AC에 걸린 것 ${checkTotal - pre}건, 준비 확인 ${pre}건)`);
  L.push(`- AC 번호가 적힌 단위 테스트 ${data.units.length}건`);
  L.push(`- 남은 확인 ${remaining.length}건`, "");
  L.push("| 스펙 | 기능 | AC | " + STATE_ORDER.join(" | ") + " |", "| --- | --- | ---: |" + STATE_ORDER.map(() => " ---: |").join(""));
  for (const s of done) L.push(`| [${s.id}](#spec-${s.id}) | ${cell(short(s.title, 44))} | ${s.acs.length} | ${STATE_ORDER.map((st) => count(s.acs, st) || "").join(" | ")} |`);
  L.push("");

  L.push("## 시나리오", "");
  L.push("화면을 차지하므로 CI에서 돌지 않는다. \"지난 실행\"은 개발 PC에서 `tools/verify/run.ps1`로 돌린 마지막 결과다.", "");
  L.push("| 묶음 | 시나리오 | 무엇을 보는가 | 스펙 | 확인 | 지난 실행 | 결과 |", "| --- | --- | --- | --- | ---: | --- | --- |");
  const groups = [...new Set(scenarios.map((s) => s.group ?? ""))];
  for (const g of groups) for (const s of scenarios.filter((x) => (x.group ?? "") === g)) {
    const r = s.result;
    const said = !r ? "기록 없음" : r.fail ? `실패 ${r.fail} · 통과 ${r.pass}` : `통과 ${r.pass}`;
    L.push(`| ${g} | \`${s.id}\` | ${cell(s.title ?? "")} | ${(s.specs ?? []).join(", ")} | ${s.labels.length || ""} | ${r ? `${r.date} (${r.version})` : ""} | ${said} |`);
  }
  L.push("");

  L.push("## 남은 확인", "");
  L.push("`Done`이지만 아직 확인이 남은 것이다. 필요한 것으로 묶었다. 스펙 목록의 \"남은 확인\" 칸은 이 표의 수와 같다 (단위 테스트가 확인한다).", "");
  for (const need of NEEDS) {
    const items = remaining.filter((r) => r.need === need);
    if (!items.length) continue;
    L.push(`### ${need} (${items.length}건)`, "", "| 스펙 | AC | 무엇을 | 메모 |", "| --- | --- | --- | --- |");
    for (const r of items) L.push(`| ${r.spec ?? ""} | ${r.ac ? `AC-${r.ac}` : ""} | ${cell(r.what)} | ${cell(r.note ?? "")} |`);
    L.push("");
  }

  L.push("## 스펙별", "");
  for (const s of done) {
    L.push(`<a id="spec-${s.id}"></a>`, "", `### SPEC-${s.id} ${s.title}`, "", `[스펙 문서](${s.file.replace(/^docs\//, "")})`, "");
    L.push("| AC | 내용 | 단위 테스트 | 시나리오 확인 | 지난 실행 | 상태 |", "| --- | --- | --- | --- | --- | --- |");
    for (const a of s.acs) {
      const units = [...new Set(a.units.map((u) => `\`${u.file.replace(/^src\//, "")}\``))].join(", ");
      const by = {}; for (const c of a.checks) by[c.scenario] = (by[c.scenario] ?? 0) + 1;
      const checks = Object.entries(by).map(([id, n]) => `\`${id}\` ${n}건`).join(", ");
      const ran = !a.ran ? "" : a.ran.fail ? `실패 ${a.ran.fail} · 통과 ${a.ran.pass}` : `통과 ${a.ran.pass}`;
      L.push(`| AC-${a.n} | ${cell(short(a.text, 90)).replace(/\]\(\.\.\/(\.\.\/)?/g, (m, up) => (up ? "](../" : "]("))} | ${units} | ${checks} | ${ran} | ${a.state} |`);
    }
    L.push("");
  }
  return L.join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const data = build();
  writeFileSync(join(ROOT, "docs", "VERIFICATION.md"), markdown(data));
  const all = data.specs.filter((s) => s.state === "Done").flatMap((s) => s.acs);
  console.log(`docs/VERIFICATION.md: AC ${all.length}, ` + STATE_ORDER.map((s) => `${s} ${all.filter((a) => a.state === s).length}`).join(", "));
  if (data.bad.length) { console.log(`labels against the rule: ${data.bad.length}`); for (const b of data.bad.slice(0, 20)) console.log(`  ${b.scenario}.ps1:${b.line}  ${b.label}`); }
}
