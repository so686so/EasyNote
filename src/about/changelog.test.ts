import { describe, expect, it } from "vitest";
import changelog from "../../CHANGELOG.md?raw";
import packageJson from "../../package.json?raw";
import { parseChangelog } from "./changelog";

const NL = String.fromCharCode(10);
const lines = (...all: string[]) => all.join(NL);

describe("the change log (SPEC-041)", () => {
  it("reads versions, dates, groups and items, the newest first as written", () => {
    const releases = parseChangelog(
      lines("# 변경 기록", "", "## 0.2.0 (2027-01-05)", "", "### 쓰기", "- 하나", "- 둘", "", "## 0.1.0 (2026-12-04)", "- 처음"),
    );
    expect(releases.map((release) => [release.version, release.date])).toEqual([
      ["0.2.0", "2027-01-05"],
      ["0.1.0", "2026-12-04"],
    ]);
    expect(releases[0].lines).toEqual([
      { kind: "group", text: "쓰기" },
      { kind: "item", text: "하나" },
      { kind: "item", text: "둘" },
    ]);
    expect(releases[1].lines).toEqual([{ kind: "item", text: "처음" }]);
  });

  it("takes a version without a date, and line ends of Windows", () => {
    const [release] = parseChangelog(["## v1.0.0-beta.1", "* 별표도 된다"].join(String.fromCharCode(13, 10)));
    expect([release.version, release.date]).toEqual(["1.0.0-beta.1", ""]);
    expect(release.lines).toEqual([{ kind: "item", text: "별표도 된다" }]);
  });

  it("keeps a line it does not know as plain text, and the rest still shows", () => {
    const releases = parseChangelog(lines("머리말", "## 0.1.0 (2026-12-04)", "그냥 쓴 줄", "## 이상한 제목", "- 항목"));
    expect(releases[0]).toEqual({ version: "", date: "", lines: [{ kind: "text", text: "머리말" }] });
    expect(releases[1].lines).toEqual([
      { kind: "text", text: "그냥 쓴 줄" },
      { kind: "text", text: "## 이상한 제목" },
      { kind: "item", text: "항목" },
    ]);
    expect(parseChangelog("")).toEqual([]);
  });

  it("reads the file of the app: the version of the build is in it, every line is known", () => {
    const releases = parseChangelog(changelog);
    const { version } = JSON.parse(packageJson) as { version: string };
    expect(releases[0].version).toBe(version);
    expect(releases.every((release) => release.version && release.date)).toBe(true);
    expect(releases.flatMap((release) => release.lines).filter((line) => line.kind === "text")).toEqual([]);
  });
});
