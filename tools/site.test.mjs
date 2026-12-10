// SPEC-065: the coverage number of the badge and the page.
import { describe, it, expect } from "vitest";
import { codeLines, frontCoverage, rustCoverage, percent, badge, scenarioBadge, criteriaBadge, page } from "./site.mjs";
import { build } from "./verify-map.mjs";

describe("coverage (065 AC-3,4)", () => {
  it("counts lines with code", () => {
    expect(codeLines("// a\n\nconst a = 1;\n/* b\n c */\n/** d */\nreturn a; // e\n")).toBe(2);
  });

  it("a file that came out with no lines counts with its code, none covered", () => {
    const summary = { total: {}, "C:\\x\\src\\a.ts": { lines: { total: 10, covered: 8 } }, "C:\\x\\src\\main.ts": { lines: { total: 0, covered: 0 } } };
    const front = frontCoverage(summary, () => "const a = 1;\nconst b = 2;\n");
    expect(front.covered).toBe(8);
    expect(front.total).toBe(12);
    expect(front.files.map((f) => f.path)).toEqual(["src/a.ts", "src/main.ts"]);
  });

  it("reads the totals of cargo llvm-cov", () => {
    expect(rustCoverage({ data: [{ totals: { lines: { count: 200, covered: 150 } } }] })).toEqual({ covered: 150, total: 200 });
    expect(rustCoverage({})).toBeNull();
  });

  it("makes the badge shields.io reads", () => {
    expect(percent({ covered: 1, total: 3 })).toBe(33.3);
    expect(badge(83.2)).toEqual({ schemaVersion: 1, label: "coverage", message: "83.2%", color: "brightgreen" });
    expect(badge(null).message).toBe("unknown");
  });
});

describe("the badges of checks (README, 2026-12-10)", () => {
  const scenario = (labels, result) => ({ labels: Array(labels).fill("x"), result });
  it("says how many scenario checks passed in the runs that were kept", () => {
    const b = scenarioBadge({ scenarios: [scenario(3, { pass: 3, fail: 0 }), scenario(2, { pass: 1, fail: 1 }), scenario(0, null), scenario(4, null)] });
    expect(b.message).toBe("통과 4 / 5 (80%)");
    expect(b.color).toBe("orange");
    expect(scenarioBadge({ scenarios: [scenario(3, { pass: 3, fail: 0 })] }).color).toBe("brightgreen");
  });
  it("says how many there are while no run is kept", () => {
    expect(scenarioBadge({ scenarios: [scenario(3, null), scenario(0, null), scenario(4, null)] }).message).toBe("2개 · 확인 7건 · 실행 기록 없음");
  });
  it("counts the criteria of Done specs a test or a scenario stands for", () => {
    const specs = [{ state: "Done", acs: [{ state: "자동" }, { state: "자동(기록)" }, { state: "사용자" }, { state: "기록" }] }, { state: "Draft", acs: [{ state: "자동" }] }];
    expect(criteriaBadge({ specs }).message).toBe("2 / 4 (50%)");
  });
});

describe("the page (065 AC-7,8)", () => {
  const data = build();
  const html = page(data, { front: { covered: 1, total: 2 }, rust: null, all: { covered: 1, total: 2 } }, "2026-12-10");

  it("shows the same counts as the table", () => {
    const acs = data.specs.filter((s) => s.state === "Done").flatMap((s) => s.acs);
    expect(html).toContain(`<b>${acs.length}</b><span>수용 기준`);
    expect(html).toContain("50%");
  });

  it("has one block for every Done spec, with a row for every AC", () => {
    const done = data.specs.filter((s) => s.state === "Done");
    expect(html.match(/<details class="spec"/g).length).toBe(done.length);
    expect(html.match(/<td class="ac">/g).length).toBe(done.reduce((n, s) => n + s.acs.length, 0));
  });
});
