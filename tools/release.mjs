// SPEC-060: the version of a release, in one step.
//   npm run release -- 0.3.0     sets the version in package.json, package-lock.json, Cargo.toml,
//                                Cargo.lock and tauri.conf.json, and dates the "## 0.3.0 (예정)"
//                                section of CHANGELOG.md. No commit, no tag.
//   node tools/release.mjs --check v0.3.0    (CI) the tag, the files and the change log agree
//   node tools/release.mjs --notes 0.3.0     (CI) prints the section of that version
// No dependencies. The text functions are pure and tested (tools/release.test.mjs).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

/** The word in place of the date while a version is not out yet. */
export const PLANNED = "예정";
const VERSION = /^\d+\.\d+\.\d+$/;
const HEADING = /^##\s+v?(\d+\.\d+\.\d+)\s*\(([^)]*)\)\s*$/;

export function isVersion(text) {
  return VERSION.test(text);
}

/** Negative, zero or positive, as `a` is lower than, the same as or higher than `b`. */
export function compareVersions(a, b) {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** The `## version (date)` headings of the change log, in the order of the file. */
export function headings(changelog) {
  const found = [];
  changelog.split(/\r?\n/).forEach((line, index) => {
    const m = HEADING.exec(line.trim());
    if (m) found.push({ version: m[1], date: m[2].trim(), line: index });
  });
  return found;
}

/**
 * The change log with the planned section of `version` dated. Throws when the top section is
 * not that version or is dated already: a release always has its notes written first.
 */
export function dateChangelog(changelog, version, date) {
  const [top] = headings(changelog);
  if (!top) throw new Error("CHANGELOG.md has no version section");
  if (top.version !== version) {
    throw new Error(`the top section of CHANGELOG.md is ${top.version}, not ${version}: write "## ${version} (${PLANNED})" and its lines first`);
  }
  if (top.date !== PLANNED) throw new Error(`the section of ${version} is dated already (${top.date})`);
  const eol = changelog.includes("\r\n") ? "\r\n" : "\n";
  const lines = changelog.split(/\r?\n/);
  lines[top.line] = `## ${version} (${date})`;
  return lines.join(eol);
}

/** The lines of one version, without its heading and without blank lines at the ends. */
export function notesOf(changelog, version) {
  const all = headings(changelog);
  const at = all.findIndex((h) => h.version === version);
  if (at < 0) return null;
  const lines = changelog.split(/\r?\n/);
  const end = at + 1 < all.length ? all[at + 1].line : lines.length;
  return lines.slice(all[at].line + 1, end).join("\n").trim();
}

/** `"version": "x"` of a JSON file: the first one, which is the one of the package itself. */
export function setJsonVersion(text, version) {
  let done = false;
  const out = text.replace(/("version"\s*:\s*")[^"]*(")/, (_, a, b) => ((done = true), `${a}${version}${b}`));
  if (!done) throw new Error("no \"version\" in the JSON file");
  return out;
}

/** package-lock.json names the version twice: at the top and in the "" package. */
export function setLockVersion(text, version) {
  let count = 0;
  const out = text.replace(/("version"\s*:\s*")[^"]*(")/g, (all, a, b) => (count++ < 2 ? `${a}${version}${b}` : all));
  if (!count) throw new Error("no \"version\" in package-lock.json");
  return out;
}

/** `version = "x"` under `[package]` of Cargo.toml. */
export function setCargoVersion(text, version) {
  let done = false;
  const out = text.replace(/(\[package\][^[]*?\nversion\s*=\s*")[^"]*(")/, (_, a, b) => ((done = true), `${a}${version}${b}`));
  if (!done) throw new Error("no version under [package] in Cargo.toml");
  return out;
}

/** The entry of the crate itself in Cargo.lock. */
export function setCargoLockVersion(text, name, version) {
  let done = false;
  const out = text.replace(new RegExp(`(name = "${name}"\\r?\\nversion = ")[^"]*(")`), (_, a, b) => ((done = true), `${a}${version}${b}`));
  if (!done) throw new Error(`no package "${name}" in Cargo.lock`);
  return out;
}

export function jsonVersion(text) {
  return /"version"\s*:\s*"([^"]*)"/.exec(text)?.[1] ?? "";
}

export function cargoVersion(text) {
  return /\[package\][^[]*?\nversion\s*=\s*"([^"]*)"/.exec(text)?.[1] ?? "";
}

/**
 * What is wrong with releasing `tag` from these files: an empty list when the tag, the three
 * versions and a dated section of the change log agree.
 */
export function releaseProblems(tag, files) {
  const problems = [];
  const version = tag.replace(/^v/, "");
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) return [`the tag "${tag}" is not vMAJOR.MINOR.PATCH`];
  const versions = {
    "package.json": jsonVersion(files.packageJson),
    "src-tauri/tauri.conf.json": jsonVersion(files.tauriConf),
    "src-tauri/Cargo.toml": cargoVersion(files.cargoToml),
  };
  for (const [name, found] of Object.entries(versions)) {
    if (found !== version) problems.push(`${name} says ${found || "nothing"}, the tag says ${version}`);
  }
  const section = headings(files.changelog).find((h) => h.version === version);
  if (!section) problems.push(`CHANGELOG.md has no section for ${version}`);
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(section.date)) problems.push(`the section of ${version} in CHANGELOG.md has no date (${section.date || "empty"})`);
  else if (!notesOf(files.changelog, version)) problems.push(`the section of ${version} in CHANGELOG.md is empty`);
  return problems;
}

// --- the command line ---
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILES = {
  packageJson: "package.json",
  packageLock: "package-lock.json",
  tauriConf: "src-tauri/tauri.conf.json",
  cargoToml: "src-tauri/Cargo.toml",
  cargoLock: "src-tauri/Cargo.lock",
  changelog: "CHANGELOG.md",
};
const read = (name) => readFileSync(join(root, name), "utf8");

function main(args) {
  if (args[0] === "--check") {
    const problems = releaseProblems(args[1] ?? "", {
      packageJson: read(FILES.packageJson),
      tauriConf: read(FILES.tauriConf),
      cargoToml: read(FILES.cargoToml),
      changelog: read(FILES.changelog),
    });
    for (const problem of problems) console.error(problem);
    return problems.length ? 1 : 0;
  }
  if (args[0] === "--notes") {
    const notes = notesOf(read(FILES.changelog), (args[1] ?? "").replace(/^v/, ""));
    if (!notes) {
      console.error(`CHANGELOG.md has no lines for ${args[1]}`);
      return 1;
    }
    console.log(notes);
    return 0;
  }

  const version = args[0] ?? "";
  if (!isVersion(version)) {
    console.error("usage: npm run release -- MAJOR.MINOR.PATCH   (for example 0.3.0)");
    return 1;
  }
  const now = jsonVersion(read(FILES.packageJson));
  if (compareVersions(version, now) <= 0) {
    console.error(`${version} is not higher than the version now (${now}). Nothing was changed.`);
    return 1;
  }
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  // Everything is worked out first: a problem in one file leaves all of them as they were.
  const next = {};
  try {
    next[FILES.changelog] = dateChangelog(read(FILES.changelog), version, date);
    next[FILES.packageJson] = setJsonVersion(read(FILES.packageJson), version);
    if (existsSync(join(root, FILES.packageLock))) next[FILES.packageLock] = setLockVersion(read(FILES.packageLock), version);
    next[FILES.tauriConf] = setJsonVersion(read(FILES.tauriConf), version);
    next[FILES.cargoToml] = setCargoVersion(read(FILES.cargoToml), version);
    if (existsSync(join(root, FILES.cargoLock))) next[FILES.cargoLock] = setCargoLockVersion(read(FILES.cargoLock), "easynote", version);
  } catch (error) {
    console.error(`${error.message}. Nothing was changed.`);
    return 1;
  }
  for (const [name, text] of Object.entries(next)) writeFileSync(join(root, name), text);
  console.log(`${now} -> ${version} (${date})`);
  for (const name of Object.keys(next)) console.log(`  ${name}`);
  console.log(`next: commit, then  git tag v${version}  and push the tag (SPEC-060 3.2)`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main(process.argv.slice(2)));
