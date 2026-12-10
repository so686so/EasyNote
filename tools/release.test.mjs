import { describe, expect, it } from "vitest";
import {
  cargoVersion,
  compareVersions,
  dateChangelog,
  isVersion,
  jsonVersion,
  notesOf,
  releaseProblems,
  setCargoLockVersion,
  setCargoVersion,
  setJsonVersion,
  setLockVersion,
} from "./release.mjs";

const LOG = ["# 변경 기록", "", "## 0.3.0 (예정)", "", "### 쓰기", "- 하나", "", "## 0.2.0 (2026-12-07)", "- 처음", ""].join("\n");

describe("the release script (SPEC-060)", () => {
  it("knows a version and which is higher", () => {
    expect(isVersion("0.3.0")).toBe(true);
    expect(isVersion("0.3")).toBe(false);
    expect(isVersion("v0.3.0")).toBe(false);
    expect(compareVersions("0.3.0", "0.2.9")).toBeGreaterThan(0);
    expect(compareVersions("0.10.0", "0.9.0")).toBeGreaterThan(0);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
    expect(compareVersions("0.2.0", "1.0.0")).toBeLessThan(0);
  });

  it("dates the planned section at the top (AC-1)", () => {
    const out = dateChangelog(LOG, "0.3.0", "2026-12-20");
    expect(out).toContain("## 0.3.0 (2026-12-20)");
    expect(out).not.toContain("예정");
    expect(out.replace("## 0.3.0 (2026-12-20)", "## 0.3.0 (예정)")).toBe(LOG);
  });

  it("keeps the line ends of Windows", () => {
    const out = dateChangelog(LOG.replace(/\n/g, "\r\n"), "0.3.0", "2026-12-20");
    expect(out).toContain("## 0.3.0 (2026-12-20)\r\n");
    expect(out.split("\r\n").length).toBe(LOG.split("\n").length);
  });

  it("refuses without a planned section of that version (AC-2)", () => {
    expect(() => dateChangelog(LOG, "0.4.0", "2026-12-20")).toThrow(/not 0\.4\.0/);
    expect(() => dateChangelog(LOG.replace("예정", "2026-12-10"), "0.3.0", "2026-12-20")).toThrow(/dated already/);
    expect(() => dateChangelog("# 변경 기록\n", "0.3.0", "2026-12-20")).toThrow(/no version section/);
  });

  it("takes the lines of one version as the notes of its release", () => {
    expect(notesOf(LOG, "0.3.0")).toBe("### 쓰기\n- 하나");
    expect(notesOf(LOG, "0.2.0")).toBe("- 처음");
    expect(notesOf(LOG, "9.9.9")).toBeNull();
  });

  it("sets the version of each file and nothing else", () => {
    const json = '{\n  "name": "easynote",\n  "version": "0.2.0",\n  "dependencies": { "x": { "version": "1.0.0" } }\n}';
    expect(setJsonVersion(json, "0.3.0")).toBe(json.replace("0.2.0", "0.3.0"));
    const lock = '{\n  "name": "easynote",\n  "version": "0.2.0",\n  "packages": {\n    "": { "name": "easynote", "version": "0.2.0" },\n    "node_modules/x": { "version": "0.2.0" }\n  }\n}';
    const locked = setLockVersion(lock, "0.3.0");
    expect(locked.match(/0\.3\.0/g)).toHaveLength(2);
    expect(locked).toContain('"node_modules/x": { "version": "0.2.0" }');
    const cargo = '[package]\nname = "easynote"\nversion = "0.2.0"\n\n[dependencies]\ntauri = { version = "2" }\n';
    expect(setCargoVersion(cargo, "0.3.0")).toBe(cargo.replace('version = "0.2.0"', 'version = "0.3.0"'));
    const cargoLock = '[[package]]\nname = "dunce"\nversion = "0.2.0"\n\n[[package]]\nname = "easynote"\nversion = "0.2.0"\ndependencies = []\n';
    expect(setCargoLockVersion(cargoLock, "easynote", "0.3.0")).toBe(
      '[[package]]\nname = "dunce"\nversion = "0.2.0"\n\n[[package]]\nname = "easynote"\nversion = "0.3.0"\ndependencies = []\n',
    );
    expect(jsonVersion(json)).toBe("0.2.0");
    expect(cargoVersion(cargo)).toBe("0.2.0");
  });

  it("lets a tag through only when the files and the change log agree (AC-5)", () => {
    const files = {
      packageJson: '{ "version": "0.3.0" }',
      tauriConf: '{ "version": "0.3.0" }',
      cargoToml: '[package]\nname = "easynote"\nversion = "0.3.0"\n',
      changelog: LOG.replace("예정", "2026-12-20"),
    };
    expect(releaseProblems("v0.3.0", files)).toEqual([]);
    expect(releaseProblems("0.3.0", files)).toHaveLength(1);
    expect(releaseProblems("v0.3.1", files)).toHaveLength(4);
    expect(releaseProblems("v0.3.0", { ...files, tauriConf: '{ "version": "0.2.0" }' })).toEqual([
      "src-tauri/tauri.conf.json says 0.2.0, the tag says 0.3.0",
    ]);
    expect(releaseProblems("v0.3.0", { ...files, changelog: LOG })[0]).toMatch(/no date/);
  });
});
