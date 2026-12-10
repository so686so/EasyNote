// SPEC-064: the rules that keep docs/VERIFICATION.md true. Reads files only.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build, markdown, labelOk, labelRefs, owedBySpec, scenarioLabels, NEEDS } from "./verify-map.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = build();
// Helpers that are not scenarios: they are loaded or started by the others.
const TOOLS = ["lib", "run", "board", "gif", "help-shots-list", "readme-shots-list", "drag-source"];

describe("check labels (064 AC-1)", () => {
  it("knows a label by its start", () => {
    expect(labelOk("038 AC-3 the tab is not linked")).toBe(true);
    expect(labelOk("038 AC-3,4 both")).toBe(true);
    expect(labelOk("052 AC-1b in the hole")).toBe(true);
    expect(labelOk("pre the app is in front")).toBe(true);
    expect(labelOk("AC-3 no spec number")).toBe(false);
    expect(labelOk("the tab is not linked")).toBe(false);
    expect(labelRefs("042 AC-1 pin is blue / 043 AC-2 Ctrl+P")).toEqual([["042", "1"], ["043", "2"]]);
  });

  it("finds the labels of a scenario, not the helper that passes one on", () => {
    const text = 'Check "038 AC-1 a" $x\n# Check "old"\nfunction Expect($label) { Check "$label -> x" $ok }\nCloses-Once "038 AC-25 b" 1\nSend-Keys "abc"\nExpect \'pre c\' 1 1';
    expect(scenarioLabels(text).map((l) => l.label)).toEqual(["038 AC-1 a", "038 AC-25 b", "pre c"]);
  });

  it("every check of every scenario starts with its spec and AC, or with pre", () => {
    expect(data.bad.map((b) => `${b.scenario}.ps1:${b.line} ${b.label}`)).toEqual([]);
  });

  it("every AC a label names is in that spec", () => {
    const known = new Set(data.specs.flatMap((s) => s.acs.map((a) => `${s.id} AC-${a.n}`)));
    const wrong = [];
    for (const sc of data.scenarios) for (const l of sc.labels) for (const [spec, ac] of labelRefs(l.label)) {
      if (!known.has(`${spec} AC-${ac}`)) wrong.push(`${sc.id}.ps1:${l.line} ${spec} AC-${ac}`);
    }
    expect(wrong).toEqual([]);
  });
});

describe("scenarios.json (064 AC-3)", () => {
  it("has one entry for every scenario file and the other way round", () => {
    const files = readdirSync(join(ROOT, "tools", "verify")).filter((n) => n.endsWith(".ps1")).map((n) => n.slice(0, -4)).filter((n) => !TOOLS.includes(n)).sort();
    expect(data.scenarios.map((s) => s.id).sort()).toEqual(files);
  });

  it("every entry has a group and the specs its labels name", () => {
    for (const sc of data.scenarios) {
      expect(sc.group, sc.id).toBeTruthy();
      expect(sc.specs, sc.id).toEqual(sc.found);
    }
  });
});

describe("the table (064 AC-7, AC-8)", () => {
  const text = markdown(data);

  it("has one row for every AC of the Done specs", () => {
    const acs = data.specs.filter((s) => s.state === "Done").reduce((n, s) => n + s.acs.length, 0);
    const from = text.indexOf("## 스펙별");
    expect(text.slice(from).split("\n").filter((l) => /^\| AC-\d/.test(l)).length).toBe(acs);
  });

  it("docs/VERIFICATION.md is the one the generator makes now (run npm run verify:map)", () => {
    // A checkout on Windows may have CRLF line ends.
    expect(readFileSync(join(ROOT, "docs", "VERIFICATION.md"), "utf8").replace(/\r\n/g, "\n")).toBe(text);
  });

  it("owed checks have a known need, and the spec list shows the same counts", () => {
    for (const r of data.remaining) expect(NEEDS, r.what).toContain(r.need);
    const owed = owedBySpec(data.remaining);
    const list = readFileSync(join(ROOT, "docs", "specs", "README.md"), "utf8").replace(/\r\n/g, "\n");
    const shown = {};
    for (const m of list.matchAll(/^\| \[?SPEC-(\d{3})[^|]*\|[^|]*\|[^|]*\|\s*Done\s*\|\s*([^|]*?)\s*\|/gm)) shown[m[1]] = /^\d+$/.test(m[2]) ? Number(m[2]) : 0;
    const differ = Object.keys({ ...owed, ...shown }).filter((id) => (owed[id] ?? 0) !== (shown[id] ?? 0)).sort();
    expect(differ).toEqual([]);
  });
});
