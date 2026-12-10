// SPEC-065: makes the public page of what was checked (GitHub Pages), from the same data as
// docs/VERIFICATION.md, and the coverage number the README badge reads.
//   node tools/site.mjs [--out site] [--front coverage/coverage-summary.json] [--rust rust-coverage.json]
// Reads files only. The CI workflow runs it after the tests; the scenario results it shows are
// the ones in tools/verify/results (run on the development PC: scenarios need a real screen).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./verify-map.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = "https://github.com/so686so/EasyNote";

/** Lines with code in a TypeScript file: not blank, not a comment. */
export function codeLines(text) {
  let n = 0, block = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (block) { if (line.includes("*/")) block = false; continue; }
    if (!line || line.startsWith("//")) continue;
    if (line.startsWith("/*")) { if (!line.includes("*/")) block = true; continue; }
    n++;
  }
  return n;
}

/**
 * Line coverage of the front from vitest's json-summary. A file no test runs can come out with
 * no lines at all (a test that reads sources as text makes it look loaded); such a file counts
 * with its lines of code, none of them covered, so the screens are not left out of the number.
 */
export function frontCoverage(summary, readFile) {
  let covered = 0, total = 0;
  const files = [];
  for (const [path, entry] of Object.entries(summary)) {
    if (path === "total") continue;
    let c = entry.lines.covered, t = entry.lines.total;
    if (t === 0) { try { t = codeLines(readFile(path)); c = 0; } catch { t = 0; } }
    covered += c; total += t;
    files.push({ path: path.replace(/\\/g, "/").replace(/^.*\/src\//, "src/"), covered: c, total: t });
  }
  return { covered, total, files };
}

/** Line coverage of Rust from `cargo llvm-cov --json --summary-only`. */
export function rustCoverage(report) {
  const lines = report?.data?.[0]?.totals?.lines;
  return lines ? { covered: lines.covered, total: lines.count } : null;
}

export const percent = (part) => (part && part.total ? Math.round((part.covered / part.total) * 1000) / 10 : null);

/** What shields.io reads for the badge (endpoint badge). */
export function badge(pct) {
  if (pct === null) return { schemaVersion: 1, label: "coverage", message: "unknown", color: "lightgrey" };
  const color = pct >= 80 ? "brightgreen" : pct >= 60 ? "green" : pct >= 40 ? "yellow" : "orange";
  return { schemaVersion: 1, label: "coverage", message: `${pct}%`, color };
}

/** The scenario badge: the checks of the last runs kept in tools/verify/results (none yet: how many there are). */
export function scenarioBadge(data) {
  const withChecks = data.scenarios.filter((s) => s.labels.length);
  const checks = withChecks.reduce((n, s) => n + s.labels.length, 0);
  const ran = withChecks.filter((s) => s.result);
  if (!ran.length) return { schemaVersion: 1, label: "시나리오", message: `${withChecks.length}개 · 확인 ${checks}건 · 실행 기록 없음`, color: "lightgrey" };
  const pass = ran.reduce((n, s) => n + s.result.pass, 0), all = pass + ran.reduce((n, s) => n + s.result.fail, 0);
  const pct = all ? Math.round((pass / all) * 1000) / 10 : 0;
  return { schemaVersion: 1, label: "시나리오 확인", message: `통과 ${pass} / ${all} (${pct}%)`, color: pass === all ? "brightgreen" : pct >= 95 ? "yellow" : "orange" };
}

/** The badge of acceptance criteria that a unit test or a scenario check stands for. */
export function criteriaBadge(data) {
  const acs = data.specs.filter((s) => s.state === "Done").flatMap((s) => s.acs);
  const auto = acs.filter((a) => a.state === "자동" || a.state === "자동(기록)").length;
  const pct = acs.length ? Math.round((auto / acs.length) * 1000) / 10 : 0;
  return { schemaVersion: 1, label: "AC 자동 확인", message: `${auto} / ${acs.length} (${pct}%)`, color: pct >= 80 ? "brightgreen" : pct >= 60 ? "green" : "yellow" };
}

const esc = (text) => String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const code = (text) => esc(text).replace(/`([^`]+)`/g, "<code>$1</code>");
const STATES = ["자동", "자동(기록)", "사용자", "기록", "남은 확인", "없음"];
const CLASS = { "자동": "auto", "자동(기록)": "cited", "사용자": "user", "기록": "note", "남은 확인": "owed", "없음": "none" };

export function page(data, cov, when) {
  const done = data.specs.filter((s) => s.state === "Done");
  const acs = done.flatMap((s) => s.acs);
  const count = (list, state) => list.filter((a) => a.state === state).length;
  const withChecks = data.scenarios.filter((s) => s.labels.length);
  const checks = withChecks.reduce((n, s) => n + s.labels.length, 0);
  const ran = withChecks.filter((s) => s.result);
  const ranPass = ran.reduce((n, s) => n + s.result.pass, 0), ranFail = ran.reduce((n, s) => n + s.result.fail, 0);
  const bar = (list) => `<div class="bar" role="img" aria-label="${STATES.map((s) => `${s} ${count(list, s)}`).join(", ")}">${STATES.map((s) => { const n = count(list, s); return n ? `<i class="${CLASS[s]}" style="flex:${n}" title="${s} ${n}"></i>` : ""; }).join("")}</div>`;
  const pct = (part) => (percent(part) === null ? "–" : `${percent(part)}%`);

  const specRows = done.map((s) => {
    const rows = s.acs.map((a) => {
      const units = [...new Set(a.units.map((u) => `${u.file} › ${u.name}`))];
      const labels = a.checks.map((c) => `<li><code>${esc(c.scenario)}</code> ${esc(c.label.replace(/^\d{3} AC-[\w,]+ /, ""))}</li>`).join("");
      const records = a.records.map((r) => `<li>${code(r.how)}${r.result ? ` <b>${code(r.result)}</b>` : ""}${r.date ? ` <span class="dim">${esc(r.date)}</span>` : ""}</li>`).join("");
      const last = !a.ran ? "" : a.ran.fail ? `<span class="bad">실패 ${a.ran.fail}</span> · 통과 ${a.ran.pass}` : `통과 ${a.ran.pass}`;
      return `<tr><td class="ac">AC-${esc(a.n)}</td><td>${code(a.text)}
        ${units.length ? `<details><summary>단위 테스트 ${units.length}</summary><ul>${units.map((u) => `<li>${esc(u)}</li>`).join("")}</ul></details>` : ""}
        ${labels ? `<details><summary>시나리오 확인 ${a.checks.length}${last ? ` · 지난 실행 ${last}` : ""}</summary><ul>${labels}</ul></details>` : ""}
        ${records ? `<details><summary>검증 기록 ${a.records.length}</summary><ul>${records}</ul></details>` : ""}
        ${a.owed.map((o) => `<p class="owe">남은 확인 (${esc(o.need)}): ${code(o.what)}</p>`).join("")}</td>
        <td><span class="tag ${CLASS[a.state]}">${a.state}</span></td></tr>`;
    }).join("\n");
    return `<details class="spec" id="spec-${s.id}"><summary><span class="id">SPEC-${s.id}</span><span class="name">${code(s.title)}</span><span class="n">AC ${s.acs.length}</span>${bar(s.acs)}</summary>
      <p class="dim"><a href="${REPO}/blob/main/${s.file}">스펙 문서</a></p>
      <table class="acs"><tbody>${rows}</tbody></table></details>`;
  }).join("\n");

  const groups = [...new Set(data.scenarios.map((s) => s.group ?? ""))];
  const scenarioRows = groups.flatMap((g) => data.scenarios.filter((s) => (s.group ?? "") === g && s.labels.length).map((s) => {
    const r = s.result;
    const said = !r ? `<span class="dim">기록 없음</span>` : r.fail ? `<span class="bad">실패 ${r.fail}</span> · 통과 ${r.pass}` : `통과 ${r.pass}`;
    return `<tr><td>${esc(g)}</td><td><a href="${REPO}/blob/main/tools/verify/${s.id}.ps1"><code>${esc(s.id)}</code></a></td><td>${esc(s.title)}<br><span class="dim">${esc(s.summary)}</span></td><td>${(s.specs ?? []).map((id) => `<a href="#spec-${id}">${id}</a>`).join(" ")}</td><td class="num">${s.labels.length}</td><td>${r ? `${esc(r.date)} <span class="dim">${esc(r.version)}</span>` : ""}</td><td>${said}</td></tr>`;
  })).join("\n");

  const owedRows = data.remaining.map((r) => `<tr><td>${esc(r.need)}</td><td>${r.spec ? `<a href="#spec-${r.spec}">${r.spec}</a>` : ""}</td><td>${r.ac ? `AC-${esc(r.ac)}` : ""}</td><td>${code(r.what)}${r.note ? `<br><span class="dim">${code(r.note)}</span>` : ""}</td></tr>`).join("\n");

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>EasyNote 확인 결과</title>
<style>
  :root { color-scheme: dark; --bg: #1e1e1e; --panel: #252526; --line: #3c3c3c; --text: #d4d4d4; --dim: #9d9d9d; --blue: #4fa3e0; --green: #5cb87a; --teal: #4ec9b0; --yellow: #d7ba7d; --orange: #e0904f; --red: #e06c6c; --grey: #6b6b6b; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 15px/1.6 "Segoe UI", "Malgun Gothic", system-ui, sans-serif; }
  main { max-width: 1080px; margin: 0 auto; padding: 32px 20px 80px; }
  h1 { font-size: 26px; margin: 0 0 4px; } h2 { font-size: 19px; margin: 44px 0 12px; padding-bottom: 6px; border-bottom: 1px solid var(--line); }
  a { color: var(--blue); text-decoration: none; } a:hover { text-decoration: underline; }
  code { font: 13px Consolas, monospace; background: #2d2d2d; padding: 1px 5px; border-radius: 4px; }
  .dim { color: var(--dim); font-size: 13px; } .bad { color: var(--red); font-weight: 600; } .num { text-align: right; font-variant-numeric: tabular-nums; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin: 20px 0; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 14px 16px; }
  .card b { display: block; font-size: 26px; line-height: 1.2; font-variant-numeric: tabular-nums; } .card span { color: var(--dim); font-size: 13px; }
  .bar { display: flex; height: 8px; border-radius: 4px; overflow: hidden; background: var(--line); min-width: 120px; gap: 1px; }
  .bar i { display: block; } .auto { background: var(--green); } .cited { background: var(--teal); } .user { background: var(--blue); } .note { background: var(--yellow); } .owed { background: var(--orange); } .none { background: var(--grey); }
  .legend { display: flex; flex-wrap: wrap; gap: 6px 18px; margin: 10px 0 0; font-size: 13px; color: var(--dim); } .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; }
  .legend b { color: var(--text); font-weight: 600; }
  table { width: 100%; border-collapse: collapse; } th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--line); vertical-align: top; } th { color: var(--dim); font-weight: 600; font-size: 13px; }
  .scroll { overflow-x: auto; }
  details.spec { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; margin: 6px 0; }
  details.spec > summary { display: grid; grid-template-columns: 82px 1fr 56px 180px; gap: 12px; align-items: center; padding: 9px 14px; cursor: pointer; list-style: none; }
  details.spec > summary::-webkit-details-marker { display: none; }
  details.spec[open] > summary { border-bottom: 1px solid var(--line); }
  details.spec > p { margin: 8px 14px 0; } details.spec > table { margin: 4px 0 6px; }
  .id { font: 13px Consolas, monospace; color: var(--dim); } .n { color: var(--dim); font-size: 13px; text-align: right; }
  .acs td.ac { white-space: nowrap; font: 13px Consolas, monospace; color: var(--dim); width: 64px; } .acs td:last-child { width: 96px; }
  .acs details { margin-top: 4px; font-size: 13px; color: var(--dim); } .acs details summary { cursor: pointer; } .acs ul { margin: 4px 0 4px 18px; padding: 0; }
  .tag { display: inline-block; font-size: 12px; padding: 1px 8px; border-radius: 10px; color: #111; white-space: nowrap; }
  .owe { margin: 4px 0 0; font-size: 13px; color: var(--orange); }
  @media (max-width: 720px) { details.spec > summary { grid-template-columns: 74px 1fr; } details.spec > summary .n, details.spec > summary .bar { display: none; } }
</style>
</head>
<body>
<main>
  <h1>EasyNote 확인 결과</h1>
  <p class="dim">스펙의 수용 기준(AC)마다 무엇으로 확인했는지를 모았다. 스펙, 시나리오, 단위 테스트에서 자동으로 만든다. 만든 때: ${esc(when)} · <a href="${REPO}">저장소</a> · <a href="${REPO}/blob/main/docs/VERIFICATION.md">문서로 보기</a></p>

  <div class="cards">
    <div class="card"><b>${acs.length}</b><span>수용 기준 (스펙 ${done.length}개)</span></div>
    <div class="card"><b>${count(acs, "자동") + count(acs, "자동(기록)")}</b><span>자동으로 확인하는 AC</span></div>
    <div class="card"><b>${checks}</b><span>화면 시나리오 확인 (시나리오 ${withChecks.length}개)</span></div>
    <div class="card"><b>${pct(cov.all)}</b><span>단위 테스트 줄 커버리지 (프런트 ${pct(cov.front)} · Rust ${pct(cov.rust)})</span></div>
    <div class="card"><b>${data.remaining.filter((r) => r.counted !== false).length}</b><span>남은 확인</span></div>
  </div>
  ${bar(acs)}
  <div class="legend">
    <span><i class="auto"></i><b>자동 ${count(acs, "자동")}</b> 확인 문구나 테스트 이름에 AC 번호가 있다</span>
    <span><i class="cited"></i><b>자동(기록) ${count(acs, "자동(기록)")}</b> 검증 표가 테스트나 시나리오를 든다</span>
    <span><i class="user"></i><b>사용자 ${count(acs, "사용자")}</b> 사용자가 앱에서 확인했다</span>
    <span><i class="note"></i><b>기록 ${count(acs, "기록")}</b> 수동 확인, 측정, 캡처</span>
    <span><i class="owed"></i><b>남은 확인 ${count(acs, "남은 확인")}</b></span>
    <span><i class="none"></i><b>없음 ${count(acs, "없음")}</b></span>
  </div>

  <h2>어떻게 확인하는가</h2>
  <p><b>단위 테스트</b>(프런트 vitest, Rust <code>cargo test</code>)는 푸시마다 CI에서 돈다. 커버리지는 이 테스트가 지나간 줄의 비율이고, 테스트가 닿지 않는 화면 코드도 분모에 들어 있다${cov.front ? ` (프런트 ${cov.front.covered.toLocaleString()} / ${cov.front.total.toLocaleString()}줄${cov.rust ? `, Rust ${cov.rust.covered.toLocaleString()} / ${cov.rust.total.toLocaleString()}줄` : ""})` : ""}. ${existsSync(join(ROOT, "coverage", "index.html")) ? `<a href="coverage/index.html">파일별 보고서</a>` : ""}</p>
  <p><b>화면 시나리오</b>는 배포 빌드를 실제로 띄워 키와 마우스로 조작하고, 저장된 글·세션 파일·화면 픽셀을 본다. 실제 화면이 있어야 해서 CI에서는 돌지 않는다. 아래의 "지난 실행"은 개발 PC에서 돌린 마지막 결과이고 날짜와 버전을 그대로 적었다${ran.length ? ` (기록이 있는 시나리오 ${ran.length}개: 통과 ${ranPass}, 실패 ${ranFail})` : " (아직 결과 파일이 없다)"}.</p>
  <p><b>사용자 확인</b>은 느낌이나 모양처럼 판정을 자동으로 할 수 없는 것을 사용자가 앱에서 본 기록이다.</p>

  <h2>스펙별</h2>
  ${specRows}

  <h2>화면 시나리오</h2>
  <div class="scroll"><table><thead><tr><th>묶음</th><th>시나리오</th><th>무엇을 보는가</th><th>스펙</th><th class="num">확인</th><th>지난 실행</th><th>결과</th></tr></thead><tbody>
  ${scenarioRows}
  </tbody></table></div>

  <h2>남은 확인</h2>
  <p class="dim">끝난 스펙 가운데 아직 돌리지 못했거나 눈으로 봐야 하는 것이다.</p>
  <div class="scroll"><table><thead><tr><th>필요한 것</th><th>스펙</th><th>AC</th><th>무엇을</th></tr></thead><tbody>
  ${owedRows}
  </tbody></table></div>
</main>
</body>
</html>
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
  const out = join(ROOT, arg("--out", "site"));
  const frontFile = join(ROOT, arg("--front", "coverage/coverage-summary.json"));
  const rustFile = arg("--rust", "");
  const front = existsSync(frontFile) ? frontCoverage(JSON.parse(readFileSync(frontFile, "utf8")), (p) => readFileSync(p, "utf8")) : null;
  const rust = rustFile && existsSync(join(ROOT, rustFile)) ? rustCoverage(JSON.parse(readFileSync(join(ROOT, rustFile), "utf8"))) : null;
  const parts = [front, rust].filter(Boolean);
  const all = parts.length ? { covered: parts.reduce((n, p) => n + p.covered, 0), total: parts.reduce((n, p) => n + p.total, 0) } : null;
  mkdirSync(out, { recursive: true });
  const data = build();
  writeFileSync(join(out, "index.html"), page(data, { front, rust, all }, new Date().toISOString().slice(0, 10)));
  writeFileSync(join(out, "scenarios.json"), JSON.stringify(scenarioBadge(data)) + "\n");
  writeFileSync(join(out, "criteria.json"), JSON.stringify(criteriaBadge(data)) + "\n");
  writeFileSync(join(out, "coverage.json"), JSON.stringify(badge(percent(all))) + "\n");
  console.log(`site: ${out}  coverage ${percent(all) ?? "?"}% (front ${percent(front) ?? "?"}%, rust ${percent(rust) ?? "?"}%)`);
}
